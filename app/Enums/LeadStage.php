<?php

namespace App\Enums;

enum LeadStage: string
{
    case New = 'new';
    case Contacted = 'contacted';
    case VisitScheduled = 'visit_scheduled';
    case Negotiation = 'negotiation';
    case Deal = 'deal';
    case Cancelled = 'cancelled';
}
