<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="csrf-token" content="{{ csrf_token() }}" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, viewport-fit=cover, interactive-widget=resizes-content"
    />
    <meta name="theme-color" content="#0D0D0F" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="MOBILBAGUS Admin" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="icon" type="image/png" href="/mobilbagus-logo.png" />
    <link rel="apple-touch-icon" href="/icons/icon-192.png" />
    @php
      $meta = $seo ?? $og ?? [];
      $isAdminRoute = request()->is('admin') || request()->is('admin/*');
    @endphp
    <title inertia>{{ $meta['title'] ?? 'MOBILBAGUS Padang — Showroom Mobil Bekas Berkualitas & Terinspeksi' }}</title>
    @if($isAdminRoute)
    <meta name="robots" content="noindex, nofollow" />
    @endif
    @if(!empty($meta['description']))
    <meta name="description" content="{{ $meta['description'] }}" />
    @endif
    @if(!$isAdminRoute && !empty($meta['url']))
    <link rel="canonical" href="{{ $meta['url'] }}" />
    @endif
    @if(!empty($meta))
    <meta property="og:type" content="{{ $meta['type'] ?? 'website' }}" />
    <meta property="og:site_name" content="{{ $meta['site_name'] ?? 'MOBILBAGUS Padang' }}" />
    <meta property="og:title" content="{{ $meta['title'] ?? '' }}" />
    <meta property="og:description" content="{{ $meta['description'] ?? '' }}" />
    @if(!empty($meta['image']))
    <meta property="og:image" content="{{ $meta['image'] }}" />
    @endif
    @if(!empty($meta['url']))
    <meta property="og:url" content="{{ $meta['url'] }}" />
    @endif
    <meta name="twitter:card" content="{{ !empty($meta['image']) ? 'summary_large_image' : 'summary' }}" />
    <meta name="twitter:title" content="{{ $meta['title'] ?? '' }}" />
    <meta name="twitter:description" content="{{ $meta['description'] ?? '' }}" />
    @if(!empty($meta['image']))
    <meta name="twitter:image" content="{{ $meta['image'] }}" />
    @endif
    @endif
    @if(!empty($meta['jsonLd']))
    <script type="application/ld+json">{!! json_encode($meta['jsonLd'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) !!}</script>
    @endif
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
      rel="stylesheet"
    />
    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.tsx'])
    @inertiaHead
  </head>
  <body class="bg-[#F6F7F9] text-[#111827] antialiased selection:bg-[#0D0D0F] selection:text-white">
    @inertia
  </body>
</html>
