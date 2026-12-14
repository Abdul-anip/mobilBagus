<?php

namespace App\Http\Controllers\Customer;

use App\Data\PublicVehicleData;
use App\Enums\VehicleStatus;
use App\Http\Controllers\Controller;
use App\Models\ShowroomSetting;
use App\Models\Vehicle;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CatalogController extends Controller
{
    private const BOT_UA_PATTERN = '/(WhatsApp|facebookexternalhit|Googlebot|bingbot|YandexBot|Slackbot|TelegramBot|Twitterbot|bot|crawler|spider)/i';

    public function index(): Response
    {
        $vehicles = Vehicle::query()
            ->with('photos')
            ->where('status', '!=', VehicleStatus::Sold)
            ->orderByDesc('featured')
            ->latest('created_at')
            ->get()
            ->map(fn (Vehicle $vehicle): array => PublicVehicleData::fromModel($vehicle))
            ->values()
            ->all();

        $soldCount = Vehicle::query()
            ->where('status', VehicleStatus::Sold)
            ->whereHas('activeTransaction')
            ->count();

        return Inertia::render('customer/HomeCatalogPage', [
            'vehicles' => $vehicles,
            'soldCount' => $soldCount,
        ]);
    }

    public function show(Request $request, string $slug): Response
    {
        $vehicle = Vehicle::query()
            ->with(['photos', 'activeTransaction'])
            ->where('slug', $slug)
            ->firstOrFail();

        $this->recordUniqueVisit($request, $vehicle);

        $vehicleData = PublicVehicleData::fromModel($vehicle);

        $similarUnits = Vehicle::query()
            ->with('photos')
            ->where('status', '!=', VehicleStatus::Sold)
            ->where('body_type', $vehicle->body_type)
            ->whereKeyNot($vehicle->id)
            ->orderByDesc('featured')
            ->latest('created_at')
            ->limit(4)
            ->get()
            ->map(fn (Vehicle $similar): array => PublicVehicleData::fromModel($similar))
            ->values()
            ->all();

        $og = $this->buildOpenGraph($request, $vehicle, $vehicleData);

        return Inertia::render('customer/VehicleDetailPage', [
            'vehicle' => $vehicleData,
            'similarUnits' => $similarUnits,
        ])->withViewData(['og' => $og]);
    }

    public function sold(): Response
    {
        $soldVehicles = Vehicle::query()
            ->with(['photos', 'activeTransaction'])
            ->where('status', VehicleStatus::Sold)
            ->whereHas('activeTransaction')
            ->orderByDesc('sold_at')
            ->limit(30)
            ->get()
            ->map(fn (Vehicle $vehicle): array => PublicVehicleData::fromModel($vehicle))
            ->values()
            ->all();

        return Inertia::render('customer/SoldGalleryPage', [
            'soldVehicles' => $soldVehicles,
        ]);
    }

    private function recordUniqueVisit(Request $request, Vehicle $vehicle): void
    {
        $ua = (string) $request->userAgent();

        if ($ua === '' || preg_match(self::BOT_UA_PATTERN, $ua) === 1) {
            return;
        }

        $viewed = $request->session()->get('viewed_vehicles', []);
        $viewed = is_array($viewed) ? $viewed : [];

        if (in_array($vehicle->id, $viewed, true)) {
            return;
        }

        // Direct query increment keeps Vehicle::updated_at untouched during customer browsing.
        Vehicle::query()->whereKey($vehicle->id)->toBase()->increment('click_count');
        $viewed[] = $vehicle->id;
        $request->session()->put('viewed_vehicles', $viewed);
    }

    /**
     * @param  array<string, mixed>  $vehicleData
     * @return array{title: string, description: string, image: string, url: string}
     */
    private function buildOpenGraph(Request $request, Vehicle $vehicle, array $vehicleData): array
    {
        $settings = ShowroomSetting::current();
        $vehicleName = trim(preg_replace('/\s+/', ' ', "{$vehicle->brand} {$vehicle->model} {$vehicle->variant}") ?? '');
        $title = "{$vehicleName} ({$vehicle->year}) — {$settings->brand_name} Padang";

        if ($vehicle->status === VehicleStatus::Sold) {
            $description = "Unit telah terjual di {$settings->brand_name} Padang. Lihat koleksi mobil bekas berkualitas & terinspeksi lainnya.";
        } else {
            $price = 'Rp'.number_format((int) $vehicle->price_cash, 0, ',', '.');
            $km = number_format((int) $vehicle->mileage_km, 0, ',', '.').' km';
            $transmission = $vehicle->transmission?->value ?? (string) $vehicle->transmission;
            $scorePart = $vehicle->inspection_score > 0 ? " · Skor Inspeksi {$vehicle->inspection_score}/100" : '';
            $description = "Harga Cash {$price} · {$transmission} · {$km}{$scorePart} — {$settings->brand_name} Padang.";
        }

        $firstPhoto = $vehicleData['photos'][0] ?? null;

        return [
            'title' => $title,
            'description' => $description,
            'image' => $firstPhoto !== null ? url((string) $firstPhoto) : '',
            'url' => $request->fullUrl(),
        ];
    }
}
