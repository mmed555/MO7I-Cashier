<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Support\VatCalculator;
use PHPUnit\Framework\TestCase;

class VatCalculatorTest extends TestCase
{
    public function test_inclusive_mode_extracts_tax_without_inflating_gross(): void
    {
        $breakdown = VatCalculator::breakdown(10.0, 15.0, 'inclusive');

        $this->assertSame(8.7, $breakdown['net']);
        $this->assertSame(1.3, $breakdown['tax']);
        $this->assertSame(10.0, $breakdown['gross']);
    }

    public function test_exclusive_mode_adds_tax_on_top(): void
    {
        $breakdown = VatCalculator::breakdown(10.0, 14.0, 'exclusive');

        $this->assertSame(10.0, $breakdown['net']);
        $this->assertSame(1.4, $breakdown['tax']);
        $this->assertSame(11.4, $breakdown['gross']);
    }
}
