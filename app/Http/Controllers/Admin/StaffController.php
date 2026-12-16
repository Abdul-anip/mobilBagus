<?php

namespace App\Http\Controllers\Admin;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\ResetStaffPasswordRequest;
use App\Http\Requests\StoreStaffRequest;
use App\Http\Requests\UpdateStaffRequest;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class StaffController extends Controller
{
    public function store(StoreStaffRequest $request): RedirectResponse
    {
        Gate::authorize('manageStaff', User::class);

        /** @var User $actor */
        $actor = $request->user();
        $validated = $request->validated();

        $staff = DB::transaction(static function () use ($actor, $validated): User {
            $created = User::query()->create([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'role' => $validated['role'],
                'password' => $validated['password'],
                'is_active' => true,
            ]);

            AuditLog::create([
                'user_id' => $actor->id,
                'action' => 'staff.created',
                'auditable_type' => User::class,
                'auditable_id' => $created->id,
                'before' => null,
                'after' => [
                    'name' => $created->name,
                    'email' => $created->email,
                    'role' => $created->role->value,
                    'is_active' => $created->is_active,
                ],
            ]);

            return $created;
        });

        return back()->with('success', "Akun {$staff->name} ({$staff->role->value}) berhasil ditambahkan.");
    }

    public function update(UpdateStaffRequest $request, User $staff): RedirectResponse
    {
        Gate::authorize('manageStaff', User::class);

        /** @var User $actor */
        $actor = $request->user();
        $validated = $request->validated();
        $nextRole = (string) $validated['role'];
        $nextActive = (bool) $validated['is_active'];

        if ($actor->id === $staff->id && ! $nextActive) {
            throw ValidationException::withMessages([
                'is_active' => 'Anda tidak dapat menonaktifkan akun Anda sendiri.',
            ]);
        }

        DB::transaction(function () use ($actor, $staff, $validated, $nextRole, $nextActive): void {
            /** @var User $lockedStaff */
            $lockedStaff = User::query()->whereKey($staff->id)->lockForUpdate()->firstOrFail();

            $wasActiveOwner = $lockedStaff->is_active && $lockedStaff->role === UserRole::Owner;
            $remainsActiveOwner = $nextActive && $nextRole === UserRole::Owner->value;

            if ($wasActiveOwner && ! $remainsActiveOwner) {
                $otherActiveOwners = User::query()
                    ->where('id', '!=', $lockedStaff->id)
                    ->where('role', UserRole::Owner->value)
                    ->where('is_active', true)
                    ->lockForUpdate()
                    ->get(['id'])
                    ->count();

                if ($otherActiveOwners === 0) {
                    throw ValidationException::withMessages([
                        'role' => 'Minimal harus ada satu akun Owner aktif di showroom.',
                    ]);
                }
            }

            $before = [
                'name' => $lockedStaff->name,
                'role' => $lockedStaff->role->value,
                'is_active' => $lockedStaff->is_active,
            ];

            $lockedStaff->forceFill([
                'name' => $validated['name'],
                'role' => $nextRole,
                'is_active' => $nextActive,
            ]);

            if (! $nextActive) {
                $lockedStaff->remember_token = null;
            }

            $lockedStaff->save();

            if (! $nextActive) {
                $lockedStaff->pushSubscriptions()->delete();
                $lockedStaff->revokeDatabaseSessions();
            }

            $after = [
                'name' => $lockedStaff->name,
                'role' => $lockedStaff->role->value,
                'is_active' => $lockedStaff->is_active,
            ];

            $changedBefore = [];
            $changedAfter = [];
            foreach (['name', 'role', 'is_active'] as $field) {
                if ($before[$field] !== $after[$field]) {
                    $changedBefore[$field] = $before[$field];
                    $changedAfter[$field] = $after[$field];
                }
            }

            if ($changedAfter !== []) {
                AuditLog::create([
                    'user_id' => $actor->id,
                    'action' => 'staff.updated',
                    'auditable_type' => User::class,
                    'auditable_id' => $lockedStaff->id,
                    'before' => $changedBefore,
                    'after' => $changedAfter,
                ]);
            }
        });

        return back()->with('success', "Data akun {$validated['name']} berhasil diperbarui.");
    }

    public function resetPassword(ResetStaffPasswordRequest $request, User $staff): RedirectResponse
    {
        Gate::authorize('manageStaff', User::class);

        /** @var User $actor */
        $actor = $request->user();

        if ($actor->id === $staff->id) {
            throw ValidationException::withMessages([
                'password' => 'Untuk mengganti kata sandi akun Anda sendiri, gunakan menu Ganti Password.',
            ]);
        }

        $newPassword = (string) $request->validated('password');

        DB::transaction(function () use ($actor, $staff, $newPassword): void {
            /** @var User $lockedStaff */
            $lockedStaff = User::query()->whereKey($staff->id)->lockForUpdate()->firstOrFail();

            $lockedStaff->forceFill([
                'password' => Hash::make($newPassword),
                'remember_token' => null,
            ])->save();

            $lockedStaff->revokeDatabaseSessions();

            AuditLog::create([
                'user_id' => $actor->id,
                'action' => 'staff.password_reset',
                'auditable_type' => User::class,
                'auditable_id' => $lockedStaff->id,
                'before' => null,
                'after' => [
                    'email' => $lockedStaff->email,
                    'password_reset' => true,
                ],
            ]);
        });

        return back()->with('success', "Kata sandi {$staff->name} berhasil direset. Sampaikan kata sandi baru secara langsung.");
    }
}
