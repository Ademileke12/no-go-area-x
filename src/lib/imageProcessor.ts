const MAX_INPUT_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_DIMENSION = 1280;

export interface ProcessedImage {
  blob: Blob;
  previewUrl: string;
  originalBytes: number;
  compressedBytes: number;
}

/**
 * Strips all EXIF/GPS metadata by drawing raw pixels onto a fresh HTML5 Canvas
 * and re-encoding as compressed JPEG/WebP optimized for slow 3G connections.
 */
export async function compressAndStripExif(file: File): Promise<ProcessedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files (JPG, PNG, WebP) are supported.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Image must be 5MB or smaller.');
  }

  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode this image.'));
      el.src = imgUrl;
    });

    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable.');
    }

    // White paper fill in case PNG has transparency
    ctx.fillStyle = '#F7F3EA';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('Image compression failed.'));
        },
        'image/jpeg',
        0.78
      );
    });

    if (blob.size > MAX_INPUT_BYTES) {
      throw new Error('Compressed image still exceeds 5MB. Please pick a smaller image.');
    }

    return {
      blob,
      previewUrl: URL.createObjectURL(blob),
      originalBytes: file.size,
      compressedBytes: blob.size,
    };
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}
