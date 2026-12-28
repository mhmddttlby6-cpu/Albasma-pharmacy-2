/**
 * Client-side image validation & compression prior to Google Drive upload.
 * - Accepts only raster formats: JPEG, PNG, WebP (explicitly rejects SVG/HTML/etc.).
 * - Resizes via HTML5 Canvas (automatically strips EXIF/GPS metadata).
 * - Keeps PNG transparency for logos/PNG uploads; compresses photos as WebP/JPEG.
 */

export type SupportedImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

export const ALLOWED_IMAGE_MIME_TYPES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB before compression
export const MAX_COMPRESSED_IMAGE_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB after compression

export interface CompressedImageResult {
  mimeType: SupportedImageMimeType;
  base64: string;
  dataUrl: string;
  sizeBytes: number;
  width: number;
  height: number;
}

export class ImageValidationError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function estimateBase64Bytes(rawBase64: string): number {
  const padding = rawBase64.endsWith('==') ? 2 : rawBase64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((rawBase64.length * 3) / 4) - padding);
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new ImageValidationError(
          'IMAGE_DECODE_FAILED',
          'تعذّرت قراءة ملف الصورة. تأكد من أن الملف صورة صالحة غير تالفة.',
        ),
      );
    };
    img.src = objectUrl;
  });
}

function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  maxDimension: number,
): { width: number; height: number } {
  if (srcWidth <= maxDimension && srcHeight <= maxDimension) {
    return { width: srcWidth, height: srcHeight };
  }
  const scale = maxDimension / Math.max(srcWidth, srcHeight);
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
  };
}

export async function compressImageForUpload(
  file: File,
  options?: {
    maxDimension?: number;
    quality?: number;
    preserveTransparency?: boolean;
  },
): Promise<CompressedImageResult> {
  const rawType = (file.type || '').toLowerCase().trim();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(rawType)) {
    throw new ImageValidationError(
      'UNSUPPORTED_TYPE',
      'صيغة الصورة غير مدعومة للرفع السحابي. يُسمح فقط بملفات JPG أو PNG أو WebP (ملفات SVG محظورة أمنياً).',
    );
  }
  if (file.size <= 0) {
    throw new ImageValidationError('EMPTY_FILE', 'ملف الصورة فارغ.');
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new ImageValidationError(
      'FILE_TOO_LARGE',
      'حجم الصورة الأصلي يتجاوز الحد الأقصى المسموح (10 ميجابايت).',
    );
  }

  const maxDim = options?.maxDimension ?? 1200;
  const img = await loadImageElement(file);
  const { width, height } = computeTargetDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height, maxDim);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new ImageValidationError('CANVAS_UNAVAILABLE', 'تعذّرت معالجة الصورة في المتصفح.');
  }

  const keepPng = Boolean(options?.preserveTransparency) && rawType === 'image/png';
  const targetMime: SupportedImageMimeType = keepPng
    ? 'image/png'
    : rawType === 'image/webp'
    ? 'image/webp'
    : 'image/jpeg';

  if (targetMime === 'image/jpeg') {
    // Fill clean white background when converting transparent areas to JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);

  const qualitySteps = targetMime === 'image/png' ? [undefined] : [options?.quality ?? 0.82, 0.72, 0.6];
  let bestDataUrl = '';
  let bestMime: SupportedImageMimeType = targetMime;

  for (const q of qualitySteps) {
    const candidate = canvas.toDataURL(targetMime, q);
    // Some browsers fall back to image/png if WebP encoding isn't supported
    const actualPrefix = candidate.slice(5, candidate.indexOf(';')).toLowerCase() as SupportedImageMimeType;
    const actualMime: SupportedImageMimeType = ALLOWED_IMAGE_MIME_TYPES.has(actualPrefix)
      ? actualPrefix
      : 'image/png';
    const rawBase64 = candidate.slice(candidate.indexOf(',') + 1);
    const bytes = estimateBase64Bytes(rawBase64);

    bestDataUrl = candidate;
    bestMime = actualMime;
    if (bytes <= MAX_COMPRESSED_IMAGE_BYTES) {
      return {
        mimeType: actualMime,
        base64: rawBase64,
        dataUrl: candidate,
        sizeBytes: bytes,
        width,
        height,
      };
    }
  }

  // Final fallback for oversized PNGs: re-encode at JPEG 0.72 to fit limit
  if (bestMime === 'image/png') {
    const fallbackCanvas = document.createElement('canvas');
    fallbackCanvas.width = width;
    fallbackCanvas.height = height;
    const fCtx = fallbackCanvas.getContext('2d');
    if (fCtx) {
      fCtx.fillStyle = '#FFFFFF';
      fCtx.fillRect(0, 0, width, height);
      fCtx.drawImage(img, 0, 0, width, height);
      const jpegUrl = fallbackCanvas.toDataURL('image/jpeg', 0.72);
      const rawBase64 = jpegUrl.slice(jpegUrl.indexOf(',') + 1);
      const bytes = estimateBase64Bytes(rawBase64);
      if (bytes <= MAX_COMPRESSED_IMAGE_BYTES) {
        return {
          mimeType: 'image/jpeg',
          base64: rawBase64,
          dataUrl: jpegUrl,
          sizeBytes: bytes,
          width,
          height,
        };
      }
    }
  }

  const finalBase64 = bestDataUrl.slice(bestDataUrl.indexOf(',') + 1);
  if (estimateBase64Bytes(finalBase64) > MAX_COMPRESSED_IMAGE_BYTES) {
    throw new ImageValidationError(
      'COMPRESSED_TOO_LARGE',
      'حجم الصورة بعد الضغط لا يزال أكبر من 1.5 ميجابايت. يرجى اختيار صورة أصغر.',
    );
  }

  return {
    mimeType: bestMime,
    base64: finalBase64,
    dataUrl: bestDataUrl,
    sizeBytes: estimateBase64Bytes(finalBase64),
    width,
    height,
  };
}
