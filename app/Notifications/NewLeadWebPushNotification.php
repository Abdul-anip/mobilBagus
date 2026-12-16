<?php

namespace App\Notifications;

use App\Enums\LeadSource;
use App\Models\Lead;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Str;
use NotificationChannels\WebPush\WebPushChannel;
use NotificationChannels\WebPush\WebPushMessage;

class NewLeadWebPushNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /**
     * @var array<int, int>
     */
    public array $backoff = [10, 60];

    public function __construct(
        public readonly Lead $lead,
        public readonly int $burstCount = 1,
    ) {}

    /**
     * @return array<int, class-string>
     */
    public function via(object $notifiable): array
    {
        return [WebPushChannel::class];
    }

    public function toWebPush(object $notifiable, object $notification): WebPushMessage
    {
        if ($this->burstCount > 1) {
            return (new WebPushMessage)
                ->title("{$this->burstCount} Lead Baru Masuk — MOBILBAGUS Admin")
                ->icon('/icons/icon-192.png')
                ->badge('/icons/icon-192.png')
                ->body("Terbaru: {$this->lead->customer_name} ({$this->lead->vehicle_label}). Buka CRM untuk melihat semuanya.")
                ->data(['url' => '/admin/leads'])
                ->tag('mobilbagus-lead-summary');
        }

        $sourceLabel = $this->lead->source instanceof LeadSource
            ? $this->lead->source->value
            : (string) $this->lead->source;

        $detail = trim((string) $this->lead->notes);

        if ($detail === '' && $this->lead->offer_price !== null) {
            $detail = 'Penawaran Rp'.number_format((int) $this->lead->offer_price, 0, ',', '.');
        }

        $rawBody = $detail !== ''
            ? "{$this->lead->vehicle_label} · {$detail}"
            : $this->lead->vehicle_label;

        return (new WebPushMessage)
            ->title("Lead Baru ({$sourceLabel}) — {$this->lead->customer_name}")
            ->icon('/icons/icon-192.png')
            ->badge('/icons/icon-192.png')
            ->body(Str::limit($rawBody, 140))
            ->data(['url' => '/admin/leads'])
            ->tag("mobilbagus-lead-{$this->lead->id}");
    }
}
