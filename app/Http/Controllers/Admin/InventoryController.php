<?php

namespace App\Http\Controllers\Admin;

use App\Actions\Inventory\MarkVehicleSoldAction;
use App\Actions\Inventory\RevertVehicleSoldAction;
use App\Actions\Inventory\SyncVehiclePhotosAction;
use App\Data\AdminVehicleData;
use App\Enums\BodyType;
use App\Enums\FuelType;
use App\Enums\VehicleStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\MarkVehicleSoldRequest;
use App\Http\Requests\RevertVehicleSoldRequest;
use App\Http\Requests\StoreVehicleRequest;
use App\Http\Requests\UpdateVehicleRequest;
use App\Models\Lead;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehicleTemplate;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class InventoryController extends Controller
{
    public function index(Request $request): Response
    {
        /** @var User $viewer */
        $viewer = $request->user();

        $vehicles = Vehicle::query()
            ->with(['photos', 'activeTransaction'])
            ->withCount('leads')
            ->latest('created_at')
            ->latest('id')
            ->get()
            ->map(static fn (Vehicle $vehicle): array => AdminVehicleData::fromModel($vehicle, $viewer))
            ->values()
            ->all();

        return Inertia::render('admin/AdminInventoryPage', [
            'vehicles' => $vehicles,
            'vehicleTemplates' => VehicleTemplate::cachedList(),
        ]);
    }

    public function show(Request $request, Vehicle $vehicle): Response
    {
        /** @var User $viewer */
        $viewer = $request->user();

        $canViewLeads = $viewer->canManageLeads();

        $relations = ['photos', 'activeTransaction'];
        if ($canViewLeads) {
            $relations['leads'] = static fn ($query) => $query->latest('created_at');
        }
        $vehicle->load($relations);

        $relatedLeads = $canViewLeads
            ? $vehicle->leads
                ->map(static fn (Lead $lead): array => [
                    'id' => (string) $lead->id,
                    'customerName' => $lead->customer_name,
                    'phone' => $lead->phone,
                    'vehicleId' => $lead->vehicle_id !== null ? (string) $lead->vehicle_id : null,
                    'vehicleLabel' => $lead->vehicle_label,
                    'source' => $lead->source?->value ?? (string) $lead->source,
                    'stage' => $lead->stage?->value ?? (string) $lead->stage,
                    'offerPrice' => $lead->offer_price,
                    'notes' => $lead->notes ?? '',
                    'createdAt' => $lead->created_at?->toIso8601String() ?? '',
                    'updatedAt' => $lead->updated_at?->toIso8601String() ?? '',
                ])
                ->values()
                ->all()
            : [];

        return Inertia::render('admin/AdminVehicleDetailPage', [
            'vehicle' => AdminVehicleData::fromModel($vehicle, $viewer),
            'relatedLeads' => $relatedLeads,
            'vehicleTemplates' => VehicleTemplate::cachedList(),
        ]);
    }

    public function store(
        StoreVehicleRequest $request,
        SyncVehiclePhotosAction $syncPhotos,
    ): RedirectResponse {
        /** @var User $viewer */
        $viewer = $request->user();
        $validated = $request->validated();

        $brand = trim((string) $validated['brand']);
        $model = trim((string) $validated['model']);
        $variant = trim((string) ($validated['variant'] ?? ''));
        $year = (int) $validated['year'];

        [$checklist, $inspectionScore] = self::normalizeChecklist($validated['inspection_checklist'] ?? []);

        $highlights = array_values($validated['highlights'] ?? []);
        $description = trim((string) ($validated['description'] ?? ''));

        $newFiles = $request->file('new_photos', []);
        $primaryKey = $validated['primary_photo_key'] ?? null;

        self::runWithUniqueRetry(function () use (
            $viewer,
            $validated,
            $brand,
            $model,
            $variant,
            $year,
            $checklist,
            $inspectionScore,
            $highlights,
            $description,
            $newFiles,
            $primaryKey,
            $syncPhotos,
        ): void {
            DB::transaction(function () use (
                $viewer,
                $validated,
                $brand,
                $model,
                $variant,
                $year,
                $checklist,
                $inspectionScore,
                $highlights,
                $description,
                $newFiles,
                $primaryKey,
                $syncPhotos,
            ): void {
                $vehicle = Vehicle::create([
                    'code' => self::generateUniqueCode(),
                    'slug' => self::generateUniqueSlug($brand, $model, $year),
                    'brand' => $brand,
                    'model' => $model,
                    'variant' => $variant,
                    'year' => $year,
                    'transmission' => $validated['transmission'],
                    'fuel_type' => $validated['fuel_type'] ?? FuelType::Bensin->value,
                    'body_type' => $validated['body_type'] ?? BodyType::Mpv->value,
                    'mileage_km' => (int) ($validated['mileage_km'] ?? 0),
                    'color' => filled($validated['color'] ?? null) ? trim((string) $validated['color']) : '-',
                    'plate_code' => Vehicle::normalizePlateCode((string) $validated['plate_code']),
                    'plate_region' => filled($validated['plate_region'] ?? null) ? trim((string) $validated['plate_region']) : '',
                    'tax_status' => $validated['tax_status'],
                    'tax_expiry' => $validated['tax_expiry'] ?? null,
                    'price_cash' => (int) $validated['price_cash'],
                    'purchase_cost' => $viewer->canViewFinancialCosts() && array_key_exists('purchase_cost', $validated) && $validated['purchase_cost'] !== null
                        ? (int) $validated['purchase_cost']
                        : null,
                    'reconditioning_cost' => $viewer->canViewFinancialCosts() ? (int) ($validated['reconditioning_cost'] ?? 0) : 0,
                    'credit_min_dp' => isset($validated['credit_min_dp']) ? (int) $validated['credit_min_dp'] : null,
                    'credit_installment' => isset($validated['credit_installment']) ? (int) $validated['credit_installment'] : null,
                    'credit_tenor' => isset($validated['credit_tenor']) ? (int) $validated['credit_tenor'] : null,
                    'credit_insurance' => $validated['credit_insurance'] ?? null,
                    'status' => $validated['status'],
                    'acquired_at' => $validated['acquired_at'] ?? now()->toDateString(),
                    'inspection_score' => $inspectionScore,
                    'inspection_checklist' => $checklist,
                    'highlights' => $highlights,
                    'description' => $description,
                    'featured' => (bool) ($validated['featured'] ?? false),
                ]);

                if (is_array($newFiles) && $newFiles !== []) {
                    $syncPhotos->execute($vehicle, [], $newFiles, $primaryKey);
                }

                DB::afterCommit(static fn () => VehicleTemplate::recordFromVehicle($vehicle));
            });
        });

        $isReady = $validated['status'] === VehicleStatus::Ready->value;
        $statusLabel = str_replace('_', ' ', (string) $validated['status']);
        $message = $isReady
            ? ($inspectionScore > 0
                ? "Unit ditambahkan (Skor Kondisi {$inspectionScore}/100) & langsung tayang!"
                : 'Unit baru berhasil ditambahkan & langsung tayang!')
            : "Unit baru berhasil ditambahkan dengan status {$statusLabel}.";

        return redirect()
            ->route('admin.inventory.index')
            ->with('success', $message);
    }

    public function update(
        UpdateVehicleRequest $request,
        Vehicle $vehicle,
        SyncVehiclePhotosAction $syncPhotos,
    ): RedirectResponse {
        if ($vehicle->status === VehicleStatus::Sold) {
            return back()->with(
                'error',
                'Unit yang sudah terjual tidak dapat diubah melalui form stok. Gunakan Edit Transaksi atau Batalkan SOLD.',
            );
        }

        /** @var User $viewer */
        $viewer = $request->user();
        $validated = $request->validated();

        $attributes = [
            'brand' => trim((string) $validated['brand']),
            'model' => trim((string) $validated['model']),
            'variant' => trim((string) ($validated['variant'] ?? '')),
            'year' => (int) $validated['year'],
            'transmission' => $validated['transmission'],
            'tax_status' => $validated['tax_status'],
            'status' => $viewer->can('updateStatus', $vehicle)
                ? $validated['status']
                : $vehicle->status->value,
            'price_cash' => (int) $validated['price_cash'],
            'credit_min_dp' => array_key_exists('credit_min_dp', $validated)
                ? ($validated['credit_min_dp'] !== null ? (int) $validated['credit_min_dp'] : null)
                : $vehicle->credit_min_dp,
            'credit_installment' => array_key_exists('credit_installment', $validated)
                ? ($validated['credit_installment'] !== null ? (int) $validated['credit_installment'] : null)
                : $vehicle->credit_installment,
            'credit_tenor' => array_key_exists('credit_tenor', $validated)
                ? ($validated['credit_tenor'] !== null ? (int) $validated['credit_tenor'] : null)
                : $vehicle->credit_tenor,
            'credit_insurance' => array_key_exists('credit_insurance', $validated)
                ? $validated['credit_insurance']
                : $vehicle->credit_insurance?->value,
        ];

        if ($viewer->canViewFinancialCosts()) {
            if (array_key_exists('purchase_cost', $validated)) {
                $attributes['purchase_cost'] = $validated['purchase_cost'] !== null
                    ? (int) $validated['purchase_cost']
                    : null;
            }
            if (array_key_exists('reconditioning_cost', $validated)) {
                $attributes['reconditioning_cost'] = (int) ($validated['reconditioning_cost'] ?? 0);
            }
        }

        if (filled($validated['body_type'] ?? null)) {
            $attributes['body_type'] = $validated['body_type'];
        }
        if (filled($validated['fuel_type'] ?? null)) {
            $attributes['fuel_type'] = $validated['fuel_type'];
        }
        if (array_key_exists('mileage_km', $validated) && $validated['mileage_km'] !== null) {
            $attributes['mileage_km'] = (int) $validated['mileage_km'];
        }
        if (filled($validated['color'] ?? null)) {
            $attributes['color'] = trim((string) $validated['color']);
        }
        if (filled($validated['plate_code'] ?? null)) {
            $attributes['plate_code'] = Vehicle::normalizePlateCode((string) $validated['plate_code']);
        }
        if (filled($validated['plate_region'] ?? null)) {
            $attributes['plate_region'] = trim((string) $validated['plate_region']);
        }
        if (array_key_exists('tax_expiry', $validated)) {
            $attributes['tax_expiry'] = $validated['tax_expiry'];
        }
        if (array_key_exists('acquired_at', $validated) && $validated['acquired_at'] !== null) {
            $attributes['acquired_at'] = $validated['acquired_at'];
        }
        if (array_key_exists('featured', $validated) && $validated['featured'] !== null) {
            $attributes['featured'] = (bool) $validated['featured'];
        }
        if (array_key_exists('highlights', $validated) && is_array($validated['highlights'])) {
            $attributes['highlights'] = array_values($validated['highlights']);
        }
        if (array_key_exists('description', $validated)) {
            $attributes['description'] = trim((string) ($validated['description'] ?? ''));
        }
        if (array_key_exists('inspection_checklist', $validated) && is_array($validated['inspection_checklist'])) {
            [$checklist, $inspectionScore] = self::normalizeChecklist($validated['inspection_checklist']);
            $attributes['inspection_checklist'] = $checklist;
            $attributes['inspection_score'] = $inspectionScore;
        }

        $shouldSyncPhotos = $request->hasAny(['kept_photo_ids', 'new_photos', 'primary_photo_key', 'sync_photos'])
            || $request->hasFile('new_photos');

        $keptPhotoIds = is_array($request->input('kept_photo_ids')) ? $request->input('kept_photo_ids') : [];
        $newFiles = $request->file('new_photos', []);
        $primaryKey = $validated['primary_photo_key'] ?? null;

        DB::transaction(function () use (
            $vehicle,
            $attributes,
            $shouldSyncPhotos,
            $keptPhotoIds,
            $newFiles,
            $primaryKey,
            $syncPhotos,
        ): void {
            $vehicle->update($attributes);

            if ($shouldSyncPhotos) {
                $syncPhotos->execute(
                    $vehicle,
                    $keptPhotoIds,
                    is_array($newFiles) ? $newFiles : [],
                    $primaryKey,
                );
            }

            DB::afterCommit(static fn () => VehicleTemplate::recordFromVehicle($vehicle));
        });

        return back()->with('success', 'Data unit diperbarui & tersinkron ke Web Pelanggan.');
    }

    public function updateStatus(Request $request, Vehicle $vehicle): RedirectResponse
    {
        Gate::authorize('updateStatus', $vehicle);

        if ($vehicle->status === VehicleStatus::Sold) {
            return back()->with(
                'error',
                'Unit yang sudah terjual tidak dapat diubah statusnya langsung. Gunakan Batalkan SOLD.',
            );
        }

        $validated = $request->validate([
            'status' => [
                'required',
                Rule::in([
                    VehicleStatus::Ready->value,
                    VehicleStatus::ComingSoon->value,
                    VehicleStatus::Booked->value,
                ]),
            ],
        ], [
            'status.in' => 'Status cepat hanya boleh READY, COMING SOON, atau BOOKED.',
        ]);

        if ($validated['status'] === VehicleStatus::Ready->value && ! $vehicle->photos()->exists()) {
            throw ValidationException::withMessages([
                'status' => 'Unit belum memiliki foto. Unggah minimal 1 foto sebelum mengubah status ke READY.',
            ]);
        }

        $vehicle->update(['status' => $validated['status']]);

        $label = str_replace('_', ' ', (string) $validated['status']);

        return back()->with(
            'success',
            "Status {$vehicle->model} diubah ke {$label} (sinkron ke Web Pelanggan).",
        );
    }

    public function markSold(
        MarkVehicleSoldRequest $request,
        Vehicle $vehicle,
        MarkVehicleSoldAction $markSold,
    ): RedirectResponse {
        $transaction = $markSold->execute($vehicle, $request->validated());

        return back()->with(
            'success',
            "Unit {$transaction->vehicle_label} berhasil ditandai SOLD kepada {$transaction->buyer_name}.",
        );
    }

    public function revertSold(
        RevertVehicleSoldRequest $request,
        Vehicle $vehicle,
        RevertVehicleSoldAction $revertSold,
    ): RedirectResponse {
        $transaction = $revertSold->execute($vehicle, (string) $request->validated('void_reason'), $request->user());

        return back()->with(
            'success',
            "Status SOLD untuk {$transaction->vehicle_label} dibatalkan dan unit kembali READY.",
        );
    }

    public function destroy(Vehicle $vehicle): RedirectResponse
    {
        Gate::authorize('delete', $vehicle);

        if ($vehicle->status === VehicleStatus::Sold) {
            return back()->with(
                'error',
                'Unit yang sudah terjual tidak dapat dihapus agar riwayat transaksi tetap utuh.',
            );
        }

        $label = trim("{$vehicle->brand} {$vehicle->model}");
        $vehicle->delete();

        return redirect()
            ->route('admin.inventory.index')
            ->with('success', "Unit {$label} berhasil dihapus dari inventaris aktif.");
    }

    /**
     * Normalize QC checklist against canonical server-whitelisted categories and compute
     * an honest score divided across ALL mandatory categories (never only filled ones).
     *
     * @param  array<int, array<string, mixed>>  $rawChecklist
     * @return array{0: array<int, array<string, mixed>>, 1: int}
     */
    public static function normalizeChecklist(array $rawChecklist): array
    {
        if ($rawChecklist === []) {
            return [[], 0];
        }

        $submittedByKey = [];
        foreach ($rawChecklist as $item) {
            $key = (string) ($item['key'] ?? '');
            if (array_key_exists($key, Vehicle::INSPECTION_CATEGORIES)) {
                $submittedByKey[$key] = $item;
            }
        }

        $normalized = [];
        $totalScore = 0;
        $checkedCount = 0;
        $totalCategories = count(Vehicle::INSPECTION_CATEGORIES);

        foreach (Vehicle::INSPECTION_CATEGORIES as $key => $canonicalLabel) {
            $item = $submittedByKey[$key] ?? null;
            $score = $item !== null ? max(0, min(100, (int) ($item['score'] ?? 0))) : 0;
            if ($score > 0) {
                $checkedCount++;
            }
            $totalScore += $score;

            $normalized[] = [
                'key' => $key,
                'label' => $canonicalLabel,
                'score' => $score,
                'status' => $score >= 85 ? 'Lulus' : 'Perlu Perhatian',
                'notes' => $item !== null ? trim((string) ($item['notes'] ?? '')) : '',
            ];
        }

        $average = $checkedCount > 0
            ? (int) round($totalScore / $totalCategories)
            : 0;

        return [$normalized, $average];
    }

    /**
     * Retry vehicle creation when concurrent requests hit a unique constraint on code or slug.
     *
     * @template T
     *
     * @param  callable(): T  $callback
     * @return T
     */
    public static function runWithUniqueRetry(callable $callback, int $maxAttempts = 5): mixed
    {
        $attempt = 0;

        while (true) {
            $attempt++;

            try {
                return $callback();
            } catch (UniqueConstraintViolationException $e) {
                if ($attempt >= $maxAttempts) {
                    throw $e;
                }
            } catch (QueryException $e) {
                $sqlState = (string) ($e->errorInfo[0] ?? $e->getCode());
                if ($sqlState !== '23505' || $attempt >= $maxAttempts) {
                    throw $e;
                }
            }
        }
    }

    private static function generateUniqueCode(): string
    {
        $year = now()->format('Y');
        $prefix = "MB-{$year}-";

        $existingCodes = Vehicle::withTrashed()
            ->where('code', 'like', "{$prefix}%")
            ->pluck('code');

        $maxSeq = 0;
        foreach ($existingCodes as $code) {
            if (preg_match('/^MB-\d{4}-(\d+)$/', $code, $matches) === 1) {
                $maxSeq = max($maxSeq, (int) $matches[1]);
            }
        }

        do {
            $maxSeq++;
            $candidate = sprintf('%s%03d', $prefix, $maxSeq);
        } while (Vehicle::withTrashed()->where('code', $candidate)->exists());

        return $candidate;
    }

    private static function generateUniqueSlug(string $brand, string $model, int $year): string
    {
        $base = Str::slug("{$brand}-{$model}-{$year}");

        do {
            $candidate = $base.'-'.strtolower(Str::random(4));
        } while (Vehicle::withTrashed()->where('slug', $candidate)->exists());

        return $candidate;
    }
}
