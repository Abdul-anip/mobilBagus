import { useEffect, useState } from 'react';
import { Car } from 'lucide-react';
import { cn } from '../../lib/format';

export function VehicleImage({
  src,
  alt,
  className,
}: {
  src?: string | null;
  alt: string;
  className?: string;
}) {
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
  }, [src]);

  if (!src || errored) {
    const showDevError = import.meta.env.DEV && errored && Boolean(src);
    return (
      <div
        className={cn(
          'flex h-full w-full flex-col items-center justify-center bg-zinc-100 text-zinc-400 dark:bg-zinc-800/80 dark:text-zinc-500',
          className,
        )}
      >
        <Car className="h-8 w-8 text-zinc-400 dark:text-zinc-500" aria-hidden="true" />
        <span className="mt-1.5 px-2 text-center text-[11px] font-medium tracking-wide text-zinc-500 dark:text-zinc-400">
          Foto menyusul
        </span>
        {showDevError && (
          <span className="mt-1 max-w-[90%] truncate rounded bg-red-950/80 px-2 py-0.5 font-mono text-[10px] text-red-300">
            Gagal muat foto: {src}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => {
        if (import.meta.env.DEV) {
          console.warn('[VehicleImage] Gagal memuat gambar:', src);
        }
        setErrored(true);
      }}
      className={cn('h-full w-full object-cover', className)}
    />
  );
}
