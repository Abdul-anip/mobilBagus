<?php

namespace App\Http\Middleware;

use App\Enums\LeadStage;
use App\Enums\VehicleStatus;
use App\Models\Lead;
use App\Models\ShowroomSetting;
use App\Models\Vehicle;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user ? [
                    'id' => (string) $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => $user->role->value,
                ] : null,
            ],
            'settings' => ShowroomSetting::current()->toSharedArray(),
            'adminFeatures' => $user ? [
                'financialCostsEnabled' => (bool) ShowroomSetting::current()->enable_financial_costs,
            ] : null,
            'navCounts' => $user ? fn (): array => [
                'readyVehiclesCount' => Vehicle::where('status', VehicleStatus::Ready)->count(),
                'activeLeadsCount' => Lead::whereNotIn('stage', [LeadStage::Deal, LeadStage::Cancelled])->count(),
            ] : null,
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'retryAfter' => fn () => $request->session()->get('retry_after'),
                'dealPromptVehicle' => fn () => $request->session()->get('deal_prompt_vehicle'),
            ],
            'vapidPublicKey' => $user ? (config('webpush.vapid.public_key') ?: null) : null,
        ];
    }
}
