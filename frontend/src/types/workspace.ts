export interface WorkspaceCustomization {
  name: string;
  cover_image_url?: string | null;
  use_custom_summary: boolean;
  custom_summary?: string | null;
}

export const MAX_COVER_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_COVER_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export function validateCoverImageFile(file: {
  size: number;
  type: string;
}): { valid: boolean; error?: string } {
  if (!ALLOWED_COVER_MIME_TYPES.includes(file.type as (typeof ALLOWED_COVER_MIME_TYPES)[number])) {
    return {
      valid: false,
      error: 'Please upload a PNG, JPG, or WebP cover image.',
    };
  }
  if (file.size <= 0 || file.size > MAX_COVER_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'Cover image must be under 5 MB.',
    };
  }
  return { valid: true };
}
