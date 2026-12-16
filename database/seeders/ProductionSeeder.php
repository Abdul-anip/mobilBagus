<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Models\ShowroomSetting;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class ProductionSeeder extends Seeder
{
    public function run(): void
    {
        $configuredName = config('auth.owner.name');
        $name = is_string($configuredName) && trim($configuredName) !== ''
            ? trim($configuredName)
            : 'Owner MOBILBAGUS';

        $configuredEmail = config('auth.owner.email');
        $email = is_string($configuredEmail) && trim($configuredEmail) !== ''
            ? Str::lower(trim($configuredEmail))
            : 'owner@mobilbaguspadang.com';

        $existingOwner = User::query()
            ->whereRaw('LOWER(email) = ?', [$email])
            ->first();

        if ($existingOwner) {
            if ($existingOwner->role !== UserRole::Owner) {
                throw new \RuntimeException(
                    "Account {$email} already exists with role {$existingOwner->role->value} and cannot be promoted by ProductionSeeder.",
                );
            }

            $existingOwner->update([
                'name' => $name,
            ]);
        } else {
            $rawPassword = env('OWNER_PASSWORD');

            if ($rawPassword === null) {
                $rawPassword = config('auth.owner.password');
            }

            $password = is_string($rawPassword) ? $rawPassword : '';
            $validator = Validator::make(
                ['password' => $password],
                ['password' => ['required', 'string', Password::min(12)->max(72)->uncompromised()]],
            );

            if (mb_strlen(trim($password)) < 12 || $validator->fails()) {
                throw new \RuntimeException(
                    'OWNER_PASSWORD must be configured with at least 12 non-whitespace characters (max 72) and not appear in known data breaches when running ProductionSeeder.',
                );
            }

            User::query()->create([
                'name' => $name,
                'email' => $email,
                'password' => $password,
                'role' => UserRole::Owner,
                'is_active' => true,
            ]);
        }

        if (! ShowroomSetting::query()->exists()) {
            ShowroomSetting::query()->create(ShowroomSetting::defaults());
            ShowroomSetting::clearCache();
        }

        $this->call(VehicleTemplateSeeder::class);
    }
}
