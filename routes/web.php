<?php

use App\Http\Controllers\Admin\AuthController;
use App\Http\Controllers\Admin\InventoryController;
use App\Http\Controllers\Customer\CatalogController;
use App\Http\Controllers\Customer\LeadSubmissionController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', [CatalogController::class, 'index'])->name('home');
Route::get('/mobil/{slug}', [CatalogController::class, 'show'])->name('vehicles.show');
Route::get('/terjual', [CatalogController::class, 'sold'])->name('vehicles.sold');

Route::post('/inquiries', [LeadSubmissionController::class, 'storeInquiry'])
    ->middleware('throttle:5,1')
    ->name('customer.inquiries.store');
Route::post('/test-drives', [LeadSubmissionController::class, 'storeTestDrive'])
    ->middleware('throttle:5,1')
    ->name('customer.test-drives.store');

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

        Route::get('/inventory', [InventoryController::class, 'index'])->name('admin.inventory.index');
        Route::post('/inventory', [InventoryController::class, 'store'])->name('admin.inventory.store');
        Route::get('/inventory/{vehicle}', [InventoryController::class, 'show'])->name('admin.inventory.show');
        Route::put('/inventory/{vehicle}', [InventoryController::class, 'update'])->name('admin.inventory.update');
        Route::patch('/inventory/{vehicle}/status', [InventoryController::class, 'updateStatus'])->name('admin.inventory.status');
        Route::delete('/inventory/{vehicle}', [InventoryController::class, 'destroy'])->name('admin.inventory.destroy');
    });
});
