import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import { cn } from '../../lib/format';

interface Logo3DProps {
  className?: string;
  alt?: string;
  spinOnScroll?: boolean;
}

const DEPTH_SLICES = [
  { z: '-1.5px', filter: 'brightness-[0.3] contrast-150' },
  { z: '0px', filter: 'brightness-[0.42] contrast-125' },
  { z: '1.5px', filter: 'brightness-[0.55] contrast-125' },
];

export function Logo3D({
  className = 'h-[30px] sm:h-10',
  alt = 'MOBILBAGUS Logo',
  spinOnScroll = true,
}: Logo3DProps) {
  const prefersReduced = useReducedMotion();
  const { scrollY } = useScroll();

  const rawRotateY = useTransform(scrollY, (y) => (spinOnScroll && !prefersReduced ? (y / 420) * 360 : 0));
  const rotateY = useSpring(rawRotateY, { stiffness: 130, damping: 22, mass: 0.45 });
  const rotateX = useTransform(rotateY, (deg) =>
    spinOnScroll && !prefersReduced ? Math.sin((deg * Math.PI) / 180) * 9 : 0,
  );

  return (
    <div className={cn('relative inline-flex items-center [perspective:750px]', className)}>
      <motion.div
        style={{
          rotateY,
          rotateX,
          transformStyle: 'preserve-3d',
        }}
        className="relative h-full will-change-transform"
      >
        {/* Back chrome face so 360deg spin remains crisp from behind */}
        <img
          src="/mobilbagus-logo.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full select-none object-contain brightness-95 [backface-visibility:hidden]"
          style={{ transform: 'translateZ(-2.5px) rotateY(180deg)' }}
        />

        {/* Extruded metallic core slices for 3D edge thickness */}
        {DEPTH_SLICES.map((slice) => (
          <img
            key={slice.z}
            src="/mobilbagus-logo.png"
            alt=""
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-0 h-full w-full select-none object-contain',
              slice.filter,
            )}
            style={{ transform: `translateZ(${slice.z})` }}
          />
        ))}

        {/* Front chrome emblem face (sets intrinsic box width/height) */}
        <img
          src="/mobilbagus-logo.png"
          alt={alt}
          className="relative block h-full w-auto select-none object-contain brightness-110 drop-shadow-[0_2px_8px_rgba(255,255,255,0.22)] [backface-visibility:hidden]"
          style={{ transform: 'translateZ(2.5px)' }}
        />
      </motion.div>
    </div>
  );
}
