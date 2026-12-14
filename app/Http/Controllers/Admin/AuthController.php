<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\UpdatePasswordRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class AuthController extends Controller
{
    private const MAX_LOGIN_ATTEMPTS = 5;

    private const BASE_DECAY_SECONDS = 60;

    private const MAX_DECAY_SECONDS = 900;

    public function showLogin(): Response
    {
        return Inertia::render('admin/AdminLoginPage');
    }

    public function login(Request $request): RedirectResponse
    {
        $credentials = $request->validate(
            [
                'email' => ['required', 'email'],
                'password' => ['required', 'string'],
                'remember' => ['nullable', 'boolean'],
            ],
            [
                'email.required' => 'Email wajib diisi.',
                'email.email' => 'Format email tidak valid.',
                'password.required' => 'Kata sandi wajib diisi.',
            ],
        );

        $emailKey = $this->emailThrottleKey((string) $credentials['email']);
        $pairKey = $this->pairThrottleKey((string) $credentials['email'], (string) $request->ip());

        $this->ensureNotRateLimited($request, $emailKey, $pairKey);

        $authenticated = Auth::attempt([
            'email' => $credentials['email'],
            'password' => $credentials['password'],
            'is_active' => true,
        ], $request->boolean('remember'));

        if (! $authenticated) {
            $this->recordFailedLoginAttempt($emailKey);
            $this->recordFailedLoginAttempt($pairKey);

            throw ValidationException::withMessages([
                'email' => 'Email atau kata sandi salah, atau akun tidak aktif.',
            ]);
        }

        $this->clearLoginAttempts($emailKey, $pairKey);
        $request->session()->regenerate();

        return redirect()->intended(route('admin.dashboard'));
    }

    public function logout(Request $request): RedirectResponse
    {
        $pushEndpoint = $request->input('push_endpoint');

        if (is_string($pushEndpoint) && $pushEndpoint !== '') {
            $request->user()?->deletePushSubscription($pushEndpoint);
        }

        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()
            ->route('admin.login')
            ->with('success', 'Anda berhasil keluar dari panel admin.');
    }

    public function updatePassword(UpdatePasswordRequest $request): RedirectResponse
    {
        $user = $request->user();

        $user->forceFill([
            'password' => Hash::make((string) $request->validated('password')),
            'remember_token' => null,
        ])->save();

        $request->session()->regenerate();

        DB::table((string) config('session.table', 'sessions'))
            ->where('user_id', $user->id)
            ->where('id', '!=', $request->session()->getId())
            ->delete();

        return back()->with('success', 'Kata sandi berhasil diperbarui.');
    }

    private function emailThrottleKey(string $email): string
    {
        return 'admin-login:email:'.Str::lower(trim($email));
    }

    private function pairThrottleKey(string $email, string $ip): string
    {
        return 'admin-login:pair:'.Str::lower(trim($email)).'|'.$ip;
    }

    private function ensureNotRateLimited(Request $request, string $emailKey, string $pairKey): void
    {
        $seconds = 0;

        if (RateLimiter::tooManyAttempts($pairKey, self::MAX_LOGIN_ATTEMPTS)) {
            $seconds = max($seconds, RateLimiter::availableIn($pairKey));
        }

        if (RateLimiter::tooManyAttempts($emailKey, self::MAX_LOGIN_ATTEMPTS)) {
            $seconds = max($seconds, RateLimiter::availableIn($emailKey));
        }

        if ($seconds > 0) {
            $request->session()->flash('retry_after', $seconds);

            throw ValidationException::withMessages([
                'email' => "Terlalu banyak percobaan masuk. Coba lagi dalam {$seconds} detik.",
            ]);
        }
    }

    private function recordFailedLoginAttempt(string $key): void
    {
        $strikeKey = "{$key}:strikes";
        $strikes = (int) Cache::get($strikeKey, 0);
        $decay = min(self::MAX_DECAY_SECONDS, self::BASE_DECAY_SECONDS * (2 ** $strikes));

        RateLimiter::hit($key, $decay);

        if (RateLimiter::attempts($key) >= self::MAX_LOGIN_ATTEMPTS) {
            Cache::put($strikeKey, $strikes + 1, now()->addHours(1));
        }
    }

    private function clearLoginAttempts(string $emailKey, string $pairKey): void
    {
        foreach ([$emailKey, $pairKey] as $key) {
            RateLimiter::clear($key);
            Cache::forget("{$key}:strikes");
        }
    }
}
