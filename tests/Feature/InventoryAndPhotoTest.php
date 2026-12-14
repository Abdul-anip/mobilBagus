<?php

namespace Tests\Feature;

use App\Enums\BodyType;
use App\Enums\CreditInsuranceType;
use App\Enums\FuelType;
use App\Enums\LeadStage;
use App\Enums\PaymentMethod;
use App\Enums\TaxStatus;
use App\Enums\TransmissionType;
use App\Enums\UserRole;
use App\Enums\VehicleStatus;
use App\Http\Controllers\Admin\InventoryController;
use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehiclePhoto;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class InventoryAndPhotoTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();

        ShowroomSetting::create(ShowroomSetting::defaults());

        $this->owner = User::factory()->create([
            'name' => 'Bang Putra',
            'email' => 'owner@mobilbaguspadang.com',
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);
    }

    public function test_owner_can_create_vehicle_with_up_to_6_photos_and_optional_catalog_specs_and_credit_fields(): void
    {
        Storage::fake('public');

        // Seed one active lead and one cancelled lead to verify navCounts.
        Lead::factory()->create(['stage' => LeadStage::New]);
        Lead::factory()->create(['stage' => LeadStage::Cancelled]);

        $photos = [
            UploadedFile::fake()->image('front.jpg', 800, 600),
            UploadedFile::fake()->image('rear.png', 800, 600),
            UploadedFile::fake()->image('interior.webp', 800, 600),
            UploadedFile::fake()->image('engine.jpg', 800, 600),
            UploadedFile::fake()->image('dashboard.jpg', 800, 600),
            UploadedFile::fake()->image('trunk.jpg', 800, 600),
        ];

        $checklist = [
            ['key' => 'eksterior', 'label' => 'Eksterior & Rangka', 'score' => 92, 'status' => 'Lulus', 'notes' => 'Mulus'],
            ['key' => 'interior', 'label' => 'Interior & AC', 'score' => 96, 'status' => 'Lulus', 'notes' => 'Dingin'],
            ['key' => 'mesin', 'label' => 'Mesin & Transmisi', 'score' => 94, 'status' => 'Lulus', 'notes' => 'Halus'],
            ['key' => 'kakiKaki', 'label' => 'Kaki-kaki & Pengereman', 'score' => 90, 'status' => 'Lulus', 'notes' => 'Senyap'],
            ['key' => 'dokumen', 'label' => 'Dokumen BPKB & STNK', 'score' => 98, 'status' => 'Lulus', 'notes' => 'Lengkap'],
        ];

        $response = $this->actingAs($this->owner)->post('/admin/inventory', [
            'brand' => 'Honda',
            'model' => 'HR-V',
            'variant' => '1.5 SE CVT',
            'year' => 2023,
            'transmission' => TransmissionType::Matic->value,
            'tax_status' => TaxStatus::Hidup->value,
            'status' => VehicleStatus::Ready->value,
            'price_cash' => 345_000_000,
            'purchase_cost' => 312_000_000,
            'reconditioning_cost' => 3_500_000,
            'credit_min_dp' => 55_000_000,
            'credit_installment' => 6_850_000,
            'credit_tenor' => 48,
            'credit_insurance' => CreditInsuranceType::AllRisk->value,
            'body_type' => BodyType::Suv->value,
            'fuel_type' => FuelType::Bensin->value,
            'mileage_km' => 18_500,
            'color' => 'Putih Mutiara',
            'plate_code' => 'BA 1234 HV',
            'plate_region' => 'Padang',
            'tax_expiry' => '2027-06-15',
            'featured' => true,
            'highlights' => ['Tangan Pertama', 'Service Record Resmi', 'Bebas Banjir'],
            'description' => 'Honda HR-V SE terawat istimewa siap pakai di Padang.',
            'inspection_checklist' => $checklist,
            'new_photos' => $photos,
            'primary_photo_key' => 'new:2',
        ]);

        $response->assertRedirect('/admin/inventory')
            ->assertSessionHas('success');

        $vehicle = Vehicle::with('photos')->firstOrFail();

        $this->assertMatchesRegularExpression('/^MB-\d{4}-\d{3,}$/', $vehicle->code);
        $this->assertStringStartsWith('honda-hr-v-2023-', $vehicle->slug);
        $this->assertSame('Honda', $vehicle->brand);
        $this->assertSame('HR-V', $vehicle->model);
        $this->assertSame('1.5 SE CVT', $vehicle->variant);
        $this->assertSame(2023, $vehicle->year);
        $this->assertSame(345_000_000, $vehicle->price_cash);
        $this->assertSame(312_000_000, $vehicle->purchase_cost);
        $this->assertSame(3_500_000, $vehicle->reconditioning_cost);
        $this->assertSame(55_000_000, $vehicle->credit_min_dp);
        $this->assertSame(6_850_000, $vehicle->credit_installment);
        $this->assertSame(48, $vehicle->credit_tenor);
        $this->assertSame(CreditInsuranceType::AllRisk, $vehicle->credit_insurance);
        $this->assertSame(BodyType::Suv, $vehicle->body_type);
        $this->assertSame(FuelType::Bensin, $vehicle->fuel_type);
        $this->assertSame(18_500, $vehicle->mileage_km);
        $this->assertSame('Putih Mutiara', $vehicle->color);
        $this->assertSame('BA 1234 HV', $vehicle->plate_code);
        $this->assertSame('Padang', $vehicle->plate_region);
        $this->assertSame('2027-06-15', $vehicle->tax_expiry?->format('Y-m-d'));
        $this->assertTrue($vehicle->featured);
        $this->assertSame(['Tangan Pertama', 'Service Record Resmi', 'Bebas Banjir'], $vehicle->highlights);
        $this->assertSame('Honda HR-V SE terawat istimewa siap pakai di Padang.', $vehicle->description);
        // Average of [92, 96, 94, 90, 98] = 94
        $this->assertSame(94, $vehicle->inspection_score);

        $this->assertCount(6, $vehicle->photos);
        foreach ($vehicle->photos as $index => $photo) {
            $this->assertSame($index, $photo->sort_order);
            Storage::disk('public')->assertExists($photo->path);
        }

        // Verify AdminVehicleData on /admin/inventory/{id} and navCounts for owner.
        $this->actingAs($this->owner)
            ->get("/admin/inventory/{$vehicle->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminVehicleDetailPage')
                ->where('vehicle.id', (string) $vehicle->id)
                ->where('vehicle.code', $vehicle->code)
                ->where('vehicle.purchaseCost', 312_000_000)
                ->where('vehicle.reconditioningCost', 3_500_000)
                ->where('vehicle.inspectionScore', 94)
                ->where('vehicle.creditMinDp', 55_000_000)
                ->has('vehicle.photos', 6)
                ->has('vehicle.photoItems', 6)
                ->where('navCounts.readyVehiclesCount', 1)
                ->where('navCounts.activeLeadsCount', 1)
            );

        // Verify financial gating hides purchaseCost, reconditioningCost, and activeTransaction for sales role.
        $salesUser = User::factory()->create([
            'role' => UserRole::Sales,
            'is_active' => true,
        ]);

        $this->actingAs($salesUser)
            ->get("/admin/inventory/{$vehicle->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('vehicle.purchaseCost', null)
                ->where('vehicle.reconditioningCost', null)
                ->where('vehicle.activeTransaction', null)
            );
    }

    public function test_upload_rejects_more_than_20_photos_or_non_image_file(): void
    {
        Storage::fake('public');

        $basePayload = [
            'brand' => 'Toyota',
            'model' => 'Avanza',
            'variant' => '1.5 G CVT',
            'year' => 2022,
            'transmission' => TransmissionType::Matic->value,
            'tax_status' => TaxStatus::Hidup->value,
            'status' => VehicleStatus::Ready->value,
            'plate_code' => 'BA 2022 AV',
            'price_cash' => 225_000_000,
        ];

        // 21 images on create must fail validation (safety cap = 20).
        $twentyOnePhotos = array_map(
            static fn (int $i) => UploadedFile::fake()->image("car-{$i}.jpg", 320, 240),
            range(1, 21),
        );

        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                ...$basePayload,
                'new_photos' => $twentyOnePhotos,
            ])
            ->assertSessionHasErrors('new_photos');

        $this->assertDatabaseCount('vehicles', 0);

        // Non-image files (.txt and .pdf) must be rejected.
        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                ...$basePayload,
                'new_photos' => [UploadedFile::fake()->create('malware.txt', 10, 'text/plain')],
            ])
            ->assertSessionHasErrors('new_photos.0');

        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                ...$basePayload,
                'new_photos' => [UploadedFile::fake()->create('doc.pdf', 100, 'application/pdf')],
            ])
            ->assertSessionHasErrors('new_photos.0');

        // kept_photo_ids (18) + new_photos (3) = 21 > 20 on update must be rejected.
        $vehicle = Vehicle::factory()->create();
        $keptIds = [];
        for ($i = 0; $i < 18; $i++) {
            $path = UploadedFile::fake()->image("keep-{$i}.jpg", 120, 90)->store("vehicles/{$vehicle->id}", 'public');
            $keptIds[] = VehiclePhoto::create([
                'vehicle_id' => $vehicle->id,
                'path' => $path,
                'sort_order' => $i,
            ])->id;
        }

        $threeNew = [
            UploadedFile::fake()->image('extra-1.jpg', 120, 90),
            UploadedFile::fake()->image('extra-2.jpg', 120, 90),
            UploadedFile::fake()->image('extra-3.jpg', 120, 90),
        ];

        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicle->id}")
            ->post("/admin/inventory/{$vehicle->id}", [
                '_method' => 'PUT',
                ...$basePayload,
                'kept_photo_ids' => $keptIds,
                'new_photos' => $threeNew,
            ])
            ->assertSessionHasErrors('new_photos');

        $this->assertCount(18, $vehicle->fresh()->photos);
    }

    public function test_update_vehicle_via_post_method_spoofing_adds_reorders_cover_and_deletes_removed_files_from_storage(): void
    {
        Storage::fake('public');

        $vehicle = Vehicle::factory()->create([
            'brand' => 'Mitsubishi',
            'model' => 'Xpander',
            'variant' => 'Ultimate',
            'year' => 2022,
            'price_cash' => 255_000_000,
            'status' => VehicleStatus::Ready,
            'description' => 'Deskripsi lama yang akan dikosongkan.',
        ]);

        $keptPath = UploadedFile::fake()->image('old-1.jpg', 800, 600)->store("vehicles/{$vehicle->id}", 'public');
        $removedPath = UploadedFile::fake()->image('old-2.jpg', 800, 600)->store("vehicles/{$vehicle->id}", 'public');

        $keptPhoto = VehiclePhoto::create([
            'vehicle_id' => $vehicle->id,
            'path' => $keptPath,
            'sort_order' => 0,
        ]);
        $removedPhoto = VehiclePhoto::create([
            'vehicle_id' => $vehicle->id,
            'path' => $removedPath,
            'sort_order' => 1,
        ]);

        Storage::disk('public')->assertExists($keptPath);
        Storage::disk('public')->assertExists($removedPath);

        $newFile = UploadedFile::fake()->image('brand-new-cover.jpg', 900, 600);

        $response = $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicle->id}")
            ->post("/admin/inventory/{$vehicle->id}", [
                '_method' => 'PUT',
                'brand' => 'Mitsubishi',
                'model' => 'Xpander Cross',
                'variant' => 'Premium CVT',
                'year' => 2022,
                'transmission' => TransmissionType::Matic->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::Booked->value,
                'plate_code' => 'BA 2022 XP',
                'price_cash' => 262_000_000,
                'purchase_cost' => 235_000_000,
                'reconditioning_cost' => 4_000_000,
                'description' => '',
                'kept_photo_ids' => [$keptPhoto->id],
                'new_photos' => [$newFile],
                'primary_photo_key' => 'new:0',
            ]);

        $response->assertRedirect("/admin/inventory/{$vehicle->id}")
            ->assertSessionHas('success');

        $vehicle->refresh()->load('photos');

        $this->assertSame('Xpander Cross', $vehicle->model);
        $this->assertSame(262_000_000, $vehicle->price_cash);
        $this->assertSame(VehicleStatus::Booked, $vehicle->status);
        $this->assertSame('', $vehicle->description);

        // Removed photo row and physical file must both be deleted.
        $this->assertDatabaseMissing('vehicle_photos', ['id' => $removedPhoto->id]);
        Storage::disk('public')->assertMissing($removedPath);

        // Exactly 2 photos remain: new photo as cover (sort_order 0), kept photo second (sort_order 1).
        $this->assertCount(2, $vehicle->photos);
        $coverPhoto = $vehicle->photos[0];
        $secondPhoto = $vehicle->photos[1];

        $this->assertSame(0, $coverPhoto->sort_order);
        $this->assertNotSame($keptPhoto->id, $coverPhoto->id);
        Storage::disk('public')->assertExists($coverPhoto->path);

        $this->assertSame(1, $secondPhoto->sort_order);
        $this->assertSame($keptPhoto->id, $secondPhoto->id);
        Storage::disk('public')->assertExists($keptPath);
    }

    public function test_status_change_rejects_sold_vehicle(): void
    {
        $soldVehicle = Vehicle::factory()->sold()->create();
        $activeVehicle = Vehicle::factory()->create(['status' => VehicleStatus::Ready]);

        $this->actingAs($this->owner)
            ->from('/admin/inventory')
            ->patch("/admin/inventory/{$soldVehicle->id}/status", [
                'status' => VehicleStatus::Ready->value,
            ])
            ->assertRedirect('/admin/inventory')
            ->assertSessionHas('error');

        $this->assertSame(VehicleStatus::Sold, $soldVehicle->fresh()->status);

        // Active vehicle can change status cleanly.
        $this->actingAs($this->owner)
            ->from('/admin/inventory')
            ->patch("/admin/inventory/{$activeVehicle->id}/status", [
                'status' => VehicleStatus::Booked->value,
            ])
            ->assertRedirect('/admin/inventory')
            ->assertSessionHas('success');

        $this->assertSame(VehicleStatus::Booked, $activeVehicle->fresh()->status);
    }

    public function test_soft_delete_succeeds_for_active_vehicle_preserving_files_and_rejects_sold_vehicle(): void
    {
        Storage::fake('public');

        $activeVehicle = Vehicle::factory()->create(['status' => VehicleStatus::Ready]);
        $photoPath = UploadedFile::fake()->image('audit-keep.jpg')->store("vehicles/{$activeVehicle->id}", 'public');
        VehiclePhoto::create([
            'vehicle_id' => $activeVehicle->id,
            'path' => $photoPath,
            'sort_order' => 0,
        ]);

        $soldVehicle = Vehicle::factory()->sold()->create();
        SaleTransaction::factory()->create([
            'vehicle_id' => $soldVehicle->id,
            'payment_method' => PaymentMethod::Cash,
        ]);

        // Active vehicle soft-deletes cleanly while preserving uploaded storage files for audit.
        $this->actingAs($this->owner)
            ->delete("/admin/inventory/{$activeVehicle->id}")
            ->assertRedirect('/admin/inventory')
            ->assertSessionHas('success');

        $this->assertSoftDeleted('vehicles', ['id' => $activeVehicle->id]);
        Storage::disk('public')->assertExists($photoPath);

        // SOLD vehicle cannot be deleted.
        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$soldVehicle->id}")
            ->delete("/admin/inventory/{$soldVehicle->id}")
            ->assertRedirect("/admin/inventory/{$soldVehicle->id}")
            ->assertSessionHas('error');

        $this->assertNotSoftDeleted('vehicles', ['id' => $soldVehicle->id]);
    }

    public function test_uploaded_photos_render_as_root_relative_storage_urls_in_admin_and_public_catalog(): void
    {
        Storage::fake('public');
        config(['app.url' => 'http://localhost']);

        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                'brand' => 'Honda',
                'model' => 'Jazz',
                'variant' => 'RS CVT',
                'year' => 2020,
                'transmission' => TransmissionType::Matic->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::Ready->value,
                'plate_code' => 'BA 2020 JZ',
                'price_cash' => 245_000_000,
                'new_photos' => [
                    UploadedFile::fake()->image('jazz-front.jpg', 800, 600),
                ],
            ])
            ->assertRedirect('/admin/inventory')
            ->assertSessionHasNoErrors();

        $vehicle = Vehicle::with('photos')->firstOrFail();
        $this->assertCount(1, $vehicle->photos);
        $expectedUrl = '/storage/'.$vehicle->photos->first()->path;

        $this->actingAs($this->owner)
            ->get("/admin/inventory/{$vehicle->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminVehicleDetailPage')
                ->where('vehicle.photos.0', $expectedUrl)
                ->where('vehicle.photoItems.0.url', $expectedUrl)
            );

        $this->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('customer/HomeCatalogPage')
                ->where('vehicles.0.photos.0', $expectedUrl)
            );

        $this->get("/mobil/{$vehicle->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('customer/VehicleDetailPage')
                ->where('vehicle.photos.0', $expectedUrl)
            );
    }

    public function test_vehicle_accepts_more_than_6_photos_and_over_5mb_photo_and_supports_edit_add_remove(): void
    {
        Storage::fake('public');

        $photos = array_map(
            static fn (int $i) => UploadedFile::fake()->image("gallery-{$i}.jpg", 400, 300),
            range(1, 7),
        );
        // 8th photo intentionally exceeds the old 5 MB (5120 KB) limit.
        $photos[] = UploadedFile::fake()->image('large-photo.jpg', 400, 300)->size(6144);

        $basePayload = [
            'brand' => 'Toyota',
            'model' => 'Innova Zenix',
            'variant' => 'V Hybrid',
            'year' => 2024,
            'transmission' => TransmissionType::Matic->value,
            'tax_status' => TaxStatus::Hidup->value,
            'status' => VehicleStatus::Ready->value,
            'plate_code' => 'BA 2024 ZN',
            'price_cash' => 485_000_000,
        ];

        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                ...$basePayload,
                'new_photos' => $photos,
            ])
            ->assertRedirect('/admin/inventory')
            ->assertSessionHasNoErrors();

        $vehicle = Vehicle::with('photos')->firstOrFail();
        $this->assertCount(8, $vehicle->photos);

        foreach ($vehicle->photos as $photo) {
            Storage::disk('public')->assertExists($photo->path);
        }

        // All 8 photos appear in admin detail and public catalog.
        $this->actingAs($this->owner)
            ->get("/admin/inventory/{$vehicle->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminVehicleDetailPage')
                ->has('vehicle.photos', 8)
                ->has('vehicle.photoItems', 8)
            );

        $this->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('customer/HomeCatalogPage')
                ->has('vehicles.0.photos', 8)
            );

        $this->get("/mobil/{$vehicle->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('customer/VehicleDetailPage')
                ->has('vehicle.photos', 8)
            );

        // Edit the same vehicle: remove 1 photo and add 1 new >5MB photo.
        $removedPhoto = $vehicle->photos->last();
        $keptIds = $vehicle->photos->take(7)->pluck('id')->all();

        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicle->id}")
            ->post("/admin/inventory/{$vehicle->id}", [
                '_method' => 'PUT',
                ...$basePayload,
                'sync_photos' => '1',
                'kept_photo_ids' => $keptIds,
                'new_photos' => [
                    UploadedFile::fake()->image('replacement-large.jpg', 400, 300)->size(7168),
                ],
            ])
            ->assertRedirect("/admin/inventory/{$vehicle->id}")
            ->assertSessionHasNoErrors();

        $updatedVehicle = $vehicle->fresh('photos');
        $this->assertCount(8, $updatedVehicle->photos);
        Storage::disk('public')->assertMissing($removedPhoto->path);

        $this->get("/mobil/{$updatedVehicle->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('customer/VehicleDetailPage')
                ->has('vehicle.photos', 8)
            );
    }

    public function test_create_does_not_fabricate_highlights_or_description_and_omits_default_showroom_photo(): void
    {
        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                'brand' => 'Suzuki',
                'model' => 'Ertiga',
                'year' => 2021,
                'transmission' => TransmissionType::Manual->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::ComingSoon->value,
                'plate_code' => 'BA 4321 ER',
                'price_cash' => 185_000_000,
            ])
            ->assertRedirect('/admin/inventory')
            ->assertSessionHasNoErrors();

        $vehicle = Vehicle::firstOrFail();

        $this->assertSame([], $vehicle->highlights);
        $this->assertSame('', $vehicle->description);
        $this->assertSame('-', $vehicle->color);
        $this->assertNull($vehicle->purchase_cost);

        // No fallback showroom photo (/cars/IMG_8462.PNG) in admin or public DTOs.
        $this->actingAs($this->owner)
            ->get("/admin/inventory/{$vehicle->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('vehicle.photos', [])
                ->where('vehicle.purchaseCost', null)
            );

        $this->get("/mobil/{$vehicle->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('vehicle.photos', [])
            );
    }

    public function test_ready_status_requires_at_least_one_photo_on_create_update_and_quick_status_change(): void
    {
        Storage::fake('public');

        // 1. Create READY without photo must fail validation.
        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                'brand' => 'Toyota',
                'model' => 'Raize',
                'year' => 2023,
                'transmission' => TransmissionType::Matic->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::Ready->value,
                'plate_code' => 'BA 7777 RZ',
                'price_cash' => 235_000_000,
            ])
            ->assertSessionHasErrors('new_photos');

        $this->assertDatabaseCount('vehicles', 0);

        // 2. Create COMING_SOON without photo succeeds.
        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                'brand' => 'Toyota',
                'model' => 'Raize',
                'year' => 2023,
                'transmission' => TransmissionType::Matic->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::ComingSoon->value,
                'plate_code' => 'BA 7777 RZ',
                'price_cash' => 235_000_000,
            ])
            ->assertRedirect('/admin/inventory')
            ->assertSessionHasNoErrors();

        $vehicle = Vehicle::firstOrFail();

        // 3. Quick status change to READY without photo is rejected.
        $this->actingAs($this->owner)
            ->from('/admin/inventory')
            ->patch("/admin/inventory/{$vehicle->id}/status", [
                'status' => VehicleStatus::Ready->value,
            ])
            ->assertSessionHasErrors('status');

        $this->assertSame(VehicleStatus::ComingSoon, $vehicle->fresh()->status);

        // 4. Update to READY without photo is rejected.
        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicle->id}")
            ->post("/admin/inventory/{$vehicle->id}", [
                '_method' => 'PUT',
                'brand' => 'Toyota',
                'model' => 'Raize',
                'year' => 2023,
                'transmission' => TransmissionType::Matic->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::Ready->value,
                'plate_code' => 'BA 7777 RZ',
                'price_cash' => 235_000_000,
                'sync_photos' => '1',
            ])
            ->assertSessionHasErrors('new_photos');

        // 5. Update to READY with 1 uploaded photo succeeds.
        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicle->id}")
            ->post("/admin/inventory/{$vehicle->id}", [
                '_method' => 'PUT',
                'brand' => 'Toyota',
                'model' => 'Raize',
                'year' => 2023,
                'transmission' => TransmissionType::Matic->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::Ready->value,
                'plate_code' => 'BA 7777 RZ',
                'price_cash' => 235_000_000,
                'sync_photos' => '1',
                'new_photos' => [UploadedFile::fake()->image('raize-front.jpg', 800, 600)],
            ])
            ->assertRedirect("/admin/inventory/{$vehicle->id}")
            ->assertSessionHasNoErrors();

        $this->assertSame(VehicleStatus::Ready, $vehicle->fresh()->status);
    }

    public function test_qc_score_divides_across_all_mandatory_categories_and_rejects_unknown_keys(): void
    {
        // Unknown checklist key must be rejected by server whitelist.
        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                'brand' => 'Honda',
                'model' => 'Brio',
                'year' => 2022,
                'transmission' => TransmissionType::Matic->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::ComingSoon->value,
                'plate_code' => 'BA 1111 BR',
                'price_cash' => 175_000_000,
                'inspection_checklist' => [
                    ['key' => 'customFakeKey', 'label' => 'Palsu', 'score' => 100, 'notes' => ''],
                ],
            ])
            ->assertSessionHasErrors('inspection_checklist.0.key');

        // Filling only 1 of 5 mandatory categories with 100 MUST produce 20/100, NOT 100/100.
        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                'brand' => 'Honda',
                'model' => 'Brio',
                'year' => 2022,
                'transmission' => TransmissionType::Matic->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::ComingSoon->value,
                'plate_code' => 'BA 1111 BR',
                'price_cash' => 175_000_000,
                'inspection_checklist' => [
                    ['key' => 'eksterior', 'label' => 'Eksterior & Rangka', 'score' => 100, 'notes' => 'Mulus'],
                ],
            ])
            ->assertRedirect('/admin/inventory')
            ->assertSessionHasNoErrors();

        $vehicle = Vehicle::firstOrFail();
        $this->assertSame(20, $vehicle->inspection_score);
        $this->assertCount(5, $vehicle->inspection_checklist);
    }

    public function test_role_policy_restricts_inventory_actions_and_non_financial_create_keeps_hpp_null(): void
    {
        $salesUser = User::factory()->create(['role' => UserRole::Sales, 'is_active' => true]);
        $qcUser = User::factory()->create(['role' => UserRole::Qc, 'is_active' => true]);
        $financeUser = User::factory()->create(['role' => UserRole::Finance, 'is_active' => true]);

        // QC cannot create a new vehicle (403).
        $this->actingAs($qcUser)
            ->post('/admin/inventory', [
                'brand' => 'Daihatsu',
                'model' => 'Terios',
                'year' => 2021,
                'transmission' => TransmissionType::Manual->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::ComingSoon->value,
                'plate_code' => 'BA 9001 TR',
                'price_cash' => 210_000_000,
            ])
            ->assertForbidden();

        // Sales CAN create a vehicle, and purchase_cost stays NULL ("belum diisi"), NOT 0.
        $this->actingAs($salesUser)
            ->post('/admin/inventory', [
                'brand' => 'Daihatsu',
                'model' => 'Terios',
                'year' => 2021,
                'transmission' => TransmissionType::Manual->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::ComingSoon->value,
                'plate_code' => 'BA 9001 TR',
                'price_cash' => 210_000_000,
                'purchase_cost' => 150_000_000, // must be ignored for sales role
            ])
            ->assertRedirect('/admin/inventory')
            ->assertSessionHasNoErrors();

        $vehicle = Vehicle::firstOrFail();
        $this->assertNull($vehicle->purchase_cost);

        // Sales, QC, and Finance are all forbidden (403) from deleting a vehicle.
        $this->actingAs($salesUser)->delete("/admin/inventory/{$vehicle->id}")->assertForbidden();
        $this->actingAs($qcUser)->delete("/admin/inventory/{$vehicle->id}")->assertForbidden();
        $this->actingAs($financeUser)->delete("/admin/inventory/{$vehicle->id}")->assertForbidden();

        // QC cannot change status or mark SOLD (403).
        $this->actingAs($qcUser)
            ->patch("/admin/inventory/{$vehicle->id}/status", ['status' => VehicleStatus::Booked->value])
            ->assertForbidden();

        $this->actingAs($qcUser)
            ->post("/admin/inventory/{$vehicle->id}/sold", [
                'buyer_name' => 'Pak Budi',
                'buyer_phone' => '081234567890',
                'deal_price' => 205_000_000,
                'payment_method' => PaymentMethod::Cash->value,
            ])
            ->assertForbidden();

        // Marking a vehicle with NULL HPP as SOLD keeps transaction purchase_cost & net_margin NULL (no inflated margin).
        $this->actingAs($salesUser)
            ->post("/admin/inventory/{$vehicle->id}/sold", [
                'buyer_name' => 'Pak Budi',
                'buyer_phone' => '081234567890',
                'deal_price' => 205_000_000,
                'payment_method' => PaymentMethod::Cash->value,
            ])
            ->assertRedirect();

        $tx = SaleTransaction::where('vehicle_id', $vehicle->id)->firstOrFail();
        $this->assertNull($tx->purchase_cost);
        $this->assertNull($tx->net_margin);

        // Sales cannot revert SOLD (403), while Owner/Finance can.
        $this->actingAs($salesUser)
            ->post("/admin/inventory/{$vehicle->id}/revert-sold", ['void_reason' => 'Batal transaksi'])
            ->assertForbidden();
    }

    public function test_complementary_validations_reject_incomplete_or_duplicate_plate_future_acquired_at_and_invalid_credit(): void
    {
        $existing = Vehicle::factory()->create([
            'brand' => 'Toyota',
            'model' => 'Avanza',
            'year' => 2022,
            'plate_code' => 'BA 5555 AA',
            'status' => VehicleStatus::Ready,
        ]);

        // Incomplete plate ("BA") rejected.
        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                'brand' => 'Toyota',
                'model' => 'Calya',
                'year' => 2022,
                'transmission' => TransmissionType::Manual->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::ComingSoon->value,
                'plate_code' => 'BA',
                'price_cash' => 145_000_000,
            ])
            ->assertSessionHasErrors('plate_code');

        // Duplicate plate (even without spaces / lowercase) rejected.
        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                'brand' => 'Toyota',
                'model' => 'Avanza',
                'year' => 2022,
                'transmission' => TransmissionType::Matic->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::ComingSoon->value,
                'plate_code' => 'ba5555aa',
                'price_cash' => 210_000_000,
            ])
            ->assertSessionHasErrors('plate_code');

        // DP > price_cash, installment > price_cash, and future acquired_at all rejected.
        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                'brand' => 'Honda',
                'model' => 'Mobilio',
                'year' => 2020,
                'transmission' => TransmissionType::Matic->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::ComingSoon->value,
                'plate_code' => 'BA 6666 BB',
                'price_cash' => 160_000_000,
                'credit_min_dp' => 170_000_000,
                'credit_installment' => 165_000_000,
                'acquired_at' => now()->addDay()->toDateString(),
            ])
            ->assertSessionHasErrors(['credit_min_dp', 'credit_installment', 'acquired_at']);

        // Updating the existing vehicle with its own plate is still allowed.
        $this->actingAs($this->owner)
            ->post("/admin/inventory/{$existing->id}", [
                '_method' => 'PUT',
                'brand' => 'Toyota',
                'model' => 'Avanza',
                'year' => 2022,
                'transmission' => TransmissionType::Matic->value,
                'tax_status' => TaxStatus::Hidup->value,
                'status' => VehicleStatus::ComingSoon->value,
                'plate_code' => 'BA 5555 AA',
                'price_cash' => 215_000_000,
            ])
            ->assertSessionHasNoErrors();
    }

    public function test_unique_retry_recovers_from_concurrent_unique_constraint_violation(): void
    {
        $attempts = 0;

        $result = InventoryController::runWithUniqueRetry(function () use (&$attempts): string {
            $attempts++;
            if ($attempts < 3) {
                $pdoException = new \PDOException('duplicate key value violates unique constraint');
                $pdoException->errorInfo = ['23505', 7, 'duplicate key'];
                throw new QueryException('pgsql', 'insert into vehicles', [], $pdoException);
            }

            return 'ok';
        });

        $this->assertSame('ok', $result);
        $this->assertSame(3, $attempts);
    }
}
