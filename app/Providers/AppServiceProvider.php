<?php

namespace App\Providers;

use App\Models\User;
use App\Models\Vehicle;
use App\Policies\UserPolicy;
use App\Policies\VehiclePolicy;
use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::policy(Vehicle::class, VehiclePolicy::class);
        Gate::policy(User::class, UserPolicy::class);

        $trustedProxies = config('app.trusted_proxies');
        if (is_string($trustedProxies) && trim($trustedProxies) !== '') {
            $proxies = array_values(array_filter(
                array_map('trim', explode(',', $trustedProxies)),
                static fn (string $proxy): bool => $proxy !== '' && $proxy !== '*',
            ));

            if ($proxies !== []) {
                TrustProxies::at($proxies);
            }
        }
    }
}
