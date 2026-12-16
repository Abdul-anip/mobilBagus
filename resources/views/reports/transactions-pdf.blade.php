<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Laporan Transaksi Penjualan — {{ $showroom->brand_name }}</title>
    <style>
        @page {
            margin: 18mm 14mm;
        }
        body {
            font-family: DejaVu Sans, Arial, Helvetica, sans-serif;
            font-size: 10px;
            color: #18181b;
            line-height: 1.4;
        }
        .header-table {
            width: 100%;
            border-collapse: collapse;
            border-bottom: 2px solid #0d0d0f;
            padding-bottom: 8px;
            margin-bottom: 14px;
        }
        .header-table td {
            vertical-align: top;
            padding-bottom: 8px;
        }
        .brand {
            font-size: 16px;
            font-weight: 700;
            letter-spacing: 0.4px;
            color: #0d0d0f;
        }
        .muted {
            color: #52525b;
            font-size: 9px;
        }
        .report-title {
            text-align: right;
            font-size: 13px;
            font-weight: 700;
            color: #0d0d0f;
        }
        .summary-table {
            width: 100%;
            border-collapse: separate;
            border-spacing: 6px 0;
            margin: 0 -6px 14px -6px;
        }
        .summary-card {
            background: #f4f4f5;
            border: 1px solid #e4e4e7;
            border-radius: 6px;
            padding: 8px 10px;
        }
        .summary-label {
            font-size: 8.5px;
            text-transform: uppercase;
            color: #52525b;
            letter-spacing: 0.3px;
        }
        .summary-value {
            font-size: 12px;
            font-weight: 700;
            color: #0d0d0f;
            margin-top: 2px;
        }
        .summary-value.positive {
            color: #15803d;
        }
        .summary-value.negative {
            color: #dc2626;
        }
        table.data {
            width: 100%;
            border-collapse: collapse;
        }
        table.data th {
            background: #0d0d0f;
            color: #ffffff;
            font-size: 8.5px;
            font-weight: 700;
            text-transform: uppercase;
            text-align: left;
            padding: 6px 6px;
            border: 1px solid #0d0d0f;
        }
        table.data td {
            padding: 5.5px 6px;
            border: 1px solid #e4e4e7;
            vertical-align: top;
            font-size: 9px;
        }
        table.data tbody tr:nth-child(even) {
            background: #fafafa;
        }
        .num {
            text-align: right;
            white-space: nowrap;
        }
        .center {
            text-align: center;
            white-space: nowrap;
        }
        .empty {
            text-align: center;
            padding: 20px;
            color: #71717a;
            font-style: italic;
        }
        .footer {
            margin-top: 14px;
            font-size: 8.5px;
            color: #71717a;
            text-align: right;
        }
    </style>
</head>
<body>
    @php
        $formatRp = static function (?int $amount): string {
            if ($amount === null) {
                return '-';
            }
            $prefix = $amount < 0 ? '-Rp' : 'Rp';

            return $prefix.number_format(abs($amount), 0, ',', '.');
        };
    @endphp

    <table class="header-table">
        <tr>
            <td style="width: 60%;">
                <div class="brand">{{ $showroom->brand_name }}</div>
                <div class="muted">{{ $showroom->address }}</div>
                <div class="muted">WA: {{ $showroom->whatsapp_display }}</div>
            </td>
            <td style="width: 40%;">
                <div class="report-title">Laporan Transaksi Penjualan</div>
                <div class="muted" style="text-align: right;">Periode: {{ $periodLabel }}</div>
                <div class="muted" style="text-align: right;">Dicetak: {{ $generatedAt }} WIB</div>
            </td>
        </tr>
    </table>

    <table class="summary-table">
        <tr>
            <td class="summary-card">
                <div class="summary-label">Unit Terjual</div>
                <div class="summary-value">{{ $summary['soldCount'] }} Unit</div>
            </td>
            <td class="summary-card">
                <div class="summary-label">Total Omzet</div>
                <div class="summary-value">{{ $formatRp($summary['totalRevenue']) }}</div>
            </td>
            @if ($canViewFinancialCosts)
                <td class="summary-card">
                    <div class="summary-label">HPP Unit Terjual</div>
                    <div class="summary-value">{{ $formatRp($summary['totalPurchaseCost']) }}</div>
                </td>
                <td class="summary-card">
                    <div class="summary-label">Rekondisi</div>
                    <div class="summary-value">{{ $formatRp($summary['totalReconditioningCost']) }}</div>
                </td>
                <td class="summary-card">
                    <div class="summary-label">Net Margin</div>
                    <div class="summary-value {{ $summary['totalNetMargin'] >= 0 ? 'positive' : 'negative' }}">
                        {{ $formatRp($summary['totalNetMargin']) }}
                    </div>
                </td>
            @endif
        </tr>
    </table>

    <table class="data">
        <thead>
            <tr>
                <th class="center" style="width: 24px;">No</th>
                <th style="width: 68px;">Tanggal</th>
                <th>Unit</th>
                <th>Pembeli</th>
                <th style="width: 86px;">Metode</th>
                <th class="num" style="width: 86px;">Harga Deal</th>
                @if ($canViewFinancialCosts)
                    <th class="num" style="width: 82px;">HPP</th>
                    <th class="num" style="width: 72px;">Rekondisi</th>
                    <th class="num" style="width: 82px;">Net Margin</th>
                @endif
            </tr>
        </thead>
        <tbody>
            @forelse ($rows as $idx => $row)
                <tr>
                    <td class="center">{{ $idx + 1 }}</td>
                    <td style="white-space: nowrap;">{{ $row['date'] }}</td>
                    <td>{{ $row['vehicleLabel'] }}</td>
                    <td>{{ $row['buyerName'] }}</td>
                    <td>
                        {{ $row['paymentMethod'] }}
                        @if ($row['leasingPartner'])
                            <div class="muted">{{ $row['leasingPartner'] }}</div>
                        @endif
                    </td>
                    <td class="num">{{ $formatRp($row['dealPrice']) }}</td>
                    @if ($canViewFinancialCosts)
                        <td class="num">{{ $formatRp($row['purchaseCost']) }}</td>
                        <td class="num">{{ $formatRp($row['reconditioningCost']) }}</td>
                        <td class="num">{{ $formatRp($row['netMargin']) }}</td>
                    @endif
                </tr>
            @empty
                <tr>
                    <td colspan="{{ $canViewFinancialCosts ? 9 : 6 }}" class="empty">
                        Belum ada transaksi terjual pada periode ini.
                    </td>
                </tr>
            @endforelse
        </tbody>
    </table>

    <div class="footer">
        Dokumen internal {{ $showroom->brand_name }} · Hanya mencakup transaksi aktif (transaksi batal dikecualikan).
    </div>
</body>
</html>
