<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('showroom_settings', function (Blueprint $table) {
            $table->id();
            $table->string('brand_name');
            $table->string('instagram_handle');
            $table->string('tiktok_handle');
            $table->text('address');
            $table->text('maps_url');
            $table->string('pic_name');
            $table->string('whatsapp_display', 32);
            $table->string('whatsapp_number', 32);
            $table->string('operating_hours');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('showroom_settings');
    }
};
