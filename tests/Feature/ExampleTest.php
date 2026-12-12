<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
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
}
