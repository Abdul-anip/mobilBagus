<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Enums\VehicleStatus;
use App\Models\SaleTransaction;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SeoAndErrorPagesTest extends TestCase
{
    use RefreshDatabase;

    private function seedSettings(): ShowroomSetting
    {
        $setting = ShowroomSetting::create(ShowroomSetting::defaults());
        ShowroomSetting::clearCache();

        return $setting;
    }

    public function test_public_pages_render_meta_description_open_graph_canonical_and_json_ld(): void
    {
        $this->seedSettings();

        $active = Vehicle::factory()->create([
            'slug' => 'toyota-innova-zenix-2023',
            'brand' => 'Toyota',
            'model' => 'Innova Zenix',
            'variant' => '2.0 G CVT',
            'year' => 2023,
            'price_cash' => 388_000_000,
            'mileage_km' => 21_400,
            'inspection_score' => 95,
            'status' => VehicleStatus::Ready,
        ]);
        $active->photos()->create(['path' => '/storage/vehicles/zenix.jpg', 'sort_order' => 0]);

        $sold = Vehicle::factory()->sold()->create([
            'slug' => 'honda-brio-terjual-2022',
            'brand' => 'Honda',
            'model' => 'Brio',
            'variant' => 'RS CVT',
            'year' => 2022,
            'price_cash' => 210_000_000,
        ]);
        $sold->photos()->create(['path' => '/storage/vehicles/brio.jpg', 'sort_order' => 0]);
        SaleTransaction::factory()->create(['vehicle_id' => $sold->id]);

        // 1. Beranda dengan query string -> canonical & og:url tetap bersih + AutoDealer JSON-LD
        $home = $this->get('/?search=toyota&utm_source=ig');
        $home->assertOk();
        $homeHtml = (string) $home->getContent();
        $homeHead = strstr($homeHtml, '</head>', true) ?: $homeHtml;
        $this->assertStringContainsString('<meta name="description"', $homeHead);
        $this->assertStringContainsString('<link rel="canonical" href="'.route('home').'" />', $homeHead);
        $this->assertStringContainsString('<meta property="og:url" content="'.route('home').'" />', $homeHead);
        $this->assertStringContainsString('<meta property="og:type" content="website" />', $homeHead);
        $this->assertStringContainsString('<meta name="twitter:card" content="summary_large_image" />', $homeHead);
        $this->assertStringContainsString('"@type":"AutoDealer"', $homeHead);
        $this->assertStringNotContainsString('utm_source', $homeHead);

        // 2. Detail unit aktif -> og:type product + JSON-LD Vehicle/Product dengan harga & InStock
        $detail = $this->get('/mobil/toyota-innova-zenix-2023?ref=wa');
        $detail->assertOk();
        $detailHtml = $detail->getContent();
        $canonicalDetail = route('vehicles.show', ['slug' => 'toyota-innova-zenix-2023']);
        $this->assertStringContainsString('<meta name="description"', (string) $detailHtml);
        $this->assertStringContainsString('<link rel="canonical" href="'.$canonicalDetail.'" />', (string) $detailHtml);
        $this->assertStringContainsString('<meta property="og:type" content="product" />', (string) $detailHtml);
        $this->assertStringContainsString('"@type":["Vehicle","Product"]', (string) $detailHtml);
        $this->assertStringContainsString('"price":388000000', (string) $detailHtml);
        $this->assertStringContainsString('https://schema.org/InStock', (string) $detailHtml);

        // 3. Detail unit SOLD -> JSON-LD OutOfStock dan tidak membocorkan harga
        $soldDetail = $this->get('/mobil/honda-brio-terjual-2022');
        $soldDetail->assertOk();
        $soldDetailHtml = $soldDetail->getContent();
        $this->assertStringContainsString('https://schema.org/OutOfStock', (string) $soldDetailHtml);
        $this->assertStringNotContainsString('"price":210000000', (string) $soldDetailHtml);

        // 4. Galeri terjual -> meta description, OG, canonical bersih
        $soldGallery = $this->get('/terjual?page=2');
        $soldGallery->assertOk();
        $soldHtml = $soldGallery->getContent();
        $this->assertStringContainsString('<meta name="description"', (string) $soldHtml);
        $this->assertStringContainsString('<link rel="canonical" href="'.route('vehicles.sold').'" />', (string) $soldHtml);
        $this->assertStringContainsString('<meta property="og:title"', (string) $soldHtml);
        $this->assertStringContainsString('<meta name="twitter:card"', (string) $soldHtml);
    }

    public function test_admin_pages_include_noindex_meta_tag(): void
    {
        $owner = User::factory()->create(['role' => UserRole::Owner, 'is_active' => true]);

        $loginHtml = (string) $this->get('/admin/login')->assertOk()->getContent();
        $this->assertStringContainsString('<meta name="robots" content="noindex, nofollow" />', $loginHtml);

        $dashHtml = (string) $this->actingAs($owner)->get('/admin')->assertOk()->getContent();
        $this->assertStringContainsString('<meta name="robots" content="noindex, nofollow" />', $dashHtml);
    }

    public function test_unknown_route_and_missing_or_deleted_vehicle_return_branded_404(): void
    {
        $this->seedSettings();

        $deleted = Vehicle::factory()->create([
            'slug' => 'unit-sudah-dihapus',
            'status' => VehicleStatus::Ready,
        ]);
        $deleted->delete();

        // Unknown route
        $unknownRes = $this->get('/halaman-tidak-ada');
        $unknownRes->assertNotFound();
        $unknownHtml = (string) $unknownRes->getContent();
        $this->assertStringContainsString('MOBILBAGUS Padang', $unknownHtml);
        $this->assertStringContainsString('Kembali ke Katalog Unit', $unknownHtml);
        $this->assertStringContainsString('https://wa.me/', $unknownHtml);

        // Missing or soft-deleted vehicle slug
        $deletedRes = $this->get('/mobil/unit-sudah-dihapus');
        $deletedRes->assertNotFound();
        $deletedHtml = (string) $deletedRes->getContent();
        $this->assertStringContainsString('Unit Tidak Ditemukan atau Sudah Terjual', $deletedHtml);
        $this->assertStringContainsString('Kembali ke Katalog Unit', $deletedHtml);
        $this->assertStringContainsString('https://wa.me/', $deletedHtml);
    }

    public function test_sitemap_and_robots_list_active_public_urls_and_exclude_sold_and_admin(): void
    {
        $this->seedSettings();

        Vehicle::factory()->create([
            'slug' => 'unit-ready-aktif',
            'status' => VehicleStatus::Ready,
        ]);
        $sold = Vehicle::factory()->sold()->create([
            'slug' => 'unit-terjual-lama',
        ]);
        SaleTransaction::factory()->create(['vehicle_id' => $sold->id]);

        $sitemapRes = $this->get('/sitemap.xml');
        $sitemapRes->assertOk();
        $this->assertStringContainsString('application/xml', (string) $sitemapRes->headers->get('Content-Type'));
        $xml = (string) $sitemapRes->getContent();
        $this->assertStringContainsString('<loc>'.route('home').'</loc>', $xml);
        $this->assertStringContainsString('<loc>'.route('vehicles.sold').'</loc>', $xml);
        $this->assertStringContainsString('/mobil/unit-ready-aktif', $xml);
        $this->assertStringNotContainsString('/mobil/unit-terjual-lama', $xml);
        $this->assertStringNotContainsString('/admin', $xml);

        $robotsRes = $this->get('/robots.txt');
        $robotsRes->assertOk();
        $this->assertStringContainsString('text/plain', (string) $robotsRes->headers->get('Content-Type'));
        $robotsTxt = (string) $robotsRes->getContent();
        $this->assertStringContainsString('Disallow: /admin', $robotsTxt);
        $this->assertStringContainsString('Sitemap: '.route('sitemap'), $robotsTxt);
    }
}
