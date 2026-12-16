<?php

namespace App\Console\Commands;

use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\Vehicle;
use App\Models\VehiclePhoto;
use Database\Seeders\DemoSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class PurgeDemoDataCommand extends Command
{
    protected $signature = 'showroom:purge-demo-data';

    protected $description = 'Hapus data contoh DemoSeeder (unit, foto, transaksi, lead) secara selektif dengan konfirmasi per kelompok';

    public function handle(): int
    {
        $demoVehicles = Vehicle::withTrashed()
            ->whereIn('code', DemoSeeder::DEMO_VEHICLE_CODES)
            ->orderBy('code')
            ->get();

        $demoVehicleIds = $demoVehicles->pluck('id')->all();

        $demoLeads = Lead::query()
            ->whereIn('phone', DemoSeeder::DEMO_LEAD_PHONES)
            ->when($demoVehicleIds !== [], static fn ($q) => $q->orWhereIn('vehicle_id', $demoVehicleIds))
            ->orderBy('id')
            ->get();

        if ($demoVehicles->isEmpty() && $demoLeads->isEmpty()) {
            $this->info('Database bersih — tidak ditemukan unit atau lead contoh DemoSeeder.');

            return self::SUCCESS;
        }

        $deletedVehicles = 0;
        $deletedPhotos = 0;
        $deletedTransactions = 0;
        $deletedLeads = 0;

        if ($demoVehicles->isNotEmpty()) {
            $this->warn("Kelompok 1 — Ditemukan {$demoVehicles->count()} unit berkode contoh DemoSeeder:");
            $this->table(
                ['ID', 'Kode', 'Unit', 'Status', 'Dibuat'],
                $demoVehicles->map(static fn (Vehicle $v): array => [
                    $v->id,
                    $v->code,
                    trim("{$v->brand} {$v->model} {$v->variant} ({$v->year})"),
                    $v->status?->value ?? (string) $v->status,
                    $v->created_at?->format('Y-m-d H:i') ?? '-',
                ])->all(),
            );

            $photoCount = VehiclePhoto::query()->whereIn('vehicle_id', $demoVehicleIds)->count();
            $txCount = SaleTransaction::query()->whereIn('vehicle_id', $demoVehicleIds)->count();
            $this->line("Terkait: {$photoCount} baris foto, {$txCount} baris transaksi.");

            if ($this->confirm('Hapus Kelompok 1 (unit contoh beserta foto & transaksi terkait)? Unit di luar kode contoh tidak disentuh.', false)) {
                DB::transaction(function () use ($demoVehicleIds, &$deletedPhotos, &$deletedTransactions, &$deletedVehicles): void {
                    Lead::query()->whereIn('vehicle_id', $demoVehicleIds)->update(['vehicle_id' => null]);
                    $deletedPhotos = VehiclePhoto::query()->whereIn('vehicle_id', $demoVehicleIds)->delete();
                    $deletedTransactions = SaleTransaction::query()->whereIn('vehicle_id', $demoVehicleIds)->delete();
                    $deletedVehicles = Vehicle::withTrashed()->whereIn('id', $demoVehicleIds)->forceDelete();
                });
            }
        }

        if ($demoLeads->isNotEmpty()) {
            $this->warn("Kelompok 2 — Ditemukan {$demoLeads->count()} lead contoh DemoSeeder:");
            $this->table(
                ['ID', 'Nama', 'No. HP', 'Unit', 'Sumber'],
                $demoLeads->map(static fn (Lead $l): array => [
                    $l->id,
                    $l->customer_name,
                    $l->phone,
                    $l->vehicle_label,
                    $l->source?->value ?? (string) $l->source,
                ])->all(),
            );

            if ($this->confirm('Hapus Kelompok 2 (lead contoh DemoSeeder)?', false)) {
                $deletedLeads = Lead::query()->whereIn('id', $demoLeads->pluck('id'))->delete();
            }
        }

        $this->info(
            "Ringkasan penghapusan: {$deletedVehicles} unit, {$deletedPhotos} foto, {$deletedTransactions} transaksi, {$deletedLeads} lead.",
        );

        return self::SUCCESS;
    }
}
