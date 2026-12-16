import { useEffect, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Kanban,
  List,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Save,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { formatCompactRupiah, formatDateShort, formatRupiah } from '../../lib/format';
import type {
  AdminActiveVehicleOption,
  AdminLead,
  DealPromptVehicle,
  InertiaSharedProps,
  LeadSource,
  LeadStage,
  LeadsPagination,
} from '../../types/showroom';
import { AdminLayout } from '../../layouts/AdminLayout';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  RupiahInput,
  Select,
  Textarea,
} from '../../components/ui/primitives';
import { LEAD_STAGE_META, StatusBadge } from '../../components/shared/StatusBadge';
import { VehicleImage } from '../../components/shared/VehicleImage';

const STAGES: LeadStage[] = ['new', 'contacted', 'visit_scheduled', 'negotiation', 'deal', 'cancelled'];

const STAGE_DOT: Record<LeadStage, string> = {
  new: 'bg-sky-500',
  contacted: 'bg-indigo-500',
  visit_scheduled: 'bg-amber-500',
  negotiation: 'bg-purple-500',
  deal: 'bg-emerald-500',
  cancelled: 'bg-zinc-400',
};

const SHORT_STAGE_LABEL: Record<LeadStage, string> = {
  new: 'Baru',
  contacted: 'WA',
  visit_scheduled: 'Jadwal',
  negotiation: 'Nego',
  deal: 'Deal',
  cancelled: 'Batal',
};

function canTransitionStage(current: LeadStage, next: LeadStage): boolean {
  if (current === next) return true;
  if (current === 'cancelled') return next === 'new' || next === 'contacted';
  if (current === 'deal') return false;
  return true;
}

