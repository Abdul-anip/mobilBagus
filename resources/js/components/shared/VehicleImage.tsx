import { useEffect, useState } from 'react';
import { Car } from 'lucide-react';
import { cn } from '../../lib/format';

export function VehicleImage({
  src,
  alt,
  className,
}: {
  src?: string;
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
          'flex flex-col items-center justify-center bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-900 text-zinc-400',
          className,
        )}
      >
        <Car className="h-10 w-10 text-zinc-500" />
        <span className="mt-2 px-3 text-center text-[11px] font-medium tracking-wide text-zinc-400">
          MOBILBAGUS PADANG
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
