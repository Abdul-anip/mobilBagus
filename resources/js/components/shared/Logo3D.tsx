import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import { cn } from '../../lib/format';

interface Logo3DProps {
  className?: string;
  alt?: string;
  spinOnScroll?: boolean;
}

export function Logo3D({
  className = 'h-[30px] sm:h-10',
  alt = 'MOBILBAGUS Logo',
  spinOnScroll = true,
}: Logo3DProps) {
  const prefersReduced = useReducedMotion();
  const { scrollY } = useScroll();

  // Smooth ±18deg 3D tilt on scroll so the emblem stays legible instead of edge-on
  const rawRotateY = useTransform(scrollY, (y) => (spinOnScroll && !prefersReduced ? Math.sin(y / 140) * 18 : 0));
  const rotateY = useSpring(rawRotateY, { stiffness: 140, damping: 24, mass: 0.45 });
  const rawRotateX = useTransform(scrollY, (y) => (spinOnScroll && !prefersReduced ? Math.cos(y / 180) * 6 : 0));
  const rotateX = useSpring(rawRotateX, { stiffness: 140, damping: 24, mass: 0.45 });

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
        {/* Subtle metallic depth shadow slice behind the front emblem */}
        <img
          src="/mobilbagus-logo.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full select-none object-contain brightness-[0.45] contrast-125"
          style={{ transform: 'translateZ(-1.5px)' }}
        />

        {/* Front chrome emblem face (sets intrinsic box width/height) */}
        <img
          src="/mobilbagus-logo.png"
          alt={alt}
          className="relative block h-full w-auto select-none object-contain brightness-110 drop-shadow-[0_2px_8px_rgba(255,255,255,0.22)]"
          style={{ transform: 'translateZ(1.5px)' }}
        />
      </motion.div>
    </div>
  );
}
