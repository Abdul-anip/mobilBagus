import { useEffect, useRef, useState } from 'react';

export function AnimatedNumber({
  value,
  formatter = (n) => Math.round(n).toLocaleString('id-ID'),
  className,
}: {
  value: number;
  formatter?: (n: number) => string;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    const start = currentRef.current;
    const end = value;
    if (start === end) {
      setDisplay(end);
      return;
    }
    const duration = 420;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = progress < 1 ? start + (end - start) * eased : end;
      currentRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value]);

  return <span className={`tabular-nums ${className ?? ''}`}>{formatter(display)}</span>;
}
