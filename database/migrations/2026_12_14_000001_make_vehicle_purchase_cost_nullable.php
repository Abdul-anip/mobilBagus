<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            $table->bigInteger('purchase_cost')->nullable()->default(null)->change();
        });

        Schema::table('sale_transactions', function (Blueprint $table) {
            $table->bigInteger('purchase_cost')->nullable()->change();
            $table->bigInteger('net_margin')->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('sale_transactions', function (Blueprint $table) {
            $table->bigInteger('purchase_cost')->default(0)->nullable(false)->change();
            $table->bigInteger('net_margin')->default(0)->nullable(false)->change();
        });

        Schema::table('vehicles', function (Blueprint $table) {
            $table->bigInteger('purchase_cost')->default(0)->nullable(false)->change();
        });
    }
};
