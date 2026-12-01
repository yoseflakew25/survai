export type HeroMediaKind = 'image' | 'video';

/**
 * Legacy hero media config — hero now uses `HeroWorkflowStage` vector mock.
 * Kept for env paths / fallbacks that still reference raster/video assets.
 */
export const heroMediaTop = {
  kind: 'image' as HeroMediaKind,
  srcs: [process.env.NEXT_PUBLIC_LANDING_HERO_TOP ?? '/landing-v2/media/hero-demo.png'],
  /** Halftone fallback when media fails. */
  toneBig: false as const
};

/** @deprecated Use heroMediaTop — kept for env paths that still point at webm. */
export const heroVideoTopRight =
  process.env.NEXT_PUBLIC_LANDING_HERO_VIDEO_TOP ??
  '/landing-v2/videos/hero-workspace.webm';

/** @deprecated Use heroMediaBottom */
export const heroVideoBottomLeft =
  process.env.NEXT_PUBLIC_LANDING_HERO_VIDEO_BOTTOM ??
  '/landing-v2/videos/hero-lifecycle.webm';
