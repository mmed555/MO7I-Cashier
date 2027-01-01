<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Http\Controllers\Api\ReportEngineController;
use App\Models\Customer;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use ReflectionMethod;
use Tests\TestCase;

final class CsvExportSanitizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_csv_export_neutralizes_formula_injection_and_preserves_negative_numbers(): void
    {
        $tenant = Tenant::create([
            'name' => 'CSV Tenant',
            'slug' => 'csv-tenant',
            'owner_name' => 'Owner',
            'email' => 'csv@test.local',
            'phone' => '0500000000',
            'currency' => 'SAR',
            'is_active' => true,
            'plan_id' => 1,
        ]);

        app()->instance('current_tenant_id', $tenant->id);

        Customer::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'code' => 'CSV-001',
            'name' => '=SUM(1,1)',
            'phone_1' => '+201001234567',
            'phone_2' => '@SUM(A1:A2)',
            'current_balance' => -42.50,
            'credit_limit' => 1000,
            'loyalty_points' => 10,
            'is_active' => true,
        ]);

        Customer::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'code' => 'CSV-002',
            'name' => '  =CMD|\' /C calc\'!A0',
            'phone_1' => "\t=1+1",
            'phone_2' => "\r=2+2",
            'current_balance' => 0,
            'credit_limit' => 0,
            'loyalty_points' => 0,
            'is_active' => true,
        ]);

        Customer::withoutGlobalScopes()->create([
            'tenant_id' => $tenant->id,
            'code' => 'CSV-003',
            'name' => 'أحمد محمد',
            'phone_1' => '0501234567',
            'phone_2' => "-cmd|' /C calc'!A0",
            'current_balance' => 150.75,
            'credit_limit' => 500,
            'loyalty_points' => 5,
            'is_active' => true,
        ]);

        $user = User::factory()->create([
            'tenant_id' => $tenant->id,
            'user_type' => 'admin',
        ]);

        $controller = new ReportEngineController;
        $request = Request::create('/api/reports/export', 'GET', ['suite' => 'customers']);
        $request->setUserResolver(static fn () => $user);

        $response = $controller->export($request);

        $this->assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));

        ob_start();
        $response->sendContent();
        $csv = (string) ob_get_clean();

        // Strip UTF-8 BOM and parse CSV rows cleanly.
        $csvWithoutBom = ltrim($csv, "\xEF\xBB\xBF");
        $stream = fopen('php://temp', 'r+');
        $this->assertNotFalse($stream);
        fwrite($stream, $csvWithoutBom);
        rewind($stream);

        $rows = [];
        while (($row = fgetcsv($stream, 0, ',', '"', '\\')) !== false) {
            $rows[] = $row;
        }
        fclose($stream);

        // Header + 3 customer rows.
        $this->assertCount(4, $rows);

        $byIndex = array_slice($rows, 1);

        $this->assertSame("'=SUM(1,1)", $byIndex[0][0]);
        $this->assertSame("'+201001234567", $byIndex[0][1]);
        $this->assertSame("'@SUM(A1:A2)", $byIndex[0][2]);
        $this->assertSame('-42.50', $byIndex[0][3]);

        $this->assertSame("'  =CMD|' /C calc'!A0", $byIndex[1][0]);
        $this->assertSame("'\t=1+1", $byIndex[1][1]);
        $this->assertSame("'\r=2+2", $byIndex[1][2]);

        $this->assertSame('أحمد محمد', $byIndex[2][0]);
        $this->assertSame('0501234567', $byIndex[2][1]);
        $this->assertSame("'-cmd|' /C calc'!A0", $byIndex[2][2]);
    }

    public function test_csv_export_sanitizes_content_disposition_filename(): void
    {
        $controller = new ReportEngineController;

        $maliciousSuites = [
            "sales\"\r\nSet-Cookie: evil=1",
            '../../etc/passwd',
            'sales;filename=evil.exe',
            ['array_param'],
            '',
        ];

        foreach ($maliciousSuites as $suite) {
            $request = Request::create('/api/reports/export', 'GET', ['suite' => $suite]);
            $response = $controller->export($request);
            $disposition = (string) $response->headers->get('Content-Disposition');

            $this->assertStringNotContainsString("\r", $disposition);
            $this->assertStringNotContainsString("\n", $disposition);
            $this->assertStringNotContainsString('..', $disposition);
            $this->assertMatchesRegularExpression(
                '/^attachment; filename="[A-Za-z0-9._-]+\.csv"$/',
                $disposition,
                'Unexpected Content-Disposition header: '.$disposition,
            );
        }
    }

    public function test_neutralize_csv_cell_handles_scalar_edge_cases(): void
    {
        $controller = new ReportEngineController;
        $method = new ReflectionMethod($controller, 'neutralizeCsvCell');
        $method->setAccessible(true);

        $this->assertSame(42, $method->invoke($controller, 42));
        $this->assertSame(-15.5, $method->invoke($controller, -15.5));
        $this->assertNull($method->invoke($controller, null));
        $this->assertTrue($method->invoke($controller, true));
        $this->assertSame('', $method->invoke($controller, ''));
        $this->assertSame('-99.95', $method->invoke($controller, '-99.95'));
        $this->assertSame("'=1+1", $method->invoke($controller, '=1+1'));
        $this->assertSame("'+1+1", $method->invoke($controller, '+1+1'));
        $this->assertSame("'-1+1", $method->invoke($controller, '-1+1'));
        $this->assertSame("'@SUM(1,2)", $method->invoke($controller, '@SUM(1,2)'));
        $this->assertSame("'\t=cmd", $method->invoke($controller, "\t=cmd"));
        $this->assertSame("'\r=cmd", $method->invoke($controller, "\r=cmd"));
        $this->assertSame('normal text', $method->invoke($controller, 'normal text'));
    }
}
