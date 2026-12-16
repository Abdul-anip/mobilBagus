<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateSettingsRequest;
use App\Models\AuditLog;
use App\Models\ShowroomSetting;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class SettingController extends Controller
{
    /**
     * @var list<string>
     */
    private const AUDITED_FIELDS = [
        'brand_name',
        'pic_name',
        'address',
        'whatsapp_number',
        'whatsapp_display',
        'operating_hours',
        'enable_financial_costs',
        'instagram_handle',
        'tiktok_handle',
        'maps_url',
    ];

    public function index(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();
        $canManageStaff = Gate::forUser($user)->allows('manageStaff', User::class);

        $staffUsers = $canManageStaff
            ? User::query()
                ->orderByDesc('is_active')
                ->orderBy('name')
                ->get(['id', 'name', 'email', 'role', 'is_active', 'created_at'])
                ->map(static fn (User $staff): array => [
                    'id' => (string) $staff->id,
                    'name' => $staff->name,
                    'email' => $staff->email,
                    'role' => $staff->role->value,
                    'isActive' => (bool) $staff->is_active,
                    'createdAt' => $staff->created_at?->toIso8601String() ?? '',
                ])
                ->values()
                ->all()
            : [];

        return Inertia::render('admin/AdminSettingsPage', [
            'pushSubscriptionsCount' => $user->pushSubscriptions()->count(),
            'vapidConfigured' => filled(config('webpush.vapid.public_key'))
                && filled(config('webpush.vapid.private_key')),
            'canUpdateSettings' => Gate::forUser($user)->allows('update', ShowroomSetting::class),
            'canManageStaff' => $canManageStaff,
            'canReceiveLeadPush' => $user->canManageLeads(),
            'staffUsers' => $staffUsers,
        ]);
    }

    public function update(UpdateSettingsRequest $request): RedirectResponse
    {
        Gate::authorize('update', ShowroomSetting::class);

        /** @var User $actor */
        $actor = $request->user();
        $validated = $request->validated();

        DB::transaction(static function () use ($actor, $validated): void {
            $setting = ShowroomSetting::query()->orderBy('id')->lockForUpdate()->first()
                ?? new ShowroomSetting(ShowroomSetting::defaults());

            $before = $setting->exists
                ? $setting->only(self::AUDITED_FIELDS)
                : null;

            $setting->fill($validated);
            $setting->save();

            $after = $setting->only(self::AUDITED_FIELDS);

            $changedBefore = [];
            $changedAfter = [];
            foreach (self::AUDITED_FIELDS as $field) {
                $oldVal = $before[$field] ?? null;
                $newVal = $after[$field] ?? null;
                if ($oldVal !== $newVal) {
                    $changedBefore[$field] = $oldVal;
                    $changedAfter[$field] = $newVal;
                }
            }

            if ($changedAfter !== []) {
                AuditLog::create([
                    'user_id' => $actor->id,
                    'action' => 'settings.updated',
                    'auditable_type' => ShowroomSetting::class,
                    'auditable_id' => $setting->id,
                    'before' => $changedBefore,
                    'after' => $changedAfter,
                ]);
            }
        });

        ShowroomSetting::clearCache();

        return back()->with('success', 'Pengaturan showroom diperbarui & tersinkron ke Web Pelanggan!');
    }
}