export function formatWaPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function formatTelPhone(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

interface AdminLeadsPageProps {
  leads: AdminLead[];
  leadsPagination: LeadsPagination;
  stageCounts: Record<LeadStage, number>;
  totalLeadsCount: number;
  stageFilter: LeadStage | null;
  activeVehicles: AdminActiveVehicleOption[];
  search: string;
  canManageLeads: boolean;
  canDeleteLeads: boolean;
}

export function AdminLeadsPage({
  leads,
  leadsPagination,
  stageCounts,
  totalLeadsCount,
  stageFilter,
  activeVehicles,
  search,
  canManageLeads,
  canDeleteLeads,
}: AdminLeadsPageProps) {
  const { props } = usePage<InertiaSharedProps>();
  const [view, setView] = useState<'kanban' | 'table'>('kanban');
  const [searchInput, setSearchInput] = useState(search);
  const [detailLeadId, setDetailLeadId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [detailNotes, setDetailNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [pendingStageChange, setPendingStageChange] = useState<{
    lead: AdminLead;
    nextStage: LeadStage;
  } | null>(null);
  const [dealPrompt, setDealPrompt] = useState<DealPromptVehicle | null>(null);

  const detailLead = leads.find((l) => l.id === detailLeadId) ?? null;
  const detailVehicle = detailLead?.vehicle ?? null;

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    setDetailNotes(detailLead?.notes ?? '');
    setEditingLead(false);
    setConfirmDeleteOpen(false);
  }, [detailLead?.id, detailLead?.notes]);

  useEffect(() => {
    if (props.flash?.dealPromptVehicle) {
      setDealPrompt(props.flash.dealPromptVehicle);
    }
  }, [props.flash?.dealPromptVehicle]);

  const addForm = useForm<{
    customer_name: string;
    phone: string;
    vehicle_id: string;
    source: LeadSource;
    offer_price: number | null;
    notes: string;
    confirm_duplicate: boolean;
  }>({
    customer_name: '',
    phone: '',
    vehicle_id: '',
    source: 'Instagram',
    offer_price: null,
    notes: '',
    confirm_duplicate: false,
  });

  const editForm = useForm<{
    customer_name: string;
    phone: string;
    vehicle_id: string;
    source: LeadSource;
    offer_price: number | null;
    stage: LeadStage;
    notes: string;
  }>({
    customer_name: '',
    phone: '',
    vehicle_id: '',
    source: 'Instagram',
    offer_price: null,
    stage: 'new',
    notes: '',
  });

  const startEditLead = (lead: AdminLead) => {
    editForm.clearErrors();
    editForm.setData({
      customer_name: lead.customerName,
      phone: lead.phone,
      vehicle_id: lead.vehicleId ?? '',
      source: lead.source,
      offer_price: lead.offerPrice,
      stage: lead.stage,
      notes: detailNotes,
    });
    setEditingLead(true);
  };

  const navigateWithFilters = (nextQ: string, nextStage: LeadStage | null) => {
    const params: Record<string, string> = {};
    if (nextQ.trim()) params.q = nextQ.trim();
    if (nextStage) params.stage = nextStage;
    router.get('/admin/leads', params, {
      preserveState: true,
      preserveScroll: true,
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateWithFilters(searchInput, stageFilter);
  };

  const handleOpenAdd = () => {
    addForm.clearErrors();
    addForm.setData({
      customer_name: '',
      phone: '',
      vehicle_id: '',
      source: 'Instagram',
      offer_price: null,
      notes: '',
      confirm_duplicate: false,
    });
    setAddOpen(true);
  };

  const submitAddLead = (confirmDuplicate = false) => {
    if (!addForm.data.customer_name.trim() || addForm.processing) return;

    addForm.transform((data) => ({
      customer_name: data.customer_name.trim(),
      phone: data.phone.trim(),
      vehicle_id: data.vehicle_id ? Number(data.vehicle_id) : null,
      source: data.source,
      offer_price: data.offer_price,
      notes: data.notes.trim(),
      confirm_duplicate: confirmDuplicate,
    }));

    addForm.post('/admin/leads', {
      preserveScroll: true,
      onSuccess: () => {
        setAddOpen(false);
        addForm.reset();
      },
    });
  };

  const handleAddLead = (e: React.FormEvent) => {
    e.preventDefault();
    submitAddLead(false);
  };

  const handleEditLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailLead || editForm.processing) return;

    editForm.transform((data) => ({
      customer_name: data.customer_name.trim(),
      phone: data.phone.trim(),
      vehicle_id: data.vehicle_id ? Number(data.vehicle_id) : null,
      source: data.source,
      offer_price: data.offer_price,
      stage: detailLead.stage,
      notes: data.notes.trim(),
    }));

    editForm.patch(`/admin/leads/${detailLead.id}`, {
      preserveScroll: true,
      onSuccess: () => {
        setEditingLead(false);
      },
    });
  };

  const executeStageChange = (leadId: string, nextStage: LeadStage) => {
    router.patch(
      `/admin/leads/${leadId}`,
      { stage: nextStage },
      { preserveScroll: true },
    );
  };

  const requestStageChange = (lead: AdminLead, nextStage: LeadStage) => {
    if (lead.stage === nextStage || !canTransitionStage(lead.stage, nextStage)) return;
    if (nextStage === 'deal' || nextStage === 'cancelled') {
      setPendingStageChange({ lead, nextStage });
      return;
    }
    executeStageChange(lead.id, nextStage);
  };

  const handleSaveDetailNotes = () => {
    if (!detailLead || savingNotes) return;
    setSavingNotes(true);
    router.patch(
      `/admin/leads/${detailLead.id}`,
      { stage: detailLead.stage, notes: detailNotes },
      {
        preserveScroll: true,
        onFinish: () => setSavingNotes(false),
      },
    );
  };

  const handleDeleteLead = () => {
    if (!detailLead || deleting) return;
    setDeleting(true);
    router.delete(`/admin/leads/${detailLead.id}`, {
      preserveScroll: true,
      onSuccess: () => {
        setConfirmDeleteOpen(false);
        setDetailLeadId(null);
      },
      onFinish: () => setDeleting(false),
    });
  };

  const duplicateError = (addForm.errors as Record<string, string | undefined>).duplicate_lead;

  return (
    <AdminLayout>
      <Head title="Leads & Minat — MOBILBAGUS Admin" />
      <div className="space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-balance text-zinc-900 dark:text-white">
              Leads & WhatsApp CRM
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Lead dari form Hubungi Admin, Nego, Test Drive, dan input manual admin tercatat di sini.
            </p>
          </div>
          <div className="hidden items-center gap-2 md:flex">
            <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setView('kanban')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                  view === 'kanban' ? 'bg-[#0D0D0F] text-white dark:bg-white dark:text-[#0D0D0F]' : 'text-zinc-500'
                }`}
              >
                <Kanban className="h-3.5 w-3.5" aria-hidden="true" /> Kanban
              </button>
              <button
                type="button"
                onClick={() => setView('table')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                  view === 'table' ? 'bg-[#0D0D0F] text-white dark:bg-white dark:text-[#0D0D0F]' : 'text-zinc-500'
                }`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" /> Tabel
              </button>
            </div>
            {canManageLeads && (
              <Button onClick={handleOpenAdd}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Tambah Lead
              </Button>
            )}
          </div>
        </div>

        {/* Search & Server-Side Stage Filter Bar */}
        <div className="space-y-2.5">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari nama pelanggan, no. WA, atau unit…"
                className="pl-9 pr-8"
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Hapus pencarian"
                  onClick={() => {
                    setSearchInput('');
                    navigateWithFilters('', stageFilter);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <Button type="submit" variant="outline" size="sm">
              Cari
            </Button>
          </form>

          <div className="flex flex-nowrap gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => navigateWithFilters(searchInput, null)}
              className={`min-h-[36px] shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                stageFilter === null
                  ? 'bg-[#0D0D0F] text-white dark:bg-white dark:text-[#0D0D0F]'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
              }`}
            >
              Semua ({totalLeadsCount})
            </button>
            {STAGES.map((stage) => (
              <button
                key={stage}
                type="button"
                onClick={() => navigateWithFilters(searchInput, stage)}
                className={`min-h-[36px] shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                  stageFilter === stage
                    ? 'bg-[#0D0D0F] text-white dark:bg-white dark:text-[#0D0D0F]'
                    : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                }`}
              >
                {LEAD_STAGE_META[stage].label} ({stageCounts[stage] ?? 0})
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Compact Card List (< md) */}
        <div className="space-y-3 md:hidden">
          {leads.length === 0 ? (
            <div className="pb-20">
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="Tidak ada lead ditemukan"
                description={
                  search || stageFilter
                    ? 'Ubah kata kunci pencarian atau pilih tahap lain.'
                    : 'Tambahkan lead baru atau tunggu form pelanggan masuk.'
                }
                action={
                  (search || stageFilter) && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSearchInput('');
                        navigateWithFilters('', null);
                      }}
                    >
                      Reset Filter
                    </Button>
                  )
                }
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 pb-6">
              {leads.map((lead) => (
                <Card key={lead.id} className="flex flex-col overflow-hidden text-xs">
                  <button
                    type="button"
                    onClick={() => setDetailLeadId(lead.id)}
                    className="flex flex-1 flex-col p-3 text-left transition-colors hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between gap-1.5">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${STAGE_DOT[lead.stage]}`}
                          aria-hidden="true"
                        />
                        <span className="truncate font-display text-xs font-bold text-zinc-900 dark:text-white">
                          {lead.customerName}
                        </span>
                      </span>
                      <span className="shrink-0 text-[10px] text-zinc-400 tabular-nums">
                        {formatDateShort(lead.createdAt).slice(0, 6)}
                      </span>
                    </div>

                    <p className="mt-1.5 line-clamp-2 w-full text-[11px] font-semibold leading-snug text-zinc-800 dark:text-zinc-200">
                      {lead.vehicleLabel}
                    </p>

                    {lead.offerPrice ? (
                      <p className="mt-0.5 text-[10px] font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                        Nego {formatCompactRupiah(lead.offerPrice)}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                        {lead.source}
                      </p>
                    )}

                    <p className="mt-1 line-clamp-2 w-full text-[10px] leading-snug text-zinc-400 dark:text-zinc-500">
                      {lead.notes}
                    </p>
                  </button>

                  <div className="flex items-center gap-1.5 border-t border-zinc-100 p-2 dark:border-zinc-800">
                    <Select
                      aria-label={`Pindah tahap ${lead.customerName}`}
                      value={lead.stage}
                      disabled={!canManageLeads}
                      onChange={(e) => requestStageChange(lead, e.target.value as LeadStage)}
                      className="h-8 min-w-0 flex-1 pl-2 text-[11px]"
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s} disabled={!canTransitionStage(lead.stage, s)}>
                          {SHORT_STAGE_LABEL[s]}
                        </option>
                      ))}
                    </Select>
                    <a
                      href={`https://wa.me/${formatWaPhone(lead.phone)}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Chat WhatsApp ${lead.customerName}`}
                      title="Chat WhatsApp"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#16A34A] text-white transition-colors hover:bg-[#15803D]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* Desktop Kanban / Table (md+) */}
        <div className="hidden md:block">
          {view === 'kanban' ? (
            <div className="flex gap-3 overflow-x-auto pb-2">
              {(stageFilter ? [stageFilter] : STAGES).map((stage) => {
                const meta = LEAD_STAGE_META[stage];
                const items = leads.filter((l) => l.stage === stage);
                const serverCount = stageCounts[stage] ?? items.length;
                return (
                  <div
                    key={stage}
                    className="flex w-[260px] shrink-0 flex-col rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/40"
                  >
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span
                        className={`truncate rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.color}`}
                      >
                        {meta.label}
                      </span>
                      <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-zinc-600 tabular-nums shadow-2xs dark:bg-zinc-800 dark:text-zinc-300">
                        {serverCount}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {items.length === 0 ? (
                        <p className="py-6 text-center text-[11px] text-zinc-400">Kosong</p>
                      ) : (
                        items.map((l) => (
                          <div
                            key={l.id}
                            className="rounded-xl border border-zinc-200/80 bg-white p-3 text-xs shadow-2xs dark:border-zinc-800 dark:bg-[#18181B]"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setDetailLeadId(l.id)}
                                className="min-w-0 text-left font-bold text-zinc-900 hover:underline dark:text-white cursor-pointer"
                              >
                                <span className="block truncate">{l.customerName}</span>
                              </button>
                              <a
                                href={`https://wa.me/${formatWaPhone(l.phone)}`}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Chat WhatsApp ${l.customerName}`}
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#16A34A] text-white hover:bg-[#15803D]"
                              >
                                <MessageCircle className="h-3 w-3" aria-hidden="true" />
                              </a>
                            </div>
                            <p className="mt-1 truncate text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                              {l.vehicleLabel}
                            </p>
                            {l.offerPrice && (
                              <p className="mt-0.5 text-[11px] font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                                Nego: {formatRupiah(l.offerPrice)}
                              </p>
                            )}
                            <p className="mt-1 line-clamp-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                              {l.notes}
                            </p>
                            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2 dark:border-zinc-800">
                              <span className="truncate text-[10px] text-zinc-400">{l.source}</span>
                              <Select
                                aria-label={`Pindah tahap ${l.customerName}`}
                                value={l.stage}
                                disabled={!canManageLeads}
                                onChange={(e) => requestStageChange(l, e.target.value as LeadStage)}
                                className="h-7 w-auto min-w-[100px] px-2 text-[11px]"
                              >
                                {STAGES.map((s) => (
                                  <option key={s} value={s} disabled={!canTransitionStage(l.stage, s)}>
                                    {SHORT_STAGE_LABEL[s]}
                                  </option>
                                ))}
                              </Select>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : leads.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="Tidak ada lead ditemukan"
              description={
                search || stageFilter
                  ? 'Ubah kata kunci pencarian atau pilih tahap lain.'
                  : 'Tambahkan lead baru atau tunggu form pelanggan masuk.'
              }
              action={
                (search || stageFilter) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchInput('');
                      navigateWithFilters('', null);
                    }}
                  >
                    Reset Filter
                  </Button>
                )
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-200/80 bg-zinc-50/80 text-[11px] font-semibold text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60">
                    <tr>
                      <th className="px-4 py-3">Pelanggan</th>
                      <th className="px-4 py-3">Unit Diminati</th>
                      <th className="px-4 py-3">Sumber</th>
                      <th className="px-4 py-3">Catatan</th>
                      <th className="px-4 py-3">Tanggal</th>
                      <th className="px-4 py-3">Tahap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {leads.map((l) => (
                      <tr key={l.id}>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setDetailLeadId(l.id)}
                            className="text-left font-semibold hover:underline cursor-pointer"
                          >
                            {l.customerName}
                          </button>
                          <p className="text-[11px] text-zinc-500 tabular-nums">{l.phone}</p>
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {l.vehicleLabel}
                          {l.offerPrice && (
                            <p className="text-[11px] font-bold text-emerald-600 tabular-nums">
                              Nego: {formatRupiah(l.offerPrice)}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">{l.source}</td>
                        <td className="max-w-xs px-4 py-3 text-zinc-500">{l.notes}</td>
                        <td className="px-4 py-3 text-zinc-500 tabular-nums">{formatDateShort(l.createdAt)}</td>
                        <td className="px-4 py-3">
                          <Select
                            aria-label={`Pindah tahap ${l.customerName}`}
                            value={l.stage}
                            disabled={!canManageLeads}
                            onChange={(e) => requestStageChange(l, e.target.value as LeadStage)}
                            className="h-8 w-auto min-w-[140px]"
                          >
                            {STAGES.map((s) => (
                              <option key={s} value={s} disabled={!canTransitionStage(l.stage, s)}>
                                {LEAD_STAGE_META[s].label}
                              </option>
                            ))}
                          </Select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>

        {/* Server-Side Pagination */}
        {leadsPagination.lastPage > 1 && (
          <div className="flex items-center justify-between gap-2 pb-16 text-xs text-zinc-500 md:pb-2">
            <span className="tabular-nums">
              Halaman {leadsPagination.currentPage} dari {leadsPagination.lastPage} ({leadsPagination.total} lead)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!leadsPagination.prevPageUrl}
                onClick={() =>
                  leadsPagination.prevPageUrl &&
                  router.visit(leadsPagination.prevPageUrl, { preserveState: true, preserveScroll: true })
                }
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Sebelumnya
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!leadsPagination.nextPageUrl}
                onClick={() =>
                  leadsPagination.nextPageUrl &&
                  router.visit(leadsPagination.nextPageUrl, { preserveState: true, preserveScroll: true })
                }
              >
                Berikutnya <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {/* Add Lead Modal */}
        <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Tambah Lead Baru (Manual)">
          <form onSubmit={handleAddLead} className="space-y-3.5">
            {duplicateError && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <div className="space-y-2">
                    <p className="font-semibold">{duplicateError}</p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={addForm.processing}
                      onClick={() => submitAddLead(true)}
                    >
                      Tetap Simpan Duplikat
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="lead-add-name" className="mb-1 block text-xs font-medium">
                  Nama Pelanggan *
                </label>
                <Input
                  id="lead-add-name"
                  required
                  aria-invalid={addForm.errors.customer_name ? 'true' : undefined}
                  value={addForm.data.customer_name}
                  onChange={(e) => addForm.setData('customer_name', e.target.value)}
                  placeholder="Budi Santoso"
                />
                {addForm.errors.customer_name && (
                  <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626] dark:text-red-400">
                    {addForm.errors.customer_name}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="lead-add-phone" className="mb-1 block text-xs font-medium">
                  No. WhatsApp *
                </label>
                <Input
                  id="lead-add-phone"
                  required
                  type="tel"
                  aria-invalid={addForm.errors.phone ? 'true' : undefined}
                  value={addForm.data.phone}
                  onChange={(e) => addForm.setData('phone', e.target.value)}
                  placeholder="0812-xxxx-xxxx"
                />
                {addForm.errors.phone && (
                  <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626] dark:text-red-400">
                    {addForm.errors.phone}
                  </p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="lead-add-vehicle" className="mb-1 block text-xs font-medium">
                  Unit Diminati
                </label>
                <Select
                  id="lead-add-vehicle"
                  aria-invalid={addForm.errors.vehicle_id ? 'true' : undefined}
                  value={addForm.data.vehicle_id}
                  onChange={(e) => addForm.setData('vehicle_id', e.target.value)}
                >
                  <option value="">Umum / Konsultasi</option>
                  {activeVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </Select>
                {addForm.errors.vehicle_id && (
                  <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626] dark:text-red-400">
                    {addForm.errors.vehicle_id}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="lead-add-source" className="mb-1 block text-xs font-medium">
                  Sumber Lead
                </label>
                <Select
                  id="lead-add-source"
                  value={addForm.data.source}
                  onChange={(e) => addForm.setData('source', e.target.value as LeadSource)}
                >
                  <option value="Instagram">Instagram</option>
                  <option value="TikTok">TikTok</option>
                  <option value="Walk-in">Walk-in Showroom</option>
                  <option value="Website WA">Website WA</option>
                  <option value="Form Nego">Form Nego</option>
                  <option value="Test Drive">Test Drive</option>
                </Select>
              </div>
            </div>
            <div>
              <label htmlFor="lead-add-offer" className="mb-1 block text-xs font-medium">
                Harga Nego / Penawaran (Opsional)
              </label>
              <RupiahInput
                id="lead-add-offer"
                value={addForm.data.offer_price}
                onValueChange={(val) => addForm.setData('offer_price', val)}
                placeholder="cth. 210.000.000"
              />
              {addForm.errors.offer_price && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {addForm.errors.offer_price}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="lead-add-notes" className="mb-1 block text-xs font-medium">
                Catatan
              </label>
              <Textarea
                id="lead-add-notes"
                rows={3}
                aria-invalid={addForm.errors.notes ? 'true' : undefined}
                value={addForm.data.notes}
                onChange={(e) => addForm.setData('notes', e.target.value)}
                placeholder="Tulis kebutuhan atau ringkasan percakapan pelanggan…"
              />
              {addForm.errors.notes && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {addForm.errors.notes}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={addForm.processing}>
                {addForm.processing ? 'Menyimpan…' : 'Simpan Lead'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Lead Detail / Edit / History Modal */}
        <Modal
          open={Boolean(detailLead)}
          onClose={() => setDetailLeadId(null)}
          title={detailLead?.customerName ?? 'Detail Lead'}
          subtitle={
            detailLead ? `${detailLead.source} · ${formatDateShort(detailLead.createdAt)}` : undefined
          }
        >
          {detailLead &&
            (editingLead ? (
              <form onSubmit={handleEditLeadSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="lead-edit-name" className="mb-1 block font-medium">
                      Nama Pelanggan *
                    </label>
                    <Input
                      id="lead-edit-name"
                      required
                      value={editForm.data.customer_name}
                      onChange={(e) => editForm.setData('customer_name', e.target.value)}
                    />
                    {editForm.errors.customer_name && (
                      <p role="alert" className="mt-1 text-[11px] text-[#DC2626]">
                        {editForm.errors.customer_name}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="lead-edit-phone" className="mb-1 block font-medium">
                      No. WhatsApp *
                    </label>
                    <Input
                      id="lead-edit-phone"
                      required
                      type="tel"
                      value={editForm.data.phone}
                      onChange={(e) => editForm.setData('phone', e.target.value)}
                    />
                    {editForm.errors.phone && (
                      <p role="alert" className="mt-1 text-[11px] text-[#DC2626]">
                        {editForm.errors.phone}
                      </p>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="lead-edit-vehicle" className="mb-1 block font-medium">
                      Unit Diminati
                    </label>
                    <Select
                      id="lead-edit-vehicle"
                      value={editForm.data.vehicle_id}
                      onChange={(e) => editForm.setData('vehicle_id', e.target.value)}
                    >
                      <option value="">Umum / Konsultasi</option>
                      {detailVehicle &&
                        !activeVehicles.some((v) => v.id === detailVehicle.id) && (
                          <option value={detailVehicle.id}>{detailVehicle.title} (Saat ini)</option>
                        )}
                      {activeVehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </Select>
                    {editForm.errors.vehicle_id && (
                      <p role="alert" className="mt-1 text-[11px] text-[#DC2626]">
                        {editForm.errors.vehicle_id}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="lead-edit-source" className="mb-1 block font-medium">
                      Sumber Lead
                    </label>
                    <Select
                      id="lead-edit-source"
                      value={editForm.data.source}
                      onChange={(e) => editForm.setData('source', e.target.value as LeadSource)}
                    >
                      <option value="Instagram">Instagram</option>
                      <option value="TikTok">TikTok</option>
                      <option value="Walk-in">Walk-in Showroom</option>
                      <option value="Website WA">Website WA</option>
                      <option value="Form Nego">Form Nego</option>
                      <option value="Test Drive">Test Drive</option>
                    </Select>
                  </div>
                </div>
                <div>
                  <label htmlFor="lead-edit-offer" className="mb-1 block font-medium">
                    Harga Nego (Opsional)
                  </label>
                  <RupiahInput
                    id="lead-edit-offer"
                    value={editForm.data.offer_price}
                    onValueChange={(val) => editForm.setData('offer_price', val)}
                    placeholder="cth. 210.000.000"
                  />
                </div>
                <div>
                  <label htmlFor="lead-edit-notes" className="mb-1 block font-medium">
                    Catatan
                  </label>
                  <Textarea
                    id="lead-edit-notes"
                    rows={3}
                    value={editForm.data.notes}
                    onChange={(e) => editForm.setData('notes', e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button type="button" variant="outline" size="sm" onClick={() => setEditingLead(false)}>
                    Batal
                  </Button>
                  <Button type="submit" size="sm" disabled={editForm.processing}>
                    {editForm.processing ? 'Menyimpan…' : 'Simpan Perubahan'}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="space-y-3.5 text-xs">
                {detailVehicle && (
                  <div className="flex items-center gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/70">
                    <div className="h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-800">
                      <VehicleImage src={detailVehicle.photo ?? undefined} alt={detailVehicle.title} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge
                          status={detailVehicle.status}
                          className="gap-1 px-1.5 py-0.5 text-[9px]"
                        />
                        <span className="truncate text-[10px] font-semibold text-zinc-400">
                          {detailVehicle.code}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-display text-xs font-bold text-zinc-900 dark:text-white">
                        {detailLead.vehicleLabel}
                      </p>
                      <p className="mt-0.5 font-display text-xs font-extrabold text-zinc-800 tabular-nums dark:text-zinc-200">
                        {formatRupiah(detailVehicle.priceCash)}
                      </p>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 rounded-xl bg-zinc-50 p-3 dark:bg-zinc-900/70">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500">No. WhatsApp</span>
                    <span className="font-semibold text-zinc-900 tabular-nums dark:text-white">
                      {detailLead.phone}
                    </span>
                  </div>
                  {!detailVehicle && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-500">Unit Diminati</span>
                      <span className="text-right font-semibold text-zinc-900 dark:text-white">
                        {detailLead.vehicleLabel}
                      </span>
                    </div>
                  )}
                  {detailLead.offerPrice && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-500">Harga Nego</span>
                      <span className="font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                        {formatRupiah(detailLead.offerPrice)}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label htmlFor="lead-detail-notes" className="text-[11px] font-semibold text-zinc-500">
                      Catatan / Pesan
                    </label>
                    {canManageLeads && detailNotes !== detailLead.notes && (
                      <button
                        type="button"
                        disabled={savingNotes}
                        onClick={handleSaveDetailNotes}
                        className="inline-flex items-center gap-1 rounded-md bg-[#0D0D0F] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-[#0D0D0F] cursor-pointer"
                      >
                        <Save className="h-3 w-3" aria-hidden="true" />
                        {savingNotes ? 'Menyimpan…' : 'Simpan Catatan'}
                      </button>
                    )}
                  </div>
                  <Textarea
                    id="lead-detail-notes"
                    rows={3}
                    disabled={!canManageLeads}
                    value={detailNotes}
                    onChange={(e) => setDetailNotes(e.target.value)}
                    placeholder="Tulis catatan tindak lanjut pelanggan…"
                  />
                </div>

                <div>
                  <label
                    htmlFor="lead-detail-stage"
                    className="mb-1 block text-xs font-medium text-[#3f3f46] dark:text-[#d4d4d8]"
                  >
                    Tahap Pipeline
                  </label>
                  <Select
                    id="lead-detail-stage"
                    value={detailLead.stage}
                    disabled={!canManageLeads}
                    onChange={(e) => requestStageChange(detailLead, e.target.value as LeadStage)}
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s} disabled={!canTransitionStage(detailLead.stage, s)}>
                        {LEAD_STAGE_META[s].label}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* Stage & Notes Audit History */}
                {detailLead.history && detailLead.history.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-zinc-200/80 p-3 dark:border-zinc-800">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      Riwayat Perubahan
                    </p>
                    <div className="max-h-36 space-y-2 overflow-y-auto pr-1">
                      {detailLead.history.map((entry) => {
                        const beforeStage = entry.before?.stage as LeadStage | undefined;
                        const afterStage = entry.after?.stage as LeadStage | undefined;
                        const beforeNotes = entry.before?.notes as string | undefined;
                        const afterNotes = entry.after?.notes as string | undefined;
                        return (
                          <div
                            key={entry.id}
                            className="border-l-2 border-zinc-200 pl-2.5 text-[11px] dark:border-zinc-700"
                          >
                            <div className="flex items-center justify-between gap-2 text-zinc-500">
                              <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                                {entry.actorName}
                              </span>
                              <span className="text-[10px] tabular-nums">
                                {formatDateShort(entry.createdAt)}
                              </span>
                            </div>
                            {afterStage && (
                              <p className="text-zinc-600 dark:text-zinc-300">
                                Tahap:{' '}
                                {beforeStage ? `${LEAD_STAGE_META[beforeStage]?.label ?? beforeStage} → ` : ''}
                                <strong>{LEAD_STAGE_META[afterStage]?.label ?? afterStage}</strong>
                              </p>
                            )}
                            {afterNotes !== undefined && (
                              <p className="text-zinc-500 dark:text-zinc-400">
                                Catatan: {afterNotes || '(kosong)'}
                                {beforeNotes ? ` (sebelumnya: "${beforeNotes}")` : ''}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <a
                    href={`tel:${formatTelPhone(detailLead.phone)}`}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  >
                    <Phone className="h-4 w-4" aria-hidden="true" /> Telepon
                  </a>
                  <a
                    href={`https://wa.me/${formatWaPhone(detailLead.phone)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-3 text-xs font-semibold text-white hover:bg-[#15803D]"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" /> Chat WhatsApp
                  </a>
                </div>

                {(canManageLeads || canDeleteLeads) && (
                  <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                    {canManageLeads && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => startEditLead(detailLead)}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit Lead
                      </Button>
                    )}
                    {canDeleteLeads &&
                      (confirmDeleteOpen ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setConfirmDeleteOpen(false)}
                          >
                            Batal
                          </Button>
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            disabled={deleting}
                            onClick={handleDeleteLead}
                          >
                            {deleting ? 'Menghapus…' : 'Ya, Hapus'}
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400"
                          onClick={() => setConfirmDeleteOpen(true)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Hapus Lead
                        </Button>
                      ))}
                  </div>
                )}
              </div>
            ))}
        </Modal>

        {/* Confirmation Modal for Terminal Stage (Deal / Cancelled) */}
        <Modal
          open={Boolean(pendingStageChange)}
          onClose={() => setPendingStageChange(null)}
          title={
            pendingStageChange?.nextStage === 'deal'
              ? 'Konfirmasi Tahap Deal'
              : 'Konfirmasi Batalkan Lead'
          }
        >
          {pendingStageChange && (
            <div className="space-y-4 text-xs">
              <p className="text-zinc-600 dark:text-zinc-300">
                {pendingStageChange.nextStage === 'deal'
                  ? `Tandai lead ${pendingStageChange.lead.customerName} (${pendingStageChange.lead.vehicleLabel}) sebagai Deal? Tahap Deal bersifat final.`
                  : `Tandai lead ${pendingStageChange.lead.customerName} sebagai Batal? Lead yang dibatalkan tidak dapat langsung dipindah ke Deal.`}
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setPendingStageChange(null)}>
                  Kembali
                </Button>
                <Button
                  size="sm"
                  variant={pendingStageChange.nextStage === 'cancelled' ? 'danger' : 'primary'}
                  onClick={() => {
                    executeStageChange(pendingStageChange.lead.id, pendingStageChange.nextStage);
                    setPendingStageChange(null);
                  }}
                >
                  Ya, Lanjutkan
                </Button>
              </div>
            </div>
          )}
        </Modal>

        {/* Prompt Mark-Sold Modal after Lead moves to Deal */}
        <Modal
          open={Boolean(dealPrompt)}
          onClose={() => setDealPrompt(null)}
          title="Lead Berhasil Deal — Tandai Unit Terjual?"
        >
          {dealPrompt && (
            <div className="space-y-4 text-xs">
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    {dealPrompt.buyerName} ({dealPrompt.buyerPhone}) sudah berstatus Deal untuk{' '}
                    {dealPrompt.label}.
                  </p>
                  <p className="mt-1 opacity-80">
                    Unit ini masih berstatus aktif di stok. Buka halaman unit untuk mencatat transaksi penjualan (SOLD).
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setDealPrompt(null)}>
                  Nanti Saja
                </Button>
                <Link
                  href={`/admin/inventory/${dealPrompt.id}`}
                  onClick={() => setDealPrompt(null)}
                  className="inline-flex h-9 items-center justify-center rounded-xl bg-[#0D0D0F] px-3.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-[#0D0D0F]"
                >
                  Buka Unit & Tandai SOLD
                </Link>
              </div>
            </div>
          )}
        </Modal>

        {/* Mobile Floating Action Button (+ Lead) */}
        {canManageLeads && !addOpen && !detailLeadId && (
          <button
            type="button"
            onClick={handleOpenAdd}
            aria-label="Tambah lead baru"
            className="fixed right-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 inline-flex h-11 items-center gap-1.5 rounded-full bg-[#0D0D0F] px-4 text-xs font-semibold text-white shadow-lg shadow-black/20 touch-manipulation transition-transform active:scale-95 dark:bg-white dark:text-[#0D0D0F] cursor-pointer md:hidden"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Lead</span>
          </button>
        )}
      </div>
    </AdminLayout>
  );
}

export default AdminLeadsPage;
