<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\InvoiceTemplate;
use App\Models\SalesInvoice;
use App\Services\Printing\Contracts\PdfRendererInterface;
use App\Services\Printing\DocumentDataBuilder;
use App\Services\Printing\InvoiceTemplateRenderer;
use App\Services\Printing\InvoiceTemplateService;
use App\Services\Printing\PdfRendererManager;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class PrintController extends Controller
{
    private const DOCUMENT_TYPES = [
        'pos_receipt',
        'sales_invoice',
        'sales_return',
        'purchase_invoice',
        'purchase_return',
        'quotation',
        'maintenance_receipt',
        'z_report',
    ];

    /**
     * Required RBAC permissions (any match grants access) per document type (MO7I-SEC-013).
     *
     * @var array<string, list<string>>
     */
    private const DOCUMENT_PERMISSIONS = [
        'pos_receipt' => ['sales_create_invoice', 'reprint_receipt'],
        'sales_invoice' => ['sales_create_invoice', 'reprint_receipt'],
        'sales_return' => ['sales_process_return'],
        'purchase_invoice' => ['purchases_manage'],
        'purchase_return' => ['purchases_manage'],
        'quotation' => ['marketing_manage'],
        'maintenance_receipt' => ['maintenance_manage'],
        'z_report' => ['reports_view_financial'],
    ];

    public function __construct(
        private readonly InvoiceTemplateService $templates,
        private readonly InvoiceTemplateRenderer $renderer,
        private readonly DocumentDataBuilder $dataBuilder,
        private readonly PdfRendererInterface $pdfRenderer,
    ) {}

    public function documentPdf(Request $request, string $documentType, int $id): Response|JsonResponse
    {
        if (!in_array($documentType, self::DOCUMENT_TYPES, true)) {
            return response()->json([
                'status' => 'error',
                'message' => 'نوع المستند غير مدعوم للطباعة.',
            ], 422);
        }

        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'status' => 'error',
                'message' => 'سياق المتجر غير متوفر.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        if (!$this->userCanAccessPermissions($request, $tenantId, self::DOCUMENT_PERMISSIONS[$documentType] ?? [])) {
            return response()->json([
                'status' => 'error',
                'message' => 'غير مصرح لك بطباعة هذا المستند.',
                'code' => 'ACTION_PERMISSION_DENIED',
            ], 403);
        }

        $templateId = $request->query('template_id') ? (int) $request->query('template_id') : null;
        $template = $this->templates->resolveTemplate($tenantId, $documentType, $templateId);
        $config = $template instanceof InvoiceTemplate
            ? (is_array($template->config_json) ? $template->config_json : [])
            : (is_array($template['config_json'] ?? null) ? $template['config_json'] : []);

        try {
            $data = $this->dataBuilder->build($documentType, $id, $tenantId, $config);
        } catch (ModelNotFoundException) {
            return response()->json([
                'status' => 'error',
                'message' => 'المستند المطلوب غير موجود.',
            ], 404);
        }

        if (in_array($documentType, ['sales_invoice', 'pos_receipt'], true) && Schema::hasColumn('sales_invoices', 'print_count')) {
            SalesInvoice::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('id', $id)
                ->increment('print_count');
        }

        $html = $this->renderer->renderHtml($template, $data);
        $options = $this->renderer->renderOptions($template, $data);
        $pdfBytes = $this->pdfRenderer->render($html, $options);
        $driver = $this->activeDriver();

        $docNo = preg_replace('/[^A-Za-z0-9\-_]/', '-', (string) ($data['document']['number'] ?? "{$documentType}-{$id}")) ?: "{$documentType}-{$id}";
        $disposition = $request->boolean('download') ? 'attachment' : 'inline';

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "{$disposition}; filename=\"{$docNo}.pdf\"",
            'X-PDF-Driver' => $driver,
            'Cache-Control' => 'no-store, private',
        ]);
    }

    public function reportPdf(Request $request): Response|JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'status' => 'error',
                'message' => 'سياق المتجر غير متوفر.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        if (!$this->userCanAccessPermissions($request, $tenantId, ['reports_view_financial'])) {
            return response()->json([
                'status' => 'error',
                'message' => 'غير مصرح لك بطباعة هذا التقرير.',
                'code' => 'ACTION_PERMISSION_DENIED',
            ], 403);
        }

        $validated = $request->validate([
            'document_type' => ['required', 'string', Rule::in(['z_report', 'financial_report'])],
            'report_number' => ['nullable', 'string', 'max:64'],
            'title' => ['required', 'string', 'max:180'],
            'title_en' => ['nullable', 'string', 'max:180'],
            'subtitle' => ['nullable', 'string', 'max:255'],
            'period' => ['nullable', 'string', 'max:160'],
            'branch' => ['nullable', 'string', 'max:120'],
            'shift_number' => ['nullable', 'string', 'max:80'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'kpis' => ['nullable', 'array', 'max:12'],
            'columns' => ['nullable', 'array', 'max:20'],
            'rows' => ['nullable', 'array', 'max:500'],
            'sections' => ['nullable', 'array', 'max:10'],
            'template_id' => ['nullable', 'integer'],
            'download' => ['nullable', 'boolean'],
        ]);

        $docType = (string) $validated['document_type'];
        $templateId = isset($validated['template_id']) ? (int) $validated['template_id'] : null;
        $template = $this->templates->resolveTemplate($tenantId, $docType, $templateId);
        $config = $template instanceof InvoiceTemplate
            ? (is_array($template->config_json) ? $template->config_json : [])
            : (is_array($template['config_json'] ?? null) ? $template['config_json'] : []);

        $data = $this->dataBuilder->buildReport($validated, $tenantId, $config);
        $html = $this->renderer->renderHtml($template, $data);
        $options = $this->renderer->renderOptions($template, $data);
        $pdfBytes = $this->pdfRenderer->render($html, $options);
        $driver = $this->activeDriver();

        $fileSlug = preg_replace('/[^A-Za-z0-9\-_]/', '-', (string) ($data['document']['number'] ?? $docType)) ?: $docType;
        $disposition = !empty($validated['download']) ? 'attachment' : 'inline';

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "{$disposition}; filename=\"{$fileSlug}.pdf\"",
            'X-PDF-Driver' => $driver,
            'Cache-Control' => 'no-store, private',
        ]);
    }

    public function publicInvoicePdf(string $token): Response|JsonResponse
    {
        $token = trim($token);
        if ($token === '' || !Schema::hasColumn('sales_invoices', 'public_token')) {
            return response()->json([
                'status' => 'error',
                'message' => 'الفاتورة غير موجودة.',
            ], 404);
        }

        $invoice = SalesInvoice::withoutGlobalScopes()
            ->where('public_token', $token)
            ->first();

        if (!$invoice || !$invoice->tenant_id) {
            return response()->json([
                'status' => 'error',
                'message' => 'الفاتورة غير موجودة.',
            ], 404);
        }

        $tenantId = (int) $invoice->tenant_id;
        $template = $this->templates->resolveTemplate($tenantId, 'sales_invoice');
        $config = $template instanceof InvoiceTemplate
            ? (is_array($template->config_json) ? $template->config_json : [])
            : (is_array($template['config_json'] ?? null) ? $template['config_json'] : []);

        $data = $this->dataBuilder->build('sales_invoice', (int) $invoice->id, $tenantId, $config);
        $html = $this->renderer->renderHtml($template, $data);
        $options = $this->renderer->renderOptions($template, $data);
        $pdfBytes = $this->pdfRenderer->render($html, $options);
        $driver = $this->activeDriver();

        $docNo = preg_replace('/[^A-Za-z0-9\-_]/', '-', (string) $invoice->invoice_no) ?: 'invoice';

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "inline; filename=\"{$docNo}.pdf\"",
            'X-PDF-Driver' => $driver,
            'Cache-Control' => 'public, max-age=300',
        ]);
    }

    private function resolveTenantId(Request $request): ?int
    {
        $user = $request->user();
        if ($user?->tenant_id) {
            return (int) $user->tenant_id;
        }
        if (app()->bound('current_tenant_id') && app('current_tenant_id')) {
            return (int) app('current_tenant_id');
        }

        return null;
    }

    /**
     * @param list<string> $allowedPermissions
     */
    private function userCanAccessPermissions(Request $request, int $tenantId, array $allowedPermissions): bool
    {
        $user = $request->user();
        if (!$user || !$user->is_active) {
            return false;
        }

        if ($user->isSuperAdmin()) {
            return true;
        }

        if ($allowedPermissions === []) {
            return false;
        }

        if (!empty($user->role_id)) {
            $role = \App\Models\Role::find($user->role_id);
            if (!$role || !$role->is_active) {
                return false;
            }
            if ($role->tenant_id !== null && (int) $role->tenant_id !== $tenantId) {
                return false;
            }

            foreach ($allowedPermissions as $permission) {
                if ($role->hasActionPermission($permission)) {
                    return true;
                }
            }

            return false;
        }

        return in_array($user->user_type, ['admin', 'owner', 'tenant_admin'], true);
    }

    private function activeDriver(): string
    {
        return $this->pdfRenderer instanceof PdfRendererManager
            ? $this->pdfRenderer->activeDriver()
            : $this->pdfRenderer->name();
    }
}
