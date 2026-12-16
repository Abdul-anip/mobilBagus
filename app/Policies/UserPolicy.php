<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\User;

class UserPolicy
{
    public function manageStaff(User $actor): bool
    {
        return $actor->is_active && $actor->role === UserRole::Owner;
    }
}
