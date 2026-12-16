<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use Database\Seeders\DemoSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;

class PreReleaseCheckCommand extends Command
{
    protected $signature = 'showroom:check-release';

    protected $description = 'Periksa kesiapan database sebelum rilis produksi (bebas data demo, settings asli, owner aman)';

    /** @var list<string> */
    private const WEAK_DEFAULT_PASSWORDS = [
        'password',
        'password123',
        'admin123',
        '12345678',
    ];

    public function handle(): int
    {
        $checks = [];
        $allPassed = true;

        $demoVehiclesCount = Vehicle::withTrashed()
            ->whereIn('code', DemoSeeder::DEMO_VEHICLE_CODES)
            ->count();
        $checks[] = [
            'Unit berkode contoh DemoSeeder',
            $demoVehiclesCount === 0 ? 'PASS' : 'FAIL',
            $demoVehiclesCount === 0 ? '0 unit contoh' : "{$demoVehiclesCount} unit contoh masih ada",
        ];
        if ($demoVehiclesCount > 0) {
            $allPassed = false;
        }

        $demoTxCount = SaleTransaction::query()
            ->whereIn('buyer_phone', DemoSeeder::DEMO_TRANSACTION_PHONES)
            ->count();
        $demoLeadsCount = Lead::query()
            ->whereIn('phone', DemoSeeder::DEMO_LEAD_PHONES)
            ->count();
        $demoContactsOk = $demoTxCount === 0 && $demoLeadsCount === 0;
        $checks[] = [
            'Transaksi & Lead contoh DemoSeeder',
            $demoContactsOk ? 'PASS' : 'FAIL',
            $demoContactsOk ? '0 transaksi, 0 lead contoh' : "{$demoTxCount} transaksi, {$demoLeadsCount} lead contoh",
        ];
        if (! $demoContactsOk) {
            $allPassed = false;
        }

        $settings = ShowroomSetting::query()->orderBy('id')->first();
        $settingsOk = $settings !== null
            && trim((string) $settings->brand_name) !== ''
            && trim((string) $settings->address) !== ''
            && trim((string) $settings->pic_name) !== ''
            && trim((string) $settings->whatsapp_number) !== '';
        $checks[] = [
            'Showroom settings terisi asli',
            $settingsOk ? 'PASS' : 'FAIL',
            $settingsOk ? "{$settings->brand_name} · WA {$settings->whatsapp_number}" : 'Baris showroom_settings kosong / tidak lengkap',
        ];
        if (! $settingsOk) {
            $allPassed = false;
        }

        $owners = User::query()
            ->where('role', UserRole::Owner)
            ->where('is_active', true)
            ->get();

        $weakOwner = $owners->first(static function (User $owner): bool {
            foreach (self::WEAK_DEFAULT_PASSWORDS as $weak) {
                if (Hash::check($weak, $owner->password)) {
                    return true;
                }
            }

            return false;
        });

        $ownerOk = $owners->isNotEmpty() && $weakOwner === null;
        $checks[] = [
            'Akun owner aktif & bukan password default',
            $ownerOk ? 'PASS' : 'FAIL',
            $owners->isEmpty()
                ? 'Tidak ada akun owner aktif'
                : ($weakOwner !== null ? "Akun {$weakOwner->email} masih memakai password default lemah" : "{$owners->count()} owner aktif aman"),
        ];
        if (! $ownerOk) {
            $allPassed = false;
        }

        $this->table(['Pengecekan', 'Status', 'Detail'], $checks);

        if ($allPassed) {
            $this->info('Semua pengecekan pra-rilis LULUS.');

            return self::SUCCESS;
        }

        $this->error('Database BELUM siap rilis. Perbaiki item FAIL di atas.');

        return self::FAILURE;
    }
}
