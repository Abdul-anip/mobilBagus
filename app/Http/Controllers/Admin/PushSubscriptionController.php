<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Notifications\TestAdminWebPushNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Throwable;

class PushSubscriptionController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($user->canManageLeads(), 403);

        $validated = $request->validate([
            'endpoint' => ['required', 'url:https', 'max:1000'],
            'keys.p256dh' => ['required', 'string'],
            'keys.auth' => ['required', 'string'],
            'content_encoding' => ['nullable', 'string', 'max:32', Rule::in(['aesgcm', 'aes128gcm'])],
        ]);

        $user->updatePushSubscription(
            $validated['endpoint'],
            $validated['keys']['p256dh'],
            $validated['keys']['auth'],
            $validated['content_encoding'] ?? 'aesgcm',
        );

        return response()->json(['ok' => true]);
    }

    public function destroy(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'endpoint' => ['required', 'string', 'max:1000'],
        ]);

        /** @var User $user */
        $user = $request->user();

        $user->deletePushSubscription($validated['endpoint']);

        return response()->json(['ok' => true]);
    }

    public function sendTest(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($user->canManageLeads(), 403);

        if (! $user->pushSubscriptions()->exists()) {
            return back()->with('error', 'Aktifkan notifikasi perangkat terlebih dahulu sebelum mengirim uji coba.');
        }

        if (! filled(config('webpush.vapid.public_key')) || ! filled(config('webpush.vapid.private_key'))) {
            return back()->with('error', 'Kunci VAPID Web Push belum dikonfigurasi di server.');
        }

        try {
            $user->notify(new TestAdminWebPushNotification);
        } catch (Throwable $exception) {
            report($exception);

            return back()->with('error', 'Gagal mengirim notifikasi uji coba ke perangkat. Periksa koneksi atau coba aktifkan ulang.');
        }

        return back()->with('success', 'Notifikasi uji coba dikirim ke perangkat Anda.');
    }
}
