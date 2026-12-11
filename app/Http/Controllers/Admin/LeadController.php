<?php

namespace App\Http\Controllers\Admin;

use App\Data\AdminVehicleData;
use App\Enums\LeadSource;
use App\Enums\LeadStage;
use App\Enums\VehicleStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreLeadRequest;
use App\Http\Requests\UpdateLeadRequest;
use App\Models\Lead;
use App\Models\Vehicle;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class LeadController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('q', ''));

        $leadsQuery = Lead::query()
            ->with(['vehicle.photos'])
            ->latest('created_at')
            ->latest('id');

        if ($search !== '') {
            $pattern = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $search).'%';
            $leadsQuery->where(static function ($query) use ($pattern): void {
                $query
                    ->where('customer_name', 'ILIKE', $pattern)
                    ->orWhere('phone', 'ILIKE', $pattern)
                    ->orWhere('vehicle_label', 'ILIKE', $pattern);
            });
        }

        $leads = $leadsQuery
            ->limit(200)
            ->get()
            ->map(static function (Lead $lead): array {
                $vehicle = $lead->vehicle;
                $coverPhoto = $vehicle?->photos->first()
                    ? AdminVehicleData::resolvePhotoUrl($vehicle->photos->first()->path)
                    : '/cars/IMG_8462.PNG';

                return [
                    'id' => (string) $lead->id,
                    'customerName' => $lead->customer_name,
                    'phone' => $lead->phone,
                    'vehicleId' => $lead->vehicle_id !== null ? (string) $lead->vehicle_id : null,
                    'vehicleLabel' => $lead->vehicle_label,
                    'source' => $lead->source instanceof LeadSource ? $lead->source->value : (string) $lead->source,
                    'stage' => $lead->stage instanceof LeadStage ? $lead->stage->value : (string) $lead->stage,
                    'offerPrice' => $lead->offer_price,
                    'notes' => $lead->notes ?? '',
                    'createdAt' => $lead->created_at?->toIso8601String() ?? '',
                    'updatedAt' => $lead->updated_at?->toIso8601String() ?? '',
                    'vehicle' => $vehicle ? [
                        'id' => (string) $vehicle->id,
                        'slug' => $vehicle->slug,
                        'code' => $vehicle->code,
                        'title' => self::formatVehicleLabel($vehicle),
                        'photo' => $coverPhoto,
                        'priceCash' => (int) $vehicle->price_cash,
                        'status' => $vehicle->status?->value ?? (string) $vehicle->status,
                    ] : null,
                ];
            })
            ->values()
            ->all();

        $activeVehicles = Vehicle::query()
            ->with('photos')
            ->where('status', '!=', VehicleStatus::Sold->value)
            ->latest('created_at')
            ->latest('id')
            ->get()
            ->map(static function (Vehicle $vehicle): array {
                $firstPhoto = $vehicle->photos->first();

                return [
                    'id' => (string) $vehicle->id,
                    'label' => self::formatVehicleLabel($vehicle),
                    'slug' => $vehicle->slug,
                    'photo' => $firstPhoto
                        ? AdminVehicleData::resolvePhotoUrl($firstPhoto->path)
                        : '/cars/IMG_8462.PNG',
                    'status' => $vehicle->status?->value ?? (string) $vehicle->status,
                    'priceCash' => (int) $vehicle->price_cash,
                ];
            })
            ->values()
            ->all();

        return Inertia::render('admin/AdminLeadsPage', [
            'leads' => $leads,
            'activeVehicles' => $activeVehicles,
            'search' => $search,
        ]);
    }

    public function store(StoreLeadRequest $request): RedirectResponse
    {
        $validated = $request->validated();

        $vehicle = isset($validated['vehicle_id'])
            ? Vehicle::query()->find((int) $validated['vehicle_id'])
            : null;

        $vehicleLabel = $vehicle !== null
            ? self::formatVehicleLabel($vehicle)
            : 'Umum / Konsultasi';

        $notes = trim((string) ($validated['notes'] ?? ''));

        Lead::create([
            'customer_name' => $validated['customer_name'],
            'phone' => $validated['phone'],
            'vehicle_id' => $vehicle?->id,
            'vehicle_label' => $vehicleLabel,
            'source' => $validated['source'],
            'stage' => LeadStage::New,
            'offer_price' => $validated['offer_price'] ?? null,
            'notes' => $notes !== '' ? $notes : 'Lead masuk manual oleh admin.',
        ]);

        return back()->with('success', 'Lead baru ditambahkan ke pipeline.');
    }

    public function update(UpdateLeadRequest $request, Lead $lead): RedirectResponse
    {
        $validated = $request->validated();

        $updates = [
            'stage' => $validated['stage'],
        ];

        if (array_key_exists('notes', $validated)) {
            $updates['notes'] = trim((string) ($validated['notes'] ?? ''));
        }

        $lead->update($updates);

        return back()->with('success', "Lead {$lead->customer_name} berhasil diperbarui.");
    }

    private static function formatVehicleLabel(Vehicle $vehicle): string
    {
        $base = trim(implode(' ', array_filter([
            $vehicle->brand,
            $vehicle->model,
            $vehicle->variant,
        ])));

        return "{$base} ({$vehicle->year})";
    }
}
