<?php

namespace App\Enums;

enum LeadSource: string
{
    case WebsiteWa = 'Website WA';
    case FormNego = 'Form Nego';
    case TestDrive = 'Test Drive';
    case Instagram = 'Instagram';
    case TikTok = 'TikTok';
    case WalkIn = 'Walk-in';
}
