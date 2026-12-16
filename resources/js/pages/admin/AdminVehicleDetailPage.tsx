import { useEffect, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Lock,
  MousePointerClick,
  Pencil,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import {
  canViewFinancialCosts,
  cn,
  formatDateShort,
  formatKm,
  formatRupiah,
} from '../../lib/format';
import type { AdminLead, AdminVehicle, InertiaSharedProps, VehicleTemplateItem } from '../../types/showroom';
import { AdminLayout } from '../../layouts/AdminLayout';
import { Button, Card, Modal } from '../../components/ui/primitives';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { VehicleImage } from '../../components/shared/VehicleImage';
import { InspectionScorecard } from '../../components/shared/InspectionScorecard';
import {
  RevertSoldModal,
  TransactionEditModal,
  VehicleFormModal,
  VehicleSaleModal,
} from '../../components/admin/VehicleActionModals';

export function AdminVehicleDetailPage({
  vehicle,
  relatedLeads,
  vehicleTemplates = [],
}: {
  vehicle: AdminVehicle;
  relatedLeads: AdminLead[];
  vehicleTemplates?: VehicleTemplateItem[];
}) {
  const { props } = usePage<InertiaSharedProps>();
  const role = props.auth.user?.role ?? 'sales';
  const financialCostsEnabled = props.adminFeatures?.financialCostsEnabled ?? true;
  const showFinancials = canViewFinancialCosts(role, financialCostsEnabled);
  const canDeleteVehicle = role === 'owner';
  const canMarkSold = role === 'owner' || role === 'finance' || role === 'sales';
  const canRevertSold = role === 'owner' || role === 'finance';

  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [sellModalOpen, setSellModalOpen] = useState(false);
  const [editTxModalOpen, setEditTxModalOpen] = useState(false);
  const [revertSoldModalOpen, setRevertSoldModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setActivePhotoIdx(0);
  }, [vehicle.id, vehicle.photos.length]);

  const soldTx = vehicle.status === 'SOLD' ? vehicle.activeTransaction : null;
  const effectivePurchaseCost = soldTx ? soldTx.purchaseCost : vehicle.purchaseCost;
  const reconditioningCost = soldTx?.reconditioningCost ?? vehicle.reconditioningCost ?? 0;
  const marginAmount =
    soldTx !== null
      ? soldTx.netMargin
      : effectivePurchaseCost !== null
        ? vehicle.priceCash - effectivePurchaseCost - reconditioningCost
        : null;
  const currentPhoto = vehicle.photos[activePhotoIdx] ?? vehicle.photos[0];

  const handleConfirmDelete = () => {
    router.delete(`/admin/inventory/${vehicle.id}`, {
      onStart: () => setDeleting(true),
      onFinish: () => {
        setDeleting(false);
        setDeleteModalOpen(false);
      },
    });
  };

  return (
    <AdminLayout>
      <Head title={`${vehicle.brand} ${vehicle.model} — ${props.settings.brandName} Admin`} />

      <div className="space-y-5">
        {/* Top Bar: Back + Public Link */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/admin/inventory"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/25 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Kembali ke Stok
          </Link>

          <div className="flex items-center gap-2">
            {vehicle.status !== 'SOLD' && (
              <Link
                href={`/mobil/${vehicle.slug}`}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/25 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Lihat di Katalog
              </Link>
            )}
            {vehicle.status !== 'SOLD' && canDeleteVehicle && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeleteModalOpen(true)}
                className="border-red-200 text-[#DC2626] hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Hapus Unit
              </Button>
            )}
          </div>
        </div>

        {/* Title & Meta Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={vehicle.status} />
              <span className="font-mono text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                {vehicle.code}
              </span>
            </div>
            <h1 className="mt-1.5 font-display text-xl font-extrabold text-zinc-900 sm:text-2xl dark:text-white">
              {vehicle.brand} {vehicle.model} {vehicle.variant} ({vehicle.year})
            </h1>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Plat {vehicle.plateCode} ({vehicle.plateRegion}) · {vehicle.transmission} · Pajak {vehicle.taxStatus}
              {vehicle.mileageKm > 0 ? ` · ${formatKm(vehicle.mileageKm)}` : ''}
            </p>
          </div>
        </div>

        {/* Main Responsive 2-Column Content */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Column: Photo, Price, Primary Actions, Quick Info */}
          <div className="space-y-4 lg:col-span-7">
            <Card className="overflow-hidden p-3 sm:p-4">
              <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800">
                <VehicleImage src={currentPhoto} alt={`${vehicle.brand} ${vehicle.model}`} />
                <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs tabular-nums">
                  <MousePointerClick className="h-3 w-3" aria-hidden="true" /> {vehicle.clickCount ?? 0} klik minat
                </span>
              </div>

              {vehicle.photos.length > 1 && (
                <div className="mt-2.5 flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {vehicle.photos.map((photo, idx) => (
                    <button
                      key={`${idx}-${photo.slice(0, 24)}`}
                      type="button"
                      onClick={() => setActivePhotoIdx(idx)}
                      aria-label={`Lihat foto ${idx + 1}`}
                      className={cn(
                        'relative aspect-[16/10] h-14 shrink-0 overflow-hidden rounded-lg border-2 transition-colors cursor-pointer',
                        idx === activePhotoIdx
                          ? 'border-[#0D0D0F] dark:border-white'
                          : 'border-transparent opacity-65 hover:opacity-100',
                      )}
                    >
                      <VehicleImage src={photo} alt={`Thumbnail ${idx + 1}`} />
                    </button>
                  ))}
                </div>
              )}
            </Card>

            {/* Harga Jual Cash + Lama di Showroom */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <Card className="p-3.5 sm:p-4">
                <p className="text-zinc-500 dark:text-zinc-400">
                  {vehicle.status === 'SOLD' ? 'Harga Deal Final' : 'Harga Jual Cash'}
                </p>
                <p className="mt-1 font-display text-base font-extrabold text-zinc-900 sm:text-lg tabular-nums dark:text-white">
                  {formatRupiah(vehicle.activeTransaction?.dealPrice ?? vehicle.priceCash)}
                </p>
              </Card>
              <Card className="p-3.5 sm:p-4">
                <p className="text-zinc-500 dark:text-zinc-400">
                  {vehicle.status === 'SOLD' ? 'Terjual Kepada' : 'Lama di Showroom'}
                </p>
                <p className="mt-1 truncate font-display text-base font-extrabold text-zinc-900 sm:text-lg tabular-nums dark:text-white">
                  {vehicle.status === 'SOLD'
                    ? vehicle.buyerName ?? 'Pembeli'
                    : `${vehicle.daysInShowroom} Hari`}
                </p>
              </Card>
            </div>

            {/* Primary Actions directly below Price */}
            {vehicle.status !== 'SOLD' ? (
              <div className={cn('grid gap-2.5', canMarkSold ? 'grid-cols-2' : 'grid-cols-1')}>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setEditModalOpen(true)}
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" /> Edit Spesifikasi
                </Button>
                {canMarkSold && (
                  <Button
                    className="w-full"
                    onClick={() => setSellModalOpen(true)}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Tandai SOLD
                  </Button>
                )}
              </div>
            ) : soldTx && canRevertSold ? (
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setEditTxModalOpen(true)}
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" /> Edit Transaksi
                </Button>
                <Button
                  variant="outline"
                  className="w-full border-red-200 text-[#DC2626] hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                  onClick={() => setRevertSoldModalOpen(true)}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" /> Batalkan SOLD
                </Button>
              </div>
            ) : null}

            {/* Simulasi Kredit Manual (jika terisi) */}
            {(vehicle.creditMinDp || vehicle.creditInstallment) && (
              <Card className="p-4 text-xs">
                <p className="font-bold text-zinc-900 dark:text-white">
                  Simulasi Kredit Manual (Tampil di Katalog)
                </p>
                <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-xl bg-zinc-50 p-3 tabular-nums dark:bg-zinc-900">
                  <div>
                    <span className="block text-[10px] text-zinc-500">DP Minimal</span>
                    <span className="mt-0.5 block font-bold text-zinc-900 dark:text-white">
                      {vehicle.creditMinDp ? formatRupiah(vehicle.creditMinDp) : '–'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-zinc-500">Angsuran / Bln</span>
                    <span className="mt-0.5 block font-bold text-zinc-900 dark:text-white">
                      {vehicle.creditInstallment ? formatRupiah(vehicle.creditInstallment) : '–'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-zinc-500">Tenor & Asuransi</span>
                    <span className="mt-0.5 block font-bold text-zinc-900 dark:text-white">
                      {vehicle.creditTenor ? `${vehicle.creditTenor} bln` : '–'}
                      {vehicle.creditInsurance ? ` · ${vehicle.creditInsurance}` : ''}
                    </span>
                  </div>
                </div>
              </Card>
            )}
          </div>

          {/* Right Column: Financials, QC Scorecard, Related Leads */}
          <div className="space-y-4 lg:col-span-5">
            {showFinancials ? (
              <Card className="space-y-2 p-4 text-xs">
                <p className="font-bold text-zinc-900 dark:text-white">
                  {soldTx
                    ? 'Rincian HPP & Profit Final (Transaksi)'
                    : 'Rincian HPP & Estimasi Margin (Internal)'}
                </p>
                <div className="flex justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">Modal / Harga Beli (HPP)</span>
                  {effectivePurchaseCost !== null ? (
                    <span className="font-medium tabular-nums">{formatRupiah(effectivePurchaseCost)}</span>
                  ) : (
                    <span className="font-semibold text-amber-600 dark:text-amber-400">Belum diisi</span>
                  )}
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">Biaya Salon & Rekondisi</span>
                  <span className="font-medium tabular-nums">{formatRupiah(reconditioningCost)}</span>
                </div>
                <div className="flex justify-between border-t border-zinc-100 pt-2 dark:border-zinc-800">
                  <span className="font-semibold">
                    {soldTx ? 'Profit Bersih Final' : 'Estimasi Profit Bersih'}
                  </span>
                  {marginAmount !== null ? (
                    <span
                      className={cn(
                        'font-bold tabular-nums',
                        marginAmount >= 0 ? 'text-[#16A34A] dark:text-emerald-400' : 'text-[#DC2626] dark:text-red-400',
                      )}
                    >
                      {marginAmount >= 0 ? '+' : ''}
                      {formatRupiah(marginAmount)}
                    </span>
                  ) : (
                    <span className="font-semibold text-zinc-400">HPP belum diisi</span>
                  )}
                </div>
              </Card>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Rincian HPP & Margin terkunci untuk role {role}.</span>
              </div>
            )}

            <InspectionScorecard
              score={vehicle.inspectionScore}
              checklist={vehicle.inspectionChecklist}
            />

            {role !== 'qc' && (
              <Card className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" /> Leads Terkait ({relatedLeads.length})
                  </h2>
                  {relatedLeads.length > 0 && (
                    <Link
                      href="/admin/leads"
                      className="text-[11px] font-semibold text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-300"
                    >
                      Buka CRM →
                    </Link>
                  )}
                </div>

                {relatedLeads.length === 0 ? (
                  <p className="mt-2.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Belum ada pesan atau jadwal cek unit yang terhubung ke unit ini.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {relatedLeads.map((l) => (
                      <div
                        key={l.id}
                        className="rounded-xl border border-zinc-200/80 p-3 text-xs dark:border-zinc-800"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate font-semibold text-zinc-900 dark:text-white">
                            {l.customerName}
                          </p>
                          <span className="shrink-0 text-[10px] text-zinc-400 tabular-nums">
                            {l.source} · {formatDateShort(l.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-zinc-500 dark:text-zinc-400">{l.notes}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}
          </div>
        </div>

        {/* Shared Edit & Sale Closing Modals launched directly over this Detail Page */}
        <VehicleFormModal
          open={editModalOpen}
          vehicle={vehicle}
          templates={vehicleTemplates}
          existingVehicles={[vehicle]}
          onClose={() => setEditModalOpen(false)}
        />
        <VehicleSaleModal
          vehicle={sellModalOpen ? vehicle : null}
          onClose={() => setSellModalOpen(false)}
          canViewFinancials={showFinancials}
        />
        <TransactionEditModal
          transaction={editTxModalOpen ? soldTx : null}
          onClose={() => setEditTxModalOpen(false)}
          canViewFinancials={showFinancials}
        />
        <RevertSoldModal
          target={
            revertSoldModalOpen && soldTx
              ? {
                  vehicleId: vehicle.id,
                  vehicleLabel: soldTx.vehicleLabel,
                  buyerName: soldTx.buyerName,
                  dealPrice: soldTx.dealPrice ?? undefined,
                }
              : null
          }
          onClose={() => setRevertSoldModalOpen(false)}
        />

        {/* Soft-Delete Confirmation Modal */}
        <Modal
          open={deleteModalOpen}
          onClose={() => !deleting && setDeleteModalOpen(false)}
          title="Hapus Unit dari Inventaris?"
          subtitle={`${vehicle.brand} ${vehicle.model} ${vehicle.variant} (${vehicle.year}) · ${vehicle.code}`}
          maxWidth="max-w-md"
        >
          <div className="space-y-4 text-xs text-zinc-600 dark:text-zinc-300">
            <p className="leading-relaxed">
              Unit ini akan dihapus dari katalog pelanggan dan daftar stok aktif. Riwayat audit dan file foto tetap tersimpan aman di sistem.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setDeleteModalOpen(false)}
                disabled={deleting}
              >
                Batal
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {deleting ? 'Menghapus…' : 'Ya, Hapus Unit'}
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </AdminLayout>
  );
}

export default AdminVehicleDetailPage;
