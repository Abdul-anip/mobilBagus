import { useEffect, useState } from 'react';
import { usePage } from '@inertiajs/react';
import { Send } from 'lucide-react';
import { toast } from 'sonner';
import { buildWhatsAppMessage } from '../../lib/format';
import { notifyAdminDevice } from '../../lib/pwa';
import type { InertiaSharedProps, PublicVehicle } from '../../types/showroom';
import { Button, Input, Modal, Textarea } from '../ui/primitives';

interface AdminInquiryModalProps {
  open: boolean;
  onClose: () => void;
  vehicle?: PublicVehicle | null;
  onSubmitInquiry?: (payload: {
    customerName: string;
    phone: string;
    vehicleId?: string;
    vehicleLabel: string;
    notes: string;
  }) => void;
}

export function AdminInquiryModal({ open, onClose, vehicle, onSubmitInquiry }: AdminInquiryModalProps) {
  const { settings } = usePage<InertiaSharedProps>().props;
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');

  const vehicleLabel = vehicle
    ? `${vehicle.brand} ${vehicle.model} ${vehicle.variant} (${vehicle.year})`
    : 'Konsultasi Umum Showroom';

  useEffect(() => {
    if (!open) return;
    if (vehicle) {
      setMessage(buildWhatsAppMessage(vehicle, undefined, settings.whatsappNumber).message);
    } else {
      setMessage(
        `Halo ${settings.picName} (${settings.brandName}), saya ingin konsultasi mengenai unit mobil bekas yang tersedia.`,
      );
    }
  }, [open, vehicle, settings.brandName, settings.picName, settings.whatsappNumber]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customerName.trim();
    const cleanPhone = phone.trim();
    const cleanMessage = message.trim();
    if (!cleanName || !cleanPhone) return;

    if (onSubmitInquiry) {
      onSubmitInquiry({
        customerName: cleanName,
        phone: cleanPhone,
        vehicleId: vehicle?.id,
        vehicleLabel,
        notes: cleanMessage || `Pesan masuk untuk ${vehicleLabel}.`,
      });
    } else {
      await notifyAdminDevice({
        title: `Pesan Baru dari ${cleanName}`,
        body: `${vehicleLabel} · ${cleanMessage.slice(0, 120)}`,
        url: '/admin/leads',
        tag: `mobilbagus-lead-${Date.now()}`,
      });

      toast.success(
        `Pesan terkirim ke Dashboard Admin! ${settings.picName} akan menghubungi Anda via WhatsApp.`,
      );
    }

    setCustomerName('');
    setPhone('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Kirim Pesan ke Admin (${settings.picName})`}
      subtitle={vehicle ? vehicleLabel : `${settings.brandName} Padang · Balasan via WhatsApp`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">Nama Anda *</label>
            <Input
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="cth. Budi Santoso"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">No. WhatsApp Anda *</label>
            <Input
              required
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0812xxxx"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700">Pesan untuk Admin *</label>
          <Textarea
            required
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Tulis pertanyaan mengenai kondisi unit, simulasi kredit, atau jadwal cek unit..."
          />
        </div>

        <p className="text-[11px] leading-relaxed text-zinc-500">
          Pesan langsung masuk ke <strong>Web Admin</strong> beserta notifikasi perangkat. Admin kami akan
          menghubungi Anda kembali melalui nomor WhatsApp yang dicantumkan.
        </p>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary">
            <Send className="h-4 w-4" />
            Kirim Pesan ke Admin
          </Button>
        </div>
      </form>
    </Modal>
  );
}
