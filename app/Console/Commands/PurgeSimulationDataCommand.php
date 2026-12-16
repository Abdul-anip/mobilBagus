<?php

namespace App\Console\Commands;

use App\Models\AuditLog;
use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\Vehicle;
use App\Models\VehiclePhoto;
use Database\Seeders\SalesSimulationSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class PurgeSimulationDataCommand extends Command
{
    protected $signature = 'showroom:purge-simulation {--force : Hapus langsung tanpa konfirmasi interaktif}';

    protected $description = 'Hapus seluruh data simulasi SalesSimulationSeeder (unit SIM-*, foto, kunjungan, transaksi, lead, audit log) tanpa menyentuh data asli';

    public function handle(): int
    {
        $codePattern = SalesSimulationSeeder::CODE_PREFIX.'%';
        $namePattern = SalesSimulationSeeder::NAME_PREFIX.'%';

        $simVehicleIds = Vehicle::withTrashed()
            ->where('code', 'like', $codePattern)
            ->pluck('id')
            ->all();

        $simTxIds = SaleTransaction::query()
            ->where('buyer_name', 'like', $namePattern)
            ->when($simVehicleIds !== [], static fn ($q) => $q->orWhereIn('vehicle_id', $simVehicleIds))
            ->pluck('id')
            ->all();

        $simLeadIds = Lead::withTrashed()
            ->where('customer_name', 'like', $namePattern)
            ->when($simVehicleIds !== [], static fn ($q) => $q->orWhereIn('vehicle_id', $simVehicleIds))
            ->pluck('id')
            ->all();

        $simAuditIds = AuditLog::query()
            ->where('meta->'.SalesSimulationSeeder::SIMULATION_META_KEY, true)
            ->when(
                $simTxIds !== [],
                static fn ($q) => $q->orWhere(static fn ($sub) => $sub
                    ->where('auditable_type', SaleTransaction::class)
                    ->whereIn('auditable_id', $simTxIds)),
            )
            ->when(
                $simLeadIds !== [],
                static fn ($q) => $q->orWhere(static fn ($sub) => $sub
                    ->where('auditable_type', Lead::class)
                    ->whereIn('auditable_id', $simLeadIds)),
            )
            ->pluck('id')
            ->all();

        $photoCount = $simVehicleIds !== []
            ? VehiclePhoto::query()->whereIn('vehicle_id', $simVehicleIds)->count()
            : 0;
        $visitCount = $simVehicleIds !== []
            ? DB::table('vehicle_visits')->whereIn('vehicle_id', $simVehicleIds)->count()
            : 0;

        if ($simVehicleIds === [] && $simTxIds === [] && $simLeadIds === [] && $simAuditIds === []) {
            $this->info('Database bersih — tidak ditemukan data simulasi SalesSimulationSeeder.');

            return self::SUCCESS;
        }

        $this->warn('Ditemukan data simulasi SalesSimulationSeeder:');
        $this->table(
            ['Entitas', 'Jumlah'],
            [
                ['Unit (SIM-*)', count($simVehicleIds)],
                ['Foto unit', $photoCount],
                ['Kunjungan unit (vehicle_visits)', $visitCount],
                ['Transaksi penjualan', count($simTxIds)],
                ['Lead ([SIMULASI])', count($simLeadIds)],
                ['Audit log simulasi', count($simAuditIds)],
            ],
        );

        if (! $this->option('force') && ! $this->confirm('Hapus seluruh data simulasi di atas? Data asli tidak akan disentuh.', false)) {
            $this->info('Dibatalkan. Tidak ada data yang dihapus.');

            return self::SUCCESS;
        }

        $deleted = [
            'audit_logs' => 0,
            'transactions' => 0,
            'leads' => 0,
            'photos' => 0,
            'visits' => 0,
            'vehicles' => 0,
        ];

        DB::transaction(function () use ($simAuditIds, $simTxIds, $simLeadIds, $simVehicleIds, &$deleted): void {
            if ($simAuditIds !== []) {
                $deleted['audit_logs'] = AuditLog::query()->whereIn('id', $simAuditIds)->delete();
            }

            if ($simTxIds !== [] || $simVehicleIds !== []) {
                $deleted['transactions'] = SaleTransaction::query()
                    ->when($simTxIds !== [], static fn ($q) => $q->whereIn('id', $simTxIds))
                    ->when(
                        $simVehicleIds !== [],
                        static fn ($q) => $simTxIds !== []
                            ? $q->orWhereIn('vehicle_id', $simVehicleIds)
                            : $q->whereIn('vehicle_id', $simVehicleIds),
                    )
                    ->delete();
            }

            if ($simLeadIds !== []) {
                $deleted['leads'] = Lead::withTrashed()->whereIn('id', $simLeadIds)->forceDelete();
            }

            if ($simVehicleIds !== []) {
                Lead::withTrashed()->whereIn('vehicle_id', $simVehicleIds)->update(['vehicle_id' => null]);
                $deleted['visits'] = DB::table('vehicle_visits')->whereIn('vehicle_id', $simVehicleIds)->delete();
                $deleted['photos'] = VehiclePhoto::query()->whereIn('vehicle_id', $simVehicleIds)->delete();
                $deleted['vehicles'] = Vehicle::withTrashed()->whereIn('id', $simVehicleIds)->forceDelete();
            }
        });

        $this->info(sprintf(
            'Data simulasi dibersihkan: %d unit, %d foto, %d kunjungan, %d transaksi, %d lead, %d audit log.',
            $deleted['vehicles'],
            $deleted['photos'],
            $deleted['visits'],
            $deleted['transactions'],
            $deleted['leads'],
            $deleted['audit_logs'],
        ));

        return self::SUCCESS;
    }
}
