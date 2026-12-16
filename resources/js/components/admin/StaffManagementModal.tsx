import { useState } from 'react';
import { useForm } from '@inertiajs/react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Save,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { AdminStaffUser, UserRole } from '../../types/showroom';
import { Button, Input, Modal, Select } from '../ui/primitives';

const ROLE_META: Record<UserRole, { label: string; summary: string; badgeClass: string }> = {
  owner: {
    label: 'Owner',
    summary: 'Akses penuh: pengaturan showroom, akun staf, HPP/margin, hapus unit & transaksi.',
    badgeClass: 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900',
  },
  finance: {
    label: 'Finance',
    summary: 'Kelola unit, lihat HPP/margin & omzet, edit/void transaksi, kelola & hapus lead.',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
  sales: {
    label: 'Sales',
    summary: 'Tambah/edit unit, ubah status, tandai SOLD, kelola lead & lihat omzet (tanpa HPP).',
    badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300',
  },
  qc: {
    label: 'QC / Inspeksi',
    summary: 'Edit data unit dan isi skor inspeksi QC (tanpa akses omzet, transaksi, atau lead).',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  },
};

type StaffModalView =
  | { mode: 'list' }
  | { mode: 'create' }
  | { mode: 'edit'; staff: AdminStaffUser }
  | { mode: 'reset'; staff: AdminStaffUser };

export function StaffManagementModal({
  open,
  onClose,
  staffUsers,
  currentUserId,
}: {
  open: boolean;
  onClose: () => void;
  staffUsers: AdminStaffUser[];
  currentUserId: string | undefined;
}) {
  const [view, setView] = useState<StaffModalView>({ mode: 'list' });
  const [showCreatePass, setShowCreatePass] = useState(false);
  const [showResetPass, setShowResetPass] = useState(false);

  const createForm = useForm({
    name: '',
    email: '',
    role: 'sales' as UserRole,
    password: '',
    password_confirmation: '',
  });

  const editForm = useForm({
    name: '',
    role: 'sales' as UserRole,
    is_active: true,
  });

  const resetForm = useForm({
    password: '',
    password_confirmation: '',
  });

  const handleClose = () => {
    setView({ mode: 'list' });
    createForm.clearErrors();
    editForm.clearErrors();
    resetForm.clearErrors();
    onClose();
  };

  const openCreate = () => {
    createForm.reset();
    createForm.clearErrors();
    setShowCreatePass(false);
    setView({ mode: 'create' });
  };

  const openEdit = (staff: AdminStaffUser) => {
    editForm.clearErrors();
    editForm.setData({
      name: staff.name,
      role: staff.role,
      is_active: staff.isActive,
    });
    setView({ mode: 'edit', staff });
  };

  const openReset = (staff: AdminStaffUser) => {
    resetForm.reset();
    resetForm.clearErrors();
    setShowResetPass(false);
    setView({ mode: 'reset', staff });
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (createForm.processing) return;
    createForm.post('/admin/staff', {
      preserveScroll: true,
      onSuccess: () => {
        createForm.reset();
        setView({ mode: 'list' });
      },
    });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (view.mode !== 'edit' || editForm.processing) return;
    editForm.patch(`/admin/staff/${view.staff.id}`, {
      preserveScroll: true,
      onSuccess: () => {
        setView({ mode: 'list' });
      },
    });
  };

  const handleResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (view.mode !== 'reset' || resetForm.processing) return;
    resetForm.put(`/admin/staff/${view.staff.id}/password`, {
      preserveScroll: true,
      onSuccess: () => {
        resetForm.reset();
        setView({ mode: 'list' });
      },
    });
  };

  const modalTitle =
    view.mode === 'create'
      ? 'Tambah Akun Staf Baru'
      : view.mode === 'edit'
        ? `Edit Akun — ${view.staff.name}`
        : view.mode === 'reset'
          ? `Reset Kata Sandi — ${view.staff.name}`
          : 'Manajemen Akun Staf';

  const modalSubtitle =
    view.mode === 'create'
      ? 'Akun baru langsung aktif dan dapat login di /admin/login'
      : view.mode === 'edit'
        ? view.staff.email
        : view.mode === 'reset'
          ? `Tetapkan kata sandi sementara baru untuk ${view.staff.email}`
          : 'Khusus Owner · Tambah akun, atur role, nonaktifkan, atau reset sandi';

  return (
    <Modal open={open} onClose={handleClose} title={modalTitle} subtitle={modalSubtitle} maxWidth="max-w-2xl">
      {view.mode === 'list' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Total <strong className="text-zinc-900 dark:text-white">{staffUsers.length}</strong> akun ·{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">
                {staffUsers.filter((u) => u.isActive).length} aktif
              </strong>
            </p>
            <Button size="sm" onClick={openCreate}>
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah Akun Staf
            </Button>
          </div>

          <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200/80 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950/40">
            {staffUsers.map((staff) => {
              const isSelf = currentUserId === staff.id;
              const roleInfo = ROLE_META[staff.role];
              return (
                <div
                  key={staff.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                        {staff.name}
                      </span>
                      {isSelf && (
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                          Anda
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${roleInfo.badgeClass}`}
                      >
                        {roleInfo.label}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          staff.isActive
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                        }`}
                      >
                        {staff.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {staff.email}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button variant="outline" size="sm" onClick={() => openEdit(staff)}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                    {!isSelf && (
                      <Button variant="outline" size="sm" onClick={() => openReset(staff)}>
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        Reset Sandi
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {view.mode === 'create' && (
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="staff-create-name">Nama Lengkap *</label>
              <Input
                id="staff-create-name"
                required
                value={createForm.data.name}
                onChange={(e) => createForm.setData('name', e.target.value)}
                placeholder="Rizki Pratama"
                aria-invalid={createForm.errors.name ? 'true' : undefined}
              />
              {createForm.errors.name && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {createForm.errors.name}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="staff-create-email">Email Login *</label>
              <Input
                id="staff-create-email"
                type="email"
                required
                value={createForm.data.email}
                onChange={(e) => createForm.setData('email', e.target.value)}
                placeholder="sales@mobilbaguspadang.com"
                aria-invalid={createForm.errors.email ? 'true' : undefined}
              />
              {createForm.errors.email && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {createForm.errors.email}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="staff-create-role">Role & Hak Akses *</label>
            <Select
              id="staff-create-role"
              value={createForm.data.role}
              onChange={(e) => createForm.setData('role', e.target.value as UserRole)}
              aria-invalid={createForm.errors.role ? 'true' : undefined}
            >
              <option value="sales">Sales</option>
              <option value="qc">QC / Inspeksi</option>
              <option value="finance">Finance</option>
              <option value="owner">Owner</option>
            </Select>
            <p className="mt-1.5 flex items-start gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
              <span>{ROLE_META[createForm.data.role].summary}</span>
            </p>
            {createForm.errors.role && (
              <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626] dark:text-red-400">
                {createForm.errors.role}
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="staff-create-password">Kata Sandi Awal *</label>
              <div className="relative">
                <Input
                  id="staff-create-password"
                  type={showCreatePass ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={12}
                  required
                  value={createForm.data.password}
                  onChange={(e) => createForm.setData('password', e.target.value)}
                  placeholder="Minimal 12 karakter…"
                  className="pr-10"
                  aria-invalid={createForm.errors.password ? 'true' : undefined}
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePass((prev) => !prev)}
                  aria-label={showCreatePass ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                >
                  {showCreatePass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {createForm.errors.password && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {createForm.errors.password}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="staff-create-password-confirm">Konfirmasi Kata Sandi *</label>
              <Input
                id="staff-create-password-confirm"
                type={showCreatePass ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={12}
                required
                value={createForm.data.password_confirmation}
                onChange={(e) => createForm.setData('password_confirmation', e.target.value)}
                placeholder="Ulangi kata sandi…"
              />
            </div>
          </div>

          <div className="flex justify-between gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setView({ mode: 'list' })}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Kembali
            </Button>
            <Button type="submit" disabled={createForm.processing}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {createForm.processing ? 'Menyimpan…' : 'Buat Akun Staf'}
            </Button>
          </div>
        </form>
      )}

      {view.mode === 'edit' && (
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div>
            <label htmlFor="staff-edit-name">Nama Lengkap *</label>
            <Input
              id="staff-edit-name"
              required
              value={editForm.data.name}
              onChange={(e) => editForm.setData('name', e.target.value)}
              aria-invalid={editForm.errors.name ? 'true' : undefined}
            />
            {editForm.errors.name && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                {editForm.errors.name}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="staff-edit-role">Role & Hak Akses *</label>
            <Select
              id="staff-edit-role"
              value={editForm.data.role}
              onChange={(e) => editForm.setData('role', e.target.value as UserRole)}
              aria-invalid={editForm.errors.role ? 'true' : undefined}
            >
              <option value="sales">Sales</option>
              <option value="qc">QC / Inspeksi</option>
              <option value="finance">Finance</option>
              <option value="owner">Owner</option>
            </Select>
            <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              {ROLE_META[editForm.data.role].summary}
            </p>
            {editForm.errors.role && (
              <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626] dark:text-red-400">
                {editForm.errors.role}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
            <label className="mb-0 flex items-start gap-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100 cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.data.is_active}
                disabled={currentUserId === view.staff.id}
                onChange={(e) => editForm.setData('is_active', e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-400 accent-[#0D0D0F] dark:accent-white"
              />
              <span>
                Akun Aktif (diizinkan login ke panel admin)
                <span className="mt-0.5 block font-normal text-zinc-500 dark:text-zinc-400">
                  {currentUserId === view.staff.id
                    ? 'Akun Anda sendiri tidak dapat dinonaktifkan.'
                    : 'Menonaktifkan akun akan langsung memutus akses login dan menghapus notifikasi perangkat staf ini.'}
                </span>
              </span>
            </label>
            {editForm.errors.is_active && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                {editForm.errors.is_active}
              </p>
            )}
          </div>

          <div className="flex justify-between gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setView({ mode: 'list' })}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Kembali
            </Button>
            <Button type="submit" disabled={editForm.processing}>
              <Save className="h-4 w-4" aria-hidden="true" />
              {editForm.processing ? 'Menyimpan…' : 'Simpan Perubahan'}
            </Button>
          </div>
        </form>
      )}

      {view.mode === 'reset' && (
        <form onSubmit={handleResetSubmit} className="space-y-4">
          <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
            Karena tidak menggunakan SMTP, sampaikan kata sandi sementara ini langsung ke{' '}
            <strong>{view.staff.name}</strong> lalu minta staf menggantinya di menu Ganti Password.
          </p>

          <div>
            <label htmlFor="staff-reset-password">Kata Sandi Baru *</label>
            <div className="relative">
              <Input
                id="staff-reset-password"
                type={showResetPass ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={12}
                required
                value={resetForm.data.password}
                onChange={(e) => resetForm.setData('password', e.target.value)}
                placeholder="Minimal 12 karakter…"
                className="pr-10"
                aria-invalid={resetForm.errors.password ? 'true' : undefined}
              />
              <button
                type="button"
                onClick={() => setShowResetPass((prev) => !prev)}
                aria-label={showResetPass ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
              >
                {showResetPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {resetForm.errors.password && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                {resetForm.errors.password}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="staff-reset-password-confirm">Konfirmasi Kata Sandi Baru *</label>
            <Input
              id="staff-reset-password-confirm"
              type={showResetPass ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={12}
              required
              value={resetForm.data.password_confirmation}
              onChange={(e) => resetForm.setData('password_confirmation', e.target.value)}
              placeholder="Ulangi kata sandi baru…"
            />
          </div>

          <div className="flex justify-between gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setView({ mode: 'list' })}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Kembali
            </Button>
            <Button type="submit" disabled={resetForm.processing}>
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              {resetForm.processing ? 'Mereset…' : 'Reset Kata Sandi'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
