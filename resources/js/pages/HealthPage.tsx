import { Head } from '@inertiajs/react';

export default function HealthPage() {
  return (
    <>
      <Head title="MOBILBAGUS Padang" />
      <main className="flex min-h-screen items-center justify-center bg-[#F6F7F9] px-4 text-[#111827]">
        <div className="rounded-2xl border border-[#E4E4E7] bg-white px-6 py-5 text-center shadow-sm">
          <p className="font-display text-lg font-bold tracking-tight text-[#0D0D0F]">
            MOBILBAGUS Padang
          </p>
          <p className="mt-1 text-sm text-[#52525B]">
            Laravel 12 + Inertia React scaffold ready.
          </p>
        </div>
      </main>
    </>
  );
}
