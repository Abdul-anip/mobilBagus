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

        if ($password === null) {
            if (app()->isProduction()) {
                throw new \RuntimeException('OWNER_PASSWORD must be configured when running ProductionSeeder in production.');
            }

            $password = 'password';
        }

        User::query()->updateOrCreate(
            ['email' => $email],
            [
                'name' => $name,
                'password' => $password,
                'role' => UserRole::Owner,
                'is_active' => true,
            ],
        );

        $setting = ShowroomSetting::query()->orderBy('id')->first();
        if ($setting) {
            $setting->update(ShowroomSetting::defaults());
        } else {
            ShowroomSetting::query()->create(ShowroomSetting::defaults());
        }

        ShowroomSetting::clearCache();
    }
}
