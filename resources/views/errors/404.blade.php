@php
    try {
        $showroom = \App\Models\ShowroomSetting::current();
    } catch (\Throwable) {
        $showroom = new \App\Models\ShowroomSetting(\App\Models\ShowroomSetting::defaults());
    }

    $isVehicleLink = request()->is('mobil/*');
    $waDigits = preg_replace('/\D+/', '', (string) $showroom->whatsapp_number) ?: '628126718086';
    $waText = $isVehicleLink
        ? "Halo Admin {$showroom->brand_name}, saya membuka tautan unit yang sudah tidak tersedia. Boleh dibantu rekomendasi unit serupa yang READY?"
        : "Halo Admin {$showroom->brand_name}, saya ingin konsultasi unit mobil bekas yang tersedia.";
    $waUrl = 'https://wa.me/'.$waDigits.'?text='.rawurlencode($waText);
@endphp
<!doctype html>
<html lang="id">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="theme-color" content="#0D0D0F" />
    <link rel="icon" type="image/png" href="/mobilbagus-logo.png" />
    <title>404 — Halaman Tidak Ditemukan | {{ $showroom->brand_name }} Padang</title>
    <style>
        * { box-sizing: border-box; }
        body {
            margin: 0;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
            background: #F6F7F9;
            color: #111827;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
            -webkit-font-smoothing: antialiased;
        }
        .card {
            width: 100%;
            max-width: 480px;
            background: #FFFFFF;
            border: 1px solid #E4E4E7;
            border-radius: 20px;
            padding: 32px 28px;
            text-align: center;
            box-shadow: 0 4px 20px rgba(13, 13, 15, 0.05);
        }
        .brand {
            display: inline-flex;
            align-items: center;
            gap: 10px;
            margin-bottom: 20px;
        }
        .brand-logo {
            width: 36px;
            height: 36px;
            border-radius: 10px;
            background: #0D0D0F;
            padding: 6px;
            object-fit: contain;
        }
        .brand-name {
            font-weight: 800;
            font-size: 15px;
            letter-spacing: 0.4px;
            color: #0D0D0F;
        }
        .code {
            display: inline-block;
            padding: 4px 12px;
            border-radius: 999px;
            background: #F4F4F5;
            color: #52525B;
            font-size: 12px;
            font-weight: 700;
            letter-spacing: 0.5px;
            margin-bottom: 12px;
        }
        h1 {
            margin: 0 0 10px 0;
            font-size: 22px;
            line-height: 1.3;
            font-weight: 800;
            color: #0D0D0F;
        }
        p {
            margin: 0 0 24px 0;
            font-size: 14px;
            line-height: 1.6;
            color: #52525B;
        }
        .actions {
            display: flex;
            flex-direction: column;
            gap: 10px;
        }
        .btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 44px;
            padding: 10px 16px;
            border-radius: 12px;
            font-size: 14px;
            font-weight: 600;
            text-decoration: none;
            transition: background-color 0.15s ease, border-color 0.15s ease;
        }
        .btn-primary {
            background: #0D0D0F;
            color: #FFFFFF;
        }
        .btn-primary:hover { background: #27272A; }
        .btn-wa {
            background: #16A34A;
            color: #FFFFFF;
        }
        .btn-wa:hover { background: #15803D; }
        .btn-secondary {
            background: #FFFFFF;
            color: #18181B;
            border: 1px solid #D4D4D8;
        }
        .btn-secondary:hover { background: #F4F4F5; }
        .meta {
            margin-top: 22px;
            padding-top: 16px;
            border-top: 1px solid #F4F4F5;
            font-size: 12px;
            color: #71717A;
        }
    </style>
</head>
<body>
    <main class="card">
        <div class="brand">
            <img src="/mobilbagus-logo.png" alt="{{ $showroom->brand_name }}" class="brand-logo" />
            <span class="brand-name">{{ $showroom->brand_name }} Padang</span>
        </div>

        <div class="code">ERROR 404</div>

        <h1>
            {{ $isVehicleLink ? 'Unit Tidak Ditemukan atau Sudah Terjual' : 'Halaman Tidak Ditemukan' }}
        </h1>

        <p>
            {{ $isVehicleLink
                ? 'Mobil yang Anda cari mungkin sudah terjual, dihapus, atau tautannya sudah berubah. Anda dapat melihat stok terbaru di katalog atau konsultasi langsung dengan admin kami.'
                : 'Tautan yang Anda buka tidak tersedia di website kami. Silakan kembali ke katalog untuk melihat unit mobil bekas pilihan.' }}
        </p>

        <div class="actions">
            <a href="{{ url('/') }}" class="btn btn-primary">Kembali ke Katalog Unit</a>
            <a href="{{ $waUrl }}" target="_blank" rel="noopener noreferrer" class="btn btn-wa">
                Tanya Admin via WhatsApp
            </a>
            <a href="{{ url('/terjual') }}" class="btn btn-secondary">Lihat Galeri Unit Terjual</a>
        </div>

        <div class="meta">
            {{ $showroom->address }} · {{ $showroom->operating_hours }}
        </div>
    </main>
</body>
</html>
