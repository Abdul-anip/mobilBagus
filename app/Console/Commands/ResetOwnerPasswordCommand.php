<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class ResetOwnerPasswordCommand extends Command
{
    protected $signature = 'showroom:reset-owner-password
        {email? : Email akun owner (opsional, default owner aktif pertama)}
        {--password= : Password baru (tidak disarankan di produksi; gunakan prompt interaktif atau --password-stdin)}
        {--password-stdin : Baca kata sandi baru dari STDIN}
        {--activate : Aktifkan kembali akun owner yang sedang nonaktif}';

    protected $description = 'Reset kata sandi akun pemilik showroom secara langsung melalui CLI VPS';

    public function handle(): int
    {
        $email = $this->argument('email');

        $user = is_string($email) && trim($email) !== ''
            ? User::query()
                ->where('role', UserRole::Owner)
                ->whereRaw('LOWER(email) = ?', [Str::lower(trim($email))])
                ->first()
            : User::query()
                ->where('role', UserRole::Owner)
                ->orderByDesc('is_active')
                ->orderBy('id')
                ->first();

        if (! $user) {
            $this->error('Akun owner tidak ditemukan.');

            return self::FAILURE;
        }

        $wasInactive = ! $user->is_active;
        $shouldActivate = (bool) $this->option('activate');

        if ($wasInactive && ! $shouldActivate) {
            if ($this->input->isInteractive()) {
                $shouldActivate = $this->confirm(
                    "Akun owner {$user->email} saat ini nonaktif. Aktifkan kembali akun ini?",
                    false,
                );
            }

            if (! $shouldActivate) {
                $this->error("Akun owner {$user->email} sedang nonaktif. Tambahkan opsi --activate untuk mengaktifkannya kembali.");

                return self::FAILURE;
            }
        }

        $password = null;

        if ((bool) $this->option('password-stdin')) {
            $stdin = stream_get_contents(STDIN);
            $password = is_string($stdin) ? rtrim($stdin, "\r\n") : '';
        } elseif ($this->option('password') !== null) {
            $this->warn('Peringatan: Opsi --password dapat terekam di shell history dan daftar proses. Gunakan prompt interaktif atau --password-stdin di produksi.');
            $password = $this->option('password');
        } else {
            $password = $this->secret('Masukkan kata sandi baru (minimal 12 karakter)');
        }

        if (! is_string($password) || mb_strlen(trim($password)) < 12) {
            $this->error('Kata sandi baru minimal 12 karakter (tidak termasuk spasi di awal/akhir).');

            return self::FAILURE;
        }

        $validator = Validator::make(
            ['password' => $password],
            ['password' => ['required', 'string', Password::min(12)->max(72)->uncompromised()]],
            [
                'password.min' => 'Kata sandi baru minimal 12 karakter.',
                'password.max' => 'Kata sandi baru maksimal 72 karakter.',
            ],
        );

        if ($validator->fails()) {
            $this->error((string) $validator->errors()->first('password'));

            return self::FAILURE;
        }

        $user->forceFill([
            'password' => Hash::make($password),
            'is_active' => $user->is_active || $shouldActivate,
            'remember_token' => null,
        ])->save();

        $user->revokeDatabaseSessions();

        AuditLog::create([
            'user_id' => $user->id,
            'action' => 'owner.password_reset',
            'auditable_type' => User::class,
            'auditable_id' => $user->id,
            'before' => $wasInactive ? ['is_active' => false] : null,
            'after' => [
                'email' => $user->email,
                'password_reset' => true,
                'is_active' => $user->is_active,
            ],
        ]);

        $this->info("Kata sandi untuk {$user->email} berhasil diperbarui.");

        return self::SUCCESS;
    }
}
