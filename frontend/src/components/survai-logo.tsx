import { cn } from '@/lib/utils';

const MINT = 'var(--survai-mint-strong, #0f9f5c)';
const DISPLAY =
  'var(--font-plex-condensed), var(--font-plex-sans), ui-sans-serif, system-ui, sans-serif';

type MarkProps = {
  className?: string;
  ghost?: boolean;
};

/**
 * Compact mark for icon slots — mint “AI”.
 */
export function SurvaiMark({ className, ghost = false }: MarkProps) {
  return (
    <svg
      viewBox='0 0 44 28'
      fill='none'
      xmlns='http://www.w3.org/2000/svg'
      className={className}
      aria-hidden='true'
    >
      <text
        x='22'
        y='22'
        textAnchor='middle'
        fill={ghost ? 'currentColor' : MINT}
        style={{ fontFamily: DISPLAY }}
        fontSize='22'
        fontWeight='700'
        letterSpacing='-1'
        opacity={ghost ? 0.85 : 1}
      >
        AI
      </text>
    </svg>
  );
}

type LogoProps = {
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
  onDark?: boolean;
  href?: string;
};

/** Wordmark: SURV (ink) + AI (mint) — condensed caps, matches landing seal. */
export function SurvaiLogo({
  className,
  wordmarkClassName,
  onDark = false
}: LogoProps) {
  return (
    <span
      className={cn(
        'inline-flex items-baseline text-[1.25rem] font-bold leading-none tracking-[-0.045em] uppercase',
        onDark ? 'text-white' : 'text-[var(--survai-ink,#232323)]',
        className
      )}
      style={{ fontFamily: DISPLAY, fontSynthesis: 'none' }}
      aria-label='survai'
    >
      <span className={cn('inline-flex', wordmarkClassName)} aria-hidden='true'>
        <span>SURV</span>
        <span className='text-[var(--survai-mint-strong,#0f9f5c)]'>AI</span>
      </span>
    </span>
  );
}

type LockupSvgProps = {
  className?: string;
  onDark?: boolean;
};

/** Large lockup — SURV + mint AI as one condensed text run. */
export function SurvaiLockup({ className, onDark = false }: LockupSvgProps) {
  const ink = onDark ? '#ffffff' : '#232323';
  const mint = '#0f9f5c';

  return (
    <svg
      viewBox='0 0 168 44'
      fill='none'
      xmlns='http://www.w3.org/2000/svg'
      className={className}
      role='img'
      aria-label='survai'
    >
      <text
        x='0'
        y='36'
        style={{ fontFamily: DISPLAY }}
        fontSize='44'
        fontWeight='700'
        letterSpacing='-2'
      >
        <tspan fill={ink}>SURV</tspan>
        <tspan fill={mint}>AI</tspan>
      </text>
    </svg>
  );
}
