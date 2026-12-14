import { useEffect, useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import { Kanban, List, MessageCircle, Phone, Plus, Save, Users } from 'lucide-react';
import { formatCompactRupiah, formatDateShort, formatRupiah } from '../../lib/format';
import type {
  AdminActiveVehicleOption,
  AdminLead,
  LeadSource,
  LeadStage,
} from '../../types/showroom';
import { AdminLayout } from '../../layouts/AdminLayout';
import { Button, Card, EmptyState, Input, Modal, Select, Textarea } from '../../components/ui/primitives';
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

function formatWaPhone(phone: string): string {
  return phone.replace(/\D/g, '').replace(/^0/, '62');
}

function formatTelPhone(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

interface AdminLeadsPageProps {
  leads: AdminLead[];
  activeVehicles: AdminActiveVehicleOption[];
}

export function AdminLeadsPage({ leads, activeVehicles }: AdminLeadsPageProps) {
  const [view, setView] = useState<'kanban' | 'table'>('kanban');
  const [mobileStage, setMobileStage] = useState<'ALL' | LeadStage>('ALL');
  const [detailLeadId, setDetailLeadId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [detailNotes, setDetailNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  const detailLead = leads.find((l) => l.id === detailLeadId) ?? null;
  const detailVehicle = detailLead?.vehicle ?? null;

  useEffect(() => {
    setDetailNotes(detailLead?.notes ?? '');
  }, [detailLead?.id, detailLead?.notes]);

  const addForm = useForm<{
    customer_name: string;
    phone: string;
    vehicle_id: string;
    source: LeadSource;
    notes: string;
  }>({
    customer_name: '',
    phone: '',
    vehicle_id: activeVehicles[0]?.id ?? '',
    source: 'Instagram',
    notes: '',
  });

  const handleOpenAdd = () => {
    addForm.clearErrors();
    if (!addForm.data.vehicle_id && activeVehicles[0]?.id) {
      addForm.setData('vehicle_id', activeVehicles[0].id);
    }
    setAddOpen(true);
  };

  const handleAddLead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.data.customer_name.trim() || addForm.processing) return;

    addForm.transform((data) => ({
      customer_name: data.customer_name.trim(),
      phone: data.phone.trim(),
      vehicle_id: data.vehicle_id ? Number(data.vehicle_id) : null,
      source: data.source,
      notes: data.notes.trim(),
    }));

    addForm.post('/admin/leads', {
      preserveScroll: true,
      onSuccess: () => {
        setAddOpen(false);
        addForm.reset('customer_name', 'phone', 'notes');
      },
    });
  };

  const handleStageChange = (leadId: string, nextStage: LeadStage) => {
    router.patch(
      `/admin/leads/${leadId}`,
      { stage: nextStage },
      { preserveScroll: true },
    );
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

  const mobileLeads = leads.filter((l) => (mobileStage === 'ALL' ? true : l.stage === mobileStage));

  return (
    <AdminLayout>
      <Head title="Leads & Minat — MOBILBAGUS Admin" />
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-balance text-zinc-900 dark:text-white">
              Leads & WhatsApp CRM
            </h1>
            <p className="text-xs text-zinc-500">
              Setiap klik tombol WhatsApp, Nego, atau Test Drive di Web Pelanggan langsung muncul di sini.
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
            <Button onClick={handleOpenAdd}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Tambah Lead
            </Button>
          </div>
        </div>

        {/* Mobile Stage Filter + Compact Card List (< md) */}
        <div className="space-y-3 md:hidden">
          <div className="flex flex-nowrap gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setMobileStage('ALL')}
              className={`min-h-[38px] shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/30 cursor-pointer ${
                mobileStage === 'ALL'
                  ? 'bg-[#0D0D0F] text-white dark:bg-white dark:text-[#0D0D0F]'
                  : 'border border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
              }`}
            >
              Semua ({leads.length})
            </button>
            {STAGES.map((stage) => {
              const count = leads.filter((l) => l.stage === stage).length;
              return (
                <button
                  key={stage}
                  type="button"
                  onClick={() => setMobileStage(stage)}
                  className={`min-h-[38px] shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/30 cursor-pointer ${
                    mobileStage === stage
                      ? 'bg-[#0D0D0F] text-white dark:bg-white dark:text-[#0D0D0F]'
                      : 'border border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                  }`}
                >
                  {LEAD_STAGE_META[stage].label} ({count})
                </button>
              );
            })}
          </div>

          {mobileLeads.length === 0 ? (
            <div className="pb-20">
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="Belum ada lead di tahap ini"
                description="Pilih tahap lain atau tambahkan lead baru."
                action={
                  <Button variant="outline" size="sm" onClick={() => setMobileStage('ALL')}>
                    Lihat Semua Lead
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 pb-20">
              {mobileLeads.map((lead) => (
                <Card key={lead.id} className="flex flex-col overflow-hidden text-xs">
                  {/* Clickable Top Area -> opens full Lead Detail Modal */}
                  <button
                    type="button"
                    onClick={() => setDetailLeadId(lead.id)}
                    className="flex flex-1 flex-col p-3 text-left transition-colors hover:bg-zinc-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0D0D0F]/20 dark:hover:bg-zinc-800/40 dark:focus-visible:ring-white/20 cursor-pointer"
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

                  {/* Single-Row Bottom Action Bar */}
                  <div className="flex items-center gap-1.5 border-t border-zinc-100 p-2 dark:border-zinc-800">
                    <Select
                      size="sm"
                      aria-label={`Pindah tahap ${lead.customerName}`}
                      value={lead.stage}
                      onChange={(e) => handleStageChange(lead.id, e.target.value as LeadStage)}
                      className="min-w-0 flex-1 pl-2 text-[11px]"
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>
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
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#16A34A] text-white transition-colors hover:bg-[#15803D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A]/40"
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
            <div className="grid gap-4 overflow-x-auto pb-2 lg:grid-cols-3 xl:grid-cols-6">
              {STAGES.map((stage) => {
                const meta = LEAD_STAGE_META[stage];
                const items = leads.filter((l) => l.stage === stage);
                return (
                  <div
                    key={stage}
                    className="flex min-w-[230px] flex-col rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/40"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.color}`}>
                        {meta.label}
                      </span>
                      <span className="text-xs font-bold text-zinc-400 tabular-nums">{items.length}</span>
                    </div>
                    <div className="space-y-2.5">
                      {items.map((lead) => (
                        <Card key={lead.id} className="p-3.5 text-xs space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setDetailLeadId(lead.id)}
                              className="text-left font-bold text-zinc-900 hover:underline dark:text-white cursor-pointer"
                            >
                              {lead.customerName}
                            </button>
                            <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                              {lead.source}
                            </span>
                          </div>
                          <p className="font-medium text-zinc-700 dark:text-zinc-300">{lead.vehicleLabel}</p>
                          {lead.offerPrice && (
                            <p className="font-bold text-emerald-600 tabular-nums">
                              Nego: {formatRupiah(lead.offerPrice)}
                            </p>
                          )}
                          <p className="text-[11px] leading-relaxed text-zinc-500">{lead.notes}</p>
                          <div className="flex items-center justify-between border-t border-zinc-100 pt-2 dark:border-zinc-800">
                            <span className="text-[10px] text-zinc-400">{lead.phone}</span>
                            <a
                              href={`https://wa.me/${formatWaPhone(lead.phone)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#16A34A] hover:bg-emerald-50"
                            >
                              <MessageCircle className="h-3 w-3" /> WA
                            </a>
                          </div>
                          <Select
                            size="sm"
                            aria-label={`Pindah tahap ${lead.customerName}`}
                            value={lead.stage}
                            onChange={(e) => handleStageChange(lead.id, e.target.value as LeadStage)}
                            className="mt-1 text-[11px]"
                          >
                            {STAGES.map((s) => (
                              <option key={s} value={s}>
                                Tahap: {LEAD_STAGE_META[s].label}
                              </option>
                            ))}
                          </Select>
                        </Card>
                      ))}
                      {items.length === 0 && (
                        <p className="py-6 text-center text-[11px] text-zinc-400">Belum ada lead</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
                    <tr>
                      <th className="px-4 py-3 font-semibold text-zinc-500">Pelanggan</th>
                      <th className="px-4 py-3 font-semibold text-zinc-500">Unit Diminati</th>
                      <th className="px-4 py-3 font-semibold text-zinc-500">Sumber</th>
                      <th className="px-4 py-3 font-semibold text-zinc-500">Catatan</th>
                      <th className="px-4 py-3 font-semibold text-zinc-500">Tanggal</th>
                      <th className="px-4 py-3 font-semibold text-zinc-500">Tahap</th>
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
                          <p className="text-[11px] text-zinc-500">{l.phone}</p>
                        </td>
                        <td className="px-4 py-3 font-medium">{l.vehicleLabel}</td>
                        <td className="px-4 py-3">{l.source}</td>
                        <td className="max-w-xs px-4 py-3 text-zinc-500">{l.notes}</td>
                        <td className="px-4 py-3 text-zinc-500">{formatDateShort(l.createdAt)}</td>
                        <td className="px-4 py-3">
                          <Select
                            size="sm"
                            aria-label={`Pindah tahap ${l.customerName}`}
                            value={l.stage}
                            onChange={(e) => handleStageChange(l.id, e.target.value as LeadStage)}
                            className="w-auto min-w-[140px]"
                          >
                            {STAGES.map((s) => (
                              <option key={s} value={s}>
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

        <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Tambah Lead Baru (Manual)">
          <form onSubmit={handleAddLead} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="lead-add-name">Nama Pelanggan *</label>
                <Input
                  id="lead-add-name"
                  required
                  aria-invalid={addForm.errors.customer_name ? 'true' : undefined}
                  value={addForm.data.customer_name}
                  onChange={(e) => addForm.setData('customer_name', e.target.value)}
                  placeholder="Budi Santoso"
                />
                {addForm.errors.customer_name && (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                    {addForm.errors.customer_name}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="lead-add-phone">No. WhatsApp *</label>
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
                  <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                    {addForm.errors.phone}
                  </p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="lead-add-vehicle">Unit Diminati</label>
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
                  <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                    {addForm.errors.vehicle_id}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="lead-add-source">Sumber Lead</label>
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
              <label htmlFor="lead-add-notes">Catatan</label>
              <Textarea
                id="lead-add-notes"
                rows={3}
                aria-invalid={addForm.errors.notes ? 'true' : undefined}
                value={addForm.data.notes}
                onChange={(e) => addForm.setData('notes', e.target.value)}
                placeholder="Tulis kebutuhan atau ringkasan percakapan pelanggan…"
              />
              {addForm.errors.notes && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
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

        {/* Lead Detail Modal (Mobile 2x2 Card Tap & Desktop Detail) */}
        <Modal
          open={Boolean(detailLead)}
          onClose={() => setDetailLeadId(null)}
          title={detailLead?.customerName ?? 'Detail Lead'}
          subtitle={
            detailLead
              ? `${detailLead.source} · ${formatDateShort(detailLead.createdAt)}`
              : undefined
          }
        >
          {detailLead && (
            <div className="space-y-3.5 text-xs">
              {detailVehicle && (
                <div className="flex items-center gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/70">
                  <div className="h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-800">
                    <VehicleImage src={detailVehicle.photo} alt={detailVehicle.title} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={detailVehicle.status} className="gap-1 px-1.5 py-0.5 text-[9px]" />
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

              <div className="rounded-xl bg-zinc-50 p-3 space-y-1.5 dark:bg-zinc-900/70">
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
                  {detailNotes !== detailLead.notes && (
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
                  value={detailNotes}
                  onChange={(e) => setDetailNotes(e.target.value)}
                  placeholder="Tulis catatan tindak lanjut pelanggan…"
                />
              </div>

              <div>
                <label htmlFor="lead-detail-stage" className="mb-1 block text-xs font-medium text-[#3f3f46] dark:text-[#d4d4d8]">
                  Tahap Pipeline
                </label>
                <Select
                  id="lead-detail-stage"
                  value={detailLead.stage}
                  onChange={(e) => handleStageChange(detailLead.id, e.target.value as LeadStage)}
                >
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {LEAD_STAGE_META[s].label}
                    </option>
                  ))}
                </Select>
              </div>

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
            </div>
          )}
        </Modal>

        {/* Mobile Floating Action Button Pill (+ Lead) above bottom navigation */}
        {!addOpen && !detailLeadId && (
          <button
            type="button"
            onClick={handleOpenAdd}
            aria-label="Tambah lead baru"
            className="fixed right-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 inline-flex h-11 items-center gap-1.5 rounded-full bg-[#0D0D0F] px-4 text-xs font-semibold text-white shadow-lg shadow-black/20 touch-manipulation transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/40 dark:bg-white dark:text-[#0D0D0F] dark:shadow-black/40 dark:focus-visible:ring-white/40 cursor-pointer md:hidden"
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
