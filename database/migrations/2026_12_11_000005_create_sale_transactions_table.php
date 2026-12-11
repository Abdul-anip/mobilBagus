<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sale_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vehicle_id')->constrained();
            $table->string('vehicle_label');
            $table->string('brand');
            $table->string('buyer_name');
            $table->string('buyer_phone', 32)->nullable();
            $table->bigInteger('deal_price');
            $table->bigInteger('purchase_cost');
            $table->bigInteger('reconditioning_cost');
            $table->bigInteger('net_margin');
            $table->string('payment_method', 32);
            $table->string('leasing_partner')->nullable();
            $table->timestamp('sold_at');
            $table->integer('days_to_sell');
            $table->text('buyer_quote')->nullable();
            $table->timestamp('voided_at')->nullable();
            $table->text('void_reason')->nullable();
            $table->timestamps();

            $table->index(['voided_at', 'sold_at']);
        });

        DB::statement('CREATE UNIQUE INDEX sale_transactions_active_vehicle_unique ON sale_transactions (vehicle_id) WHERE voided_at IS NULL');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS sale_transactions_active_vehicle_unique');
        Schema::dropIfExists('sale_transactions');
    }
};
