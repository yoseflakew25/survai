'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import { Icons } from '@/components/icons';
import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader,
  dialogHeaderSoftClass
} from '@/components/survai-panel';
import { cn } from '@/lib/utils';

type PlanQuickActionsProps = {
  canUndo: boolean;
  canRedo: boolean;
  pastCount: number;
  futureCount: number;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onRegenerate: () => void;
  isSaving: boolean;
  isGenerating: boolean;
  hasUnsavedChanges: boolean;
  canRegenerate: boolean;
  /** Plan is immutable after questions were generated. */
  locked?: boolean;
};

function ActionTile({
  label,
  hint,
  shortcut,
  icon,
  onClick,
  disabled,
  active
}: {
  label: string;
  hint: string;
  shortcut: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      disabled={disabled}
      aria-label={`${label} — ${hint}`}
      className={cn(
        'group relative flex flex-col items-start gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors',
        'focus-visible:ring-ring outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
        active && !disabled
          ? 'border-foreground/20 bg-card hover:border-foreground/35 hover:bg-brand-wash/60'
          : 'border-transparent bg-transparent',
        disabled && 'cursor-not-allowed opacity-45'
      )}
    >
      <div className='flex w-full items-center justify-between gap-2'>
        <span
          className={cn(
            'flex size-7 items-center justify-center rounded-lg border transition-colors',
            active && !disabled
              ? 'border-foreground/20 bg-brand text-brand-foreground'
              : 'border-foreground/10 bg-muted/60 text-muted-foreground'
          )}
        >
          {icon}
        </span>
        <Kbd className='opacity-70'>{shortcut}</Kbd>
      </div>
      <div className='min-w-0'>
        <p
          className={cn(
            'text-sm font-semibold tracking-tight',
            active ? 'text-foreground' : 'text-muted-foreground'
          )}
        >
          {label}
        </p>
        <p className='text-[11px] leading-snug text-muted-foreground'>{hint}</p>
      </div>
    </button>
  );
}

