<?php

namespace Tests\Feature;

use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    public function test_the_application_returns_a_successful_inertia_health_response(): void
    {
        $response = $this->get('/');

        $response->assertStatus(200)
            ->assertSee('lang="id"', false)
            ->assertSee('href="/manifest.webmanifest"', false)
            ->assertSee('content="black-translucent"', false)
            ->assertInertia(fn (Assert $page) => $page
                ->component('HealthPage')
                ->where('auth.user', null)
                ->where('settings', null)
                ->where('navCounts', null)
                ->where('flash.success', null)
                ->where('flash.error', null)
                ->where('vapidPublicKey', null)
            );
    }
}
