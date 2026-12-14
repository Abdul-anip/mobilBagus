<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

class ResetOwnerPasswordCommand extends Command
{
    protected $signature = 'showroom:reset-owner-password
        {email? : Email akun owner (opsional, default owner pertama)}
        {--password= : Password baru (minimal 12 karakter)}';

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
            $password = $this->secret('Masukkan kata sandi baru (minimal 12 karakter)');
        }

        $validator = Validator::make(
            ['password' => $password],
            ['password' => ['required', 'string', Password::min(12)->uncompromised()]],
            ['password.min' => 'Kata sandi baru minimal 12 karakter.'],
        );

        if ($validator->fails()) {
            $this->error((string) $validator->errors()->first('password'));

            return self::FAILURE;
        }

        $user->forceFill([
            'password' => Hash::make((string) $password),
            'is_active' => true,
            'remember_token' => null,
        ])->save();

        DB::table((string) config('session.table', 'sessions'))
            ->where('user_id', $user->id)
            ->delete();

        $this->info("Kata sandi untuk {$user->email} berhasil diperbarui.");

        return self::SUCCESS;
    }
}
