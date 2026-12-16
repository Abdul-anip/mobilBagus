<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('vehicle_templates', function (Blueprint $table): void {
            $table->id();
            $table->string('brand', 80);
            $table->string('model', 120);
            $table->string('variant', 120)->default('');
            $table->string('transmission', 30)->nullable();
            $table->string('body_type', 30)->nullable();
            $table->string('fuel_type', 30)->nullable();
            $table->boolean('is_system')->default(false);
            $table->timestamps();

            $table->index(['brand', 'model']);
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement(
                'CREATE UNIQUE INDEX vehicle_templates_unique_ci ON vehicle_templates (LOWER(brand), LOWER(model), LOWER(variant))'
            );
        } else {
            Schema::table('vehicle_templates', function (Blueprint $table): void {
                $table->unique(['brand', 'model', 'variant'], 'vehicle_templates_unique_ci');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('vehicle_templates');
    }
};
