<?php

use App\Http\Middleware\EnsureUserIsActive;
use App\Http\Middleware\HandleInertiaRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->web(append: [
            HandleInertiaRequests::class,
        ]);

        $middleware->alias([
            'active' => EnsureUserIsActive::class,
        ]);

        $middleware->redirectGuestsTo(fn () => route('admin.login'));
        $middleware->redirectUsersTo(fn () => route('admin.dashboard'));
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->respond(function (SymfonyResponse $response, Throwable $exception, Request $request) {
            if ($response->getStatusCode() === 429 && $request->header('X-Inertia')) {
                $retryAfter = max(1, (int) ($response->headers->get('Retry-After') ?? 60));
                $message = "Terlalu banyak percobaan dalam waktu singkat. Coba lagi dalam {$retryAfter} detik.";

                if ($request->is('admin/login')) {
                    return redirect()
                        ->route('admin.login', [], 303)
                        ->with('error', $message)
                        ->with('retry_after', $retryAfter);
                }

                return back(303)->with('error', $message);
            }

            return $response;
        });
    })->create();
