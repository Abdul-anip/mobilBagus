<?php

namespace App\Enums;

enum VehicleStatus: string
{
    case Ready = 'READY';
    case ComingSoon = 'COMING_SOON';
    case Booked = 'BOOKED';
    case Sold = 'SOLD';
}
