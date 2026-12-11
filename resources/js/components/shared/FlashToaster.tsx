import { useEffect } from 'react';
import { usePage } from '@inertiajs/react';
import { Toaster, toast } from 'sonner';
import type { InertiaSharedProps } from '../../types/showroom';

export function FlashToaster() {
  const { flash } = usePage<InertiaSharedProps>().props;

  useEffect(() => {
    if (flash?.success) {
      toast.success(flash.success);
    }
    if (flash?.error) {
      toast.error(flash.error);
    }
  }, [flash]);

  return (
    <Toaster
      position="top-center"
      offset={{ top: 72 }}
      mobileOffset={{ top: 'calc(4.5rem + env(safe-area-inset-top))' }}
      richColors
      closeButton
    />
  );
}
