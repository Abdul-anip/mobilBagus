<?php

namespace App\Http\Controllers\Admin;

use App\Data\AdminVehicleData;
use App\Enums\LeadSource;
use App\Enums\LeadStage;
use App\Enums\VehicleStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreLeadRequest;
use App\Http\Requests\UpdateLeadRequest;
use App\Models\AuditLog;
use App\Models\Lead;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class LeadController extends Controller
{
    public const LEADS_PER_PAGE = 24;

    public function index(Request $request): Response
    {
        /** @var User $viewer */
        $viewer = $request->user();
        abort_unless($viewer->canManageLeads(), 403);
        $search = trim((string) $request->query('q', ''));
        $rawStage = $request->query('stage');
        $stageFilter = is_string($rawStage) && LeadStage::tryFrom($rawStage) !== null ? $rawStage : null;

        $baseQuery = Lead::query();

        if ($search !== '') {
            $pattern = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $search).'%';
            $baseQuery->where(static function ($query) use ($pattern): void {
                $query
                    ->where('customer_name', 'ILIKE', $pattern)
                    ->orWhere('phone', 'ILIKE', $pattern)
                    ->orWhere('vehicle_label', 'ILIKE', $pattern);
            });
        }

        // Aggregate counts per stage across ALL matching leads (not capped at page size / 200).
        $rawCounts = (clone $baseQuery)
            ->select('stage')
            ->selectRaw('COUNT(*) AS total')
            ->groupBy('stage')
            ->pluck('total', 'stage');

        $stageCounts = [];
        $totalLeadsCount = 0;
        foreach (LeadStage::cases() as $case) {
            $count = (int) ($rawCounts[$case->value] ?? 0);
            $stageCounts[$case->value] = $count;
            $totalLeadsCount += $count;
        }

        $leadsQuery = (clone $baseQuery)
            ->with(['vehicle.photos'])
            ->latest('created_at')
            ->latest('id');

        if ($stageFilter !== null) {
            $leadsQuery->where('stage', $stageFilter);
        }

        $paginator = $leadsQuery
            ->paginate(self::LEADS_PER_PAGE)
            ->withQueryString();

        $leadItems = collect($paginator->items());
        $leadIds = $leadItems->pluck('id')->all();

        $historyByLeadId = $leadIds === []
            ? collect()
            : AuditLog::query()
                ->with('user:id,name')
                ->where('auditable_type', Lead::class)
                ->whereIn('auditable_id', $leadIds)
                ->latest('created_at')
                ->latest('id')
                ->get()
                ->groupBy('auditable_id');

        $leads = $leadItems
            ->map(static function (Lead $lead) use ($historyByLeadId): array {
                $vehicle = $lead->vehicle;
                $coverPhoto = $vehicle?->photos->first()
                    ? AdminVehicleData::resolvePhotoUrl($vehicle->photos->first()->path)
                    : null;

                $history = ($historyByLeadId->get($lead->id) ?? collect())
                    ->take(20)
                    ->map(static fn (AuditLog $log): array => [
                        'id' => (string) $log->id,
                        'action' => $log->action,
                        'actorName' => $log->user?->name ?? 'Sistem',
                        'before' => $log->before,
                        'after' => $log->after,
                        'createdAt' => $log->created_at?->toIso8601String() ?? '',
                    ])
                    ->values()
                    ->all();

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
                    'history' => $history,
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
                        : null,
                    'status' => $vehicle->status?->value ?? (string) $vehicle->status,
                    'priceCash' => (int) $vehicle->price_cash,
                ];
            })
            ->values()
            ->all();

        return Inertia::render('admin/AdminLeadsPage', [
            'leads' => $leads,
            'leadsPagination' => [
                'currentPage' => $paginator->currentPage(),
                'lastPage' => $paginator->lastPage(),
                'perPage' => $paginator->perPage(),
                'total' => $paginator->total(),
                'prevPageUrl' => $paginator->previousPageUrl(),
                'nextPageUrl' => $paginator->nextPageUrl(),
            ],
            'stageCounts' => $stageCounts,
            'totalLeadsCount' => $totalLeadsCount,
            'stageFilter' => $stageFilter,
            'activeVehicles' => $activeVehicles,
            'search' => $search,
            'canManageLeads' => $viewer->canManageLeads(),
            'canDeleteLeads' => $viewer->canDeleteLeads(),
        ]);
    }

    public function store(StoreLeadRequest $request): RedirectResponse
    {
        $validated = $request->validated();

        $vehicle = isset($validated['vehicle_id'])
            ? Vehicle::query()->find((int) $validated['vehicle_id'])
            : null;

        $confirmDuplicate = filter_var($validated['confirm_duplicate'] ?? false, FILTER_VALIDATE_BOOLEAN);

        if (! $confirmDuplicate) {
            $duplicateQuery = Lead::query()
                ->where('phone', $validated['phone'])
                ->whereNotIn('stage', [LeadStage::Deal->value, LeadStage::Cancelled->value]);

            if ($vehicle !== null) {
                $duplicateQuery->where('vehicle_id', $vehicle->id);
            } else {
                $duplicateQuery->whereNull('vehicle_id');
            }

            $existing = $duplicateQuery->latest('id')->first();
            if ($existing !== null) {
                $stageLabel = $existing->stage instanceof LeadStage ? $existing->stage->value : (string) $existing->stage;
                throw ValidationException::withMessages([
                    'duplicate_lead' => "Lead aktif dengan nomor {$existing->phone} untuk unit {$existing->vehicle_label} sudah ada ({$existing->customer_name}, tahap: {$stageLabel}).",
                ]);
            }
        }

        $vehicleLabel = $vehicle !== null
            ? self::formatVehicleLabel($vehicle)
            : 'Umum / Konsultasi';

        $notes = trim((string) ($validated['notes'] ?? ''));

        $lead = Lead::create([
            'customer_name' => $validated['customer_name'],
            'phone' => $validated['phone'],
            'vehicle_id' => $vehicle?->id,
            'vehicle_label' => $vehicleLabel,
            'source' => $validated['source'],
            'stage' => LeadStage::New,
            'offer_price' => $validated['offer_price'] ?? null,
            'notes' => $notes !== '' ? $notes : 'Lead masuk manual oleh admin.',
        ]);

        AuditLog::create([
            'user_id' => $request->user()?->id,
            'action' => 'lead.created',
            'auditable_type' => Lead::class,
            'auditable_id' => $lead->id,
            'before' => null,
            'after' => [
                'stage' => $lead->stage->value,
                'notes' => $lead->notes,
                'phone' => $lead->phone,
                'vehicle_label' => $lead->vehicle_label,
            ],
        ]);

        return back()->with('success', 'Lead baru ditambahkan ke pipeline.');
    }

    public function update(UpdateLeadRequest $request, Lead $lead): RedirectResponse
    {
        $validated = $request->validated();

        $before = [
            'customer_name' => $lead->customer_name,
            'phone' => $lead->phone,
            'vehicle_id' => $lead->vehicle_id,
            'vehicle_label' => $lead->vehicle_label,
            'source' => $lead->source instanceof LeadSource ? $lead->source->value : (string) $lead->source,
            'offer_price' => $lead->offer_price,
            'stage' => $lead->stage instanceof LeadStage ? $lead->stage->value : (string) $lead->stage,
            'notes' => $lead->notes ?? '',
        ];

        $updates = [
            'stage' => $validated['stage'],
        ];

        if (array_key_exists('customer_name', $validated)) {
            $updates['customer_name'] = $validated['customer_name'];
        }
        if (array_key_exists('phone', $validated)) {
            $updates['phone'] = $validated['phone'];
        }
        if (array_key_exists('source', $validated)) {
            $updates['source'] = $validated['source'];
        }
        if (array_key_exists('offer_price', $validated)) {
            $updates['offer_price'] = $validated['offer_price'];
        }
        if (array_key_exists('notes', $validated)) {
            $updates['notes'] = trim((string) ($validated['notes'] ?? ''));
        }
        if (array_key_exists('vehicle_id', $validated)) {
            $vehicle = $validated['vehicle_id'] !== null
                ? Vehicle::query()->find((int) $validated['vehicle_id'])
                : null;
            $updates['vehicle_id'] = $vehicle?->id;
            $updates['vehicle_label'] = $vehicle !== null
                ? self::formatVehicleLabel($vehicle)
                : 'Umum / Konsultasi';
        }

        $lead->update($updates);
        $lead->refresh()->load('vehicle');

        $after = [
            'customer_name' => $lead->customer_name,
            'phone' => $lead->phone,
            'vehicle_id' => $lead->vehicle_id,
            'vehicle_label' => $lead->vehicle_label,
            'source' => $lead->source instanceof LeadSource ? $lead->source->value : (string) $lead->source,
            'offer_price' => $lead->offer_price,
            'stage' => $lead->stage instanceof LeadStage ? $lead->stage->value : (string) $lead->stage,
            'notes' => $lead->notes ?? '',
        ];

        $changedBefore = [];
        $changedAfter = [];
        foreach ($after as $key => $value) {
            if (($before[$key] ?? null) !== $value) {
                $changedBefore[$key] = $before[$key] ?? null;
                $changedAfter[$key] = $value;
            }
        }

        if ($changedAfter !== []) {
            AuditLog::create([
                'user_id' => $request->user()?->id,
                'action' => 'lead.updated',
                'auditable_type' => Lead::class,
                'auditable_id' => $lead->id,
                'before' => $changedBefore,
                'after' => $changedAfter,
            ]);
        }

        $redirect = back()->with('success', "Lead {$lead->customer_name} berhasil diperbarui.");

        $movedToDeal = ($before['stage'] !== LeadStage::Deal->value) && ($after['stage'] === LeadStage::Deal->value);
        if ($movedToDeal && $lead->vehicle !== null && $lead->vehicle->status !== VehicleStatus::Sold) {
            $redirect->with('deal_prompt_vehicle', [
                'id' => (string) $lead->vehicle->id,
                'label' => $lead->vehicle_label,
                'buyerName' => $lead->customer_name,
                'buyerPhone' => $lead->phone,
                'offerPrice' => $lead->offer_price,
            ]);
        }

        return $redirect;
    }

    public function destroy(Request $request, Lead $lead): RedirectResponse
    {
        /** @var User $viewer */
        $viewer = $request->user();
        abort_unless($viewer->canDeleteLeads(), 403);

        $customerName = $lead->customer_name;

        AuditLog::create([
            'user_id' => $viewer->id,
            'action' => 'lead.deleted',
            'auditable_type' => Lead::class,
            'auditable_id' => $lead->id,
            'before' => [
                'customer_name' => $lead->customer_name,
                'phone' => $lead->phone,
                'vehicle_label' => $lead->vehicle_label,
                'stage' => $lead->stage instanceof LeadStage ? $lead->stage->value : (string) $lead->stage,
            ],
            'after' => null,
        ]);

        $lead->delete();

        return back()->with('success', "Lead {$customerName} berhasil dihapus.");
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
