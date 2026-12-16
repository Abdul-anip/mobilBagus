import { useEffect, useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
  ArrowRight,
  Bell,
  BellOff,
  BellRing,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Moon,
  Phone,
  Save,
  Share2,
  Smartphone,
  Store,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getCurrentPushEndpoint,
  getDeferredInstallPrompt,
  getNotificationStatus,
  isStandalonePwa,
  subscribeAdminPush,
  subscribeInstallPrompt,
  triggerPwaInstall,
  unsubscribeAdminPush,
  type NotificationStatus,
} from '../../lib/pwa';
import { useAdminDarkMode } from '../../hooks/useAdminDarkMode';
import type { AdminStaffUser, InertiaSharedProps, ShowroomSettings } from '../../types/showroom';
import { AdminLayout } from '../../layouts/AdminLayout';
import { Button, Card, Input, Modal } from '../../components/ui/primitives';
import { StaffManagementModal } from '../../components/admin/StaffManagementModal';

type ActiveSection = 'profile' | 'contact' | 'social' | 'notifications' | 'password' | 'staff' | null;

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

interface AdminSettingsPageProps {
  pushSubscriptionsCount: number;
  vapidConfigured: boolean;
  canUpdateSettings: boolean;
  canManageStaff?: boolean;
  canReceiveLeadPush?: boolean;
  staffUsers?: AdminStaffUser[];
}

function toSettingsPayload(settings: ShowroomSettings) {
  return {
    brand_name: settings.brandName,
    pic_name: settings.picName,
    address: settings.address,
    whatsapp_number: settings.whatsappNumber,
    whatsapp_display: settings.whatsappDisplay,
    operating_hours: settings.operatingHours,
    instagram_handle: settings.instagramHandle,
    tiktok_handle: settings.tiktokHandle,
    maps_url: settings.mapsUrl,
  };
}

