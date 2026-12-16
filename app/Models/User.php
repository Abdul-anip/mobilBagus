<?php

namespace App\Models;

use App\Enums\UserRole;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use NotificationChannels\WebPush\HasPushSubscriptions;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, HasPushSubscriptions, Notifiable;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
        'role',
        'is_active',
    ];

    /**
     * The model's default values for attributes.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'role' => UserRole::Owner->value,
        'is_active' => true,
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'role' => UserRole::class,
            'is_active' => 'boolean',
        ];
    }

    /**
     * Determine whether this user is permitted to view HPP, reconditioning, and net margin figures.
     */
    public function canViewFinancialCosts(): bool
    {
        if (! (bool) ShowroomSetting::current()->enable_financial_costs) {
            return false;
        }

        return $this->role === UserRole::Owner || $this->role === UserRole::Finance;
    }

    /**
     * Determine whether this user can edit or void sale transactions.
     */
    public function canManageTransactions(): bool
    {
        return $this->role === UserRole::Owner || $this->role === UserRole::Finance;
    }

    /**
     * Determine whether this user can view sales revenue, deal prices, buyer phone, and export CSV.
     */
    public function canViewSalesSummary(): bool
    {
        return in_array($this->role, [UserRole::Owner, UserRole::Finance, UserRole::Sales], true);
    }

    /**
     * Determine whether this user can create or edit CRM leads.
     */
    public function canManageLeads(): bool
    {
        return in_array($this->role, [UserRole::Owner, UserRole::Finance, UserRole::Sales], true);
    }

    /**
     * Determine whether this user can soft-delete CRM leads.
     */
    public function canDeleteLeads(): bool
    {
        return $this->role === UserRole::Owner || $this->role === UserRole::Finance;
    }

    /**
     * Revoke persisted database sessions for this user when using the database session driver.
     */
    public function revokeDatabaseSessions(?string $exceptSessionId = null): void
    {
        if (config('session.driver') !== 'database') {
            return;
        }

        $connection = config('session.connection');
        $table = (string) config('session.table', 'sessions');

        if (! Schema::connection($connection)->hasTable($table)) {
            return;
        }

        $query = DB::connection($connection)
            ->table($table)
            ->where('user_id', $this->id);

        if ($exceptSessionId !== null && $exceptSessionId !== '') {
            $query->where('id', '!=', $exceptSessionId);
        }

        $query->delete();
    }
}
