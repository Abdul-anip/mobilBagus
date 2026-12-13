// ponytail: stores compressed JPEG data URLs in localStorage (~5MB browser ceiling);
// upgrade path: upload File to cloud storage (Vercel Blob / Supabase Storage) and persist returned URLs.

export const MAX_VEHICLE_PHOTOS = 20;
export const DEFAULT_VEHICLE_PHOTOS = ['/cars/IMG_8462.PNG', '/cars/IMG_8463.PNG'];

export function computeScaledSize(
  width: number,
  height: number,
  maxWidth = 900,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: maxWidth, height: Math.round(maxWidth * 0.625) };
  if (width <= maxWidth) return { width: Math.round(width), height: Math.round(height) };
  const ratio = maxWidth / width;
  return {
    width: Math.round(maxWidth),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export function resolveVehiclePhotos(photos: string[]): string[] {
  const valid = photos.map((p) => p.trim()).filter(Boolean);
  return valid.length > 0 ? valid : [...DEFAULT_VEHICLE_PHOTOS];
}

export function compressImageFile(file: File, maxWidth = 900, quality = 0.75): Promise<string> {
  if (!file.type.startsWith('image/')) {
    return Promise.reject(new Error(`File "${file.name}" bukan gambar.`));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Gagal membaca "${file.name}".`));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error(`Data gambar "${file.name}" kosong.`));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error(`Format gambar "${file.name}" tidak didukung.`));
      img.onload = () => {
        const target = computeScaledSize(img.naturalWidth || img.width, img.naturalHeight || img.height, maxWidth);
        const canvas = document.createElement('canvas');
        canvas.width = target.width;
        canvas.height = target.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, target.width, target.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function compressImageToFile(
  file: File,
  maxWidth = 1280,
  quality = 0.82,
): Promise<File> {
  if (!file.type.startsWith('image/')) {
    return Promise.reject(new Error(`File "${file.name}" bukan gambar.`));
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'vehicle-photo';

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Gagal membaca "${file.name}".`));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error(`Data gambar "${file.name}" kosong.`));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error(`Format gambar "${file.name}" tidak didukung.`));
      img.onload = () => {
        const target = computeScaledSize(
          img.naturalWidth || img.width,
          img.naturalHeight || img.height,
          maxWidth,
        );
        const canvas = document.createElement('canvas');
        canvas.width = target.width;
        canvas.height = target.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, target.width, target.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            resolve(
              new File([blob], `${baseName}.jpg`, {
                type: 'image/jpeg',
                lastModified: Date.now(),
              }),
            );
          },
          'image/jpeg',
          quality,
        );
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
