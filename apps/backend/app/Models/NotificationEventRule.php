<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class NotificationEventRule extends Model
{
    use HasFactory;

    protected $table = 'notification_event_rules';

    protected $guarded = [];

    protected $casts = [
        'tenant_id' => 'integer',
        'branch_id' => 'integer',
        'is_active' => 'boolean',
        'in_app_enabled' => 'boolean',
        'device_enabled' => 'boolean',
        'whatsapp_enabled' => 'boolean',
        'whatsapp_attach_pdf' => 'boolean',
        'updated_by' => 'integer',
    ];
}
