import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellRing,
  Download,
  Moon,
  Phone,
  RotateCcw,
  Save,
  Share2,
  Smartphone,
  Store,
  Sun,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getDeferredInstallPrompt,
  getNotificationStatus,
  isStandalonePwa,
  notifyAdminDevice,
  requestNotificationPermission,
  subscribeInstallPrompt,
  triggerPwaInstall,
  type NotificationStatus,
} from '../../lib/pwa';
import { useShowroom } from '../../store/ShowroomContext';
import { Button, Card, Input, Modal } from '../../components/ui/primitives';

type ActiveSection = 'profile' | 'contact' | 'social' | 'notifications' | null;

function SettingsRow({
  icon,
  label,
  subtitle,
  value,
  valueTone = 'muted',
  danger = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  subtitle?: string;
  value?: string;
  valueTone?: 'muted' | 'positive' | 'warning';
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[58px] w-full items-center justify-between gap-4 px-5 py-3.5 text-left touch-manipulation transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0D0D0F]/20 dark:hover:bg-zinc-800/60 dark:focus-visible:ring-white/20 cursor-pointer"
    >
      <span className="flex min-w-0 items-center gap-4">
        <span
          aria-hidden="true"
          className={
            danger
              ? 'flex h-6 w-6 shrink-0 items-center justify-center text-red-600 dark:text-red-400'
              : 'flex h-6 w-6 shrink-0 items-center justify-center text-zinc-700 dark:text-zinc-300'
          }
        >
          {icon}
        </span>
        <span className="min-w-0">
          <span
            className={
              danger
                ? 'block text-sm font-semibold leading-snug text-red-600 dark:text-red-400'
                : 'block text-sm font-semibold leading-snug text-zinc-900 dark:text-white'
            }
          >
            {label}
          </span>
          {subtitle && (
            <span className="mt-0.5 block break-words text-xs font-medium leading-snug text-zinc-500 dark:text-zinc-400">
              {subtitle}
            </span>
          )}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2.5">
        {value && (
          <span
            className={
              valueTone === 'positive'
                ? 'text-xs font-semibold text-emerald-700 dark:text-emerald-400'
                : valueTone === 'warning'
                  ? 'text-xs font-semibold text-amber-700 dark:text-amber-400'
                  : 'text-xs font-medium text-zinc-400 dark:text-zinc-500'
            }
          >
            {value}
          </span>
        )}
        <ArrowRight
          className={
            danger
              ? 'h-4 w-4 shrink-0 text-red-400'
              : 'h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500'
          }
          aria-hidden="true"
        />
      </span>
    </button>
  );
}

