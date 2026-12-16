<?php

namespace Tests\Feature;

use App\Providers\AppServiceProvider;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Middleware\TrustProxies;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_application_returns_a_successful_inertia_home_catalog_response(): void
    {
        $response = $this->get('/');

        $response->assertStatus(200)
            ->assertSee('lang="id"', false)
            ->assertSee('href="/manifest.webmanifest"', false)
            ->assertSee('content="black-translucent"', false)
            ->assertInertia(fn (Assert $page) => $page
                ->component('customer/HomeCatalogPage')
                ->where('auth.user', null)
                ->where('settings.brandName', 'MOBILBAGUS')
                ->where('settings.whatsappNumber', '628126718086')
                ->where('navCounts', null)
                ->where('flash.success', null)
                ->where('flash.error', null)
                ->where('vapidPublicKey', null)
                ->has('vehicles')
            );
    }

    public function test_trusted_loopback_proxy_generates_https_redirects_and_urls(): void
    {
        TrustProxies::at(['127.0.0.1', '::1']);

        try {
            $response = $this->withServerVariables([
                'REMOTE_ADDR' => '127.0.0.1',
                'HTTP_HOST' => 'demo.trycloudflare.com',
                'HTTP_X_FORWARDED_PROTO' => 'https',
                'HTTP_X_FORWARDED_HOST' => 'demo.trycloudflare.com',
            ])->get('/admin');

            $response->assertRedirect('https://demo.trycloudflare.com/admin/login');
        } finally {
            TrustProxies::flushState();
        }
    }

    public function test_wildcard_trusted_proxies_is_ignored_to_prevent_header_spoofing(): void
    {
        $original = config('app.trusted_proxies');
        TrustProxies::flushState();

        try {
            config()->set('app.trusted_proxies', '*');
            (new AppServiceProvider($this->app))->boot();

            $response = $this->withServerVariables([
                'REMOTE_ADDR' => '203.0.113.10',
                'HTTP_X_FORWARDED_PROTO' => 'https',
                'HTTP_X_FORWARDED_HOST' => 'evil.example.com',
            ])->get('/admin');

            $response->assertRedirect('http://localhost/admin/login');
        } finally {
            config()->set('app.trusted_proxies', $original);
            TrustProxies::flushState();
        }
    }
}
