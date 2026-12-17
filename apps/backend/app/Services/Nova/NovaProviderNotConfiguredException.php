<?php

declare(strict_types=1);

namespace App\Services\Nova;

use RuntimeException;

final class NovaProviderNotConfiguredException extends RuntimeException
{
    public function __construct()
    {
        parent::__construct('مزود نوفا الذكي غير مهيأ. يرجى التواصل مع مسؤول المنصة أو إعداد مفتاح الذكاء الاصطناعي في إعدادات المتجر.');
    }
}