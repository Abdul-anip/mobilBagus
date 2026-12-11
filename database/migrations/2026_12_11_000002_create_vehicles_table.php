<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('vehicles', function (Blueprint $table) {
            $table->id();
            $table->string('slug')->unique();
            $table->string('code')->unique();
            $table->string('brand');
            $table->string('model');
            $table->string('variant')->default('');
            $table->smallInteger('year');
            $table->string('transmission', 32);
            $table->string('fuel_type', 32)->default('Bensin');
            $table->string('body_type', 32)->default('MPV');
            $table->integer('mileage_km')->default(0);
            $table->string('color')->default('-');
            $table->string('plate_code', 16)->default('BA');
            $table->string('plate_region')->default('Padang');
            $table->string('tax_status', 32)->default('Hidup');
            $table->date('tax_expiry')->nullable();
            $table->bigInteger('price_cash');
            $table->bigInteger('purchase_cost')->default(0);
            $table->bigInteger('reconditioning_cost')->default(0);
            $table->bigInteger('credit_min_dp')->nullable();
            $table->bigInteger('credit_installment')->nullable();
            $table->smallInteger('credit_tenor')->nullable();
            $table->string('credit_insurance', 32)->nullable();
            $table->string('status', 32)->default('READY');
            $table->date('acquired_at')->useCurrent();
            $table->integer('click_count')->default(0);
            $table->smallInteger('inspection_score')->default(0);
            $table->jsonb('inspection_checklist')->default('[]');
            $table->jsonb('highlights')->default('[]');
            $table->text('description')->default('');
            $table->boolean('featured')->default(false);
            $table->timestamp('sold_at')->nullable();
            $table->softDeletes();
            $table->timestamps();

            $table->index(['status', 'created_at']);
            $table->index('brand');
            $table->index('body_type');
            $table->index('fuel_type');
            $table->index('click_count');
            $table->index('deleted_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vehicles');
    }
};
