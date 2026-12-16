<?php

use App\Http\Controllers\Admin\AnalyticsController;
use App\Http\Controllers\Admin\AuthController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\InventoryController;
use App\Http\Controllers\Admin\LeadController;
use App\Http\Controllers\Admin\PushSubscriptionController;
use App\Http\Controllers\Admin\SettingController;
use App\Http\Controllers\Admin\StaffController;
use App\Http\Controllers\Admin\TransactionController;
use App\Http\Controllers\Customer\CatalogController;
use App\Http\Controllers\Customer\LeadSubmissionController;
use Illuminate\Support\Facades\Route;

Route::get('/', [CatalogController::class, 'index'])->name('home');
Route::get('/mobil/{slug}', [CatalogController::class, 'show'])->name('vehicles.show');
Route::get('/terjual', [CatalogController::class, 'sold'])->name('vehicles.sold');
Route::get('/sitemap.xml', [CatalogController::class, 'sitemap'])->name('sitemap');
Route::get('/robots.txt', [CatalogController::class, 'robots'])->name('robots');

Route::post('/inquiries', [LeadSubmissionController::class, 'storeInquiry'])
    ->middleware('throttle:5,1')
    ->name('customer.inquiries.store');
Route::post('/test-drives', [LeadSubmissionController::class, 'storeTestDrive'])
    ->middleware('throttle:5,1')
    ->name('customer.test-drives.store');

Route::prefix('admin')->group(function (): void {
    Route::middleware('guest')->group(function (): void {
        Route::get('/login', [AuthController::class, 'showLogin'])->name('admin.login');
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:20,1');
    });

    Route::middleware(['auth', 'active', 'auth.session'])->group(function (): void {
        Route::get('/', [DashboardController::class, 'index'])->name('admin.dashboard');
        Route::get('/transactions/export', [DashboardController::class, 'exportCsv'])->name('admin.transactions.export');
        Route::get('/transactions/export-pdf', [DashboardController::class, 'exportPdf'])->name('admin.transactions.export-pdf');
        Route::patch('/transactions/{transaction}', [TransactionController::class, 'update'])->name('admin.transactions.update');

        Route::post('/logout', [AuthController::class, 'logout'])->name('admin.logout');
        Route::put('/password', [AuthController::class, 'updatePassword'])
            ->middleware('throttle:5,1')
            ->name('admin.password.update');

        Route::get('/inventory', [InventoryController::class, 'index'])->name('admin.inventory.index');
        Route::post('/inventory', [InventoryController::class, 'store'])->name('admin.inventory.store');
        Route::get('/inventory/{vehicle}', [InventoryController::class, 'show'])->name('admin.inventory.show');
        Route::put('/inventory/{vehicle}', [InventoryController::class, 'update'])->name('admin.inventory.update');
        Route::patch('/inventory/{vehicle}/status', [InventoryController::class, 'updateStatus'])->name('admin.inventory.status');
        Route::post('/inventory/{vehicle}/sold', [InventoryController::class, 'markSold'])->name('admin.inventory.sold');
        Route::post('/inventory/{vehicle}/revert-sold', [InventoryController::class, 'revertSold'])->name('admin.inventory.revert-sold');
        Route::delete('/inventory/{vehicle}', [InventoryController::class, 'destroy'])->name('admin.inventory.destroy');

        Route::get('/leads', [LeadController::class, 'index'])->name('admin.leads.index');
        Route::post('/leads', [LeadController::class, 'store'])->name('admin.leads.store');
        Route::patch('/leads/{lead}', [LeadController::class, 'update'])->name('admin.leads.update');
        Route::delete('/leads/{lead}', [LeadController::class, 'destroy'])->name('admin.leads.destroy');

        Route::get('/analitik', [AnalyticsController::class, 'index'])->name('admin.analytics.index');

        Route::get('/settings', [SettingController::class, 'index'])->name('admin.settings.index');
        Route::put('/settings', [SettingController::class, 'update'])->name('admin.settings.update');

        Route::post('/staff', [StaffController::class, 'store'])->name('admin.staff.store');
        Route::patch('/staff/{staff}', [StaffController::class, 'update'])->name('admin.staff.update');
        Route::put('/staff/{staff}/password', [StaffController::class, 'resetPassword'])
            ->middleware('throttle:10,1')
            ->name('admin.staff.password');

        Route::post('/push-subscriptions', [PushSubscriptionController::class, 'store'])->name('admin.push-subscriptions.store');
        Route::delete('/push-subscriptions', [PushSubscriptionController::class, 'destroy'])->name('admin.push-subscriptions.destroy');
        Route::post('/push-subscriptions/test', [PushSubscriptionController::class, 'sendTest'])
            ->middleware('throttle:5,1')
            ->name('admin.push-subscriptions.test');
    });
});
