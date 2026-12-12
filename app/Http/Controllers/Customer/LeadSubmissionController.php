<?php

namespace App\Http\Controllers\Customer;

use App\Enums\LeadSource;
use App\Enums\LeadStage;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreInquiryRequest;
use App\Http\Requests\StoreTestDriveRequest;
use App\Models\Lead;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use App\Notifications\NewLeadWebPushNotification;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Throwable;

class LeadSubmissionController extends Controller
{
    public function storeInquiry(StoreInquiryRequest $request): RedirectResponse
    {
        $validated = $request->validated();
        $vehicle = isset($validated['vehicle_id'])
            ? Vehicle::query()->find($validated['vehicle_id'])
            : null;

        $vehicleLabel = $vehicle !== null
            ? $this->formatVehicleLabel($vehicle)
            : 'Konsultasi Umum Showroom';

        $source = LeadSource::from($validated['source'] ?? LeadSource::WebsiteWa->value);
        $offerPrice = $source === LeadSource::FormNego && isset($validated['offer_price'])
            ? (int) $validated['offer_price']
            : null;

        $notes = trim((string) ($validated['notes'] ?? ''));

        if ($source === LeadSource::FormNego && $offerPrice !== null) {
            $formattedOffer = 'Rp'.number_format($offerPrice, 0, ',', '.');

            if (! str_contains($notes, $formattedOffer)) {
                $notes = $notes !== ''
                    ? "Ajukan penawaran {$formattedOffer}. {$notes}"
                    : "Ajukan penawaran {$formattedOffer}.";
            }
        }

        DB::transaction(function () use ($validated, $vehicle, $vehicleLabel, $source, $offerPrice, $notes): void {
            $lead = Lead::create([
                'customer_name' => $validated['customer_name'],
                'phone' => $validated['phone'],
                'vehicle_id' => $vehicle?->id,
                'vehicle_label' => $vehicleLabel,
                'source' => $source,
                'stage' => LeadStage::New,
                'offer_price' => $offerPrice,
                'notes' => $notes,
            ]);

            DB::afterCommit(fn () => $this->notifyActiveAdmins($lead));
        });

        $settings = ShowroomSetting::current();

        $message = $source === LeadSource::FormNego
            ? "Penawaran terkirim! {$settings->pic_name} akan segera menghubungi Anda via WhatsApp."
            : "Pesan terkirim ke Dashboard Admin! {$settings->pic_name} akan menghubungi Anda via WhatsApp.";

        return back()->with('success', $message);
    }

    public function storeTestDrive(StoreTestDriveRequest $request): RedirectResponse
    {
        $validated = $request->validated();
        $vehicle = Vehicle::query()->findOrFail($validated['vehicle_id']);
        $extraNotes = trim((string) ($validated['notes'] ?? ''));
        $notes = "Jadwal cek unit {$validated['visit_date']} pukul {$validated['visit_time']}."
            .($extraNotes !== '' ? " {$extraNotes}" : '');

        DB::transaction(function () use ($validated, $vehicle, $notes): void {
            $lead = Lead::create([
                'customer_name' => $validated['customer_name'],
                'phone' => $validated['phone'],
                'vehicle_id' => $vehicle->id,
                'vehicle_label' => $this->formatVehicleLabel($vehicle),
                'source' => LeadSource::TestDrive,
                'stage' => LeadStage::VisitScheduled,
                'offer_price' => null,
                'notes' => $notes,
            ]);

            DB::afterCommit(fn () => $this->notifyActiveAdmins($lead));
        });

        return back()->with('success', 'Jadwal cek unit terkirim! Tim kami akan segera mengonfirmasi via WhatsApp.');
    }

    private function formatVehicleLabel(Vehicle $vehicle): string
    {
        $name = trim(preg_replace('/\s+/', ' ', "{$vehicle->brand} {$vehicle->model} {$vehicle->variant}") ?? '');

        return "{$name} ({$vehicle->year})";
    }

    private function notifyActiveAdmins(Lead $lead): void
    {
        try {
            $activeAdmins = User::query()->where('is_active', true)->get();

            if ($activeAdmins->isNotEmpty()) {
                Notification::send($activeAdmins, new NewLeadWebPushNotification($lead));
            }
        } catch (Throwable $exception) {
            report($exception);
        }
    }
}
