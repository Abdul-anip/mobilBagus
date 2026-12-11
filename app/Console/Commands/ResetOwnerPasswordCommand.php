<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;

class ResetOwnerPasswordCommand extends Command
{
    protected $signature = 'showroom:reset-owner-password
        {email? : Email akun owner (opsional, default owner pertama)}
        {--password= : Password baru (minimal 8 karakter)}';

    protected $description = 'Reset kata sandi akun pemilik showroom secara langsung melalui CLI VPS';

    public function handle(): int
    {
        $email = $this->argument('email');

        $user = is_string($email) && trim($email) !== ''
            ? User::query()->where('email', trim($email))->first()
            : User::query()->where('role', UserRole::Owner)->orderBy('id')->first();

        if (! $user) {
            $this->error('Akun owner tidak ditemukan.');

            return self::FAILURE;
        }

        $password = $this->option('password');

        if ($password === null) {
            $password = $this->secret('Masukkan kata sandi baru (minimal 8 karakter)');
        }

        if (! is_string($password) || mb_strlen($password) < 8) {
            $this->error('Kata sandi baru minimal 8 karakter.');

            return self::FAILURE;
        }

        $user->forceFill([
            'password' => Hash::make($password),
            'is_active' => true,
            'remember_token' => null,
        ])->save();

        $this->info("Kata sandi untuk {$user->email} berhasil diperbarui.");

        return self::SUCCESS;
    }
}
