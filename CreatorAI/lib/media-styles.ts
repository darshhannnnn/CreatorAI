/**
 * Visual style presets shared by the Photo Studio, the Video Studio and the image API.
 * Each style adds a prompt suffix; "none" and "custom" add nothing (custom uses the creator's text).
 */

export interface MediaStyle {
  id: string;
  label: string;
  prompt: string;
}

export const MEDIA_STYLES: MediaStyle[] = [
  { id: 'none', label: 'No Style', prompt: '' },
  { id: 'custom', label: 'Custom Style', prompt: '' },
  { id: 'photo-realistic', label: 'Photo-realistic', prompt: 'photo-realistic, natural lighting, sharp focus, high detail, shot on a professional camera' },
  { id: 'cinematic', label: 'Cinematic', prompt: 'cinematic film still, dramatic lighting, shallow depth of field, anamorphic look, rich color grade' },
  { id: 'youtube-thumbnail', label: 'YouTube Thumbnail', prompt: 'bold high-contrast YouTube thumbnail style, expressive subject, vivid saturated colors, clean background, room for large text' },
  { id: 'minimal', label: 'Minimal', prompt: 'minimalist composition, lots of negative space, soft neutral palette, clean modern look' },
  { id: '3d-render', label: '3D Render', prompt: '3D render, soft global illumination, smooth materials, octane-style lighting' },
  { id: 'anime', label: 'Anime', prompt: 'anime illustration style, clean line art, vibrant cel shading' },
  { id: 'comic', label: 'Comic Book', prompt: 'comic book illustration, bold ink outlines, halftone shading, dynamic composition' },
  { id: 'vintage-film', label: 'Vintage Film', prompt: 'vintage 35mm film photo, warm grain, faded colors, light leaks' },
  { id: 'neon', label: 'Neon Cyberpunk', prompt: 'neon cyberpunk aesthetic, glowing magenta and cyan lights, night city atmosphere' },
  { id: 'watercolor', label: 'Watercolor', prompt: 'soft watercolor painting, paper texture, gentle color washes' },
  { id: 'flat-illustration', label: 'Flat Illustration', prompt: 'flat vector illustration, simple shapes, limited color palette' },
];

export const DEFAULT_STYLE_ID = 'photo-realistic';

/** Build the final prompt: the creator's text plus the style suffix (or custom style text). */
export function applyStyle(prompt: string, styleId?: string, customStyle?: string): string {
  const base = prompt.trim();
  if (styleId === 'custom') {
    return customStyle?.trim() ? `${base}\n\nStyle: ${customStyle.trim()}` : base;
  }
  const style = MEDIA_STYLES.find((s) => s.id === styleId);
  return style?.prompt ? `${base}\n\nStyle: ${style.prompt}` : base;
}

/** Image model quality options shown in the studios. */
export const IMAGE_QUALITIES = [
  { id: 'standard', label: 'Standard' },
  { id: 'pro', label: 'Pro' },
] as const;

export type ImageQuality = (typeof IMAGE_QUALITIES)[number]['id'];
