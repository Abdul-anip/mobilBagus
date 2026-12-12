<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateSettingsRequest;
use App\Models\ShowroomSetting;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SettingController extends Controller
{
    public function index(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();

        return Inertia::render('admin/AdminSettingsPage', [
            'pushSubscriptionsCount' => $user->pushSubscriptions()->count(),
            'vapidConfigured' => filled(config('webpush.vapid.public_key'))
                && filled(config('webpush.vapid.private_key')),
        ]);
    }

    public function update(UpdateSettingsRequest $request): RedirectResponse
    {
        $validated = $request->validated();
        $validated['whatsapp_number'] = preg_replace('/\D+/', '', (string) $validated['whatsapp_number']) ?? '';

        $setting = ShowroomSetting::query()->orderBy('id')->first()
            ?? new ShowroomSetting(ShowroomSetting::defaults());

        $setting->fill($validated);
        $setting->save();

        ShowroomSetting::clearCache();

        return back()->with('success', 'Pengaturan showroom diperbarui & tersinkron ke Web Pelanggan!');
    }
}
