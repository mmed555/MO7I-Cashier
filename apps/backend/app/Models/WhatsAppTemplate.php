<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WhatsAppTemplate extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'whatsapp_templates';

    protected $guarded = [];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    public function campaigns(): HasMany
    {
        return $this->hasMany(WhatsAppCampaign::class, 'template_id');
    }

    /**
     * Parse and replace placeholder variables in the template body.
     */
    public function render(array $variables = []): string
    {
        $rendered = $this->message_body;
        foreach ($variables as $key => $value) {
            $rendered = str_replace("{{$key}}", (string) $value, $rendered);
        }
        return $rendered;
    }
}
