<?php

namespace Database\Seeders;

use App\Models\VehicleTemplate;
use Illuminate\Database\Seeder;

class VehicleTemplateSeeder extends Seeder
{
    public function run(): void
    {
        $existingKeys = VehicleTemplate::query()
            ->get(['brand', 'model', 'variant'])
            ->mapWithKeys(static fn (VehicleTemplate $row): array => [
                mb_strtolower($row->brand.'|'.$row->model.'|'.$row->variant) => true,
            ])
            ->all();

        $now = now();
        $toInsert = [];

        foreach (self::catalog() as [$brand, $model, $bodyType, $fuelType, $variants]) {
            foreach ($variants as [$variant, $transmission]) {
                $key = mb_strtolower($brand.'|'.$model.'|'.$variant);
                if (isset($existingKeys[$key])) {
                    continue;
                }

                $existingKeys[$key] = true;
                $toInsert[] = [
                    'brand' => $brand,
                    'model' => $model,
                    'variant' => $variant,
                    'transmission' => $transmission,
                    'body_type' => $bodyType,
                    'fuel_type' => $fuelType,
                    'is_system' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
        }

        if ($toInsert !== []) {
            foreach (array_chunk($toInsert, 100) as $chunk) {
                VehicleTemplate::query()->insert($chunk);
            }
            VehicleTemplate::clearCache();
        }
    }

    /**
     * Katalog master mobil bekas populer di Indonesia.
     * Format: [brand, model, body_type, fuel_type, [[variant, transmission], ...]]
     *
     * @return list<array{0: string, 1: string, 2: string, 3: string, 4: list<array{0: string, 1: string}>}>
     */
    public static function catalog(): array
    {
        return [
            // TOYOTA
            ['Toyota', 'Avanza', 'MPV', 'Bensin', [
                ['1.3 E MT', 'Manual'],
                ['1.3 E CVT', 'Matic'],
                ['1.3 G MT', 'Manual'],
                ['1.3 G AT', 'Matic'],
                ['1.5 G MT', 'Manual'],
                ['1.5 G CVT', 'Matic'],
                ['1.5 G CVT TSS', 'Matic'],
            ]],
            ['Toyota', 'Veloz', 'MPV', 'Bensin', [
                ['1.5 MT', 'Manual'],
                ['1.5 Q CVT', 'Matic'],
                ['1.5 Q CVT TSS', 'Matic'],
            ]],
            ['Toyota', 'Kijang Innova', 'MPV', 'Bensin', [
                ['2.0 G MT', 'Manual'],
                ['2.0 G AT', 'Matic'],
                ['2.0 V MT', 'Manual'],
                ['2.0 V AT', 'Matic'],
                ['2.0 Q AT', 'Matic'],
            ]],
            ['Toyota', 'Kijang Innova Reborn', 'MPV', 'Diesel', [
                ['2.4 G MT Diesel', 'Manual'],
                ['2.4 G AT Diesel', 'Matic'],
                ['2.4 V MT Diesel', 'Manual'],
                ['2.4 V AT Diesel', 'Matic'],
                ['2.4 Venturer AT Diesel', 'Matic'],
            ]],
            ['Toyota', 'Kijang Innova Zenix', 'MPV', 'Hybrid', [
                ['2.0 G HV CVT', 'Matic'],
                ['2.0 V HV CVT', 'Matic'],
                ['2.0 Q HV CVT TSS', 'Matic'],
            ]],
            ['Toyota', 'Kijang Innova Zenix', 'MPV', 'Bensin', [
                ['2.0 G CVT', 'Matic'],
                ['2.0 V CVT', 'Matic'],
            ]],
            ['Toyota', 'Calya', 'MPV', 'Bensin', [
                ['1.2 E MT', 'Manual'],
                ['1.2 G MT', 'Manual'],
                ['1.2 G AT', 'Matic'],
            ]],
            ['Toyota', 'Agya', 'Hatchback', 'Bensin', [
                ['1.2 G MT', 'Manual'],
                ['1.2 G CVT', 'Matic'],
                ['1.2 GR Sport MT', 'Manual'],
                ['1.2 GR Sport CVT', 'Matic'],
            ]],
            ['Toyota', 'Rush', 'SUV', 'Bensin', [
                ['1.5 G MT', 'Manual'],
                ['1.5 G AT', 'Matic'],
                ['1.5 S TRD Sportivo AT', 'Matic'],
                ['1.5 GR Sport MT', 'Manual'],
                ['1.5 GR Sport AT', 'Matic'],
            ]],
            ['Toyota', 'Fortuner', 'SUV', 'Diesel', [
                ['2.4 G MT Diesel', 'Manual'],
                ['2.4 VRZ AT Diesel', 'Matic'],
                ['2.4 VRZ TRD AT Diesel', 'Matic'],
                ['2.8 VRZ GR Sport 4x2 AT', 'Matic'],
                ['2.8 VRZ GR Sport 4x4 AT', 'Matic'],
            ]],
            ['Toyota', 'Raize', 'SUV', 'Bensin', [
                ['1.2 G CVT', 'Matic'],
                ['1.0T G CVT', 'Matic'],
                ['1.0T GR Sport CVT', 'Matic'],
                ['1.0T GR Sport TSS CVT', 'Matic'],
            ]],
            ['Toyota', 'Yaris', 'Hatchback', 'Bensin', [
                ['1.5 G MT', 'Manual'],
                ['1.5 G CVT', 'Matic'],
                ['1.5 S TRD Sportivo CVT', 'Matic'],
                ['1.5 S GR Sport CVT', 'Matic'],
            ]],
            ['Toyota', 'Yaris Cross', 'SUV', 'Hybrid', [
                ['1.5 S HV CVT TSS', 'Matic'],
                ['1.5 S HV GR Parts CVT', 'Matic'],
            ]],
            ['Toyota', 'Yaris Cross', 'SUV', 'Bensin', [
                ['1.5 G CVT', 'Matic'],
                ['1.5 S CVT', 'Matic'],
            ]],
            ['Toyota', 'Corolla Cross', 'SUV', 'Hybrid', [
                ['1.8 Hybrid AT', 'Matic'],
                ['1.8 Hybrid GR Sport AT', 'Matic'],
            ]],
            ['Toyota', 'Vios', 'Sedan', 'Bensin', [
                ['1.5 G MT', 'Manual'],
                ['1.5 G CVT', 'Matic'],
                ['1.5 G TSS CVT', 'Matic'],
            ]],
            ['Toyota', 'Camry', 'Sedan', 'Bensin', [
                ['2.5 V AT', 'Matic'],
            ]],
            ['Toyota', 'Camry', 'Sedan', 'Hybrid', [
                ['2.5 HV AT', 'Matic'],
            ]],
            ['Toyota', 'Alphard', 'MPV', 'Bensin', [
                ['2.5 G AT', 'Matic'],
                ['2.5 X AT', 'Matic'],
            ]],
            ['Toyota', 'Alphard', 'MPV', 'Hybrid', [
                ['2.5 HEV CVT', 'Matic'],
            ]],
            ['Toyota', 'Voxy', 'MPV', 'Bensin', [
                ['2.0 CVT', 'Matic'],
            ]],
            ['Toyota', 'Sienta', 'MPV', 'Bensin', [
                ['1.5 V CVT', 'Matic'],
                ['1.5 Q CVT', 'Matic'],
            ]],
            ['Toyota', 'Hilux', 'SUV', 'Diesel', [
                ['2.4 G Double Cabin 4x4 MT', 'Manual'],
                ['2.4 V Double Cabin 4x4 AT', 'Matic'],
            ]],

            // HONDA
            ['Honda', 'Brio', 'Hatchback', 'Bensin', [
                ['Satya S MT', 'Manual'],
                ['Satya E MT', 'Manual'],
                ['Satya E CVT', 'Matic'],
                ['RS MT', 'Manual'],
                ['RS CVT', 'Matic'],
                ['RS Urbanite CVT', 'Matic'],
            ]],
            ['Honda', 'Jazz', 'Hatchback', 'Bensin', [
                ['1.5 S MT', 'Manual'],
                ['1.5 S CVT', 'Matic'],
                ['1.5 RS MT', 'Manual'],
                ['1.5 RS CVT', 'Matic'],
            ]],
            ['Honda', 'City Hatchback', 'Hatchback', 'Bensin', [
                ['RS MT', 'Manual'],
                ['RS CVT', 'Matic'],
                ['RS CVT Honda Sensing', 'Matic'],
            ]],
            ['Honda', 'HR-V', 'SUV', 'Bensin', [
                ['1.5 S CVT', 'Matic'],
                ['1.5 E CVT', 'Matic'],
                ['1.5 SE CVT', 'Matic'],
                ['1.5 Turbo RS CVT', 'Matic'],
                ['1.8 Prestige CVT', 'Matic'],
            ]],
            ['Honda', 'BR-V', 'SUV', 'Bensin', [
                ['1.5 S MT', 'Manual'],
                ['1.5 E MT', 'Manual'],
                ['1.5 E CVT', 'Matic'],
                ['1.5 Prestige CVT', 'Matic'],
                ['1.5 Prestige Honda Sensing', 'Matic'],
            ]],
            ['Honda', 'WR-V', 'SUV', 'Bensin', [
                ['1.5 E MT', 'Manual'],
                ['1.5 E CVT', 'Matic'],
                ['1.5 RS CVT', 'Matic'],
                ['1.5 RS Honda Sensing', 'Matic'],
            ]],
            ['Honda', 'CR-V', 'SUV', 'Bensin', [
                ['2.0 i-VTEC CVT', 'Matic'],
                ['1.5 Turbo CVT', 'Matic'],
                ['1.5 Turbo Prestige CVT', 'Matic'],
            ]],
            ['Honda', 'CR-V', 'SUV', 'Hybrid', [
                ['2.0 RS e:HEV', 'Matic'],
            ]],
            ['Honda', 'Mobilio', 'MPV', 'Bensin', [
                ['1.5 S MT', 'Manual'],
                ['1.5 E MT', 'Manual'],
                ['1.5 E CVT', 'Matic'],
                ['1.5 RS CVT', 'Matic'],
            ]],
            ['Honda', 'Civic', 'Sedan', 'Bensin', [
                ['1.5 Turbo CVT', 'Matic'],
                ['1.5 RS CVT', 'Matic'],
            ]],
            ['Honda', 'City', 'Sedan', 'Bensin', [
                ['1.5 E CVT', 'Matic'],
                ['1.5 RS CVT', 'Matic'],
            ]],
            ['Honda', 'Accord', 'Sedan', 'Bensin', [
                ['1.5 Turbo CVT', 'Matic'],
            ]],
            ['Honda', 'Freed', 'MPV', 'Bensin', [
                ['1.5 S AT', 'Matic'],
                ['1.5 E PSD AT', 'Matic'],
            ]],

            // DAIHATSU
            ['Daihatsu', 'Sigra', 'MPV', 'Bensin', [
                ['1.0 D MT', 'Manual'],
                ['1.0 M MT', 'Manual'],
                ['1.2 X MT', 'Manual'],
                ['1.2 X AT', 'Matic'],
                ['1.2 R MT', 'Manual'],
                ['1.2 R AT', 'Matic'],
                ['1.2 R Deluxe AT', 'Matic'],
            ]],
            ['Daihatsu', 'Ayla', 'Hatchback', 'Bensin', [
                ['1.0 X MT', 'Manual'],
                ['1.2 X MT', 'Manual'],
                ['1.2 R MT', 'Manual'],
                ['1.2 R CVT', 'Matic'],
                ['1.2 R ADS CVT', 'Matic'],
            ]],
            ['Daihatsu', 'Xenia', 'MPV', 'Bensin', [
                ['1.3 M MT', 'Manual'],
                ['1.3 X MT', 'Manual'],
                ['1.3 X CVT', 'Matic'],
                ['1.3 R MT', 'Manual'],
                ['1.3 R CVT', 'Matic'],
                ['1.5 R CVT ASA', 'Matic'],
            ]],
            ['Daihatsu', 'Terios', 'SUV', 'Bensin', [
                ['1.5 X MT', 'Manual'],
                ['1.5 X AT', 'Matic'],
                ['1.5 R MT', 'Manual'],
                ['1.5 R AT', 'Matic'],
                ['1.5 R Custom AT', 'Matic'],
            ]],
            ['Daihatsu', 'Rocky', 'SUV', 'Bensin', [
                ['1.2 X MT', 'Manual'],
                ['1.2 X CVT', 'Matic'],
                ['1.0 R TC CVT', 'Matic'],
                ['1.0 R TC ASA CVT', 'Matic'],
            ]],
            ['Daihatsu', 'Sirion', 'Hatchback', 'Bensin', [
                ['1.3 X CVT', 'Matic'],
                ['1.3 R CVT', 'Matic'],
            ]],
            ['Daihatsu', 'Luxio', 'MPV', 'Bensin', [
                ['1.5 D MT', 'Manual'],
                ['1.5 X MT', 'Manual'],
                ['1.5 X AT', 'Matic'],
            ]],
            ['Daihatsu', 'Gran Max', 'MPV', 'Bensin', [
                ['1.3 D Minibus MT', 'Manual'],
                ['1.5 D PS Minibus MT', 'Manual'],
            ]],

            // MITSUBISHI
            ['Mitsubishi', 'Xpander', 'MPV', 'Bensin', [
                ['GLS MT', 'Manual'],
                ['GLS CVT', 'Matic'],
                ['Exceed MT', 'Manual'],
                ['Exceed CVT', 'Matic'],
                ['Sport MT', 'Manual'],
                ['Sport CVT', 'Matic'],
                ['Ultimate CVT', 'Matic'],
            ]],
            ['Mitsubishi', 'Xpander Cross', 'SUV', 'Bensin', [
                ['MT', 'Manual'],
                ['Premium CVT', 'Matic'],
            ]],
            ['Mitsubishi', 'Pajero Sport', 'SUV', 'Diesel', [
                ['Exceed 4x2 MT', 'Manual'],
                ['Exceed 4x2 AT', 'Matic'],
                ['Dakar 4x2 AT', 'Matic'],
                ['Dakar Ultimate 4x2 AT', 'Matic'],
                ['Dakar Ultimate 4x4 AT', 'Matic'],
            ]],
            ['Mitsubishi', 'Xforce', 'SUV', 'Bensin', [
                ['Exceed CVT', 'Matic'],
                ['Ultimate CVT', 'Matic'],
            ]],
            ['Mitsubishi', 'Outlander Sport', 'SUV', 'Bensin', [
                ['GLS AT', 'Matic'],
                ['PX AT', 'Matic'],
            ]],
            ['Mitsubishi', 'Mirage', 'Hatchback', 'Bensin', [
                ['GLX MT', 'Manual'],
                ['GLS AT', 'Matic'],
                ['Exceed AT', 'Matic'],
            ]],
            ['Mitsubishi', 'Triton', 'SUV', 'Diesel', [
                ['GLS Double Cabin 4x4 MT', 'Manual'],
                ['Exceed Double Cabin 4x4 MT', 'Manual'],
                ['Ultimate Double Cabin 4x4 AT', 'Matic'],
            ]],

            // SUZUKI
            ['Suzuki', 'Ertiga', 'MPV', 'Bensin', [
                ['GL MT', 'Manual'],
                ['GL AT', 'Matic'],
                ['GX MT', 'Manual'],
                ['GX AT', 'Matic'],
            ]],
            ['Suzuki', 'Ertiga Hybrid', 'MPV', 'Hybrid', [
                ['GX Hybrid MT', 'Manual'],
                ['GX Hybrid AT', 'Matic'],
                ['Cruise Hybrid AT', 'Matic'],
            ]],
            ['Suzuki', 'XL7', 'SUV', 'Bensin', [
                ['Zeta MT', 'Manual'],
                ['Zeta AT', 'Matic'],
                ['Beta AT', 'Matic'],
                ['Alpha AT', 'Matic'],
            ]],
            ['Suzuki', 'XL7 Hybrid', 'SUV', 'Hybrid', [
                ['Beta Hybrid AT', 'Matic'],
                ['Alpha Hybrid AT', 'Matic'],
            ]],
            ['Suzuki', 'Ignis', 'Hatchback', 'Bensin', [
                ['GL MT', 'Manual'],
                ['GX MT', 'Manual'],
                ['GX AGS', 'Matic'],
            ]],
            ['Suzuki', 'Baleno', 'Hatchback', 'Bensin', [
                ['1.5 MT', 'Manual'],
                ['1.5 AT', 'Matic'],
            ]],
            ['Suzuki', 'S-Presso', 'Hatchback', 'Bensin', [
                ['1.0 MT', 'Manual'],
                ['1.0 AGS', 'Matic'],
            ]],
            ['Suzuki', 'Grand Vitara', 'SUV', 'Hybrid', [
                ['GL AT', 'Matic'],
                ['GX AT', 'Matic'],
            ]],
            ['Suzuki', 'Jimny', 'SUV', 'Bensin', [
                ['3-Door 4x4 AT', 'Matic'],
                ['5-Door 4x4 AT', 'Matic'],
            ]],
            ['Suzuki', 'Swift', 'Hatchback', 'Bensin', [
                ['GX MT', 'Manual'],
                ['GX AT', 'Matic'],
            ]],
            ['Suzuki', 'Karimun Wagon R', 'Hatchback', 'Bensin', [
                ['GL MT', 'Manual'],
                ['GS AGS', 'Matic'],
            ]],

            // NISSAN
            ['Nissan', 'Livina', 'MPV', 'Bensin', [
                ['1.5 EL MT', 'Manual'],
                ['1.5 VE AT', 'Matic'],
                ['1.5 VL AT', 'Matic'],
            ]],
            ['Nissan', 'Grand Livina', 'MPV', 'Bensin', [
                ['1.5 SV MT', 'Manual'],
                ['1.5 XV CVT', 'Matic'],
                ['1.5 Highway Star CVT', 'Matic'],
            ]],
            ['Nissan', 'X-Trail', 'SUV', 'Bensin', [
                ['2.0 CVT', 'Matic'],
                ['2.5 CVT', 'Matic'],
                ['2.5 VL CVT', 'Matic'],
            ]],
            ['Nissan', 'Serena', 'MPV', 'Bensin', [
                ['2.0 Highway Star CVT', 'Matic'],
            ]],
            ['Nissan', 'Kicks e-Power', 'SUV', 'Hybrid', [
                ['1.2 VL e-Power', 'Matic'],
            ]],
            ['Nissan', 'Magnite', 'SUV', 'Bensin', [
                ['1.0 Turbo Upper CVT', 'Matic'],
                ['1.0 Turbo Premium CVT', 'Matic'],
            ]],
            ['Nissan', 'March', 'Hatchback', 'Bensin', [
                ['1.2 MT', 'Manual'],
                ['1.2 AT', 'Matic'],
            ]],

            // MAZDA
            ['Mazda', '2', 'Hatchback', 'Bensin', [
                ['1.5 GT AT', 'Matic'],
                ['1.5 R AT', 'Matic'],
            ]],
            ['Mazda', '3', 'Hatchback', 'Bensin', [
                ['2.0 Hatchback AT', 'Matic'],
            ]],
            ['Mazda', '3', 'Sedan', 'Bensin', [
                ['2.0 Sedan AT', 'Matic'],
            ]],
            ['Mazda', 'CX-3', 'SUV', 'Bensin', [
                ['1.5 Sport AT', 'Matic'],
                ['2.0 Pro AT', 'Matic'],
            ]],
            ['Mazda', 'CX-5', 'SUV', 'Bensin', [
                ['2.5 Elite AT', 'Matic'],
                ['2.5 Kuro Edition AT', 'Matic'],
            ]],
            ['Mazda', 'CX-30', 'SUV', 'Bensin', [
                ['2.0 GT AT', 'Matic'],
            ]],

            // HYUNDAI
            ['Hyundai', 'Stargazer', 'MPV', 'Bensin', [
                ['Active IVT', 'Matic'],
                ['Essential IVT', 'Matic'],
                ['Style IVT', 'Matic'],
                ['Prime IVT', 'Matic'],
            ]],
            ['Hyundai', 'Stargazer X', 'SUV', 'Bensin', [
                ['Style IVT', 'Matic'],
                ['Prime IVT', 'Matic'],
            ]],
            ['Hyundai', 'Creta', 'SUV', 'Bensin', [
                ['Active MT', 'Manual'],
                ['Trend IVT', 'Matic'],
                ['Style IVT', 'Matic'],
                ['Prime IVT', 'Matic'],
            ]],
            ['Hyundai', 'Santa Fe', 'SUV', 'Diesel', [
                ['2.2 CRDi Prime AT', 'Matic'],
                ['2.2 CRDi Signature AT', 'Matic'],
            ]],
            ['Hyundai', 'Palisade', 'SUV', 'Diesel', [
                ['2.2 CRDi Prime AT', 'Matic'],
                ['2.2 CRDi Signature 2WD AT', 'Matic'],
                ['2.2 CRDi Signature AWD AT', 'Matic'],
            ]],

            // WULING
            ['Wuling', 'Confero', 'MPV', 'Bensin', [
                ['1.5 S Type C MT', 'Manual'],
                ['1.5 S Type L MT', 'Manual'],
            ]],
            ['Wuling', 'Cortez', 'MPV', 'Bensin', [
                ['1.5 Turbo CE CVT', 'Matic'],
                ['1.5 Turbo EX CVT', 'Matic'],
            ]],
            ['Wuling', 'Almaz', 'SUV', 'Bensin', [
                ['1.5 Turbo Exclusive CVT', 'Matic'],
                ['1.5 Turbo RS Pro CVT', 'Matic'],
            ]],
            ['Wuling', 'Almaz Hybrid', 'SUV', 'Hybrid', [
                ['2.0 Hybrid DHT', 'Matic'],
            ]],
            ['Wuling', 'Alvez', 'SUV', 'Bensin', [
                ['1.5 SE MT', 'Manual'],
                ['1.5 CE CVT', 'Matic'],
                ['1.5 EX CVT', 'Matic'],
            ]],

            // KIA
            ['Kia', 'Sonet', 'SUV', 'Bensin', [
                ['1.5 Dynamic IVT', 'Matic'],
                ['1.5 Premiere IVT', 'Matic'],
            ]],
            ['Kia', 'Seltos', 'SUV', 'Bensin', [
                ['1.4 Turbo EX+ DCT', 'Matic'],
                ['1.5 Premiere IVT', 'Matic'],
            ]],
            ['Kia', 'Carens', 'MPV', 'Bensin', [
                ['1.5 Premiere IVT', 'Matic'],
            ]],
            ['Kia', 'Carnival', 'MPV', 'Diesel', [
                ['2.2 Premiere AT', 'Matic'],
            ]],

            // ISUZU
            ['Isuzu', 'Panther', 'MPV', 'Diesel', [
                ['2.5 LS MT', 'Manual'],
                ['2.5 Grand Touring MT', 'Manual'],
                ['2.5 Grand Touring AT', 'Matic'],
            ]],
            ['Isuzu', 'MU-X', 'SUV', 'Diesel', [
                ['2.5 Royale AT', 'Matic'],
                ['1.9 4x4 AT', 'Matic'],
            ]],

            // FORD
            ['Ford', 'Everest', 'SUV', 'Diesel', [
                ['2.0 Bi-Turbo Titanium 4x4 AT', 'Matic'],
                ['2.2 Titanium AT', 'Matic'],
            ]],
            ['Ford', 'Ranger', 'SUV', 'Diesel', [
                ['2.0 Wildtrak 4x4 AT', 'Matic'],
                ['2.2 XLT 4x4 MT', 'Manual'],
            ]],
            ['Ford', 'EcoSport', 'SUV', 'Bensin', [
                ['1.5 Titanium AT', 'Matic'],
            ]],

            // CHEVROLET
            ['Chevrolet', 'Trax', 'SUV', 'Bensin', [
                ['1.4 Turbo LTZ AT', 'Matic'],
                ['1.4 Turbo Premier AT', 'Matic'],
            ]],
            ['Chevrolet', 'Captiva', 'SUV', 'Diesel', [
                ['2.0 VCDi LTZ AT', 'Matic'],
            ]],

            // CHERY
            ['Chery', 'Omoda 5', 'SUV', 'Bensin', [
                ['1.5 Turbo Z CVT', 'Matic'],
                ['1.5 Turbo RZ CVT', 'Matic'],
            ]],
            ['Chery', 'Tiggo 7 Pro', 'SUV', 'Bensin', [
                ['1.5 Turbo Premium CVT', 'Matic'],
            ]],
            ['Chery', 'Tiggo 8 Pro', 'SUV', 'Bensin', [
                ['2.0 Turbo Premium DCT', 'Matic'],
            ]],

            // BMW
            ['BMW', '320i', 'Sedan', 'Bensin', [
                ['Sport AT', 'Matic'],
                ['M Sport AT', 'Matic'],
            ]],
            ['BMW', '330i', 'Sedan', 'Bensin', [
                ['M Sport AT', 'Matic'],
            ]],
            ['BMW', '520i', 'Sedan', 'Bensin', [
                ['M Sport AT', 'Matic'],
            ]],
            ['BMW', 'X1', 'SUV', 'Bensin', [
                ['sDrive18i xLine AT', 'Matic'],
            ]],
            ['BMW', 'X3', 'SUV', 'Bensin', [
                ['sDrive20i xLine AT', 'Matic'],
                ['xDrive30i M Sport AT', 'Matic'],
            ]],

            // MERCEDES-BENZ
            ['Mercedes-Benz', 'C200', 'Sedan', 'Bensin', [
                ['Avantgarde Line AT', 'Matic'],
                ['AMG Line AT', 'Matic'],
            ]],
            ['Mercedes-Benz', 'C300', 'Sedan', 'Bensin', [
                ['AMG Line AT', 'Matic'],
            ]],
            ['Mercedes-Benz', 'E300', 'Sedan', 'Bensin', [
                ['AMG Line AT', 'Matic'],
            ]],
            ['Mercedes-Benz', 'GLA 200', 'SUV', 'Bensin', [
                ['AMG Line AT', 'Matic'],
            ]],
            ['Mercedes-Benz', 'GLC 200', 'SUV', 'Bensin', [
                ['AMG Line AT', 'Matic'],
            ]],

            // LEXUS
            ['Lexus', 'RX 300', 'SUV', 'Bensin', [
                ['Luxury AT', 'Matic'],
                ['F Sport AT', 'Matic'],
            ]],
            ['Lexus', 'NX 350h', 'SUV', 'Hybrid', [
                ['Luxury Hybrid CVT', 'Matic'],
            ]],

            // SUBARU
            ['Subaru', 'Crosstrek', 'SUV', 'Bensin', [
                ['2.0i-S EyeSight AWD CVT', 'Matic'],
            ]],
            ['Subaru', 'Forester', 'SUV', 'Bensin', [
                ['2.0i-S EyeSight AWD CVT', 'Matic'],
            ]],
        ];
    }
}
