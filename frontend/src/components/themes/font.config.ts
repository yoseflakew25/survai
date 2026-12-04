import {
  IBM_Plex_Mono,
  IBM_Plex_Sans,
  IBM_Plex_Sans_Condensed
} from 'next/font/google';
import localFont from 'next/font/local';

import { cn } from '@/lib/utils';

/** Platform sans — paired with Plex Mono across landing / auth / app. */
const fontSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: 'variable',
  variable: '--font-plex-sans',
  display: 'swap'
});

/** Condensed display — landing hero / footer / auth showcase. */
const fontCondensed = IBM_Plex_Sans_Condensed({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-plex-condensed',
  display: 'swap'
});

/** Platform mono — labels, meta, tabular UI. */
const fontMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-plex-mono',
  display: 'swap'
});

/**
 * Fidel / Amharic glyphs — self-hosted so Vercel builds don't fetch Google Fonts.
 * Stacked after Plex via CSS font-family.
 */
const fontEthiopic = localFont({
  src: [
    {
      path: '../../fonts/noto-sans-ethiopic-wght.woff2',
      weight: '100 900',
      style: 'normal'
    }
  ],
  variable: '--font-noto-ethiopic',
  display: 'swap'
});

export const fontVariables = cn(
  fontSans.variable,
  fontCondensed.variable,
  fontMono.variable,
  fontEthiopic.variable
);