export function AdminSettingsPage({
  pushSubscriptionsCount,
  vapidConfigured,
  canUpdateSettings,
  canManageStaff = false,
  canReceiveLeadPush = true,
  staffUsers = [],
}: AdminSettingsPageProps) {
  const { auth, settings, adminFeatures, vapidPublicKey } = usePage<InertiaSharedProps>().props;
  const { adminDarkMode, toggleAdminDarkMode } = useAdminDarkMode();
  const financialCostsEnabled = adminFeatures?.financialCostsEnabled ?? true;
  const [financialToggleBusy, setFinancialToggleBusy] = useState(false);

  const [activeSection, setActiveSection] = useState<ActiveSection>(null);
  const [notifStatus, setNotifStatus] = useState<NotificationStatus>(() => getNotificationStatus());
  const [deviceSubscribed, setDeviceSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [testPushBusy, setTestPushBusy] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [canInstall, setCanInstall] = useState(() => Boolean(getDeferredInstallPrompt()));
  const [standalone, setStandalone] = useState(() => isStandalonePwa());

  const settingsForm = useForm(toSettingsPayload(settings));
  const passwordForm = useForm({
    current_password: '',
    password: '',
    password_confirmation: '',
  });
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    next: false,
    confirm: false,
  });

  useEffect(() => {
    settingsForm.setData(toSettingsPayload(settings));
  }, [settings]);

  useEffect(() => {
    setStandalone(isStandalonePwa());
    void getCurrentPushEndpoint().then((endpoint) => {
      setDeviceSubscribed(Boolean(endpoint));
    });
    return subscribeInstallPrompt(() => {
      setCanInstall(Boolean(getDeferredInstallPrompt()));
      setStandalone(isStandalonePwa());
    });
  }, []);

  const openSection = (section: Exclude<ActiveSection, null>) => {
    if (section === 'profile' || section === 'contact' || section === 'social') {
      settingsForm.clearErrors();
      settingsForm.setData(toSettingsPayload(settings));
    } else if (section === 'password') {
      passwordForm.clearErrors();
      passwordForm.reset();
      setShowPasswords({ current: false, next: false, confirm: false });
    } else if (section === 'notifications') {
      setNotifStatus(getNotificationStatus());
      void getCurrentPushEndpoint().then((endpoint) => {
        setDeviceSubscribed(Boolean(endpoint));
      });
    }
    setActiveSection(section);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpdateSettings || settingsForm.processing) return;

    settingsForm.transform((data) => ({
      brand_name: data.brand_name.trim(),
      pic_name: data.pic_name.trim(),
      address: data.address.trim(),
      whatsapp_number: data.whatsapp_number.trim(),
      whatsapp_display: data.whatsapp_display.trim(),
      operating_hours: data.operating_hours.trim(),
      instagram_handle: data.instagram_handle.trim(),
      tiktok_handle: data.tiktok_handle.trim(),
      maps_url: data.maps_url.trim(),
    }));

    settingsForm.put('/admin/settings', {
      preserveScroll: true,
      onSuccess: () => {
        setActiveSection(null);
      },
    });
  };

  const handleSavePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordForm.processing) return;

    passwordForm.put('/admin/password', {
      preserveScroll: true,
      onSuccess: () => {
        passwordForm.reset();
        setActiveSection(null);
      },
    });
  };

  const handleEnableNotifications = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      const result = await subscribeAdminPush(vapidPublicKey);
      setNotifStatus(getNotificationStatus());

      if (result.ok) {
        setDeviceSubscribed(true);
        toast.success('Notifikasi Web Push aktif! Pesan pelanggan akan langsung muncul di perangkat ini.');
        router.reload({ only: ['pushSubscriptionsCount'] });
      } else if (result.reason === 'missing_vapid_key') {
        toast.error('Kunci VAPID Web Push belum dikonfigurasi di server.');
      } else if (result.reason === 'denied') {
        toast.error('Izin notifikasi ditolak browser. Aktifkan lewat pengaturan situs di browser.');
      } else if (result.reason === 'unsupported') {
        toast.info('Browser ini belum mendukung Web Push Notification.');
      } else if (result.reason === 'push_service_error') {
        toast.error(
          'Browser gagal terhubung ke layanan push (pastikan bukan Incognito, atau aktifkan Google Push Messaging di Brave).',
        );
      } else {
        toast.error(
          result.detail
            ? `Gagal mendaftarkan notifikasi perangkat (${result.detail}). Coba muat ulang halaman.`
            : 'Gagal mendaftarkan notifikasi perangkat. Coba lagi.',
        );
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisableNotifications = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      const result = await unsubscribeAdminPush();
      if (result.ok) {
        setDeviceSubscribed(false);
        toast.success('Notifikasi pada perangkat ini dinonaktifkan.');
        router.reload({ only: ['pushSubscriptionsCount'] });
      } else {
        toast.error('Gagal menonaktifkan notifikasi perangkat.');
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestPush = () => {
    if (testPushBusy) return;
    setTestPushBusy(true);
    router.post(
      '/admin/push-subscriptions/test',
      {},
      {
        preserveScroll: true,
        onFinish: () => setTestPushBusy(false),
      },
    );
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

  const handleToggleFinancialCosts = () => {
    if (!canUpdateSettings || financialToggleBusy) return;
    const nextValue = !financialCostsEnabled;
    setFinancialToggleBusy(true);
    router.put(
      '/admin/settings',
      {
        ...toSettingsPayload(settings),
        enable_financial_costs: nextValue,
      },
      {
        preserveScroll: true,
        onSuccess: () => {
          toast.success(
            nextValue
              ? 'Pencatatan HPP, Biaya Rekondisi & Net Margin diaktifkan.'
              : 'Pencatatan HPP, Biaya Rekondisi & Net Margin dinonaktifkan. Data lama tetap aman.',
          );
        },
        onError: () => {
          toast.error('Gagal memperbarui pengaturan pencatatan HPP & Rekondisi.');
        },
        onFinish: () => setFinancialToggleBusy(false),
      },
    );
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const endpoint = await getCurrentPushEndpoint();
      if (endpoint) {
        await unsubscribeAdminPush();
      }
      router.post(
        '/admin/logout',
        { push_endpoint: endpoint },
        {
          onFinish: () => setLoggingOut(false),
        },
      );
    } catch {
      router.post(
        '/admin/logout',
        {},
        {
          onFinish: () => setLoggingOut(false),
        },
      );
    }
  };

  const notifActive = notifStatus === 'granted' && (deviceSubscribed || pushSubscriptionsCount > 0);
  const notifLabel =
    notifActive
      ? `Aktif (${pushSubscriptionsCount})`
      : notifStatus === 'denied'
        ? 'Diblokir'
        : notifStatus === 'unsupported'
          ? 'Tidak Didukung'
          : 'Belum Aktif';

  return (
    <AdminLayout>
      <Head title="Pengaturan — MOBILBAGUS Admin" />
      <div className="mx-auto max-w-2xl space-y-6 pb-8">
        {/* Profile Header Card */}
        <Card className="flex items-center gap-4 px-5 py-4 sm:py-5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0D0D0F] p-2.5 ring-1 ring-zinc-200 dark:ring-zinc-700">
            <img
              src="/mobilbagus-logo.png"
              alt={settings.brandName}
              width={40}
              height={40}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-extrabold leading-snug text-zinc-900 dark:text-white">
              {settings.brandName}
            </h1>
            <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
              PIC: {settings.picName} · {settings.whatsappDisplay}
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
              subtitle={`PIC: ${settings.picName}`}
              onClick={() => openSection('profile')}
            />
            <SettingsRow
              icon={<Phone className="h-5 w-5" />}
              label="Kontak WA & Lokasi Maps"
              subtitle={settings.whatsappDisplay}
              onClick={() => openSection('contact')}
            />
            <SettingsRow
              icon={<Share2 className="h-5 w-5" />}
              label="Sosial Media"
              subtitle={settings.instagramHandle}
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
            {canReceiveLeadPush && (
              <SettingsRow
                icon={<Bell className="h-5 w-5" />}
                label="Notifikasi Perangkat"
                value={notifLabel}
                valueTone={notifActive ? 'positive' : 'warning'}
                onClick={() => openSection('notifications')}
              />
            )}
            <SettingsRow
              icon={<Smartphone className="h-5 w-5" />}
              label="Aplikasi PWA Admin"
              value={standalone ? 'Terpasang' : canInstall ? 'Install' : 'Panduan'}
              valueTone={standalone ? 'positive' : 'muted'}
              onClick={() => void handleInstallPwa()}
            />
            <SettingsRow
              icon={adminDarkMode ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
              label="Mode Tampilan"
              value={adminDarkMode ? 'Dark' : 'Light'}
              onClick={toggleAdminDarkMode}
            />
            <div className="flex min-h-[58px] w-full items-center justify-between gap-4 px-5 py-3.5">
              <span className="flex min-w-0 items-center gap-4">
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 shrink-0 items-center justify-center text-zinc-700 dark:text-zinc-300"
                >
                  <Wallet className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold leading-snug text-zinc-900 dark:text-white">
                    Pencatatan HPP &amp; Biaya Rekondisi
                  </span>
                  <span className="mt-0.5 block break-words text-xs font-medium leading-snug text-zinc-500 dark:text-zinc-400">
                    {financialCostsEnabled
                      ? 'Aktif — input HPP, biaya rekondisi & Net Margin tampil di admin.'
                      : 'Nonaktif — disembunyikan dari form, dashboard & CSV (data lama tetap aman).'}
                  </span>
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={financialCostsEnabled}
                aria-label="Aktifkan pencatatan HPP dan biaya rekondisi"
                disabled={!canUpdateSettings || financialToggleBusy}
                onClick={handleToggleFinancialCosts}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/30 dark:focus-visible:ring-white/30 ${
                  financialCostsEnabled
                    ? 'bg-emerald-600 dark:bg-emerald-500'
                    : 'bg-zinc-300 dark:bg-zinc-700'
                } ${!canUpdateSettings || financialToggleBusy ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                    financialCostsEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </Card>
        </section>

        {/* Group 3: Akun & Keamanan */}
        <section className="space-y-2">
          <h2 className="px-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            Akun & Keamanan
          </h2>
          <Card className="divide-y divide-zinc-100 overflow-hidden dark:divide-zinc-800">
            {canManageStaff && (
              <SettingsRow
                icon={<Users className="h-5 w-5" />}
                label="Manajemen Akun Staf"
                subtitle="Tambah akun tim, atur role, nonaktifkan, atau reset sandi"
                value={`${staffUsers.filter((u) => u.isActive).length} aktif`}
                valueTone="positive"
                onClick={() => openSection('staff')}
              />
            )}
            <SettingsRow
              icon={<KeyRound className="h-5 w-5" />}
              label="Ganti Password"
              subtitle={auth.user?.email ?? 'Perbarui kata sandi akun admin'}
              onClick={() => openSection('password')}
            />
            <SettingsRow
              icon={<LogOut className="h-5 w-5" />}
              label={loggingOut ? 'Sedang Keluar…' : 'Keluar / Logout'}
              subtitle="Akhiri sesi admin dan putuskan notifikasi di perangkat ini"
              danger
              onClick={() => void handleLogout()}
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
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label htmlFor="settings-brand">
                Nama Brand
              </label>
              <Input
                id="settings-brand"
                name="brand_name"
                autoComplete="off"
                required
                aria-invalid={settingsForm.errors.brand_name ? 'true' : undefined}
                value={settingsForm.data.brand_name}
                onChange={(e) => settingsForm.setData('brand_name', e.target.value)}
                placeholder="MOBILBAGUS"
              />
              {settingsForm.errors.brand_name && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {settingsForm.errors.brand_name}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="settings-pic">
                Nama PIC Utama
              </label>
              <Input
                id="settings-pic"
                name="pic_name"
                autoComplete="off"
                required
                aria-invalid={settingsForm.errors.pic_name ? 'true' : undefined}
                value={settingsForm.data.pic_name}
                onChange={(e) => settingsForm.setData('pic_name', e.target.value)}
                placeholder="Putra"
              />
              {settingsForm.errors.pic_name && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {settingsForm.errors.pic_name}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="settings-address">
                Alamat Showroom
              </label>
              <Input
                id="settings-address"
                name="address"
                autoComplete="off"
                required
                aria-invalid={settingsForm.errors.address ? 'true' : undefined}
                value={settingsForm.data.address}
                onChange={(e) => settingsForm.setData('address', e.target.value)}
                placeholder="Jl. Belanti Raya No. 5, Padang"
              />
              {settingsForm.errors.address && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {settingsForm.errors.address}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="settings-hours">
                Jam Operasional
              </label>
              <Input
                id="settings-hours"
                name="operating_hours"
                autoComplete="off"
                required
                aria-invalid={settingsForm.errors.operating_hours ? 'true' : undefined}
                value={settingsForm.data.operating_hours}
                onChange={(e) => settingsForm.setData('operating_hours', e.target.value)}
                placeholder="Senin–Minggu, 09.00–18.00 WIB"
              />
              {settingsForm.errors.operating_hours && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {settingsForm.errors.operating_hours}
                </p>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 pt-3">
              {!canUpdateSettings ? (
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                  Hanya Pemilik (Owner) yang dapat mengubah pengaturan showroom.
                </p>
              ) : (
                <span />
              )}
              <div className="flex shrink-0 gap-2">
                <Button type="button" variant="outline" onClick={() => setActiveSection(null)}>
                  {canUpdateSettings ? 'Batal' : 'Tutup'}
                </Button>
                {canUpdateSettings && (
                  <Button type="submit" disabled={settingsForm.processing}>
                    <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {settingsForm.processing ? 'Menyimpan…' : 'Simpan'}
                  </Button>
                )}
              </div>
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
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label htmlFor="settings-wa-number">
                Nomor WA Sistem (Format 62…)
              </label>
              <Input
                id="settings-wa-number"
                name="whatsapp_number"
                type="tel"
                inputMode="numeric"
                autoComplete="off"
                spellCheck={false}
                required
                aria-invalid={settingsForm.errors.whatsapp_number ? 'true' : undefined}
                value={settingsForm.data.whatsapp_number}
                onChange={(e) => settingsForm.setData('whatsapp_number', e.target.value)}
                placeholder="628126718086"
              />
              <p className="mt-1 text-[11px] text-zinc-400">
                Format angka 62 tanpa spasi untuk link tindak lanjut WA.
              </p>
              {settingsForm.errors.whatsapp_number && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {settingsForm.errors.whatsapp_number}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="settings-wa-display">
                Tampilan Nomor WA (Footer)
              </label>
              <Input
                id="settings-wa-display"
                name="whatsapp_display"
                type="tel"
                autoComplete="off"
                spellCheck={false}
                required
                aria-invalid={settingsForm.errors.whatsapp_display ? 'true' : undefined}
                value={settingsForm.data.whatsapp_display}
                onChange={(e) => settingsForm.setData('whatsapp_display', e.target.value)}
                placeholder="0812-6718-086"
              />
              <p className="mt-1 text-[11px] text-zinc-400">
                Format rapi yang ditampilkan kepada pengunjung di footer web.
              </p>
              {settingsForm.errors.whatsapp_display && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {settingsForm.errors.whatsapp_display}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="settings-maps">
                Link Google Maps
              </label>
              <Input
                id="settings-maps"
                name="maps_url"
                type="url"
                autoComplete="off"
                spellCheck={false}
                required
                aria-invalid={settingsForm.errors.maps_url ? 'true' : undefined}
                value={settingsForm.data.maps_url}
                onChange={(e) => settingsForm.setData('maps_url', e.target.value)}
                placeholder="https://maps.google.com/…"
              />
              {settingsForm.errors.maps_url && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {settingsForm.errors.maps_url}
                </p>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 pt-3">
              {!canUpdateSettings ? (
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                  Hanya Pemilik (Owner) yang dapat mengubah pengaturan showroom.
                </p>
              ) : (
                <span />
              )}
              <div className="flex shrink-0 gap-2">
                <Button type="button" variant="outline" onClick={() => setActiveSection(null)}>
                  {canUpdateSettings ? 'Batal' : 'Tutup'}
                </Button>
                {canUpdateSettings && (
                  <Button type="submit" disabled={settingsForm.processing}>
                    <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {settingsForm.processing ? 'Menyimpan…' : 'Simpan'}
                  </Button>
                )}
              </div>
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
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label htmlFor="settings-ig">
                Instagram Handle
              </label>
              <Input
                id="settings-ig"
                name="instagram_handle"
                autoComplete="off"
                spellCheck={false}
                required
                aria-invalid={settingsForm.errors.instagram_handle ? 'true' : undefined}
                value={settingsForm.data.instagram_handle}
                onChange={(e) => settingsForm.setData('instagram_handle', e.target.value)}
                placeholder="@mobilbaguspadang"
              />
              {settingsForm.errors.instagram_handle && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {settingsForm.errors.instagram_handle}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="settings-tiktok">
                TikTok Handle
              </label>
              <Input
                id="settings-tiktok"
                name="tiktok_handle"
                autoComplete="off"
                spellCheck={false}
                required
                aria-invalid={settingsForm.errors.tiktok_handle ? 'true' : undefined}
                value={settingsForm.data.tiktok_handle}
                onChange={(e) => settingsForm.setData('tiktok_handle', e.target.value)}
                placeholder="@mobilbagus01"
              />
              {settingsForm.errors.tiktok_handle && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {settingsForm.errors.tiktok_handle}
                </p>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 pt-3">
              {!canUpdateSettings ? (
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                  Hanya Pemilik (Owner) yang dapat mengubah pengaturan showroom.
                </p>
              ) : (
                <span />
              )}
              <div className="flex shrink-0 gap-2">
                <Button type="button" variant="outline" onClick={() => setActiveSection(null)}>
                  {canUpdateSettings ? 'Batal' : 'Tutup'}
                </Button>
                {canUpdateSettings && (
                  <Button type="submit" disabled={settingsForm.processing}>
                    <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {settingsForm.processing ? 'Menyimpan…' : 'Simpan'}
                  </Button>
                )}
              </div>
            </div>
          </form>
        </Modal>

        {/* Modal: Notifikasi Perangkat & VAPID Web Push */}
        <Modal
          open={activeSection === 'notifications'}
          onClose={() => setActiveSection(null)}
          title="Notifikasi Perangkat (PWA)"
          subtitle="Alert pesan pelanggan real-time via VAPID Web Push"
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Status Web Push</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    notifActive
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  {notifLabel}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                {vapidConfigured && vapidPublicKey
                  ? `Tersambung ke ${pushSubscriptionsCount} perangkat terdaftar. Setiap pesan pelanggan baru akan langsung mengirim notifikasi Web Push.`
                  : 'Kunci VAPID Web Push belum diatur di konfigurasi server (.env). Hubungi administrator untuk mengaktifkan push lintas perangkat.'}
              </p>
            </div>

            <div className="space-y-2.5">
              {!deviceSubscribed && (
                <Button
                  className="w-full"
                  disabled={pushBusy || !vapidPublicKey}
                  onClick={() => void handleEnableNotifications()}
                >
                  <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {pushBusy ? 'Mengaktifkan…' : 'Aktifkan Notifikasi Perangkat'}
                </Button>
              )}
              {deviceSubscribed && (
                <Button
                  variant="outline"
                  className="w-full"
                  disabled={pushBusy}
                  onClick={() => void handleDisableNotifications()}
                >
                  <BellOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {pushBusy ? 'Memproses…' : 'Nonaktifkan di Perangkat Ini'}
                </Button>
              )}
              <Button
                variant="whatsapp"
                className="w-full"
                disabled={testPushBusy}
                onClick={handleSendTestPush}
              >
                <BellRing className="h-4 w-4 shrink-0" aria-hidden="true" />
                {testPushBusy ? 'Mengirim…' : 'Kirim Uji Notifikasi'}
              </Button>
              {!standalone && (
                <Button variant="outline" className="w-full" onClick={() => void handleInstallPwa()}>
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {canInstall ? 'Install PWA Admin' : 'Cara Install PWA'}
                </Button>
              )}
            </div>
          </div>
        </Modal>

        {/* Modal: Ganti Password */}
        <Modal
          open={activeSection === 'password'}
          onClose={() => setActiveSection(null)}
          title="Ganti Password Admin"
          subtitle="Minimal 12 karakter untuk menjaga keamanan panel pemilik"
        >
          <form onSubmit={handleSavePassword} className="space-y-4">
            <div>
              <label htmlFor="settings-current-password">
                Password Saat Ini
              </label>
              <div className="relative">
                <Input
                  id="settings-current-password"
                  name="current_password"
                  type={showPasswords.current ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  aria-invalid={passwordForm.errors.current_password ? 'true' : undefined}
                  value={passwordForm.data.current_password}
                  onChange={(e) => passwordForm.setData('current_password', e.target.value)}
                  placeholder="Masukkan password saat ini…"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswords((prev) => ({ ...prev, current: !prev.current }))}
                  aria-label={showPasswords.current ? 'Sembunyikan password saat ini' : 'Lihat password saat ini'}
                  className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                >
                  {showPasswords.current ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {passwordForm.errors.current_password && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {passwordForm.errors.current_password}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="settings-new-password">
                Password Baru
              </label>
              <div className="relative">
                <Input
                  id="settings-new-password"
                  name="password"
                  type={showPasswords.next ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={12}
                  required
                  aria-invalid={passwordForm.errors.password ? 'true' : undefined}
                  value={passwordForm.data.password}
                  onChange={(e) => passwordForm.setData('password', e.target.value)}
                  placeholder="Minimal 12 karakter…"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswords((prev) => ({ ...prev, next: !prev.next }))}
                  aria-label={showPasswords.next ? 'Sembunyikan password baru' : 'Lihat password baru'}
                  className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                >
                  {showPasswords.next ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {passwordForm.errors.password && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {passwordForm.errors.password}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="settings-confirm-password">
                Konfirmasi Password Baru
              </label>
              <div className="relative">
                <Input
                  id="settings-confirm-password"
                  name="password_confirmation"
                  type={showPasswords.confirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={12}
                  required
                  aria-invalid={passwordForm.errors.password_confirmation ? 'true' : undefined}
                  value={passwordForm.data.password_confirmation}
                  onChange={(e) => passwordForm.setData('password_confirmation', e.target.value)}
                  placeholder="Ulangi password baru…"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswords((prev) => ({ ...prev, confirm: !prev.confirm }))}
                  aria-label={showPasswords.confirm ? 'Sembunyikan konfirmasi password' : 'Lihat konfirmasi password'}
                  className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                >
                  {showPasswords.confirm ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <Button type="button" variant="outline" onClick={() => setActiveSection(null)}>
                Batal
              </Button>
              <Button type="submit" disabled={passwordForm.processing}>
                <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
                {passwordForm.processing ? 'Menyimpan…' : 'Simpan Password'}
              </Button>
            </div>
          </form>
        </Modal>

        {canManageStaff && (
          <StaffManagementModal
            open={activeSection === 'staff'}
            onClose={() => setActiveSection(null)}
            staffUsers={staffUsers}
            currentUserId={auth.user?.id}
          />
        )}
      </div>
    </AdminLayout>
  );
}

export default AdminSettingsPage;
