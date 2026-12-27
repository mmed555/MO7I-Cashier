<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\DigitalWalletPlanService;
use Carbon\Carbon;
use Illuminate\Console\Command;

class ProcessDigitalWalletInstallments extends Command
{
    protected $signature = 'digital-wallets:process-installments {--date= : Process installments as of YYYY-MM-DD}';

    protected $description = 'Automatically deduct due daily and monthly installments from payment machine balances';

    public function handle(DigitalWalletPlanService $planService): int
    {
        $dateOption = $this->option('date');
        $asOf = $dateOption ? Carbon::createFromFormat('Y-m-d', (string) $dateOption) : Carbon::today();

        $summary = $planService->processDueInstallments($asOf);

        $this->info(sprintf(
            'Installments processed: %d | skipped: %d | converted to owned: %d (as of %s)',
            $summary['processed'],
            $summary['skipped'],
            $summary['converted_to_owned'],
            $summary['as_of'],
        ));

        return self::SUCCESS;
    }
}
