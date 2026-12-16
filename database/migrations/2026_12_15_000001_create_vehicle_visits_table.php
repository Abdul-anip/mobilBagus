<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('vehicle_visits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vehicle_id')->constrained()->cascadeOnDelete();
            $table->char('ip_hash', 64);
            $table->date('visited_date');
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['vehicle_id', 'ip_hash', 'visited_date'], 'vehicle_visits_unique_daily_ip');
            $table->index(['visited_date', 'vehicle_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vehicle_visits');
    }
};
