<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Support\DefaultGuidedTours;
use Illuminate\Database\Seeder;

class GuidedToursSeeder extends Seeder
{
    public function run(): void
    {
        DefaultGuidedTours::seed(false);
    }
}
