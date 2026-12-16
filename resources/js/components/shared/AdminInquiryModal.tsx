import type { FormEvent } from 'react';
import { useEffect } from 'react';
import { useForm, usePage } from '@inertiajs/react';
import { Send } from 'lucide-react';
import {
  buildAdminWhatsAppUrl,
  buildVehiclePublicUrl,
  buildWhatsAppMessage,
  openWhatsAppRedirect,
} from '../../lib/format';
import type { InertiaSharedProps, PublicVehicle } from '../../types/showroom';
import { Button, Input, Modal, Textarea } from '../ui/primitives';

interface AdminInquiryModalProps {
  open: boolean;
  onClose: () => void;
  vehicle?: PublicVehicle | null;
}

interface InquiryFormData {
  customer_name: string;
  phone: string;
  vehicle_id: number | null;
  source: 'Website WA';
  notes: string;
  whatsapp_consent: boolean;
  website: string;
}

export function AdminInquiryModal({ open, onClose, vehicle }: AdminInquiryModalProps) {
  const { settings } = usePage<InertiaSharedProps>().props;
  const activeVehicleId = vehicle && vehicle.status !== 'SOLD' ? Number(vehicle.id) : null;

  const vehicleLabel = vehicle
    ? `${vehicle.brand} ${vehicle.model} ${vehicle.variant} (${vehicle.year})`
    : 'Konsultasi Umum Showroom';

  const defaultNotes = vehicle
    ? buildWhatsAppMessage(vehicle, undefined, settings.whatsappNumber, settings.address).message
    : 'Saya ingin konsultasi mengenai unit mobil bekas yang tersedia.';

  const { data, setData, post, processing, errors, reset, clearErrors } = useForm<InquiryFormData>({
    customer_name: '',
    phone: '',
    vehicle_id: activeVehicleId,
    source: 'Website WA',
    notes: defaultNotes,
    whatsapp_consent: false,
    website: '',
  });

  useEffect(() => {
    if (!open) return;
    clearErrors();
    setData((prev) => ({
      ...prev,
      vehicle_id: activeVehicleId,
      source: 'Website WA',
      notes: defaultNotes,
      whatsapp_consent: false,
      website: '',
    }));
  }, [open, activeVehicleId, defaultNotes]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submittedName = data.customer_name.trim();
    const submittedNotes = data.notes.trim();
    const vehicleUrl = vehicle ? buildVehiclePublicUrl(vehicle.slug) : '';
    const waMessage = [
      `Halo Admin ${settings.brandName},`,
      `Nama: ${submittedName}`,
      vehicle ? `Unit: ${vehicleLabel}` : null,
      submittedNotes ? `\n${submittedNotes}` : null,
      vehicleUrl ? `\nLink unit: ${vehicleUrl}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    const waUrl = buildAdminWhatsAppUrl(settings.whatsappNumber, waMessage);

    post('/inquiries', {
      preserveScroll: true,
      onSuccess: () => {
        reset('customer_name', 'phone', 'whatsapp_consent', 'website');
        clearErrors();
        onClose();
        openWhatsAppRedirect(waUrl);
      },
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Kirim Pesan ke Admin ${settings.brandName}`}
      subtitle={vehicle ? vehicleLabel : `${settings.brandName} Padang · Balasan via WhatsApp`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="sr-only" aria-hidden="true">
          <label htmlFor="inquiry-website">Website</label>
          <input
            id="inquiry-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={data.website}
            onChange={(e) => setData('website', e.target.value)}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="inquiry-name">Nama Anda *</label>
            <Input
              id="inquiry-name"
              required
              value={data.customer_name}
              onChange={(e) => setData('customer_name', e.target.value)}
              placeholder="Budi Santoso"
              aria-invalid={errors.customer_name ? 'true' : undefined}
            />
            {errors.customer_name && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                {errors.customer_name}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="inquiry-phone">No. WhatsApp Anda *</label>
            <Input
              id="inquiry-phone"
              required
              type="tel"
              value={data.phone}
              onChange={(e) => setData('phone', e.target.value)}
              placeholder="0812-xxxx-xxxx"
              aria-invalid={errors.phone ? 'true' : undefined}
            />
            {errors.phone && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                {errors.phone}
              </p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="inquiry-notes">Pesan untuk Admin *</label>
          <Textarea
            id="inquiry-notes"
            required
            rows={4}
            value={data.notes}
            onChange={(e) => setData('notes', e.target.value)}
            placeholder="Tulis pertanyaan soal kondisi unit, simulasi kredit, atau jadwal cek…"
            aria-invalid={errors.notes ? 'true' : undefined}
          />
          {errors.notes && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
              {errors.notes}
            </p>
          )}
        </div>

        <div>
          <label className="flex items-start gap-2.5 text-xs font-medium text-zinc-700 cursor-pointer select-none">
            <input
              type="checkbox"
              required
              checked={data.whatsapp_consent}
              onChange={(e) => setData('whatsapp_consent', e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-300 accent-[#0D0D0F]"
            />
            <span>Saya setuju dihubungi via WhatsApp oleh tim {settings.brandName} Padang.</span>
          </label>
          {errors.whatsapp_consent && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626] dark:text-red-400">
              {errors.whatsapp_consent}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" disabled={processing} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" disabled={processing}>
            <Send className="h-4 w-4" />
            {processing ? 'Mengirim...' : 'Kirim & Lanjut ke WhatsApp'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
