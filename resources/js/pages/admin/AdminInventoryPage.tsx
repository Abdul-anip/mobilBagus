import { useCallback, useMemo, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
} from '@tanstack/react-table';
import {
  AlertTriangle,
  ArrowUpDown,
  Car,
  CheckCircle2,
  Clock,
  Eye,
  LayoutGrid,
  List,
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  canViewFinancialCosts,
  daysUntil,
  formatCompactRupiah,
  formatKm,
  formatRupiah,
} from '../../lib/format';
import type {
  AdminVehicle,
  InertiaSharedProps,
  VehicleStatus,
} from '../../types/showroom';
import { AdminLayout } from '../../layouts/AdminLayout';
import { Button, Card, EmptyState, Input } from '../../components/ui/primitives';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { VehicleImage } from '../../components/shared/VehicleImage';
import { VehicleFormModal, VehicleSaleModal } from '../../components/admin/VehicleActionModals';

const columnHelper = createColumnHelper<AdminVehicle>();

export function AdminInventoryPage({ vehicles }: { vehicles: AdminVehicle[] }) {
  const { props } = usePage<InertiaSharedProps>();
  const role = props.auth.user?.role ?? 'sales';
  const showFinancials = canViewFinancialCosts(role);
  const canCreateVehicle = role === 'owner' || role === 'finance' || role === 'sales';
  const canManageStatus = role === 'owner' || role === 'finance' || role === 'sales';

  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [statusFilter, setStatusFilter] = useState<'ALL' | VehicleStatus>('ALL');
  const [query, setQuery] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<AdminVehicle | null>(null);
  const [sellModalVehicle, setSellModalVehicle] = useState<AdminVehicle | null>(null);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const filteredData = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
      if (q) {
        const hay = `${v.code} ${v.brand} ${v.model} ${v.variant} ${v.year} ${v.plateCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [vehicles, statusFilter, query]);

  const openAddModal = () => {
    setEditingVehicle(null);
    setFormModalOpen(true);
  };

  const openEditModal = (v: AdminVehicle) => {
    setEditingVehicle(v);
    setFormModalOpen(true);
  };

  const handleQuickStatusChange = useCallback((v: AdminVehicle, next: VehicleStatus) => {
    if (next === 'SOLD') {
      setSellModalVehicle(v);
      return;
    }
    router.patch(
      `/admin/inventory/${v.id}/status`,
      { status: next },
      {
        preserveScroll: true,
        onError: (errors) => {
          const firstError = Object.values(errors)[0];
          if (firstError) {
            toast.error(firstError);
          }
        },
      },
    );
  }, []);

  const columns = useMemo(
    () => [
      columnHelper.accessor('model', {
        header: 'Unit Mobil',
        cell: (info) => {
          const v = info.row.original;
          return (
            <Link href={`/admin/inventory/${v.id}`} className="group flex items-center gap-3">
              <div className="h-11 w-16 shrink-0 overflow-hidden rounded-lg bg-zinc-100">
                <VehicleImage src={v.photos[0]} alt={v.model} />
              </div>
              <div>
                <p className="font-semibold text-zinc-900 group-hover:underline dark:text-white">
                  {v.brand} {v.model} {v.variant}
                </p>
                <p className="text-[11px] text-zinc-500 tabular-nums">
                  {v.code} · {v.year} · {v.transmission} · Plat {v.plateCode}
                </p>
              </div>
            </Link>
          );
        },
      }),
      columnHelper.accessor('priceCash', {
        header: 'Harga Cash',
        cell: (info) => (
          <span className="font-bold text-zinc-900 dark:text-white tabular-nums">
            {formatRupiah(info.getValue())}
          </span>
        ),
      }),
      ...(showFinancials
        ? [
            columnHelper.accessor('purchaseCost', {
              header: 'HPP / Est. Margin',
              cell: (info) => {
                const v = info.row.original;
                if (v.purchaseCost === null) {
                  return (
                    <div className="text-[11px]">
                      <p className="font-medium text-amber-600 dark:text-amber-400">HPP belum diisi</p>
                      <p className="text-zinc-400">Margin: —</p>
                    </div>
                  );
                }
                const reconCost = v.reconditioningCost ?? 0;
                const estMargin = v.priceCash - v.purchaseCost - reconCost;
                return (
                  <div className="text-[11px] tabular-nums">
                    <p className="text-zinc-500">HPP: {formatRupiah(v.purchaseCost)}</p>
                    <p className={estMargin >= 0 ? 'font-semibold text-[#16A34A]' : 'font-semibold text-[#DC2626]'}>
                      Margin: {formatRupiah(estMargin)}
                    </p>
                  </div>
                );
              },
            }),
          ]
        : []),
      columnHelper.accessor('daysInShowroom', {
        header: 'Aging',
        cell: (info) => {
          const days = info.getValue();
          return (
            <span
              className={`tabular-nums text-xs font-semibold ${
                days > 45 && info.row.original.status !== 'SOLD'
                  ? 'text-[#D97706]'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {days} hari
            </span>
          );
        },
      }),
      columnHelper.accessor('status', {
        header: 'Status & Aksi Cepat',
        cell: (info) => {
          const v = info.row.original;
          if (v.status === 'SOLD' || !canManageStatus) {
            return <StatusBadge status={v.status} />;
          }
          return (
            <div className="flex items-center gap-1.5">
              <select
                aria-label={`Ubah status ${v.model}`}
                value={v.status}
                onChange={(e) => handleQuickStatusChange(v, e.target.value as VehicleStatus)}
                className="h-8 rounded-lg border border-zinc-300/95 bg-[#F4F5F7] pl-2.5 pr-7 text-xs font-medium tracking-[-0.01em] text-zinc-900 appearance-none select-chevron transition-[border-color,background-color] hover:border-zinc-400 focus:border-[#0D0D0F] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950/75 dark:text-zinc-100 dark:focus:bg-zinc-900 cursor-pointer"
              >
                <option value="READY">Ready</option>
                <option value="COMING_SOON">Coming Soon</option>
                <option value="BOOKED">Booked</option>
                <option value="SOLD">Tandai Sold →</option>
              </select>
            </div>
          );
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: 'Detail',
        cell: (info) => {
          const v = info.row.original;
          return (
            <div className="flex items-center gap-1">
              <Link
                href={`/admin/inventory/${v.id}`}
                title="Detail Unit"
                aria-label={`Lihat detail ${v.brand} ${v.model}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/25 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              {v.status !== 'SOLD' && (
                <Button variant="ghost" size="sm" onClick={() => openEditModal(v)} title="Edit Unit">
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              )}
            </div>
          );
        },
      }),
    ],
    [showFinancials, canManageStatus, handleQuickStatusChange],
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <AdminLayout>
      <Head title={`Inventaris Unit — ${props.settings.brandName} Admin`} />

      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-zinc-900 dark:text-white">
              Manajemen Inventaris Unit
            </h1>
            <p className="text-xs text-zinc-500">
              Single Source of Truth — perubahan harga & status langsung sinkron ke Web Pelanggan.
            </p>
          </div>
          <div className="hidden items-center gap-2 md:flex">
            <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`rounded-lg p-1.5 cursor-pointer ${
                  viewMode === 'table' ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900' : 'text-zinc-500'
                }`}
                aria-label="Table view"
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`rounded-lg p-1.5 cursor-pointer ${
                  viewMode === 'grid' ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900' : 'text-zinc-500'
                }`}
                aria-label="Grid view"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>
            {canCreateVehicle && (
              <Button onClick={openAddModal}>
                <Plus className="h-4 w-4" /> Tambah Unit
              </Button>
            )}
          </div>
        </div>

        {/* Filters */}
        <Card className="p-3.5 sm:p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-nowrap gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
              {(['ALL', 'READY', 'COMING_SOON', 'BOOKED', 'SOLD'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[38px] shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    statusFilter === st
                      ? 'bg-[#0D0D0F] text-white dark:bg-white dark:text-[#0D0D0F]'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {st === 'ALL' ? 'Semua' : st.replace('_', ' ')} (
                  {st === 'ALL'
                    ? vehicles.length
                    : vehicles.filter((v) => v.status === st).length}
                  )
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari unit, kode, plat…"
                className="pl-9"
              />
            </div>
          </div>
        </Card>

        {!showFinancials && (
          <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>
              Kolom HPP (Harga Beli) & Net Margin disembunyikan untuk role <strong className="uppercase">{role}</strong>.
            </span>
          </div>
        )}

        {filteredData.length === 0 ? (
          <EmptyState
            icon={<Car className="h-6 w-6" />}
            title="Unit stok tidak ditemukan"
            description="Tidak ada kendaraan yang sesuai dengan filter status atau kata kunci pencarian saat ini."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setStatusFilter('ALL');
                  setQuery('');
                }}
              >
                Reset Filter Stok
              </Button>
            }
          />
        ) : (
          <>
            {/* Mobile Inventory Cards (< md): Compact 2x2 catalog-style grid */}
            <div className="grid grid-cols-2 gap-2.5 pb-20 sm:gap-3.5 md:hidden">
              {filteredData.map((v) => {
                const purchaseCost = v.purchaseCost ?? 0;
                const reconCost = v.reconditioningCost ?? 0;
                const estMargin = v.priceCash - purchaseCost - reconCost;
                const isAging = v.status !== 'SOLD' && v.daysInShowroom > 45;
                const taxDays = v.taxExpiry ? daysUntil(v.taxExpiry, todayIso) : 999;
                const taxSoon = v.status !== 'SOLD' && taxDays <= 30;
                const leadCount = v.leadsCount;

                return (
                  <Card key={v.id} className="flex flex-col overflow-hidden">
                    {/* Photo Header -> navigates to Detail Unit Page */}
                    <Link
                      href={`/admin/inventory/${v.id}`}
                      aria-label={`Lihat detail ${v.brand} ${v.model}`}
                      className="relative block aspect-[16/10] w-full overflow-hidden bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/30 dark:bg-zinc-800"
                    >
                      <VehicleImage src={v.photos[0]} alt={`${v.brand} ${v.model}`} />
                      <div className="absolute left-1.5 right-1.5 top-1.5 flex items-start justify-between gap-1">
                        <StatusBadge status={v.status} className="gap-1 px-1.5 py-0.5 text-[9px]" />
                        {(isAging || taxSoon) && (
                          <span
                            title={isAging ? `Stok ${v.daysInShowroom} hari` : `Pajak ${taxDays} hari lagi`}
                            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold shadow-xs tabular-nums ${
                              taxSoon ? 'bg-red-600 text-white' : 'bg-amber-500 text-white'
                            }`}
                          >
                            {taxSoon ? (
                              <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                            ) : (
                              <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                            )}
                            {taxSoon ? `${taxDays}h` : `${v.daysInShowroom}h`}
                          </span>
                        )}
                      </div>
                      {v.inspectionScore > 0 && (
                        <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-0.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-white backdrop-blur-xs tabular-nums">
                          <ShieldCheck className="h-2.5 w-2.5 text-emerald-400" aria-hidden="true" />{' '}
                          {v.inspectionScore}
                        </span>
                      )}
                    </Link>

                    {/* Body */}
                    <div className="flex flex-1 flex-col justify-between gap-2 p-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                          {v.brand} · {v.year}
                        </p>
                        <Link
                          href={`/admin/inventory/${v.id}`}
                          className="mt-0.5 line-clamp-2 block w-full font-display text-xs font-bold leading-snug text-zinc-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/25 dark:text-white"
                        >
                          {v.model} {v.variant}
                        </Link>

                        <p className="mt-1 font-display text-sm font-extrabold text-zinc-900 tabular-nums dark:text-white">
                          {formatCompactRupiah(v.priceCash)}
                        </p>
                        {showFinancials && (
                          v.purchaseCost !== null ? (
                            <p
                              className={`text-[10px] font-semibold tabular-nums ${
                                estMargin >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                              }`}
                            >
                              Margin {estMargin >= 0 ? '+' : ''}
                              {formatCompactRupiah(estMargin)}
                            </p>
                          ) : (
                            <p className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                              HPP belum diisi
                            </p>
                          )
                        )}

                        <p className="mt-1 truncate text-[10px] text-zinc-500 tabular-nums dark:text-zinc-400">
                          {v.plateCode} · {v.daysInShowroom} hr · {leadCount} lead
                        </p>
                      </div>

                      {/* Compact Single-Row Footer Actions */}
                      {v.status === 'SOLD' ? (
                        <div className="flex items-center justify-between gap-1.5 border-t border-zinc-100 pt-2 dark:border-zinc-800">
                          <span className="min-w-0 truncate text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                            {v.buyerName ?? 'Terjual'}
                          </span>
                          <Link
                            href={`/admin/inventory/${v.id}`}
                            aria-label={`Lihat detail ${v.model}`}
                            className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-xl border border-zinc-200 bg-white px-2 text-[11px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/20 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                          >
                            <Eye className="h-3 w-3" aria-hidden="true" /> Detail
                          </Link>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 border-t border-zinc-100 pt-2 dark:border-zinc-800">
                          {canManageStatus ? (
                            <select
                              aria-label={`Ubah status ${v.model}`}
                              value={v.status}
                              onChange={(e) => handleQuickStatusChange(v, e.target.value as VehicleStatus)}
                              className="h-8 min-w-0 flex-1 rounded-lg border border-zinc-300/95 bg-[#F4F5F7] pl-2 pr-7 text-[11px] font-medium tracking-[-0.01em] text-zinc-900 appearance-none select-chevron focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/20 dark:border-zinc-700 dark:bg-zinc-950/75 dark:text-zinc-100 cursor-pointer"
                            >
                              <option value="READY">Ready</option>
                              <option value="COMING_SOON">Coming</option>
                              <option value="BOOKED">Booked</option>
                              <option value="SOLD">Sold →</option>
                            </select>
                          ) : (
                            <span className="min-w-0 flex-1 truncate text-[10px] font-medium text-zinc-500">
                              {v.status.replace('_', ' ')}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(v)}
                            aria-label={`Edit ${v.brand} ${v.model}`}
                            title="Edit Unit"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/20 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>

            {/* Desktop Table or Grid (md+) */}
            <div className="hidden md:block">
              {viewMode === 'table' ? (
                <Card className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                      <thead className="border-b border-zinc-200 bg-zinc-50/80 dark:border-zinc-800 dark:bg-zinc-900/60">
                        {table.getHeaderGroups().map((hg) => (
                          <tr key={hg.id}>
                            {hg.headers.map((header) => (
                              <th
                                key={header.id}
                                onClick={header.column.getToggleSortingHandler()}
                                className="cursor-pointer select-none px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500"
                              >
                                <span className="inline-flex items-center gap-1">
                                  {flexRender(header.column.columnDef.header, header.getContext())}
                                  {header.column.getCanSort() && <ArrowUpDown className="h-3 w-3 opacity-50" />}
                                </span>
                              </th>
                            ))}
                          </tr>
                        ))}
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        {table.getRowModel().rows.map((row) => (
                          <tr key={row.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                            {row.getVisibleCells().map((cell) => (
                              <td key={cell.id} className="px-4 py-3">
                                {flexRender(cell.column.columnDef.cell, cell.getContext())}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              ) : (
                <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {filteredData.map((v) => {
                    const purchaseCost = v.purchaseCost ?? 0;
                    const reconCost = v.reconditioningCost ?? 0;
                    const estMargin = v.priceCash - purchaseCost - reconCost;
                    const isAging = v.status !== 'SOLD' && v.daysInShowroom > 45;
                    const taxDays = v.taxExpiry ? daysUntil(v.taxExpiry, todayIso) : 999;
                    const taxSoon = v.status !== 'SOLD' && taxDays <= 30;
                    const leadCount = v.leadsCount;

                    return (
                      <Card key={v.id} className="group flex flex-col overflow-hidden transition hover:shadow-md">
                        {/* Photo Header */}
                        <Link
                          href={`/admin/inventory/${v.id}`}
                          className="relative block aspect-[16/10] overflow-hidden bg-zinc-100"
                        >
                          <VehicleImage
                            src={v.photos[0]}
                            alt={v.model}
                            className="transition duration-500 group-hover:scale-105"
                          />
                          <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={v.status} />
                            {isAging && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                                <Clock className="h-3 w-3" /> {v.daysInShowroom} hr
                              </span>
                            )}
                            {taxSoon && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-600/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                                <AlertTriangle className="h-3 w-3" /> Pajak {taxDays} hr
                              </span>
                            )}
                          </div>

                          <div className="absolute right-3 top-3 rounded-full bg-black/75 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-xs tabular-nums">
                            QC {v.inspectionScore}/100 ({v.inspectionChecklist.filter((c) => c.score > 0).length}/5)
                          </div>

                          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 pb-2.5 pt-6 text-[11px] text-white">
                            <span className="font-mono text-[10px] tracking-wider text-zinc-200">{v.code}</span>
                            <span className="inline-flex items-center gap-1 font-medium text-zinc-100 tabular-nums">
                              <Users className="h-3 w-3" /> {leadCount} lead
                            </span>
                          </div>
                        </Link>

                        {/* Card Body */}
                        <div className="flex flex-1 flex-col p-4.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                                {v.brand} · {v.bodyType}
                              </p>
                              <Link
                                href={`/admin/inventory/${v.id}`}
                                className="mt-0.5 line-clamp-1 font-display text-sm font-bold text-zinc-900 hover:underline dark:text-white"
                              >
                                {v.model} {v.variant}
                              </Link>
                            </div>
                            <span className="shrink-0 rounded-lg bg-zinc-100 px-2 py-1 text-[11px] font-bold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200 tabular-nums">
                              {v.year}
                            </span>
                          </div>

                          {/* Specs Strip */}
                          <div className="mt-3 grid grid-cols-2 gap-1.5 border-y border-zinc-100 py-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                            <span className="tabular-nums">{formatKm(v.mileageKm)}</span>
                            <span className="text-right">
                              {v.transmission} · {v.fuelType}
                            </span>
                            <span>
                              Plat {v.plateCode} ({v.plateRegion})
                            </span>
                            <span className="text-right tabular-nums">Showroom {v.daysInShowroom} hari</span>
                          </div>

                          {/* Price & Financials */}
                          <div className="mt-3 flex items-baseline justify-between gap-2">
                            <span className="text-[11px] text-zinc-500">Harga Cash</span>
                            <span className="font-display text-lg font-extrabold text-zinc-900 dark:text-white tabular-nums">
                              {formatRupiah(v.priceCash)}
                            </span>
                          </div>

                          {showFinancials && (
                            v.purchaseCost !== null ? (
                              <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-xl bg-zinc-50 p-2.5 text-[11px] tabular-nums dark:bg-zinc-900/70">
                                <div>
                                  <span className="block text-[10px] text-zinc-400">HPP Beli</span>
                                  <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                                    {formatCompactRupiah(purchaseCost)}
                                  </span>
                                </div>
                                <div>
                                  <span className="block text-[10px] text-zinc-400">Salon/QC</span>
                                  <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                                    {formatCompactRupiah(reconCost)}
                                  </span>
                                </div>
                                <div className="text-right">
                                  <span className="block text-[10px] text-zinc-400">Est. Margin</span>
                                  <span className={`font-bold ${estMargin >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                                    {formatCompactRupiah(estMargin)}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-2.5 rounded-xl bg-amber-50/80 px-2.5 py-2 text-[11px] font-medium text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
                                HPP belum diisi — estimasi margin belum tersedia
                              </div>
                            )
                          )}

                          {/* Actions */}
                          <div className="mt-auto pt-3.5">
                            {v.status === 'SOLD' ? (
                              <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                                <div className="min-w-0">
                                  <span className="block text-[10px] text-zinc-400">Terjual kepada</span>
                                  <span className="block truncate font-semibold text-zinc-900 dark:text-white">
                                    {v.buyerName ?? 'Pembeli'}
                                  </span>
                                </div>
                                <Link
                                  href={`/admin/inventory/${v.id}`}
                                  className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Detail Unit
                                </Link>
                              </div>
                            ) : (
                              <div className="space-y-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                                <div className="flex items-center gap-1.5">
                                  {canManageStatus ? (
                                    <select
                                      aria-label={`Ubah status ${v.model}`}
                                      value={v.status}
                                      onChange={(e) => handleQuickStatusChange(v, e.target.value as VehicleStatus)}
                                      className="h-8 flex-1 rounded-lg border border-zinc-300/95 bg-[#F4F5F7] pl-2.5 pr-7 text-xs font-medium tracking-[-0.01em] text-zinc-900 appearance-none select-chevron transition-[border-color,background-color] hover:border-zinc-400 focus:border-[#0D0D0F] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950/75 dark:text-zinc-100 dark:focus:bg-zinc-900 cursor-pointer"
                                    >
                                      <option value="READY">Ready</option>
                                      <option value="COMING_SOON">Coming Soon</option>
                                      <option value="BOOKED">Booked</option>
                                      <option value="SOLD">Tandai Sold →</option>
                                    </select>
                                  ) : (
                                    <div className="flex-1">
                                      <StatusBadge status={v.status} />
                                    </div>
                                  )}
                                  <Link
                                    href={`/admin/inventory/${v.id}`}
                                    title="Detail Unit"
                                    aria-label={`Lihat detail ${v.brand} ${v.model}`}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                                  >
                                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Link>
                                  <Button size="sm" variant="outline" onClick={() => openEditModal(v)} title="Edit Unit">
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Button>
                                </div>
                                {canManageStatus && (
                                  <Button size="sm" className="w-full" onClick={() => setSellModalVehicle(v)}>
                                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Closing / Tandai SOLD
                                  </Button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* Shared Add/Edit Wizard Modal & Sale Closing Modal */}
        <VehicleFormModal
          open={formModalOpen}
          vehicle={editingVehicle}
          onClose={() => setFormModalOpen(false)}
        />
        <VehicleSaleModal
          vehicle={sellModalVehicle}
          onClose={() => setSellModalVehicle(null)}
          canViewFinancials={showFinancials}
        />

        {/* Mobile Floating Action Button Pill (+ Unit) above bottom navigation */}
        {canCreateVehicle && !formModalOpen && !sellModalVehicle && (
          <button
            type="button"
            onClick={openAddModal}
            aria-label="Tambah unit baru"
            className="fixed right-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 inline-flex h-11 items-center gap-1.5 rounded-full bg-[#0D0D0F] px-4 text-xs font-semibold text-white shadow-lg shadow-black/20 touch-manipulation transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/40 dark:bg-white dark:text-[#0D0D0F] dark:shadow-black/40 dark:focus-visible:ring-white/40 cursor-pointer md:hidden"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Unit</span>
          </button>
        )}
      </div>
    </AdminLayout>
  );
}

export default AdminInventoryPage;
