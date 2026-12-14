<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#0D0D0F">
    <title>Terlalu Banyak Percobaan — MOBILBAGUS Padang</title>
    <style>
        *, *::before, *::after { box-sizing: border-box; }
        body {
            margin: 0;
            min-height: 100dvh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px 16px;
            background: #0D0D0F;
            color: #111827;
            font-family: 'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif;
            -webkit-font-smoothing: antialiased;
        }
        .card {
            width: 100%;
            max-width: 420px;
            background: #FFFFFF;
            border: 1px solid rgba(228, 228, 231, 0.9);
            border-radius: 16px;
            padding: 28px 24px;
            box-shadow: 0 24px 64px -16px rgba(0, 0, 0, 0.65);
            text-align: center;
        }
        .badge {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 48px;
            height: 48px;
            border-radius: 14px;
            background: #FEF3C7;
            color: #B45309;
            margin-bottom: 16px;
        }
        .code {
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.14em;
            text-transform: uppercase;
            color: #71717A;
            margin: 0 0 6px;
        }
        h1 {
            font-size: 19px;
            font-weight: 700;
            letter-spacing: -0.02em;
            color: #0D0D0F;
            margin: 0 0 8px;
        }
        p {
            font-size: 13px;
            line-height: 1.6;
            color: #52525B;
            margin: 0 0 20px;
        }
        .actions {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .btn-primary, .btn-outline {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            height: 44px;
            border-radius: 12px;
            font-size: 13px;
            font-weight: 600;
            text-decoration: none;
            transition: background-color 150ms ease;
        }
        .btn-primary {
            background: #0D0D0F;
            color: #FFFFFF;
        }
        .btn-primary:hover { background: #27272A; }
        .btn-outline {
            border: 1px solid #D4D4D8;
            background: #F4F5F7;
            color: #111827;
        }
        .btn-outline:hover { background: #EAECEF; }
    </style>
</head>
<body>
    <main class="card" role="alert">
        <div class="badge" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"/>
                <polyline points="12 6 12 12 16 14"/>
            </svg>
        </div>
        <p class="code">Batas Keamanan · 429</p>
        <h1>Terlalu Banyak Percobaan</h1>
        <p>
            Demi keamanan sistem, permintaan dari perangkat Anda dibatasi sementara.
            Silakan tunggu sekitar 1 menit lalu coba kembali.
        </p>
        <div class="actions">
            <a class="btn-primary" href="{{ url()->previous() !== url()->current() ? url()->previous() : url('/admin/login') }}">
                Kembali ke Halaman Sebelumnya
            </a>
            <a class="btn-outline" href="{{ url('/') }}">
                Kembali ke Katalog Showroom
            </a>
        </div>
    </main>
</body>
</html>
