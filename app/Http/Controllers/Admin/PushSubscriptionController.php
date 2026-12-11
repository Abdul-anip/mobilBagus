<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Notifications\TestAdminWebPushNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PushSubscriptionController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'endpoint' => ['required', 'url', 'max:1000'],
            'keys.p256dh' => ['required', 'string'],
            'keys.auth' => ['required', 'string'],
            'content_encoding' => ['nullable', 'string', 'max:32', Rule::in(['aesgcm', 'aes128gcm'])],
        ]);

        /** @var User $user */
        $user = $request->user();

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

        if (! $user->pushSubscriptions()->exists()) {
            return back()->with('error', 'Aktifkan notifikasi perangkat terlebih dahulu sebelum mengirim uji coba.');
        }

        $user->notify(new TestAdminWebPushNotification);

        return back()->with('success', 'Notifikasi uji coba dikirim ke perangkat Anda.');
    }
}
