<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\User;
use App\Models\Vehicle;

class VehiclePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->is_active;
    }

    public function view(User $user, Vehicle $vehicle): bool
    {
        return $user->is_active;
    }

    public function create(User $user): bool
    {
        return in_array($user->role, [UserRole::Owner, UserRole::Finance, UserRole::Sales], true);
    }

    public function update(User $user, Vehicle $vehicle): bool
    {
        return in_array($user->role, [UserRole::Owner, UserRole::Finance, UserRole::Sales, UserRole::Qc], true);
    }

    public function updateStatus(User $user, Vehicle $vehicle): bool
    {
        return in_array($user->role, [UserRole::Owner, UserRole::Finance, UserRole::Sales], true);
    }

    public function markSold(User $user, Vehicle $vehicle): bool
    {
        return in_array($user->role, [UserRole::Owner, UserRole::Finance, UserRole::Sales], true);
    }

    public function revertSold(User $user, Vehicle $vehicle): bool
    {
        return in_array($user->role, [UserRole::Owner, UserRole::Finance], true);
    }

    public function delete(User $user, Vehicle $vehicle): bool
    {
        return $user->role === UserRole::Owner;
    }
}
