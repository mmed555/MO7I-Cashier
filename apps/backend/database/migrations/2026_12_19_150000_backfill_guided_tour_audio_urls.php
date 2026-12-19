<?php

declare(strict_types=1);

use App\Support\DefaultGuidedTours;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        DefaultGuidedTours::backfillMissingAudioUrls();
    }

    public function down(): void
    {
        // Data backfill migration — intentionally non-destructive on rollback.
    }
};
