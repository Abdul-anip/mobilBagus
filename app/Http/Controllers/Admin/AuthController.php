<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\UpdatePasswordRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;

class AuthController extends Controller
{
    private const MAX_PAIR_LOGIN_ATTEMPTS = 5;

    private const MAX_EMAIL_LOGIN_ATTEMPTS = 15;

    private const MAX_BACKOFF_STRIKES = 4;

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

        $normalizedEmail = Str::lower(trim((string) $credentials['email']));
        $emailKey = $this->emailThrottleKey($normalizedEmail);
        $pairKey = $this->pairThrottleKey($normalizedEmail, (string) $request->ip());

        $this->ensureNotRateLimited($emailKey, $pairKey);

        $authenticated = Auth::attempt([
            static fn ($query) => $query->whereRaw('LOWER(email) = ?', [$normalizedEmail]),
            'password' => $credentials['password'],
            'is_active' => true,
        ], $request->boolean('remember'));

        if (! $authenticated) {
            $this->recordFailedLoginAttempt($emailKey, self::MAX_EMAIL_LOGIN_ATTEMPTS);
            $this->recordFailedLoginAttempt($pairKey, self::MAX_PAIR_LOGIN_ATTEMPTS);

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

        Cookie::queue(Cookie::forget(Auth::guard('web')->getRecallerName()));

        $request->session()->regenerate();
        $user->revokeDatabaseSessions($request->session()->getId());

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

    private function ensureNotRateLimited(string $emailKey, string $pairKey): void
    {
        $seconds = 0;

        if (RateLimiter::tooManyAttempts($pairKey, self::MAX_PAIR_LOGIN_ATTEMPTS)) {
            $seconds = max($seconds, RateLimiter::availableIn($pairKey));
        }

        if (RateLimiter::tooManyAttempts($emailKey, self::MAX_EMAIL_LOGIN_ATTEMPTS)) {
            $seconds = max($seconds, RateLimiter::availableIn($emailKey));
        }

        if ($seconds > 0) {
            throw new TooManyRequestsHttpException(
                $seconds,
                "Terlalu banyak percobaan masuk. Coba lagi dalam {$seconds} detik.",
            );
        }
    }

    private function recordFailedLoginAttempt(string $key, int $maxAttempts): void
    {
        $strikeKey = "{$key}:strikes";
        $strikes = (int) Cache::get($strikeKey, 0);
        $decay = min(self::MAX_DECAY_SECONDS, self::BASE_DECAY_SECONDS * (2 ** $strikes));

        RateLimiter::hit($key, $decay);

        if (RateLimiter::attempts($key) >= $maxAttempts) {
            Cache::put($strikeKey, min(self::MAX_BACKOFF_STRIKES, $strikes + 1), now()->addHours(1));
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
