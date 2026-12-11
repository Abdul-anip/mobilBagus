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
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="MOBILBAGUS Admin" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="icon" type="image/png" href="/mobilbagus-logo.png" />
    <link rel="apple-touch-icon" href="/icons/icon-192.png" />
    <title inertia>{{ $og['title'] ?? 'MOBILBAGUS Padang — Showroom Mobil Bekas Berkualitas & Terinspeksi' }}</title>
    @if(!empty($og))
    <meta property="og:type" content="website" />
    <meta property="og:title" content="{{ $og['title'] ?? '' }}" />
    <meta property="og:description" content="{{ $og['description'] ?? '' }}" />
    @if(!empty($og['image']))
    <meta property="og:image" content="{{ $og['image'] }}" />
    @endif
    @if(!empty($og['url']))
    <meta property="og:url" content="{{ $og['url'] }}" />
    @endif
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