export function AdminSettingsPage() {
  const { state, dispatch } = useShowroom();
  const [form, setForm] = useState(state.settings);
  const [activeSection, setActiveSection] = useState<ActiveSection>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const [notifStatus, setNotifStatus] = useState<NotificationStatus>(() => getNotificationStatus());
  const [canInstall, setCanInstall] = useState(() => Boolean(getDeferredInstallPrompt()));
  const [standalone, setStandalone] = useState(() => isStandalonePwa());

  useEffect(() => {
    setForm(state.settings);
  }, [state.settings]);

  useEffect(() => {
    setStandalone(isStandalonePwa());
    return subscribeInstallPrompt(() => {
      setCanInstall(Boolean(getDeferredInstallPrompt()));
      setStandalone(isStandalonePwa());
    });
  }, []);

  const openSection = (section: Exclude<ActiveSection, null>) => {
    setForm(state.settings);
    setActiveSection(section);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    dispatch({
      type: 'UPDATE_SETTINGS',
      payload: {
        ...form,
        brandName: form.brandName.trim(),
        picName: form.picName.trim(),
        address: form.address.trim(),
        whatsappNumber: form.whatsappNumber.replace(/\D/g, ''),
        whatsappDisplay: form.whatsappDisplay.trim(),
        operatingHours: form.operatingHours.trim(),
        instagramHandle: form.instagramHandle.trim(),
        tiktokHandle: form.tiktokHandle.trim(),
        mapsUrl: form.mapsUrl.trim(),
      },
    });
    setActiveSection(null);
    toast.success('Pengaturan showroom diperbarui & tersinkron ke Web Pelanggan!');
  };

  const handleEnableNotifications = async () => {
    const permission = await requestNotificationPermission();
    setNotifStatus(permission);
    if (permission === 'granted') {
      toast.success('Notifikasi perangkat aktif! Pesan pelanggan akan memunculkan alert OS.');
    } else if (permission === 'denied') {
      toast.error('Izin notifikasi ditolak browser. Aktifkan lewat pengaturan situs di browser.');
    } else {
      toast.info('Browser tidak mendukung Notification API.');
    }
  };

  const handleInstallPwa = async () => {
    if (standalone) {
      toast.info('MOBILBAGUS Admin sudah berjalan sebagai aplikasi PWA.');
      return;
    }
    const outcome = await triggerPwaInstall();
    if (outcome === 'accepted') {
      toast.success('MOBILBAGUS Admin sedang dipasang sebagai aplikasi PWA.');
    } else if (outcome === 'unavailable') {
      toast.info('Gunakan menu browser (Install App / Add to Home Screen) untuk memasang PWA.');
    }
  };

  const handleSimulatePush = async () => {
    let permission = getNotificationStatus();
    if (permission === 'default') {
      permission = await requestNotificationPermission();
      setNotifStatus(permission);
    }

    dispatch({
      type: 'CREATE_LEAD',
      payload: {
        customerName: 'Simulasi Pelanggan',
        phone: '0812-3456-7890',
        vehicleLabel: 'Honda CR-V 1.5 Turbo Prestige (2021)',
        source: 'Website WA',
        notes: 'Simulasi pesan masuk dari web pelanggan untuk uji notifikasi PWA Admin.',
      },
    });

    const sent = await notifyAdminDevice({
      title: 'Pesan Baru — Simulasi Pelanggan',
      body: 'Tertarik Honda CR-V 1.5 Turbo Prestige (2021). Klik untuk buka Leads & hubungi via WA.',
      url: '/admin/leads',
      tag: `sim-${Date.now()}`,
    });

    if (sent) {
      toast.success('Notifikasi OS berhasil dikirim melalui Service Worker!');
    } else {
      toast.warning('Lead tercatat di Dashboard, namun izin notifikasi OS belum aktif.');
    }
  };

  const notifLabel =
    notifStatus === 'granted'
      ? 'Aktif'
      : notifStatus === 'denied'
        ? 'Diblokir'
        : notifStatus === 'unsupported'
          ? 'Tidak Didukung'
          : 'Belum Aktif';

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-8">
      {/* Profile Header Card */}
      <Card className="flex items-center gap-4 px-5 py-4 sm:py-5">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0D0D0F] p-2.5 ring-1 ring-zinc-200 dark:ring-zinc-700">
          <img
            src="/mobilbagus-logo.png"
            alt={state.settings.brandName}
            width={40}
            height={40}
            className="h-full w-full object-contain"
          />
        </div>
        <div className="min-w-0">
          <h1 className="truncate font-display text-lg font-extrabold leading-snug text-zinc-900 dark:text-white">
            {state.settings.brandName}
          </h1>
          <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
            PIC: {state.settings.picName} · {state.settings.whatsappDisplay}
          </p>
        </div>
      </Card>

      {/* Group 1: Showroom */}
      <section className="space-y-2">
        <h2 className="px-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400">Showroom</h2>
        <Card className="divide-y divide-zinc-100 overflow-hidden dark:divide-zinc-800">
          <SettingsRow
            icon={<Store className="h-5 w-5" />}
            label="Profil & Identitas"
            subtitle={`PIC: ${state.settings.picName}`}
            onClick={() => openSection('profile')}
          />
          <SettingsRow
            icon={<Phone className="h-5 w-5" />}
            label="Kontak WA & Lokasi Maps"
            subtitle={state.settings.whatsappDisplay}
            onClick={() => openSection('contact')}
          />
          <SettingsRow
            icon={<Share2 className="h-5 w-5" />}
            label="Sosial Media"
            subtitle={state.settings.instagramHandle}
            onClick={() => openSection('social')}
          />
        </Card>
      </section>

      {/* Group 2: Aplikasi & Perangkat */}
      <section className="space-y-2">
        <h2 className="px-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Aplikasi & Perangkat
        </h2>
        <Card className="divide-y divide-zinc-100 overflow-hidden dark:divide-zinc-800">
          <SettingsRow
            icon={<Bell className="h-5 w-5" />}
            label="Notifikasi Perangkat"
            value={notifLabel}
            valueTone={notifStatus === 'granted' ? 'positive' : 'warning'}
            onClick={() => openSection('notifications')}
          />
          <SettingsRow
            icon={<Smartphone className="h-5 w-5" />}
            label="Aplikasi PWA Admin"
            value={standalone ? 'Terpasang' : canInstall ? 'Install' : 'Panduan'}
            valueTone={standalone ? 'positive' : 'muted'}
            onClick={() => void handleInstallPwa()}
          />
          <SettingsRow
            icon={state.adminDarkMode ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            label="Mode Tampilan"
            value={state.adminDarkMode ? 'Dark' : 'Light'}
            onClick={() => dispatch({ type: 'TOGGLE_ADMIN_DARK_MODE' })}
          />
        </Card>
      </section>

      {/* Group 3: Sistem */}
      <section className="space-y-2">
        <h2 className="px-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400">Sistem</h2>
        <Card className="overflow-hidden">
          <SettingsRow
            icon={<RotateCcw className="h-5 w-5" />}
            label="Reset Data Prototype"
            danger
            onClick={() => setResetModalOpen(true)}
          />
        </Card>
      </section>

      {/* Modal: Profil & Identitas */}
      <Modal
        open={activeSection === 'profile'}
        onClose={() => setActiveSection(null)}
        title="Profil & Identitas Showroom"
        subtitle="Tampil di header, detail unit, dan footer Web Pelanggan"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="settings-brand" className="mb-1 block text-xs font-medium">
              Nama Brand
            </label>
            <Input
              id="settings-brand"
              name="brandName"
              autoComplete="off"
              required
              value={form.brandName}
              onChange={(e) => setForm({ ...form, brandName: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="settings-pic" className="mb-1 block text-xs font-medium">
              Nama PIC Utama
            </label>
            <Input
              id="settings-pic"
              name="picName"
              autoComplete="off"
              required
              value={form.picName}
              onChange={(e) => setForm({ ...form, picName: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="settings-address" className="mb-1 block text-xs font-medium">
              Alamat Showroom
            </label>
            <Input
              id="settings-address"
              name="address"
              autoComplete="off"
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="settings-hours" className="mb-1 block text-xs font-medium">
              Jam Operasional
            </label>
            <Input
              id="settings-hours"
              name="operatingHours"
              autoComplete="off"
              value={form.operatingHours}
              onChange={(e) => setForm({ ...form, operatingHours: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setActiveSection(null)}>
              Batal
            </Button>
            <Button type="submit">
              <Save className="h-4 w-4 shrink-0" aria-hidden="true" /> Simpan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Kontak WA & Lokasi Maps */}
      <Modal
        open={activeSection === 'contact'}
        onClose={() => setActiveSection(null)}
        title="Kontak WA & Lokasi Maps"
        subtitle="Nomor tindak lanjut admin & informasi kontak di footer"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="settings-wa-number" className="mb-1 block text-xs font-medium">
              Nomor WA Sistem (Format 62…)
            </label>
            <Input
              id="settings-wa-number"
              name="whatsappNumber"
              type="tel"
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              value={form.whatsappNumber}
              onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
              placeholder="628126718086…"
            />
            <p className="mt-1 text-[11px] text-zinc-400">
              Format angka 62 tanpa spasi untuk link tindak lanjut WA.
            </p>
          </div>
          <div>
            <label htmlFor="settings-wa-display" className="mb-1 block text-xs font-medium">
              Tampilan Nomor WA (Footer)
            </label>
            <Input
              id="settings-wa-display"
              name="whatsappDisplay"
              type="tel"
              autoComplete="off"
              spellCheck={false}
              value={form.whatsappDisplay}
              onChange={(e) => setForm({ ...form, whatsappDisplay: e.target.value })}
              placeholder="0812-6718-086…"
            />
            <p className="mt-1 text-[11px] text-zinc-400">
              Format rapi yang ditampilkan kepada pengunjung di footer web.
            </p>
          </div>
          <div>
            <label htmlFor="settings-maps" className="mb-1 block text-xs font-medium">
              Link Google Maps
            </label>
            <Input
              id="settings-maps"
              name="mapsUrl"
              type="url"
              autoComplete="off"
              spellCheck={false}
              value={form.mapsUrl}
              onChange={(e) => setForm({ ...form, mapsUrl: e.target.value })}
              placeholder="https://maps.google.com/…"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setActiveSection(null)}>
              Batal
            </Button>
            <Button type="submit">
              <Save className="h-4 w-4 shrink-0" aria-hidden="true" /> Simpan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Sosial Media */}
      <Modal
        open={activeSection === 'social'}
        onClose={() => setActiveSection(null)}
        title="Kanal Sosial Media"
        subtitle="Ditampilkan pada kolom Kanal Resmi di footer pelanggan"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="settings-ig" className="mb-1 block text-xs font-medium">
              Instagram Handle
            </label>
            <Input
              id="settings-ig"
              name="instagramHandle"
              autoComplete="off"
              spellCheck={false}
              value={form.instagramHandle}
              onChange={(e) => setForm({ ...form, instagramHandle: e.target.value })}
              placeholder="@mobilbaguspadang…"
            />
          </div>
          <div>
            <label htmlFor="settings-tiktok" className="mb-1 block text-xs font-medium">
              TikTok Handle
            </label>
            <Input
              id="settings-tiktok"
              name="tiktokHandle"
              autoComplete="off"
              spellCheck={false}
              value={form.tiktokHandle}
              onChange={(e) => setForm({ ...form, tiktokHandle: e.target.value })}
              placeholder="@mobilbagus01…"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setActiveSection(null)}>
              Batal
            </Button>
            <Button type="submit">
              <Save className="h-4 w-4 shrink-0" aria-hidden="true" /> Simpan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Notifikasi Perangkat & PWA */}
      <Modal
        open={activeSection === 'notifications'}
        onClose={() => setActiveSection(null)}
        title="Notifikasi Perangkat (PWA)"
        subtitle="Alert pesan pelanggan langsung di perangkat admin"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Status Izin</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  notifStatus === 'granted'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                }`}
              >
                {notifLabel}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500">
              Mode prototype (frontend-only): notifikasi dipicu lokal melalui Service Worker di perangkat ini dan
              siap dihubungkan ke VAPID Web Push server untuk lintas perangkat.
            </p>
          </div>

          <div className="space-y-2.5">
            {notifStatus !== 'granted' && (
              <Button className="w-full" onClick={handleEnableNotifications}>
                <Bell className="h-4 w-4 shrink-0" aria-hidden="true" /> Aktifkan Notifikasi Perangkat
              </Button>
            )}
            <Button variant="whatsapp" className="w-full" onClick={handleSimulatePush}>
              <BellRing className="h-4 w-4 shrink-0" aria-hidden="true" /> Simulasi Pesan Masuk
            </Button>
            {!standalone && (
              <Button variant="outline" className="w-full" onClick={handleInstallPwa}>
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                {canInstall ? 'Install PWA Admin' : 'Cara Install PWA'}
              </Button>
            )}
          </div>
        </div>
      </Modal>

      {/* Modal: Konfirmasi Reset Data */}
      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Konfirmasi Reset Data Demo"
      >
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Seluruh perubahan selama demo (unit baru, leads, status SOLD, pengaturan) akan dikembalikan ke data
          master awal MOBILBAGUS Padang. Lanjutkan?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setResetModalOpen(false)}>
            Batal
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              dispatch({ type: 'RESET_DEMO_DATA' });
              setResetModalOpen(false);
              toast.success('Data demo berhasil di-reset ke kondisi awal!');
            }}
          >
            Ya, Reset Sekarang
          </Button>
        </div>
      </Modal>
    </div>
  );
}
