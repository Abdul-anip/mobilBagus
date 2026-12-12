<?php

namespace App\Enums;

enum UserRole: string
{
    case Owner = 'owner';
    case Sales = 'sales';
    case Qc = 'qc';
    case Finance = 'finance';
}
