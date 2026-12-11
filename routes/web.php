<?php

use App\Http\Controllers\Admin\AuthController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', fn () => Inertia::render('HealthPage'))->name('home');

Route::prefix('admin')->group(function (): void {
    Route::middleware('guest')->group(function (): void {
        Route::get('/login', [AuthController::class, 'showLogin'])->name('admin.login');
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
    });

    Route::middleware(['auth', 'active'])->group(function (): void {
        // Temporary placeholder until Task 7 builds Admin\DashboardController.
        Route::get('/', fn () => Inertia::render('HealthPage'))->name('admin.dashboard');
        Route::post('/logout', [AuthController::class, 'logout'])->name('admin.logout');
        Route::put('/password', [AuthController::class, 'updatePassword'])->name('admin.password.update');
    });
});
