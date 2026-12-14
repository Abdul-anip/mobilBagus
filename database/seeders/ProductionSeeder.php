<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Models\ShowroomSetting;
use App\Models\User;
use Illuminate\Database\Seeder;

class ProductionSeeder extends Seeder
{
    public function run(): void
    {
        $name = env('OWNER_NAME');
        $name = is_string($name) && trim($name) !== '' ? trim($name) : 'Owner MOBILBAGUS';

        $email = env('OWNER_EMAIL');
        $email = is_string($email) && trim($email) !== '' ? trim($email) : 'owner@mobilbaguspadang.com';

        $password = env('OWNER_PASSWORD');
        $password = is_string($password) && trim($password) !== '' ? $password : null;

        if ($password === null || mb_strlen($password) < 12) {
            throw new \RuntimeException(
                'OWNER_PASSWORD must be configured with at least 12 characters when running ProductionSeeder.',
            );
        }

        $existingOwner = User::query()->where('email', $email)->first();

        if ($existingOwner) {
            $existingOwner->update([
                'name' => $name,
                'role' => UserRole::Owner,
                'is_active' => true,
            ]);
        } else {
            User::query()->create([
                'name' => $name,
                'email' => $email,
                'password' => $password,
                'role' => UserRole::Owner,
                'is_active' => true,
            ]);
        }

        $setting = ShowroomSetting::query()->orderBy('id')->first();
        if ($setting) {
            $setting->update(ShowroomSetting::defaults());
        } else {
            ShowroomSetting::query()->create(ShowroomSetting::defaults());
        }

        ShowroomSetting::clearCache();
    }
}
