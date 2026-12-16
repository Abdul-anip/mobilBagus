<?php

namespace App\Http\Controllers\Customer;

use App\Data\PublicVehicleData;
use App\Enums\VehicleStatus;
use App\Http\Controllers\Controller;
use App\Models\ShowroomSetting;
use App\Models\Vehicle;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\DB;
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
        ])->withViewData([
            'seo' => $this->buildHomeSeo($vehicles),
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

        $seo = $this->buildVehicleSeo($vehicle, $vehicleData);

        return Inertia::render('customer/VehicleDetailPage', [
            'vehicle' => $vehicleData,
            'similarUnits' => $similarUnits,
        ])->withViewData([
            'seo' => $seo,
            'og' => $seo,
        ]);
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
        ])->withViewData([
            'seo' => $this->buildSoldSeo($soldVehicles),
        ]);
    }

    public function sitemap(): HttpResponse
    {
        $activeVehicles = Vehicle::query()
            ->where('status', '!=', VehicleStatus::Sold)
            ->select(['slug', 'updated_at'])
            ->orderByDesc('updated_at')
            ->get();

        $latestActiveAt = $activeVehicles->first()?->updated_at?->toAtomString() ?? now()->toAtomString();
        $latestSoldAt = Vehicle::query()
            ->where('status', VehicleStatus::Sold)
            ->whereHas('activeTransaction')
            ->max('updated_at');

        $urls = [
            [
                'loc' => route('home'),
                'lastmod' => $latestActiveAt,
                'changefreq' => 'daily',
                'priority' => '1.0',
            ],
            [
                'loc' => route('vehicles.sold'),
                'lastmod' => $latestSoldAt ? now()->parse((string) $latestSoldAt)->toAtomString() : now()->toAtomString(),
                'changefreq' => 'weekly',
                'priority' => '0.7',
            ],
        ];

        foreach ($activeVehicles as $vehicle) {
            $urls[] = [
                'loc' => route('vehicles.show', ['slug' => $vehicle->slug]),
                'lastmod' => $vehicle->updated_at?->toAtomString() ?? now()->toAtomString(),
                'changefreq' => 'daily',
                'priority' => '0.8',
            ];
        }

        $xmlLines = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ];

        foreach ($urls as $item) {
            $loc = htmlspecialchars($item['loc'], ENT_XML1 | ENT_COMPAT, 'UTF-8');
            $lastmod = htmlspecialchars($item['lastmod'], ENT_XML1 | ENT_COMPAT, 'UTF-8');
            $xmlLines[] = '  <url>';
            $xmlLines[] = "    <loc>{$loc}</loc>";
            $xmlLines[] = "    <lastmod>{$lastmod}</lastmod>";
            $xmlLines[] = "    <changefreq>{$item['changefreq']}</changefreq>";
            $xmlLines[] = "    <priority>{$item['priority']}</priority>";
            $xmlLines[] = '  </url>';
        }

        $xmlLines[] = '</urlset>';

        return response(implode("\n", $xmlLines)."\n", 200, [
            'Content-Type' => 'application/xml; charset=UTF-8',
        ]);
    }

    public function robots(): HttpResponse
    {
        $content = implode("\n", [
            'User-agent: *',
            'Disallow: /admin',
            '',
            'Sitemap: '.route('sitemap'),
            '',
        ]);

        return response($content, 200, [
            'Content-Type' => 'text/plain; charset=UTF-8',
        ]);
    }

    private function recordUniqueVisit(Request $request, Vehicle $vehicle): void
    {
        if ($request->user() !== null) {
            return;
        }

        $ua = (string) $request->userAgent();

        if ($ua === '' || preg_match(self::BOT_UA_PATTERN, $ua) === 1) {
            return;
        }

        $tz = (string) config('app.timezone', 'Asia/Jakarta');
        $visitedDate = now($tz)->toDateString();
        $ipHash = hash_hmac('sha256', (string) ($request->ip() ?? 'unknown'), (string) config('app.key'));

        $inserted = DB::table('vehicle_visits')->insertOrIgnore([
            'vehicle_id' => $vehicle->id,
            'ip_hash' => $ipHash,
            'visited_date' => $visitedDate,
            'created_at' => now(),
        ]);

        if ($inserted === 0) {
            return;
        }

        // Direct query increment keeps Vehicle::updated_at untouched during customer browsing.
        Vehicle::query()->whereKey($vehicle->id)->toBase()->increment('click_count');
    }

    /**
     * @param  list<array<string, mixed>>  $vehicles
     * @return array<string, mixed>
     */
    private function buildHomeSeo(array $vehicles): array
    {
        $settings = ShowroomSetting::current();
        $count = count($vehicles);
        $coverPhoto = null;

        foreach ($vehicles as $item) {
            if (! empty($item['photos'][0])) {
                $coverPhoto = url((string) $item['photos'][0]);
                break;
            }
        }

        $image = $coverPhoto ?? url('/mobilbagus-logo.png');
        $countLabel = $count > 0 ? "{$count} unit pilihan siap cek" : 'koleksi mobil bekas pilihan';
        $description = "Showroom mobil bekas terinspeksi di Padang. Tersedia {$countLabel} dengan skor QC transparan, simulasi kredit, dan jadwal test drive di {$settings->address}.";

        $sameAs = array_values(array_filter([
            $this->socialUrl('https://instagram.com/', $settings->instagram_handle),
            $this->socialUrl('https://tiktok.com/@', $settings->tiktok_handle),
        ]));

        $jsonLd = [
            '@context' => 'https://schema.org',
            '@type' => 'AutoDealer',
            'name' => "{$settings->brand_name} Padang",
            'url' => route('home'),
            'image' => $image,
            'telephone' => '+'.ltrim($settings->whatsapp_number, '+'),
            'address' => [
                '@type' => 'PostalAddress',
                'streetAddress' => $settings->address,
                'addressLocality' => 'Padang',
                'addressRegion' => 'Sumatera Barat',
                'addressCountry' => 'ID',
            ],
            'openingHours' => $settings->operating_hours,
        ];

        if ($sameAs !== []) {
            $jsonLd['sameAs'] = $sameAs;
        }

        return [
            'type' => 'website',
            'site_name' => "{$settings->brand_name} Padang",
            'title' => "{$settings->brand_name} Padang — Showroom Mobil Bekas Berkualitas & Terinspeksi",
            'description' => $description,
            'image' => $image,
            'url' => route('home'),
            'jsonLd' => $jsonLd,
        ];
    }

    /**
     * @param  array<string, mixed>  $vehicleData
     * @return array<string, mixed>
     */
    private function buildVehicleSeo(Vehicle $vehicle, array $vehicleData): array
    {
        $settings = ShowroomSetting::current();
        $vehicleName = trim(preg_replace('/\s+/', ' ', "{$vehicle->brand} {$vehicle->model} {$vehicle->variant}") ?? '');
        $title = "{$vehicleName} ({$vehicle->year}) — {$settings->brand_name} Padang";
        $canonicalUrl = route('vehicles.show', ['slug' => $vehicle->slug]);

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
        $image = $firstPhoto !== null ? url((string) $firstPhoto) : '';

        $availability = match ($vehicle->status) {
            VehicleStatus::Ready => 'https://schema.org/InStock',
            VehicleStatus::ComingSoon => 'https://schema.org/PreOrder',
            VehicleStatus::Booked => 'https://schema.org/LimitedAvailability',
            VehicleStatus::Sold => 'https://schema.org/OutOfStock',
        };

        $offer = [
            '@type' => 'Offer',
            'url' => $canonicalUrl,
            'availability' => $availability,
            'itemCondition' => 'https://schema.org/UsedCondition',
            'seller' => [
                '@type' => 'AutoDealer',
                'name' => "{$settings->brand_name} Padang",
            ],
        ];

        if ($vehicle->status !== VehicleStatus::Sold && $vehicle->price_cash > 0) {
            $offer['priceCurrency'] = 'IDR';
            $offer['price'] = (int) $vehicle->price_cash;
        }

        $jsonLd = [
            '@context' => 'https://schema.org',
            '@type' => ['Vehicle', 'Product'],
            'name' => "{$vehicleName} ({$vehicle->year})",
            'description' => $description,
            'url' => $canonicalUrl,
            'brand' => [
                '@type' => 'Brand',
                'name' => $vehicle->brand,
            ],
            'model' => $vehicle->model,
            'vehicleModelDate' => (string) $vehicle->year,
            'vehicleTransmission' => $vehicle->transmission?->value ?? (string) $vehicle->transmission,
            'fuelType' => $vehicle->fuel_type?->value ?? (string) $vehicle->fuel_type,
            'offers' => $offer,
        ];

        if ($image !== '') {
            $jsonLd['image'] = $image;
        }

        if ($vehicle->mileage_km > 0) {
            $jsonLd['mileageFromOdometer'] = [
                '@type' => 'QuantitativeValue',
                'value' => (int) $vehicle->mileage_km,
                'unitCode' => 'KMT',
            ];
        }

        return [
            'type' => 'product',
            'site_name' => "{$settings->brand_name} Padang",
            'title' => $title,
            'description' => $description,
            'image' => $image,
            'url' => $canonicalUrl,
            'jsonLd' => $jsonLd,
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $soldVehicles
     * @return array<string, mixed>
     */
    private function buildSoldSeo(array $soldVehicles): array
    {
        $settings = ShowroomSetting::current();
        $coverPhoto = null;

        foreach ($soldVehicles as $item) {
            if (! empty($item['photos'][0])) {
                $coverPhoto = url((string) $item['photos'][0]);
                break;
            }
        }

        $image = $coverPhoto ?? url('/mobilbagus-logo.png');
        $count = count($soldVehicles);
        $countText = $count > 0 ? "{$count} riwayat unit terjual terbaru" : 'riwayat serah terima unit terjual';

        return [
            'type' => 'website',
            'site_name' => "{$settings->brand_name} Padang",
            'title' => "Galeri Unit Terjual — {$settings->brand_name} Padang",
            'description' => "Lihat {$countText} dan testimoni pelanggan {$settings->brand_name} Padang. Cari unit serupa atau konsultasikan kebutuhan mobil bekas Anda.",
            'image' => $image,
            'url' => route('vehicles.sold'),
        ];
    }

    private function socialUrl(string $baseUrl, ?string $handle): ?string
    {
        $clean = ltrim(trim((string) $handle), '@');
        if ($clean === '') {
            return null;
        }

        return $baseUrl.$clean;
    }
}
