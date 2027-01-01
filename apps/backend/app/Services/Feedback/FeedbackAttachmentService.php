<?php

declare(strict_types=1);

namespace App\Services\Feedback;

use App\Models\CustomerFeedback;
use App\Models\FeedbackAttachment;
use App\Models\User;
use finfo;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class FeedbackAttachmentService
{
    public const DISK = 'local';

    public const DIRECTORY = 'feedback-attachments';

    public const MAX_FILES = 3;

    public const MAX_BYTES = 5 * 1024 * 1024; // 5MB

    public const MAX_WIDTH = 4096;

    public const MAX_HEIGHT = 4096;

    public const DAILY_USER_QUOTA = 15;

    /**
     * Allowed image MIME types mapped to safe storage extensions.
     *
     * @var array<string, string>
     */
    private const ALLOWED_MIMES = [
        'image/png' => 'png',
        'image/jpeg' => 'jpg',
        'image/webp' => 'webp',
    ];

    /**
     * @param  list<UploadedFile>  $files
     * @return list<array{disk: string, path: string, original_name: string, mime_type: string, size_bytes: int, width: int|null, height: int|null}>
     */
    public function storeFiles(array $files, User $user): array
    {
        if ($files === []) {
            return [];
        }

        if (count($files) > self::MAX_FILES) {
            throw new InvalidArgumentException('الحد الأقصى للمرفقات هو '.self::MAX_FILES.' صور في البلاغ الواحد.');
        }

        $this->assertDailyQuota($user, count($files));

        $stored = [];

        try {
            foreach ($files as $file) {
                if (! $file instanceof UploadedFile || ! $file->isValid()) {
                    throw new InvalidArgumentException('تعذّر قراءة أحد الملفات المرفقة.');
                }

                $stored[] = $this->validateAndPersistSingle($file);
            }
        } catch (\Throwable $e) {
            $this->cleanupStoredFiles($stored);
            throw $e;
        }

        return $stored;
    }

    /**
     * @param  list<array{disk: string, path: string}>  $stored
     */
    public function cleanupStoredFiles(array $stored): void
    {
        foreach ($stored as $item) {
            try {
                Storage::disk($item['disk'] ?? self::DISK)->delete($item['path']);
            } catch (\Throwable $e) {
                Log::warning('Failed to clean up feedback attachment after rollback', [
                    'path' => $item['path'] ?? null,
                    'error' => mb_substr($e->getMessage(), 0, 150),
                ]);
            }
        }
    }

    public function persistRecords(CustomerFeedback $feedback, array $storedFiles): void
    {
        foreach ($storedFiles as $item) {
            FeedbackAttachment::create([
                'feedback_id' => $feedback->id,
                'disk' => $item['disk'],
                'path' => $item['path'],
                'original_name' => $item['original_name'],
                'mime_type' => $item['mime_type'],
                'size_bytes' => $item['size_bytes'],
                'width' => $item['width'],
                'height' => $item['height'],
            ]);
        }
    }

    public function serveDownload(FeedbackAttachment $attachment): StreamedResponse
    {
        $disk = Storage::disk($attachment->disk ?: self::DISK);
        if (! $disk->exists($attachment->path)) {
            abort(404, 'Attachment not found.');
        }

        $safeName = $this->sanitizeFilename((string) $attachment->original_name, (string) $attachment->mime_type);
        $mimeType = in_array($attachment->mime_type, array_keys(self::ALLOWED_MIMES), true)
            ? $attachment->mime_type
            : 'application/octet-stream';

        return $disk->response($attachment->path, $safeName, [
            'Content-Type' => $mimeType,
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => 'sandbox',
            'Cache-Control' => 'private, no-store',
            'Content-Disposition' => 'inline; filename="'.$safeName.'"',
        ]);
    }

    /**
     * @return array{disk: string, path: string, original_name: string, mime_type: string, size_bytes: int, width: int|null, height: int|null}
     */
    private function validateAndPersistSingle(UploadedFile $file): array
    {
        $size = (int) $file->getSize();
        if ($size <= 0 || $size > self::MAX_BYTES) {
            throw new InvalidArgumentException('حجم الصورة يجب أن يكون أقل من أو يساوي 5 ميجابايت.');
        }

        $clientExt = strtolower((string) $file->getClientOriginalExtension());
        if ($clientExt === 'svg' || $clientExt === 'svgz') {
            throw new InvalidArgumentException('ملفات SVG غير مسموح بها لأسباب أمنية.');
        }

        $realPath = $file->getRealPath();
        if ($realPath === false || ! is_file($realPath)) {
            throw new InvalidArgumentException('تعذّر التحقق من محتوى الملف المرفق.');
        }

        $rawBytes = file_get_contents($realPath);
        if ($rawBytes === false || $rawBytes === '') {
            throw new InvalidArgumentException('تعذّر قراءة بيانات الصورة المرفقة.');
        }

        // Explicitly reject SVG/XML payloads disguised with image extensions.
        $head = strtolower(ltrim(substr($rawBytes, 0, 512)));
        if (str_contains($head, '<svg') || str_starts_with($head, '<?xml')) {
            throw new InvalidArgumentException('محتوى SVG أو XML غير مسموح به.');
        }

        // Magic-byte MIME verification via finfo.
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $detectedMime = strtolower((string) $finfo->buffer($rawBytes));
        if (! isset(self::ALLOWED_MIMES[$detectedMime])) {
            throw new InvalidArgumentException('نوع الصورة غير مدعوم. المسموح: PNG، JPG، WebP فقط.');
        }

        // Structural validation + dimensions check against image bombs.
        $imageInfo = @getimagesizefromstring($rawBytes);
        if ($imageInfo === false || empty($imageInfo[0]) || empty($imageInfo[1])) {
            throw new InvalidArgumentException('الملف المرفق ليس صورة صالحة.');
        }

        $width = (int) $imageInfo[0];
        $height = (int) $imageInfo[1];
        if ($width > self::MAX_WIDTH || $height > self::MAX_HEIGHT) {
            throw new InvalidArgumentException('أبعاد الصورة تتجاوز الحد المسموح ('.self::MAX_WIDTH.'×'.self::MAX_HEIGHT.').');
        }

        $imageInfoMime = strtolower((string) ($imageInfo['mime'] ?? ''));
        if ($imageInfoMime !== '' && $imageInfoMime !== $detectedMime) {
            throw new InvalidArgumentException('تضارب في نوع ملف الصورة المرفقة.');
        }

        // Re-encode when GD or Imagick is available to strip EXIF/GPS and trailing payloads.
        $finalBytes = $this->stripMetadataViaReencode($rawBytes, $detectedMime);
        $extension = self::ALLOWED_MIMES[$detectedMime];
        $uuidFilename = Str::uuid()->toString().'.'.$extension;
        $storagePath = self::DIRECTORY.'/'.$uuidFilename;

        $written = Storage::disk(self::DISK)->put($storagePath, $finalBytes, ['visibility' => 'private']);
        if (! $written) {
            throw new \RuntimeException('تعذّر حفظ الصورة المرفقة على القرص الخاص.');
        }

        return [
            'disk' => self::DISK,
            'path' => $storagePath,
            'original_name' => $this->sanitizeFilename($file->getClientOriginalName(), $detectedMime),
            'mime_type' => $detectedMime,
            'size_bytes' => strlen($finalBytes),
            'width' => $width,
            'height' => $height,
        ];
    }

    private function stripMetadataViaReencode(string $rawBytes, string $mime): string
    {
        if (extension_loaded('gd') && function_exists('imagecreatefromstring')) {
            $img = @imagecreatefromstring($rawBytes);
            if ($img !== false) {
                ob_start();
                $encoded = match ($mime) {
                    'image/png' => imagepng($img, null, 6),
                    'image/jpeg' => imagejpeg($img, null, 88),
                    'image/webp' => function_exists('imagewebp') ? imagewebp($img, null, 85) : false,
                    default => false,
                };
                $buffer = ob_get_clean();
                unset($img);

                if ($encoded && is_string($buffer) && $buffer !== '') {
                    return $buffer;
                }
            }
        }

        if (class_exists(\Imagick::class)) {
            try {
                $imagick = new \Imagick();
                $imagick->readImageBlob($rawBytes);
                $imagick->stripImage();
                $bytes = $imagick->getImagesBlob();
                $imagick->clear();
                $imagick->destroy();
                if ($bytes !== '') {
                    return $bytes;
                }
            } catch (\Throwable $e) {
                Log::warning('Imagick EXIF strip failed; using validated original bytes', [
                    'error' => mb_substr($e->getMessage(), 0, 150),
                ]);
            }
        }

        // Strict fallback when neither GD nor Imagick is installed in the runtime.
        Log::info('FeedbackAttachment EXIF re-encode skipped: neither GD nor Imagick extension loaded.');

        return $rawBytes;
    }

    private function assertDailyQuota(User $user, int $incomingCount): void
    {
        $usedToday = (int) DB::table('feedback_attachments')
            ->join('customer_feedbacks', 'customer_feedbacks.id', '=', 'feedback_attachments.feedback_id')
            ->where('customer_feedbacks.user_id', $user->id)
            ->where('feedback_attachments.created_at', '>=', now()->subDay())
            ->count();

        if (($usedToday + $incomingCount) > self::DAILY_USER_QUOTA) {
            throw new InvalidArgumentException('تم تجاوز الحصة اليومية لرفع المرفقات ('.self::DAILY_USER_QUOTA.' صورة يومياً).');
        }
    }

    private function sanitizeFilename(string $originalName, string $mimeType): string
    {
        $base = basename(str_replace('\\', '/', $originalName));
        $nameOnly = pathinfo($base, PATHINFO_FILENAME);
        $clean = preg_replace('/[^A-Za-z0-9._-]+/', '-', $nameOnly) ?? 'attachment';
        $clean = trim($clean, '.-_');
        if ($clean === '') {
            $clean = 'attachment';
        }
        $clean = substr($clean, 0, 80);
        $ext = self::ALLOWED_MIMES[$mimeType] ?? 'bin';

        return "{$clean}.{$ext}";
    }
}
