<?php

namespace Database\Seeders;

use App\Enums\BodyType;
use App\Enums\CreditInsuranceType;
use App\Enums\FuelType;
use App\Enums\LeadSource;
use App\Enums\LeadStage;
use App\Enums\PaymentMethod;
use App\Enums\TaxStatus;
use App\Enums\TransmissionType;
use App\Enums\UserRole;
use App\Enums\VehicleStatus;
use App\Models\AuditLog;
use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\User;
use App\Models\Vehicle;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class SalesSimulationSeeder extends Seeder
{
    public const CODE_PREFIX = 'SIM-';

    public const NAME_PREFIX = '[SIMULASI] ';

    public const SIMULATION_META_KEY = 'simulation';

    public function run(): void
    {
        if (app()->isProduction()) {
            throw new \RuntimeException(
                'SalesSimulationSeeder dilarang dijalankan di environment production.',
            );
        }

        $tz = (string) config('app.timezone', 'Asia/Jakarta');
        $today = CarbonImmutable::now($tz)->startOfDay();

        DB::transaction(function () use ($today): void {
            $ownerId = User::query()
                ->where('role', UserRole::Owner->value)
                ->value('id');

            $vehiclesByCode = [];

            foreach ($this->vehicleDefinitions($today) as $item) {
                $photos = $item['photos'];
                $visitOffsets = $item['visit_offsets'];
                unset($item['photos'], $item['visit_offsets']);

                $vehicle = Vehicle::withTrashed()->updateOrCreate(
                    ['code' => $item['code']],
                    $item,
                );

                if ($vehicle->trashed()) {
                    $vehicle->restore();
                }

                if ($item['status'] !== VehicleStatus::Sold) {
                    SaleTransaction::query()
                        ->where('vehicle_id', $vehicle->id)
                        ->delete();
                }

                $vehicle->photos()->delete();
                foreach ($photos as $index => $path) {
                    $vehicle->photos()->create([
                        'path' => $path,
                        'sort_order' => $index,
                    ]);
                }

                $this->seedVehicleVisits($vehicle, $today, $visitOffsets);
                $vehiclesByCode[$vehicle->code] = $vehicle;
            }

            $transactionsByCode = [];

            foreach ($this->transactionDefinitions($today) as $trx) {
                $code = $trx['vehicle_code'];
                $vehicle = $vehiclesByCode[$code];
                unset($trx['vehicle_code']);

                $netMargin = $trx['deal_price'] - $trx['purchase_cost'] - $trx['reconditioning_cost'];

                $transactionsByCode[$code] = SaleTransaction::query()->updateOrCreate(
                    [
                        'vehicle_id' => $vehicle->id,
                        'voided_at' => null,
                    ],
                    [
                        ...$trx,
                        'vehicle_id' => $vehicle->id,
                        'net_margin' => $netMargin,
                    ],
                );
            }

            $voidedVehicle = $vehiclesByCode['SIM-2026-07'];
            $voidedSoldAt = $today->addDays(1)->setTime(11, 20);
            $voidedAt = $today->addDays(1)->setTime(15, 45);
            $voidedTx = SaleTransaction::query()->firstOrCreate(
                [
                    'vehicle_id' => $voidedVehicle->id,
                    'void_reason' => '[SIMULASI] Pembeli batal akad kredit leasing, unit terjual ulang ke pembeli berikutnya.',
                ],
                [
                    'vehicle_label' => 'Toyota Avanza 1.5 G CVT (2022)',
                    'brand' => 'Toyota',
                    'buyer_name' => self::NAME_PREFIX.'Bapak Dedi Kurniawan',
                    'buyer_phone' => '6281270019900',
                    'deal_price' => 232000000,
                    'purchase_cost' => 205000000,
                    'reconditioning_cost' => 3500000,
                    'net_margin' => 23500000,
                    'payment_method' => PaymentMethod::Kredit,
                    'leasing_partner' => 'Adira Finance',
                    'sold_at' => $voidedSoldAt,
                    'days_to_sell' => 6,
                    'buyer_quote' => null,
                    'voided_at' => $voidedAt,
                ],
            );

            foreach ($this->leadDefinitions($today) as $lead) {
                $vehicleCode = $lead['vehicle_code'] ?? null;
                $createdAt = $lead['created_at'];
                unset($lead['vehicle_code'], $lead['created_at']);

                $vehicle = $vehicleCode !== null ? ($vehiclesByCode[$vehicleCode] ?? null) : null;

                $record = Lead::withTrashed()->firstOrNew([
                    'customer_name' => $lead['customer_name'],
                    'phone' => $lead['phone'],
                    'source' => $lead['source'],
                ]);

                $record->fill([
                    ...$lead,
                    'vehicle_id' => $vehicle?->id,
                ]);
                $record->deleted_at = null;
                $record->created_at = $createdAt;
                $record->updated_at = $createdAt;
                $record->save();
            }

            $editedTx = $transactionsByCode['SIM-2026-08'];
            $this->seedAuditLogOnce($ownerId, 'transaction.updated', $editedTx, [
                'before' => [
                    'deal_price' => 282000000,
                    'net_margin' => 25000000,
                    'leasing_partner' => 'Mandiri Tunas Finance',
                ],
                'after' => [
                    'deal_price' => (int) $editedTx->deal_price,
                    'net_margin' => (int) $editedTx->net_margin,
                    'leasing_partner' => $editedTx->leasing_partner,
                ],
                'meta' => [
                    self::SIMULATION_META_KEY => true,
                    'note' => '[SIMULASI] Penyesuaian harga deal akhir setelah persetujuan leasing.',
                ],
            ], $today->addDays(6)->setTime(14, 10));

            $this->seedAuditLogOnce($ownerId, 'transaction.voided', $voidedTx, [
                'before' => [
                    'voided_at' => null,
                    'vehicle_status' => VehicleStatus::Sold->value,
                ],
                'after' => [
                    'voided_at' => $voidedAt->toIso8601String(),
                    'void_reason' => $voidedTx->void_reason,
                ],
                'meta' => [
                    self::SIMULATION_META_KEY => true,
                    'note' => '[SIMULASI] Pembatalan transaksi kredit sebelum serah terima.',
                ],
            ], $voidedAt);
        });
    }

    /**
     * @param  list<int>  $dayOffsets
     */
    private function seedVehicleVisits(Vehicle $vehicle, CarbonImmutable $today, array $dayOffsets): void
    {
        $rows = [];

        foreach ($dayOffsets as $idx => $offset) {
            $visitedDate = $today->addDays($offset)->toDateString();
            $rows[] = [
                'vehicle_id' => $vehicle->id,
                'ip_hash' => hash('sha256', "sim-visit:{$vehicle->code}:{$idx}"),
                'visited_date' => $visitedDate,
                'created_at' => $today->addDays($offset)->setTime(9 + ($idx % 9), ($idx * 13) % 60),
            ];
        }

        DB::table('vehicle_visits')
            ->where('vehicle_id', $vehicle->id)
            ->delete();

        if ($rows !== []) {
            DB::table('vehicle_visits')->insertOrIgnore($rows);
        }

        $actualCount = DB::table('vehicle_visits')
            ->where('vehicle_id', $vehicle->id)
            ->count();

        $vehicle->update(['click_count' => $actualCount]);
    }

    /**
     * @param  array{before: array<string, mixed>, after: array<string, mixed>, meta: array<string, mixed>}  $payload
     */
    private function seedAuditLogOnce(
        ?int $userId,
        string $action,
        SaleTransaction $transaction,
        array $payload,
        CarbonImmutable $createdAt,
    ): void {
        $exists = AuditLog::query()
            ->where('action', $action)
            ->where('auditable_type', SaleTransaction::class)
            ->where('auditable_id', $transaction->id)
            ->where('meta->'.self::SIMULATION_META_KEY, true)
            ->exists();

        if ($exists) {
            return;
        }

        $log = new AuditLog([
            'user_id' => $userId,
            'action' => $action,
            'auditable_type' => SaleTransaction::class,
            'auditable_id' => $transaction->id,
            'before' => $payload['before'],
            'after' => $payload['after'],
            'meta' => $payload['meta'],
        ]);
        $log->created_at = $createdAt;
        $log->save();
    }

    /**
     * @param  array{0:int,1:int,2:int,3:int,4:int}  $scores
     * @return list<array{key:string,label:string,score:int,status:string,notes:string}>
     */
    private function createChecklist(array $scores): array
    {
        $categories = [
            ['key' => 'eksterior', 'label' => 'Eksterior & Rangka', 'note' => 'Bodi utuh, cat rapi, bebas bekas tabrak struktural.'],
            ['key' => 'interior', 'label' => 'Interior & AC', 'note' => 'Kabin bersih, jok terawat, AC dingin merata.'],
            ['key' => 'mesin', 'label' => 'Mesin & Transmisi', 'note' => 'Mesin kering tanpa rembes, transmisi responsif.'],
            ['key' => 'kakiKaki', 'label' => 'Kaki-kaki & Pengereman', 'note' => 'Suspensi senyap, ban masih tebal, rem pakem.'],
            ['key' => 'dokumen', 'label' => 'Dokumen BPKB & STNK', 'note' => 'BPKB, STNK, faktur asli lengkap dan terverifikasi.'],
        ];

        $checklist = [];
        foreach ($categories as $idx => $category) {
            $score = $scores[$idx];
            $checklist[] = [
                'key' => $category['key'],
                'label' => $category['label'],
                'score' => $score,
                'status' => $score >= 85 ? 'Lulus' : 'Perlu Perhatian',
                'notes' => $category['note'],
            ];
        }

        return $checklist;
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function vehicleDefinitions(CarbonImmutable $today): array
    {
        $soldAt = [
            'SIM-2026-07' => $today->addDays(2)->setTime(14, 30),
            'SIM-2026-08' => $today->addDays(6)->setTime(11, 15),
            'SIM-2026-09' => $today->addDays(12)->setTime(16, 40),
            'SIM-2026-10' => $today->addDays(17)->setTime(10, 50),
            'SIM-2026-11' => $today->addDays(23)->setTime(15, 20),
            'SIM-2026-12' => $today->addDays(28)->setTime(17, 10),
        ];

        return [
            // 3 READY
            [
                'code' => 'SIM-2026-01',
                'slug' => 'sim-toyota-innova-zenix-20-g-cvt-2023',
                'brand' => 'Toyota',
                'model' => 'Innova Zenix',
                'variant' => '2.0 G CVT',
                'year' => 2023,
                'transmission' => TransmissionType::Matic,
                'fuel_type' => FuelType::Bensin,
                'body_type' => BodyType::Mpv,
                'mileage_km' => 21400,
                'color' => 'Putih Mutiara',
                'plate_code' => 'BA 1421 SIM',
                'plate_region' => 'Padang',
                'tax_status' => TaxStatus::Hidup,
                'tax_expiry' => $today->addMonths(7)->toDateString(),
                'price_cash' => 388000000,
                'purchase_cost' => 352000000,
                'reconditioning_cost' => 3500000,
                'credit_min_dp' => 78000000,
                'credit_installment' => 7650000,
                'credit_tenor' => 60,
                'credit_insurance' => CreditInsuranceType::Kombinasi->value,
                'status' => VehicleStatus::Ready,
                'acquired_at' => $today->subDays(9)->toDateString(),
                'inspection_score' => 95,
                'inspection_checklist' => $this->createChecklist([96, 95, 95, 94, 95]),
                'highlights' => ['Tangan pertama Padang', 'Servis rutin bengkel resmi', 'Pajak panjang'],
                'description' => '[SIMULASI] Toyota Innova Zenix 2.0 G CVT 2023 siap pakai, buku servis lengkap.',
                'featured' => true,
                'sold_at' => null,
                'photos' => ['/cars/IMG_8455.PNG', '/cars/IMG_8456.PNG'],
                'visit_offsets' => [0, 1, 2, 4, 7, 11, 15, 19, 22, 26],
            ],
            [
                'code' => 'SIM-2026-02',
                'slug' => 'sim-honda-hr-v-15-se-cvt-2022',
                'brand' => 'Honda',
                'model' => 'HR-V',
                'variant' => '1.5 SE CVT',
                'year' => 2022,
                'transmission' => TransmissionType::Matic,
                'fuel_type' => FuelType::Bensin,
                'body_type' => BodyType::Suv,
                'mileage_km' => 28900,
                'color' => 'Sand Khaki',
                'plate_code' => 'BA 1782 SIM',
                'plate_region' => 'Padang',
                'tax_status' => TaxStatus::Hidup,
                'tax_expiry' => $today->addMonths(5)->toDateString(),
                'price_cash' => 332000000,
                'purchase_cost' => 298000000,
                'reconditioning_cost' => 4200000,
                'credit_min_dp' => 66000000,
                'credit_installment' => 6580000,
                'credit_tenor' => 60,
                'credit_insurance' => CreditInsuranceType::Kombinasi->value,
                'status' => VehicleStatus::Ready,
                'acquired_at' => $today->subDays(6)->toDateString(),
                'inspection_score' => 93,
                'inspection_checklist' => $this->createChecklist([92, 94, 94, 91, 94]),
                'highlights' => ['Panoramic glass roof', 'Honda Sensing aktif', 'Interior terawat'],
                'description' => '[SIMULASI] Honda HR-V SE CVT 2022 kondisi istimewa siap inspeksi di showroom.',
                'featured' => true,
                'sold_at' => null,
                'photos' => ['/cars/IMG_8457.PNG', '/cars/IMG_8458.PNG'],
                'visit_offsets' => [1, 3, 5, 9, 14, 18, 21, 25],
            ],
            [
                'code' => 'SIM-2026-03',
                'slug' => 'sim-mitsubishi-xpander-ultimate-cvt-2022',
                'brand' => 'Mitsubishi',
                'model' => 'Xpander',
                'variant' => 'Ultimate CVT',
                'year' => 2022,
                'transmission' => TransmissionType::Matic,
                'fuel_type' => FuelType::Bensin,
                'body_type' => BodyType::Mpv,
                'mileage_km' => 34200,
                'color' => 'Hitam Mika',
                'plate_code' => 'BA 1903 SIM',
                'plate_region' => 'Bukittinggi',
                'tax_status' => TaxStatus::Hidup,
                'tax_expiry' => $today->addMonths(4)->toDateString(),
                'price_cash' => 264000000,
                'purchase_cost' => 236000000,
                'reconditioning_cost' => 3100000,
                'credit_min_dp' => 52000000,
                'credit_installment' => 5290000,
                'credit_tenor' => 60,
                'credit_insurance' => CreditInsuranceType::Tlo->value,
                'status' => VehicleStatus::Ready,
                'acquired_at' => $today->subDays(12)->toDateString(),
                'inspection_score' => 91,
                'inspection_checklist' => $this->createChecklist([90, 92, 92, 90, 91]),
                'highlights' => ['Kabin 7-seater lega', 'Ban baru 4 buah', 'Kunci serep lengkap'],
                'description' => '[SIMULASI] Mitsubishi Xpander Ultimate CVT 2022 terawat, suspensi empuk.',
                'featured' => false,
                'sold_at' => null,
                'photos' => ['/cars/IMG_8459.PNG', '/cars/IMG_8460.PNG'],
                'visit_offsets' => [0, 2, 6, 12, 17, 24],
            ],

            // 2 COMING_SOON
            [
                'code' => 'SIM-2026-04',
                'slug' => 'sim-toyota-fortuner-28-vrz-gr-2022',
                'brand' => 'Toyota',
                'model' => 'Fortuner',
                'variant' => '2.8 VRZ GR Sport',
                'year' => 2022,
                'transmission' => TransmissionType::Matic,
                'fuel_type' => FuelType::Diesel,
                'body_type' => BodyType::Suv,
                'mileage_km' => 31500,
                'color' => 'Hitam Metalik',
                'plate_code' => 'BA 1104 SIM',
                'plate_region' => 'Padang',
                'tax_status' => TaxStatus::Hidup,
                'tax_expiry' => $today->addMonths(8)->toDateString(),
                'price_cash' => 535000000,
                'purchase_cost' => 488000000,
                'reconditioning_cost' => 5500000,
                'credit_min_dp' => 110000000,
                'credit_installment' => 10450000,
                'credit_tenor' => 60,
                'credit_insurance' => CreditInsuranceType::AllRisk->value,
                'status' => VehicleStatus::ComingSoon,
                'acquired_at' => $today->subDays(3)->toDateString(),
                'inspection_score' => 90,
                'inspection_checklist' => $this->createChecklist([88, 92, 91, 89, 90]),
                'highlights' => ['Mesin 2.8L diesel bertenaga', 'Sedang salon & detailing'],
                'description' => '[SIMULASI] Toyota Fortuner 2.8 VRZ GR Sport dalam tahap detailing akhir.',
                'featured' => false,
                'sold_at' => null,
                'photos' => ['/cars/IMG_8461.PNG'],
                'visit_offsets' => [2, 8, 16, 23],
            ],
            [
                'code' => 'SIM-2026-05',
                'slug' => 'sim-suzuki-xl7-alpha-hybrid-at-2023',
                'brand' => 'Suzuki',
                'model' => 'XL7',
                'variant' => 'Alpha Hybrid AT',
                'year' => 2023,
                'transmission' => TransmissionType::Matic,
                'fuel_type' => FuelType::Hybrid,
                'body_type' => BodyType::Mpv,
                'mileage_km' => 16800,
                'color' => 'Savanna Ivory',
                'plate_code' => 'BA 1505 SIM',
                'plate_region' => 'Padang',
                'tax_status' => TaxStatus::SegeraJatuhTempo,
                'tax_expiry' => $today->addDays(40)->toDateString(),
                'price_cash' => 258000000,
                'purchase_cost' => 232000000,
                'reconditioning_cost' => 2800000,
                'credit_min_dp' => 50000000,
                'credit_installment' => 5150000,
                'credit_tenor' => 60,
                'credit_insurance' => CreditInsuranceType::Kombinasi->value,
                'status' => VehicleStatus::ComingSoon,
                'acquired_at' => $today->subDays(2)->toDateString(),
                'inspection_score' => 92,
                'inspection_checklist' => $this->createChecklist([92, 93, 92, 91, 92]),
                'highlights' => ['Smart Hybrid irit BBM', 'KM rendah 16 ribuan'],
                'description' => '[SIMULASI] Suzuki XL7 Alpha Hybrid 2023 sedang dalam tahap pengecekan QC akhir.',
                'featured' => false,
                'sold_at' => null,
                'photos' => ['/cars/IMG_8463.PNG'],
                'visit_offsets' => [4, 13, 20],
            ],

            // 1 BOOKED
            [
                'code' => 'SIM-2026-06',
                'slug' => 'sim-honda-brio-rs-cvt-2023',
                'brand' => 'Honda',
                'model' => 'Brio',
                'variant' => 'RS CVT',
                'year' => 2023,
                'transmission' => TransmissionType::Matic,
                'fuel_type' => FuelType::Bensin,
                'body_type' => BodyType::Hatchback,
                'mileage_km' => 14500,
                'color' => 'Kuning Phoenix',
                'plate_code' => 'BA 1606 SIM',
                'plate_region' => 'Padang',
                'tax_status' => TaxStatus::Hidup,
                'tax_expiry' => $today->addMonths(9)->toDateString(),
                'price_cash' => 212000000,
                'purchase_cost' => 189000000,
                'reconditioning_cost' => 2200000,
                'credit_min_dp' => 42000000,
                'credit_installment' => 4250000,
                'credit_tenor' => 60,
                'credit_insurance' => CreditInsuranceType::Kombinasi->value,
                'status' => VehicleStatus::Booked,
                'acquired_at' => $today->subDays(8)->toDateString(),
                'inspection_score' => 94,
                'inspection_checklist' => $this->createChecklist([94, 95, 94, 93, 94]),
                'highlights' => ['Sudah tanda jadi DP', 'KM 14 ribuan'],
                'description' => '[SIMULASI] Honda Brio RS CVT 2023 status BOOKED menunggu pelunasan.',
                'featured' => false,
                'sold_at' => null,
                'photos' => ['/cars/IMG_8464.PNG', '/cars/IMG_8465.PNG'],
                'visit_offsets' => [0, 3, 7, 10, 14, 19, 27],
            ],

            // 6 SOLD (spread across next 30 days)
            [
                'code' => 'SIM-2026-07',
                'slug' => 'sim-toyota-avanza-15-g-cvt-2022',
                'brand' => 'Toyota',
                'model' => 'Avanza',
                'variant' => '1.5 G CVT',
                'year' => 2022,
                'transmission' => TransmissionType::Matic,
                'fuel_type' => FuelType::Bensin,
                'body_type' => BodyType::Mpv,
                'mileage_km' => 33100,
                'color' => 'Silver Metalik',
                'plate_code' => 'BA 1707 SIM',
                'plate_region' => 'Padang',
                'tax_status' => TaxStatus::Hidup,
                'tax_expiry' => $today->addMonths(6)->toDateString(),
                'price_cash' => 235000000,
                'purchase_cost' => 205000000,
                'reconditioning_cost' => 3500000,
                'credit_min_dp' => 47000000,
                'credit_installment' => 4680000,
                'credit_tenor' => 60,
                'credit_insurance' => CreditInsuranceType::Tlo->value,
                'status' => VehicleStatus::Sold,
                'acquired_at' => $soldAt['SIM-2026-07']->subDays(7)->toDateString(),
                'inspection_score' => 92,
                'inspection_checklist' => $this->createChecklist([92, 91, 93, 92, 92]),
                'highlights' => ['Servis rutin Auto2000', 'Pajak hidup'],
                'description' => '[SIMULASI] Toyota Avanza 1.5 G CVT 2022 terjual tunai.',
                'featured' => false,
                'sold_at' => $soldAt['SIM-2026-07'],
                'photos' => ['/cars/IMG_8466.PNG'],
                'visit_offsets' => [0, 1, 2],
            ],
            [
                'code' => 'SIM-2026-08',
                'slug' => 'sim-toyota-innova-reborn-24-g-diesel-at-2020',
                'brand' => 'Toyota',
                'model' => 'Innova Reborn',
                'variant' => '2.4 G Diesel AT',
                'year' => 2020,
                'transmission' => TransmissionType::Matic,
                'fuel_type' => FuelType::Diesel,
                'body_type' => BodyType::Mpv,
                'mileage_km' => 58400,
                'color' => 'Abu-abu Metalik',
                'plate_code' => 'BA 1808 SIM',
                'plate_region' => 'Padang',
                'tax_status' => TaxStatus::Hidup,
                'tax_expiry' => $today->addMonths(5)->toDateString(),
                'price_cash' => 289000000,
                'purchase_cost' => 253000000,
                'reconditioning_cost' => 4000000,
                'credit_min_dp' => 58000000,
                'credit_installment' => 5780000,
                'credit_tenor' => 60,
                'credit_insurance' => CreditInsuranceType::Kombinasi->value,
                'status' => VehicleStatus::Sold,
                'acquired_at' => $soldAt['SIM-2026-08']->subDays(12)->toDateString(),
                'inspection_score' => 91,
                'inspection_checklist' => $this->createChecklist([90, 91, 93, 90, 91]),
                'highlights' => ['Diesel 2GD irit & bandel', 'Riwayat servis jelas'],
                'description' => '[SIMULASI] Toyota Innova Reborn 2.4 G Diesel AT 2020 terjual kredit.',
                'featured' => false,
                'sold_at' => $soldAt['SIM-2026-08'],
                'photos' => ['/cars/IMG_8467.PNG'],
                'visit_offsets' => [1, 3, 4, 5, 6],
            ],
            [
                'code' => 'SIM-2026-09',
                'slug' => 'sim-honda-hr-v-15-e-cvt-2021',
                'brand' => 'Honda',
                'model' => 'HR-V',
                'variant' => '1.5 E CVT',
                'year' => 2021,
                'transmission' => TransmissionType::Matic,
                'fuel_type' => FuelType::Bensin,
                'body_type' => BodyType::Suv,
                'mileage_km' => 41200,
                'color' => 'Putih Mutiara',
                'plate_code' => 'BA 1909 SIM',
                'plate_region' => 'Payakumbuh',
                'tax_status' => TaxStatus::Hidup,
                'tax_expiry' => $today->addMonths(3)->toDateString(),
                'price_cash' => 274000000,
                'purchase_cost' => 242000000,
                'reconditioning_cost' => 3600000,
                'credit_min_dp' => 55000000,
                'credit_installment' => 5490000,
                'credit_tenor' => 60,
                'credit_insurance' => CreditInsuranceType::Kombinasi->value,
                'status' => VehicleStatus::Sold,
                'acquired_at' => $soldAt['SIM-2026-09']->subDays(15)->toDateString(),
                'inspection_score' => 90,
                'inspection_checklist' => $this->createChecklist([89, 91, 90, 89, 91]),
                'highlights' => ['Tukar tambah unit lama', 'Interior bersih'],
                'description' => '[SIMULASI] Honda HR-V 1.5 E CVT 2021 terjual skema tukar tambah.',
                'featured' => false,
                'sold_at' => $soldAt['SIM-2026-09'],
                'photos' => ['/cars/IMG_8468.PNG'],
                'visit_offsets' => [3, 7, 10, 11],
            ],
            [
                'code' => 'SIM-2026-10',
                'slug' => 'sim-mitsubishi-xpander-sport-mt-2021',
                'brand' => 'Mitsubishi',
                'model' => 'Xpander',
                'variant' => 'Sport MT',
                'year' => 2021,
                'transmission' => TransmissionType::Manual,
                'fuel_type' => FuelType::Bensin,
                'body_type' => BodyType::Mpv,
                'mileage_km' => 46900,
                'color' => 'Putih Quartz',
                'plate_code' => 'BA 1010 SIM',
                'plate_region' => 'Padang',
                'tax_status' => TaxStatus::Hidup,
                'tax_expiry' => $today->addMonths(7)->toDateString(),
                'price_cash' => 228000000,
                'purchase_cost' => 199000000,
                'reconditioning_cost' => 2900000,
                'credit_min_dp' => 45000000,
                'credit_installment' => 4560000,
                'credit_tenor' => 60,
                'credit_insurance' => CreditInsuranceType::Tlo->value,
                'status' => VehicleStatus::Sold,
                'acquired_at' => $soldAt['SIM-2026-10']->subDays(18)->toDateString(),
                'inspection_score' => 89,
                'inspection_checklist' => $this->createChecklist([88, 90, 90, 88, 89]),
                'highlights' => ['Manual responsif', 'BPKB ready'],
                'description' => '[SIMULASI] Mitsubishi Xpander Sport MT 2021 terjual kredit awal bulan.',
                'featured' => false,
                'sold_at' => $soldAt['SIM-2026-10'],
                'photos' => ['/cars/IMG_8469.PNG'],
                'visit_offsets' => [12, 14, 15, 16, 17],
            ],
            [
                'code' => 'SIM-2026-11',
                'slug' => 'sim-honda-brio-satya-e-cvt-2022',
                'brand' => 'Honda',
                'model' => 'Brio',
                'variant' => 'Satya E CVT',
                'year' => 2022,
                'transmission' => TransmissionType::Matic,
                'fuel_type' => FuelType::Bensin,
                'body_type' => BodyType::Hatchback,
                'mileage_km' => 22100,
                'color' => 'Merah Rallye',
                'plate_code' => 'BA 1111 SIM',
                'plate_region' => 'Padang',
                'tax_status' => TaxStatus::Hidup,
                'tax_expiry' => $today->addMonths(6)->toDateString(),
                'price_cash' => 176000000,
                'purchase_cost' => 154000000,
                'reconditioning_cost' => 2100000,
                'credit_min_dp' => 35000000,
                'credit_installment' => 3520000,
                'credit_tenor' => 60,
                'credit_insurance' => CreditInsuranceType::Tlo->value,
                'status' => VehicleStatus::Sold,
                'acquired_at' => $soldAt['SIM-2026-11']->subDays(9)->toDateString(),
                'inspection_score' => 93,
                'inspection_checklist' => $this->createChecklist([93, 94, 93, 92, 93]),
                'highlights' => ['Irit untuk dalam kota', 'Tangan pertama'],
                'description' => '[SIMULASI] Honda Brio Satya E CVT 2022 terjual tunai.',
                'featured' => false,
                'sold_at' => $soldAt['SIM-2026-11'],
                'photos' => ['/cars/IMG_8470.PNG'],
                'visit_offsets' => [16, 18, 20, 22],
            ],
            [
                'code' => 'SIM-2026-12',
                'slug' => 'sim-toyota-avanza-15-g-mt-2021',
                'brand' => 'Toyota',
                'model' => 'Avanza',
                'variant' => '1.5 G MT',
                'year' => 2021,
                'transmission' => TransmissionType::Manual,
                'fuel_type' => FuelType::Bensin,
                'body_type' => BodyType::Mpv,
                'mileage_km' => 49500,
                'color' => 'Hitam Metalik',
                'plate_code' => 'BA 1212 SIM',
                'plate_region' => 'Solok',
                'tax_status' => TaxStatus::Hidup,
                'tax_expiry' => $today->addMonths(4)->toDateString(),
                'price_cash' => 204000000,
                'purchase_cost' => 178000000,
                'reconditioning_cost' => 3000000,
                'credit_min_dp' => 40000000,
                'credit_installment' => 4090000,
                'credit_tenor' => 60,
                'credit_insurance' => CreditInsuranceType::Kombinasi->value,
                'status' => VehicleStatus::Sold,
                'acquired_at' => $soldAt['SIM-2026-12']->subDays(22)->toDateString(),
                'inspection_score' => 90,
                'inspection_checklist' => $this->createChecklist([89, 90, 91, 90, 90]),
                'highlights' => ['Siap perjalanan luar kota', 'Dokumen lengkap'],
                'description' => '[SIMULASI] Toyota Avanza 1.5 G MT 2021 terjual tukar tambah.',
                'featured' => false,
                'sold_at' => $soldAt['SIM-2026-12'],
                'photos' => ['/cars/IMG_8455.PNG'],
                'visit_offsets' => [20, 23, 25, 27],
            ],
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function transactionDefinitions(CarbonImmutable $today): array
    {
        return [
            [
                'vehicle_code' => 'SIM-2026-07',
                'vehicle_label' => 'Toyota Avanza 1.5 G CVT (2022)',
                'brand' => 'Toyota',
                'buyer_name' => self::NAME_PREFIX.'Bapak Arman Saputra',
                'buyer_phone' => '6281270010101',
                'deal_price' => 231000000,
                'purchase_cost' => 205000000,
                'reconditioning_cost' => 3500000,
                'payment_method' => PaymentMethod::Cash,
                'leasing_partner' => null,
                'sold_at' => $today->addDays(2)->setTime(14, 30),
                'days_to_sell' => 7,
                'buyer_quote' => 'Unit sesuai hasil inspeksi, serah terima cepat dan transparan.',
            ],
            [
                'vehicle_code' => 'SIM-2026-08',
                'vehicle_label' => 'Toyota Innova Reborn 2.4 G Diesel AT (2020)',
                'brand' => 'Toyota',
                'buyer_name' => self::NAME_PREFIX.'Ibu Rina Marlina',
                'buyer_phone' => '6281270010102',
                'deal_price' => 285000000,
                'purchase_cost' => 253000000,
                'reconditioning_cost' => 4000000,
                'payment_method' => PaymentMethod::Kredit,
                'leasing_partner' => 'BCA Finance',
                'sold_at' => $today->addDays(6)->setTime(11, 15),
                'days_to_sell' => 12,
                'buyer_quote' => 'Proses kredit dibantu sampai tuntas, mobil bersih dan siap pakai.',
            ],
            [
                'vehicle_code' => 'SIM-2026-09',
                'vehicle_label' => 'Honda HR-V 1.5 E CVT (2021)',
                'brand' => 'Honda',
                'buyer_name' => self::NAME_PREFIX.'Bapak Hendra Wijaya',
                'buyer_phone' => '6281270010103',
                'deal_price' => 269000000,
                'purchase_cost' => 242000000,
                'reconditioning_cost' => 3600000,
                'payment_method' => PaymentMethod::TukarTambah,
                'leasing_partner' => null,
                'sold_at' => $today->addDays(12)->setTime(16, 40),
                'days_to_sell' => 15,
                'buyer_quote' => 'Taksiran tukar tambah adil dan langsung beres di hari yang sama.',
            ],
            [
                'vehicle_code' => 'SIM-2026-10',
                'vehicle_label' => 'Mitsubishi Xpander Sport MT (2021)',
                'brand' => 'Mitsubishi',
                'buyer_name' => self::NAME_PREFIX.'Ibu Nadia Putri',
                'buyer_phone' => '6281270010104',
                'deal_price' => 224000000,
                'purchase_cost' => 199000000,
                'reconditioning_cost' => 2900000,
                'payment_method' => PaymentMethod::Kredit,
                'leasing_partner' => 'Mandiri Tunas Finance',
                'sold_at' => $today->addDays(17)->setTime(10, 50),
                'days_to_sell' => 18,
                'buyer_quote' => null,
            ],
            [
                'vehicle_code' => 'SIM-2026-11',
                'vehicle_label' => 'Honda Brio Satya E CVT (2022)',
                'brand' => 'Honda',
                'buyer_name' => self::NAME_PREFIX.'Bapak Fajar Pratama',
                'buyer_phone' => '6281270010105',
                'deal_price' => 173000000,
                'purchase_cost' => 154000000,
                'reconditioning_cost' => 2100000,
                'payment_method' => PaymentMethod::Cash,
                'leasing_partner' => null,
                'sold_at' => $today->addDays(23)->setTime(15, 20),
                'days_to_sell' => 9,
                'buyer_quote' => 'Harga jujur tanpa biaya tersembunyi, rekomendasi untuk cari mobil di Padang.',
            ],
            [
                'vehicle_code' => 'SIM-2026-12',
                'vehicle_label' => 'Toyota Avanza 1.5 G MT (2021)',
                'brand' => 'Toyota',
                'buyer_name' => self::NAME_PREFIX.'Ibu Yuliana Sari',
                'buyer_phone' => '6281270010106',
                'deal_price' => 201000000,
                'purchase_cost' => 178000000,
                'reconditioning_cost' => 3000000,
                'payment_method' => PaymentMethod::TukarTambah,
                'leasing_partner' => 'Adira Finance',
                'sold_at' => $today->addDays(28)->setTime(17, 10),
                'days_to_sell' => 22,
                'buyer_quote' => null,
            ],
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function leadDefinitions(CarbonImmutable $today): array
    {
        return [
            [
                'customer_name' => self::NAME_PREFIX.'Bapak Arman Saputra',
                'phone' => '6281270010101',
                'vehicle_code' => 'SIM-2026-07',
                'vehicle_label' => 'Toyota Avanza 1.5 G CVT (2022)',
                'source' => LeadSource::WebsiteWa,
                'stage' => LeadStage::Deal,
                'offer_price' => 231000000,
                'notes' => 'Deal tunai setelah cek unit di showroom.',
                'whatsapp_consent_at' => $today->addDays(1)->setTime(9, 30),
                'created_at' => $today->addDays(1)->setTime(9, 30),
            ],
            [
                'customer_name' => self::NAME_PREFIX.'Ibu Rina Marlina',
                'phone' => '6281270010102',
                'vehicle_code' => 'SIM-2026-08',
                'vehicle_label' => 'Toyota Innova Reborn 2.4 G Diesel AT (2020)',
                'source' => LeadSource::FormNego,
                'stage' => LeadStage::Deal,
                'offer_price' => 285000000,
                'notes' => 'Nego disetujui, lanjut kredit BCA Finance.',
                'whatsapp_consent_at' => $today->addDays(4)->setTime(10, 15),
                'created_at' => $today->addDays(4)->setTime(10, 15),
            ],
            [
                'customer_name' => self::NAME_PREFIX.'Bapak Hendra Wijaya',
                'phone' => '6281270010103',
                'vehicle_code' => 'SIM-2026-09',
                'vehicle_label' => 'Honda HR-V 1.5 E CVT (2021)',
                'source' => LeadSource::WalkIn,
                'stage' => LeadStage::Deal,
                'offer_price' => 269000000,
                'notes' => 'Datang langsung bawa unit tukar tambah.',
                'whatsapp_consent_at' => $today->addDays(10)->setTime(13, 0),
                'created_at' => $today->addDays(10)->setTime(13, 0),
            ],
            [
                'customer_name' => self::NAME_PREFIX.'Ibu Nadia Putri',
                'phone' => '6281270010104',
                'vehicle_code' => 'SIM-2026-10',
                'vehicle_label' => 'Mitsubishi Xpander Sport MT (2021)',
                'source' => LeadSource::TestDrive,
                'stage' => LeadStage::Deal,
                'offer_price' => 224000000,
                'notes' => 'Jadwal test drive 14:00 WIB, langsung lanjut akad.',
                'whatsapp_consent_at' => $today->addDays(15)->setTime(11, 20),
                'created_at' => $today->addDays(15)->setTime(11, 20),
            ],
            [
                'customer_name' => self::NAME_PREFIX.'Bapak Fajar Pratama',
                'phone' => '6281270010105',
                'vehicle_code' => 'SIM-2026-11',
                'vehicle_label' => 'Honda Brio Satya E CVT (2022)',
                'source' => LeadSource::Instagram,
                'stage' => LeadStage::Deal,
                'offer_price' => 173000000,
                'notes' => 'DM Instagram lalu lanjut WA, deal cash.',
                'whatsapp_consent_at' => $today->addDays(21)->setTime(16, 5),
                'created_at' => $today->addDays(21)->setTime(16, 5),
            ],
            [
                'customer_name' => self::NAME_PREFIX.'Ibu Yuliana Sari',
                'phone' => '6281270010106',
                'vehicle_code' => 'SIM-2026-12',
                'vehicle_label' => 'Toyota Avanza 1.5 G MT (2021)',
                'source' => LeadSource::TikTok,
                'stage' => LeadStage::Deal,
                'offer_price' => 201000000,
                'notes' => 'Lihat review TikTok, lanjut tukar tambah.',
                'whatsapp_consent_at' => $today->addDays(26)->setTime(14, 45),
                'created_at' => $today->addDays(26)->setTime(14, 45),
            ],
            [
                'customer_name' => self::NAME_PREFIX.'Bapak Rahmat Hidayat',
                'phone' => '6281270010201',
                'vehicle_code' => 'SIM-2026-01',
                'vehicle_label' => 'Toyota Innova Zenix 2.0 G CVT (2023)',
                'source' => LeadSource::WebsiteWa,
                'stage' => LeadStage::New,
                'offer_price' => null,
                'notes' => 'Tanya simulasi DP 25% tenor 4 tahun.',
                'whatsapp_consent_at' => $today->addDays(27)->setTime(10, 0),
                'created_at' => $today->addDays(27)->setTime(10, 0),
            ],
            [
                'customer_name' => self::NAME_PREFIX.'Ibu Melati Kusuma',
                'phone' => '6281270010202',
                'vehicle_code' => 'SIM-2026-02',
                'vehicle_label' => 'Honda HR-V 1.5 SE CVT (2022)',
                'source' => LeadSource::FormNego,
                'stage' => LeadStage::Negotiation,
                'offer_price' => 322000000,
                'notes' => 'Menawar 322 jt cash, menunggu konfirmasi owner.',
                'whatsapp_consent_at' => $today->addDays(19)->setTime(15, 10),
                'created_at' => $today->addDays(19)->setTime(15, 10),
            ],
            [
                'customer_name' => self::NAME_PREFIX.'Bapak Ilham Akbar',
                'phone' => '6281270010203',
                'vehicle_code' => 'SIM-2026-03',
                'vehicle_label' => 'Mitsubishi Xpander Ultimate CVT (2022)',
                'source' => LeadSource::TestDrive,
                'stage' => LeadStage::VisitScheduled,
                'offer_price' => null,
                'notes' => 'Jadwal kunjungan 11:30 WIB bersama istri.',
                'whatsapp_consent_at' => $today->addDays(24)->setTime(9, 45),
                'created_at' => $today->addDays(24)->setTime(9, 45),
            ],
            [
                'customer_name' => self::NAME_PREFIX.'Bapak Zaki Maulana',
                'phone' => '6281270010204',
                'vehicle_code' => 'SIM-2026-06',
                'vehicle_label' => 'Honda Brio RS CVT (2023)',
                'source' => LeadSource::WalkIn,
                'stage' => LeadStage::Negotiation,
                'offer_price' => 209000000,
                'notes' => 'Sudah setor tanda jadi DP 5 juta.',
                'whatsapp_consent_at' => $today->addDays(14)->setTime(16, 20),
                'created_at' => $today->addDays(14)->setTime(16, 20),
            ],
            [
                'customer_name' => self::NAME_PREFIX.'Ibu Dewi Anggraini',
                'phone' => '6281270010205',
                'vehicle_code' => 'SIM-2026-04',
                'vehicle_label' => 'Toyota Fortuner 2.8 VRZ GR Sport (2022)',
                'source' => LeadSource::Instagram,
                'stage' => LeadStage::Contacted,
                'offer_price' => null,
                'notes' => 'Minta dikabari begitu unit selesai detailing.',
                'whatsapp_consent_at' => $today->addDays(8)->setTime(12, 30),
                'created_at' => $today->addDays(8)->setTime(12, 30),
            ],
            [
                'customer_name' => self::NAME_PREFIX.'Bapak Teguh Santoso',
                'phone' => '6281270010206',
                'vehicle_code' => 'SIM-2026-05',
                'vehicle_label' => 'Suzuki XL7 Alpha Hybrid AT (2023)',
                'source' => LeadSource::TikTok,
                'stage' => LeadStage::New,
                'offer_price' => null,
                'notes' => 'Tertarik varian hybrid, tanya estimasi ready.',
                'whatsapp_consent_at' => $today->addDays(29)->setTime(11, 0),
                'created_at' => $today->addDays(29)->setTime(11, 0),
            ],
            [
                'customer_name' => self::NAME_PREFIX.'Bapak Yogi Permana',
                'phone' => '6281270010207',
                'vehicle_code' => 'SIM-2026-01',
                'vehicle_label' => 'Toyota Innova Zenix 2.0 G CVT (2023)',
                'source' => LeadSource::FormNego,
                'stage' => LeadStage::Cancelled,
                'offer_price' => 355000000,
                'notes' => 'Batal karena menunda pembelian bulan depan.',
                'whatsapp_consent_at' => $today->addDays(5)->setTime(17, 0),
                'created_at' => $today->addDays(5)->setTime(17, 0),
            ],
            [
                'customer_name' => self::NAME_PREFIX.'Ibu Citra Lestari',
                'phone' => '6281270010208',
                'vehicle_code' => null,
                'vehicle_label' => 'Cari SUV matic budget 250-300 jt',
                'source' => LeadSource::WebsiteWa,
                'stage' => LeadStage::Contacted,
                'offer_price' => null,
                'notes' => 'Konsultasi umum via tombol WA, sudah dikirim katalog.',
                'whatsapp_consent_at' => $today->addDays(18)->setTime(13, 40),
                'created_at' => $today->addDays(18)->setTime(13, 40),
            ],
        ];
    }
}
