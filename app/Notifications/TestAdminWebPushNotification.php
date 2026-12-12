<?php

namespace App\Notifications;

use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushChannel;
use NotificationChannels\WebPush\WebPushMessage;

class TestAdminWebPushNotification extends Notification
{
    /**
     * @return array<int, class-string>
     */
    public function via(object $notifiable): array
    {
        return [WebPushChannel::class];
    }

    public function toWebPush(object $notifiable, object $notification): WebPushMessage
    {
        return (new WebPushMessage)
            ->title('Notifikasi Uji Coba — MOBILBAGUS Admin')
            ->icon('/icons/icon-192.png')
            ->badge('/icons/icon-192.png')
            ->body('Perangkat Anda berhasil terhubung dengan Web Push MOBILBAGUS Padang.')
            ->data(['url' => '/admin/settings'])
            ->tag('mobilbagus-test-push');
    }
}
