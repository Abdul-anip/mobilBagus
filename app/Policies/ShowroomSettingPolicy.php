<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\User;

class ShowroomSettingPolicy
{
    public function view(User $user): bool
    {
        return $user->is_active;
    }

    /**
     * Fail-closed: only active Owner accounts may update showroom settings.
     */
    public function update(User $user): bool
    {
        return $user->is_active && $user->role === UserRole::Owner;
    }
}
