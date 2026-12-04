'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ComponentProps, CSSProperties } from 'react';

function SignUpLink({ className, children, ...rest }: Omit<ComponentProps<typeof Link>, 'href'>) {
  return (
    <Link href='/auth/sign-up' className={className} {...rest}>
      {children}
    </Link>
  );
}

function scrollPageToTop() {
  const top = document.getElementById('top');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (top) {
    top.focus({ preventScroll: true });
    top.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    return;
  }
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
}

export function LandingV2Footer() {
  const t = useTranslations('landing');
  const year = new Date().getFullYear();

  return (
    <footer className='ftr' id='get-started'>
      <div className='ftr-top cell-mint'>
        <div className='ftr-close-copy'>
          <p className='label section-kicker ftr-close-kicker'>
            <i />
            {t('nav.getStarted')}
          </p>
          <h2 className='ftr-close'>{t('cta.title')}</h2>
          <div className='ftr-close-actions'>
            <SignUpLink className='hero-nav-cta ftr-close-cta'>
              <span>{t('cta.create')}</span>
              <svg className='arr' viewBox='0 0 16 16' aria-hidden='true'>
                <path d='M1 8h13M9 3l5 5-5 5' />
              </svg>
            </SignUpLink>
            <Link className='ftr-close-secondary' href='/dashboard/overview'>
              {t('cta.dashboard')}
            </Link>
          </div>
        </div>

        <div className='ftr-top-side'>
          <nav className='ftr-nav' aria-label='Footer'>
            <a href='#lifecycle' className='ftr-nav-link'>
              <i />
              <span>{t('nav.lifecycle')}</span>
            </a>
            <a href='#about' className='ftr-nav-link'>
              <i />
              <span>{t('nav.about')}</span>
            </a>
            <a href='#faq' className='ftr-nav-link'>
              <i />
              <span>{t('nav.faq')}</span>
            </a>
          </nav>
          <a
            className='ftr-cell'
            href='#top'
            onClick={(e) => {
              e.preventDefault();
              scrollPageToTop();
            }}
          >
            {t('footer.backToTop')}
            <svg className='arr-ne' viewBox='0 0 12 12' aria-hidden='true'>
              <path d='M6 11V1M2 5l4-4 4 4' />
            </svg>
          </a>
        </div>
      </div>

      <div className='ftr-bot cell-dark'>
        <div className='ftr-bot-grid' aria-hidden='true' />

        <div className='ftr-bot-meta'>
          <p className='ftr-bot-note'>
            <i />
            {t('footer.ctaNote')}
          </p>
          <p className='ftr-bot-shaped'>{t('footer.shaped')}</p>
        </div>

        <p className='ftr-bot-wordmark' aria-label='survai'>
          {Array.from('survai').map((letter, index) => (
            <span
              key={`${letter}-${index}`}
              className={`ftr-letter${index >= 4 ? ' is-mint' : ''}`}
              style={{ '--i': index } as CSSProperties}
            >
              <span className='ftr-letter-clip'>
                <span className='ftr-letter-stack' aria-hidden='true'>
                  <span className='ftr-letter-face'>{letter}</span>
                  <span className='ftr-letter-face ftr-letter-face-alt'>{letter}</span>
                </span>
                <span className='ftr-letter-sr'>{letter}</span>
              </span>
              <span className='ftr-letter-col' aria-hidden='true' />
              <span className='ftr-letter-tick' aria-hidden='true' />
            </span>
          ))}
        </p>

        <div className='ftr-bot-rail'>
          <p className='ftr-tagline'>{t('footer.tagline')}</p>
          <span className='ftr-legal'>{t('footer.copyright', { year })}</span>
        </div>
      </div>
    </footer>
  );
}