export function PlanQuickActions({
  canUndo,
  canRedo,
  pastCount,
  futureCount,
  onUndo,
  onRedo,
  onSave,
  onRegenerate,
  isSaving,
  isGenerating,
  hasUnsavedChanges,
  canRegenerate,
  locked = false
}: PlanQuickActionsProps) {
  const t = useTranslations('plan');
  const tCommon = useTranslations('common');
  const [confirmRegen, setConfirmRegen] = useState(false);

  if (locked) {
    return (
      <SurvaiPanel>
        <SurvaiPanelHeader
          icon={<Icons.check className='size-3.5' />}
          title={t('editingLocked')}
          subtitle={t('questionsAlreadyGenerated')}
          badge={
            <span className='inline-flex items-center gap-1.5 rounded-lg border border-foreground/20 bg-brand px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-brand-foreground'>
              {t('readOnly')}
            </span>
          }
        />
        <SurvaiPanelBody className='space-y-3 p-4'>
          <p className='text-sm leading-relaxed text-foreground'>
            {t('lockedImmutable')}
          </p>
          <ul className='space-y-1.5 text-xs leading-relaxed text-muted-foreground'>
            <li className='flex gap-2'>
              <Icons.circleCheck className='size-3.5 shrink-0 text-primary' />
              {t('lockedSourceOfTruth')}
            </li>
            <li className='flex gap-2'>
              <Icons.review className='size-3.5 shrink-0 text-primary' />
              {t('lockedChangeOnReview')}
            </li>
          </ul>
        </SurvaiPanelBody>
      </SurvaiPanel>
    );
  }

  return (
    <>
      <SurvaiPanel>
        <SurvaiPanelHeader
          icon={<Icons.edit className='size-3.5' />}
          title={t('quickActions')}
          subtitle={t('quickActionsSubtitle')}
          badge={
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide',
                hasUnsavedChanges
                  ? 'border-foreground/20 bg-brand text-brand-foreground'
                  : 'border-foreground/15 bg-muted text-muted-foreground'
              )}
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  hasUnsavedChanges
                    ? 'animate-pulse bg-brand-foreground'
                    : 'bg-muted-foreground/40'
                )}
              />
              {hasUnsavedChanges ? t('unsaved') : t('savedBadge')}
            </span>
          }
        />

        <SurvaiPanelBody compact className='space-y-2.5'>
          <div className='grid grid-cols-2 gap-1 rounded-lg border border-foreground/15 bg-muted/35 p-1'>
            <ActionTile
              label={t('undo')}
              hint={
                canUndo
                  ? t('stepsBack', { count: pastCount })
                  : t('nothingToUndo')
              }
              shortcut='⌘Z'
              icon={<Icons.chevronsLeft className='size-3.5' />}
              onClick={onUndo}
              disabled={!canUndo}
              active={canUndo}
            />
            <ActionTile
              label={t('redo')}
              hint={
                canRedo
                  ? t('stepsAhead', { count: futureCount })
                  : t('nothingToRedo')
              }
              shortcut='⌘⇧Z'
              icon={<Icons.chevronsRight className='size-3.5' />}
              onClick={onRedo}
              disabled={!canRedo}
              active={canRedo}
            />
          </div>

          <button
            type='button'
            onClick={onSave}
            disabled={isSaving || !hasUnsavedChanges}
            className={cn(
              'group flex w-full items-center gap-3 rounded-lg border px-3 py-3 text-left transition-colors',
              'focus-visible:ring-ring outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
              hasUnsavedChanges
                ? 'border-foreground/20 bg-card hover:border-foreground/35 hover:bg-brand-wash/60'
                : 'border-transparent bg-muted/30 opacity-70',
              (isSaving || !hasUnsavedChanges) && 'cursor-not-allowed'
            )}
          >
            <span
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-lg border transition-colors',
                hasUnsavedChanges
                  ? 'border-foreground/20 bg-brand text-brand-foreground'
                  : 'border-foreground/10 bg-muted text-muted-foreground'
              )}
            >
              {isSaving ? (
                <Icons.spinner className='size-4 animate-spin' />
              ) : (
                <Icons.check className='size-4' />
              )}
            </span>
            <span className='min-w-0 flex-1'>
              <span className='block text-sm font-semibold tracking-tight text-foreground'>
                {isSaving
                  ? tCommon('saving')
                  : hasUnsavedChanges
                    ? t('saveProgress')
                    : t('allChangesSaved')}
              </span>
              <span className='block text-[11px] leading-snug text-muted-foreground'>
                {hasUnsavedChanges
                  ? t('saveProgressHint')
                  : t('upToDateHint')}
              </span>
            </span>
            <Kbd className='shrink-0 opacity-70'>⌘S</Kbd>
          </button>

          <button
            type='button'
            onClick={() => setConfirmRegen(true)}
            disabled={isGenerating || !canRegenerate}
            className={cn(
              'group relative w-full overflow-hidden rounded-lg border text-left transition-colors',
              'focus-visible:ring-ring outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
              canRegenerate && !isGenerating
                ? 'border-foreground/25 bg-brand-soft/50 hover:bg-brand-wash'
                : 'cursor-not-allowed border-foreground/15 bg-muted/25 opacity-55'
            )}
          >
            <div className='flex items-start gap-3 px-3 py-3'>
              <span className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-foreground/20 bg-brand text-brand-foreground'>
                {isGenerating ? (
                  <Icons.spinner className='size-4 animate-spin' />
                ) : (
                  <Icons.sparkles className='size-4' />
                )}
              </span>
              <span className='min-w-0 flex-1 pt-0.5'>
                <span className='block text-sm font-semibold tracking-tight text-foreground'>
                  {isGenerating ? t('regenerating') : t('regenerate')}
                </span>
                <span className='block text-[11px] leading-snug text-muted-foreground'>
                  {canRegenerate
                    ? t('regenerateHint')
                    : t('regenerateNeedsGoal')}
                </span>
              </span>
              <Icons.arrowRight className='size-4 shrink-0 text-foreground/50 transition-transform group-hover:translate-x-0.5 group-disabled:translate-x-0' />
            </div>
          </button>
        </SurvaiPanelBody>
      </SurvaiPanel>

      <Dialog open={confirmRegen} onOpenChange={setConfirmRegen}>
        <DialogContent className='gap-0 overflow-hidden p-0 sm:max-w-md'>
          <DialogHeader className={dialogHeaderSoftClass}>
            <DialogTitle className='font-display text-lg font-bold uppercase tracking-[-0.03em]'>
              {t('regenerateConfirmTitle')}
            </DialogTitle>
          </DialogHeader>
          <div className='px-4 pt-4 pb-2'>
            <p className='text-sm leading-relaxed text-muted-foreground'>
              {t('regenerateConfirmBody')}
            </p>
          </div>
          <Separator />
          <div className='flex items-center justify-end gap-2 px-4 py-3'>
            <Button
              type='button'
              variant='outline'
              className='rounded-lg'
              onClick={() => setConfirmRegen(false)}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              type='button'
              className='rounded-lg'
              onClick={() => {
                setConfirmRegen(false);
                onRegenerate();
              }}
              disabled={isGenerating || !canRegenerate}
            >
              <Icons.sparkles className='size-4' />
              {t('replaceAndRegenerate')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
