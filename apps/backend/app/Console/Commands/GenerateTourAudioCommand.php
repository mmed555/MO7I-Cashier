<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\GuidedTour;
use App\Models\GuidedTourStep;
use App\Support\DefaultGuidedTours;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;

class GenerateTourAudioCommand extends Command
{
    protected $signature = 'tours:generate-audio
        {--tour= : Only generate audio for a specific tour_key}
        {--step= : Only generate audio for a specific step_key}
        {--voice= : Override ElevenLabs voice ID}
        {--model= : Override ElevenLabs model ID (default: eleven_multilingual_v2)}
        {--output= : Override web public audio output directory}
        {--from-db : Read tours/steps from database instead of DefaultGuidedTours definitions}
        {--force : Overwrite existing MP3 files}
        {--dry-run : Print narration scripts and character counts without calling ElevenLabs}';

    protected $description = 'Generate Arabic voiceover MP3 files for guided tour steps via ElevenLabs TTS.';

    public function handle(): int
    {
        $apiKey = trim((string) config('services.elevenlabs.api_key', ''));
        $baseUrl = rtrim((string) config('services.elevenlabs.base_url', 'https://api.elevenlabs.io/v1'), '/');
        $voiceId = trim((string) ($this->option('voice') ?: config('services.elevenlabs.voice_id', 'JBFqnCBsd6RMkjVDRZzb')));
        $modelId = trim((string) ($this->option('model') ?: config('services.elevenlabs.model_id', 'eleven_multilingual_v2')));
        $outputFormat = trim((string) config('services.elevenlabs.output_format', 'mp3_44100_64'));
        $dryRun = (bool) $this->option('dry-run');
        $force = (bool) $this->option('force');
        $tourFilter = $this->option('tour') ? trim((string) $this->option('tour')) : null;
        $stepFilter = $this->option('step') ? trim((string) $this->option('step')) : null;

        if (! $dryRun && $apiKey === '') {
            $this->error('ELEVENLABS_API_KEY is not configured. Pass ELEVENLABS_API_KEY in environment or .env.');
            return self::FAILURE;
        }

        $outputRoot = $this->option('output')
            ? rtrim((string) $this->option('output'), '/')
            : rtrim(dirname(base_path()) . '/web/public/audio/tours', '/');

        $items = $this->collectSteps((bool) $this->option('from-db'), $tourFilter, $stepFilter);

        if ($items === []) {
            $this->warn('No matching guided tour steps found.');
            return self::SUCCESS;
        }

        $totalChars = 0;
        $generated = 0;
        $skipped = 0;
        $failed = 0;

        $this->info(sprintf(
            'Preparing %d tour step(s) | voice=%s | model=%s | format=%s | output=%s',
            count($items),
            $voiceId,
            $modelId,
            $outputFormat,
            $outputRoot
        ));

        foreach ($items as $index => $item) {
            $tourKey = $item['tour_key'];
            $stepKey = $item['step_key'];
            $script = DefaultGuidedTours::buildSpokenScript($item);
            $chars = mb_strlen($script);
            $totalChars += $chars;

            $relativeUrl = DefaultGuidedTours::defaultAudioUrl($tourKey, $stepKey);
            $targetDir = "{$outputRoot}/{$tourKey}";
            $targetFile = "{$targetDir}/{$stepKey}.mp3";

            if ($dryRun) {
                $this->line(sprintf('[%02d/%02d] %s/%s (%d chars): %s', $index + 1, count($items), $tourKey, $stepKey, $chars, $script));
                continue;
            }

            if (! $force && File::exists($targetFile) && File::size($targetFile) > 2048) {
                $skipped++;
                $this->syncDbAudioUrl($tourKey, $stepKey, $relativeUrl);
                $this->line(sprintf('[%02d/%02d] SKIP %s/%s (already exists)', $index + 1, count($items), $tourKey, $stepKey));
                continue;
            }

            File::ensureDirectoryExists($targetDir);

            try {
                $response = Http::timeout(45)
                    ->retry(2, 800)
                    ->withHeaders([
                        'xi-api-key' => $apiKey,
                        'Accept' => 'audio/mpeg',
                    ])
                    ->post("{$baseUrl}/text-to-speech/{$voiceId}?output_format={$outputFormat}", [
                        'text' => $script,
                        'model_id' => $modelId,
                        'voice_settings' => [
                            'stability' => 0.55,
                            'similarity_boost' => 0.78,
                            'style' => 0.15,
                            'use_speaker_boost' => true,
                        ],
                    ]);

                if (! $response->successful()) {
                    $failed++;
                    $this->error(sprintf(
                        '[%02d/%02d] FAIL %s/%s (HTTP %d): %s',
                        $index + 1,
                        count($items),
                        $tourKey,
                        $stepKey,
                        $response->status(),
                        mb_substr($response->body(), 0, 240)
                    ));
                    continue;
                }

                $audioBytes = $response->body();
                if (strlen($audioBytes) < 1024) {
                    $failed++;
                    $this->error(sprintf('[%02d/%02d] FAIL %s/%s (empty/invalid audio payload)', $index + 1, count($items), $tourKey, $stepKey));
                    continue;
                }

                File::put($targetFile, $audioBytes);
                $this->syncDbAudioUrl($tourKey, $stepKey, $relativeUrl);
                $generated++;

                $this->info(sprintf(
                    '[%02d/%02d] OK %s/%s (%d chars -> %s KB)',
                    $index + 1,
                    count($items),
                    $tourKey,
                    $stepKey,
                    $chars,
                    number_format(strlen($audioBytes) / 1024, 1)
                ));
            } catch (\Throwable $e) {
                $failed++;
                $this->error(sprintf('[%02d/%02d] ERROR %s/%s: %s', $index + 1, count($items), $tourKey, $stepKey, $e->getMessage()));
            }
        }

        $this->newLine();
        $this->info(sprintf(
            'Summary: total=%d | chars=%d | generated=%d | skipped=%d | failed=%d',
            count($items),
            $totalChars,
            $generated,
            $skipped,
            $failed
        ));

        return $failed > 0 ? self::FAILURE : self::SUCCESS;
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function collectSteps(bool $fromDb, ?string $tourFilter, ?string $stepFilter): array
    {
        $items = [];

        if ($fromDb && Schema::hasTable('guided_tours') && Schema::hasTable('guided_tour_steps')) {
            $tours = GuidedTour::with('steps')
                ->when($tourFilter, fn ($q) => $q->where('tour_key', $tourFilter))
                ->orderBy('sort_order')
                ->get();

            foreach ($tours as $tour) {
                foreach ($tour->steps as $step) {
                    if ($stepFilter && $step->step_key !== $stepFilter) {
                        continue;
                    }
                    $items[] = [
                        'tour_key' => $tour->tour_key,
                        'step_key' => $step->step_key,
                        'title' => $step->title,
                        'description' => $step->description,
                        'action_hint' => $step->action_hint,
                    ];
                }
            }

            return $items;
        }

        foreach (DefaultGuidedTours::definitions() as $def) {
            if ($tourFilter && $def['tour_key'] !== $tourFilter) {
                continue;
            }
            foreach ($def['steps'] as $step) {
                if ($stepFilter && $step['step_key'] !== $stepFilter) {
                    continue;
                }
                $items[] = [
                    'tour_key' => $def['tour_key'],
                    'step_key' => $step['step_key'],
                    'title' => $step['title'],
                    'description' => $step['description'],
                    'action_hint' => $step['action_hint'] ?? null,
                ];
            }
        }

        return $items;
    }

    private function syncDbAudioUrl(string $tourKey, string $stepKey, string $audioUrl): void
    {
        try {
            if (! Schema::hasTable('guided_tours') || ! Schema::hasColumn('guided_tour_steps', 'audio_url')) {
                return;
            }

            $tourId = GuidedTour::where('tour_key', $tourKey)->value('id');
            if ($tourId) {
                GuidedTourStep::where('guided_tour_id', $tourId)
                    ->where('step_key', $stepKey)
                    ->update(['audio_url' => $audioUrl]);
            }
        } catch (\Throwable) {
            // DB may not be migrated/available when generating static web assets offline
        }
    }
}
