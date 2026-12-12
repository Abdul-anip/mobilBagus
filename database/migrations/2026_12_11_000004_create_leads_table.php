<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('leads', function (Blueprint $table) {
            $table->id();
            $table->string('customer_name');
            $table->string('phone', 32);
            $table->foreignId('vehicle_id')->nullable()->constrained()->nullOnDelete();
            $table->string('vehicle_label');
            $table->string('source', 32);
            $table->string('stage', 32)->default('new');
            $table->bigInteger('offer_price')->nullable();
            $table->text('notes')->default('');
            $table->timestamps();

            $table->index(['stage', 'created_at']);
            $table->index('vehicle_id');
            $table->index('source');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('leads');
    }
};
