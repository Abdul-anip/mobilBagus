<?php

namespace App\Http\Controllers\Customer;

use App\Enums\LeadSource;
use App\Enums\LeadStage;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreInquiryRequest;
use App\Http\Requests\StoreTestDriveRequest;
use App\Models\Lead;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use App\Notifications\NewLeadWebPushNotification;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;
use Throwable;

class LeadSubmissionController extends Controller
{
    private const IP_PHONE_MAX_ATTEMPTS = 3;

    private const IP_PHONE_DECAY_SECONDS = 900;

    private const DEDUPE_WINDOW_MINUTES = 60;

    private const PUSH_COOLDOWN_SECONDS = 60;

    public function storeInquiry(StoreInquiryRequest $request): RedirectResponse
    {
        $settings = ShowroomSetting::current();
        $validated = $request->validated();
        $source = LeadSource::from($validated['source'] ?? LeadSource::WebsiteWa->value);

        $successMessage = $source === LeadSource::FormNego
            ? "Penawaran terkirim! Tim {$settings->brand_name} akan segera menghubungi Anda via WhatsApp."
            : "Pesan terkirim ke Dashboard Admin! Tim {$settings->brand_name} akan menghubungi Anda via WhatsApp.";

        // Silent-drop bots that fill the hidden honeypot field.
        if (filled($validated['website'] ?? null)) {
            return back()->with('success', $successMessage);
        }

        $phone = (string) $validated['phone'];
        $vehicleId = isset($validated['vehicle_id']) ? (int) $validated['vehicle_id'] : null;

        $this->enforceIpPhoneRateLimit($request, $phone);

        if ($this->isRecentDuplicate($phone, $vehicleId)) {
            return back()->with(
                'success',
                "Permintaan Anda untuk unit ini sudah kami terima. Tim {$settings->brand_name} akan segera menghubungi Anda via WhatsApp.",
            );
        }

        $vehicle = $vehicleId !== null ? Vehicle::query()->find($vehicleId) : null;
        $vehicleLabel = $vehicle !== null
            ? $this->formatVehicleLabel($vehicle)
            : 'Konsultasi Umum Showroom';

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

        DB::transaction(function () use ($validated, $phone, $vehicle, $vehicleLabel, $source, $offerPrice, $notes): void {
            $lead = Lead::create([
                'customer_name' => $validated['customer_name'],
                'phone' => $phone,
                'vehicle_id' => $vehicle?->id,
                'vehicle_label' => $vehicleLabel,
                'source' => $source,
                'stage' => LeadStage::New,
                'offer_price' => $offerPrice,
                'notes' => $notes,
                'whatsapp_consent_at' => now(),
            ]);

            DB::afterCommit(fn () => $this->notifyActiveAdmins($lead));
        });

        return back()->with('success', $successMessage);
    }

    public function storeTestDrive(StoreTestDriveRequest $request): RedirectResponse
    {
        $validated = $request->validated();
        $successMessage = 'Jadwal cek unit terkirim! Tim kami akan segera mengonfirmasi via WhatsApp.';

        // Silent-drop bots that fill the hidden honeypot field.
        if (filled($validated['website'] ?? null)) {
            return back()->with('success', $successMessage);
        }

        $phone = (string) $validated['phone'];
        $vehicleId = (int) $validated['vehicle_id'];

        $this->enforceIpPhoneRateLimit($request, $phone);

        if ($this->isRecentDuplicate($phone, $vehicleId)) {
            return back()->with(
                'success',
                'Permintaan jadwal untuk unit ini sudah kami terima. Tim kami akan segera mengonfirmasi via WhatsApp.',
            );
        }

        $vehicle = Vehicle::query()->findOrFail($vehicleId);
        $extraNotes = trim((string) ($validated['notes'] ?? ''));
        $notes = "Jadwal cek unit {$validated['visit_date']} pukul {$validated['visit_time']}."
            .($extraNotes !== '' ? " {$extraNotes}" : '');

        DB::transaction(function () use ($validated, $phone, $vehicle, $notes): void {
            $lead = Lead::create([
                'customer_name' => $validated['customer_name'],
                'phone' => $phone,
                'vehicle_id' => $vehicle->id,
                'vehicle_label' => $this->formatVehicleLabel($vehicle),
                'source' => LeadSource::TestDrive,
                'stage' => LeadStage::VisitScheduled,
                'offer_price' => null,
                'notes' => $notes,
                'whatsapp_consent_at' => now(),
            ]);

            DB::afterCommit(fn () => $this->notifyActiveAdmins($lead));
        });

        return back()->with('success', $successMessage);
    }

    private function enforceIpPhoneRateLimit(Request $request, string $phone): void
    {
        $key = 'lead:ip-phone:'.$request->ip().'|'.$phone;

        if (RateLimiter::tooManyAttempts($key, self::IP_PHONE_MAX_ATTEMPTS)) {
            $minutes = max(1, (int) ceil(RateLimiter::availableIn($key) / 60));

            throw ValidationException::withMessages([
                'phone' => "Terlalu banyak pengiriman dari nomor ini. Coba lagi dalam {$minutes} menit.",
            ]);
        }

        RateLimiter::hit($key, self::IP_PHONE_DECAY_SECONDS);
    }

    private function isRecentDuplicate(string $phone, ?int $vehicleId): bool
    {
        return Lead::query()
            ->where('phone', $phone)
            ->when(
                $vehicleId !== null,
                static fn ($query) => $query->where('vehicle_id', $vehicleId),
                static fn ($query) => $query->whereNull('vehicle_id'),
            )
            ->where('created_at', '>=', now()->subMinutes(self::DEDUPE_WINDOW_MINUTES))
            ->exists();
    }

    private function formatVehicleLabel(Vehicle $vehicle): string
    {
        $name = trim(preg_replace('/\s+/', ' ', "{$vehicle->brand} {$vehicle->model} {$vehicle->variant}") ?? '');

        return "{$name} ({$vehicle->year})";
    }

    private function notifyActiveAdmins(Lead $lead): void
    {
        try {
            $activeAdmins = User::query()
                ->where('is_active', true)
                ->whereIn('role', [
                    UserRole::Owner->value,
                    UserRole::Finance->value,
                    UserRole::Sales->value,
                ])
                ->whereHas('pushSubscriptions')
                ->get();

            if ($activeAdmins->isEmpty()) {
                return;
            }

            $burstKey = 'admin-lead-push:burst';
            Cache::add($burstKey, 0, now()->addSeconds(self::PUSH_COOLDOWN_SECONDS));
            $count = (int) Cache::increment($burstKey);

            // Send immediate push for the 1st lead, a single summary push on the 2nd burst lead,
            // and suppress further pushes during the 60s fixed window to avoid flooding admins.
            if ($count === 1) {
                Notification::send($activeAdmins, new NewLeadWebPushNotification($lead, 1));
            } elseif ($count === 2) {
                Notification::send($activeAdmins, new NewLeadWebPushNotification($lead, $count));
            }
        } catch (Throwable $exception) {
            report($exception);
        }
    }
}
