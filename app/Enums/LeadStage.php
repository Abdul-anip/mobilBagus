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

    public function canTransitionTo(self $next): bool
    {
        if ($this === $next) {
            return true;
        }

        return match ($this) {
            self::Cancelled => in_array($next, [self::New, self::Contacted], true),
            self::Deal => false,
            default => true,
        };
    }
}
