import '../css/app.css';
import { createInertiaApp, type ResolvedComponent } from '@inertiajs/react';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { createRoot } from 'react-dom/client';
import { registerAdminServiceWorker } from './lib/pwa';

void registerAdminServiceWorker();

createInertiaApp({
  resolve: async (name) => {
    const page = await resolvePageComponent<{ default?: ResolvedComponent }>(
      `./pages/${name}.tsx`,
      import.meta.glob<{ default?: ResolvedComponent }>('./pages/**/*.tsx'),
    );

    if (!page?.default) {
      throw new Error(`Inertia page not found: ./pages/${name}.tsx`);
    }

    return page.default;
  },
  setup({ el, App, props }) {
    createRoot(el).render(<App {...props} />);
  },
  progress: {
    color: '#0D0D0F',
  },
});
