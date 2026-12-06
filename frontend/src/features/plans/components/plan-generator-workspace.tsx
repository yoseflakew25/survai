'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { ContentLanguagePicker } from '@/components/content-language-picker';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  onMintCtaClass,
  planFieldControlClass,
  planFieldLabelClass,
  quietActionClass
} from '@/components/survai-panel';
import { isAppLocale } from '@/i18n/config';
import { canEditOrg, useAuth } from '@/lib/auth-context';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';

import {
  createPlanWithAI,
  sendPlanInterviewTurnStream
} from '../api/service';
import type {
  ContentLanguage,
  PlanInterviewBrief,
  PlanInterviewMessage
} from '../api/types';
import {
  clearInterviewDraft,
  loadInterviewDraft,
  saveInterviewDraft
} from '../lib/interview-draft';
import { PlanGenerationProgress } from './plan-generation-progress';
import { Textarea } from '@/components/ui/textarea';

const STARTERS = [
  { key: 'starterHealthcare', icon: 'activity' },
  { key: 'starterDigital', icon: 'laptop' },
  { key: 'starterWash', icon: 'users' }
] as const;

const EMPTY_BRIEF: PlanInterviewBrief = {
  titleHint: '',
  audiences: [],
  decisions: [],
  constraints: [],
  summary: ''
};

type ChatMessage = PlanInterviewMessage & { id: string };

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function briefHasContent(brief: PlanInterviewBrief) {
  return Boolean(
    brief.titleHint.trim() ||
      brief.summary.trim() ||
      brief.audiences.length ||
      brief.decisions.length ||
      brief.constraints.length
  );
}

function makeIntro(content: string): ChatMessage[] {
  return [{ id: uid(), role: 'assistant', content }];
}

export function PlanGeneratorWorkspace() {
  const t = useTranslations('plan');
  const tSurveys = useTranslations('surveys');
  const uiLocale = useLocale();
  const defaultContentLanguage: ContentLanguage = isAppLocale(uiLocale)
    ? uiLocale
    : 'en';
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const canEdit = canEditOrg(user?.role);
  const [hydrated, setHydrated] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    makeIntro(t('interviewIntro'))
  );
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [streamStage, setStreamStage] = useState<string | null>(null);
  const [streamDraft, setStreamDraft] = useState('');
  const [brief, setBrief] = useState<PlanInterviewBrief>(EMPTY_BRIEF);
  const [researchGoalDraft, setResearchGoalDraft] = useState('');
  const [contentLanguage, setContentLanguage] =
    useState<ContentLanguage>(defaultContentLanguage);
  const [readyToGenerate, setReadyToGenerate] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const userTurnCount = messages.filter((m) => m.role === 'user').length;
  const canForceGenerate =
    userTurnCount >= 1 && researchGoalDraft.trim().length >= 40;
  const generateEnabled =
    !sending &&
    !isGenerating &&
    (readyToGenerate || canForceGenerate) &&
    researchGoalDraft.trim().length >= 10;
  const hasProgress =
    userTurnCount > 0 ||
    briefHasContent(brief) ||
    researchGoalDraft.trim().length > 0;

  const briefChecks = [
    Boolean(brief.titleHint.trim()),
    Boolean(brief.summary.trim()),
    Boolean(researchGoalDraft.trim()),
    brief.audiences.length > 0,
    brief.decisions.length > 0,
    brief.constraints.length > 0
  ];
  const briefFilled = briefChecks.filter(Boolean).length;
  const briefTotal = briefChecks.length;
  const briefBusy = sending || isGenerating;

  useEffect(() => {
    if (authLoading) return;
    if (user && !canEdit) {
      toast.error(t('viewOnlyToast'), {
        description: t('viewersCannotCreate')
      });
      router.replace('/dashboard/surveys');
    }
  }, [authLoading, user, canEdit, router, t]);

  useEffect(() => {
    const draft = loadInterviewDraft();
    if (draft?.messages?.length) {
      setMessages(
        draft.messages.map((m) => ({
          id: uid(),
          role: m.role,
          content: m.content
        }))
      );
      setBrief(draft.brief ?? EMPTY_BRIEF);
      setResearchGoalDraft(draft.researchGoalDraft ?? '');
      setReadyToGenerate(Boolean(draft.readyToGenerate));
      if (draft.contentLanguage === 'am' || draft.contentLanguage === 'en') {
        setContentLanguage(draft.contentLanguage);
      }
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated || sending || isGenerating) return;
    if (!hasProgress) {
      clearInterviewDraft();
      return;
    }
    saveInterviewDraft({
      messages: messages.map(({ role, content }) => ({ role, content })),
      brief,
      researchGoalDraft,
      readyToGenerate,
      contentLanguage
    });
  }, [
    hydrated,
    messages,
    brief,
    contentLanguage,
    researchGoalDraft,
    readyToGenerate,
    sending,
    isGenerating,
    hasProgress
  ]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending, streamDraft, streamStage, isGenerating]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (sending || isGenerating) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [sending, isGenerating]);

  const handleStartOver = useCallback(() => {
    if (sending || isGenerating) return;
    clearInterviewDraft();
    setMessages(makeIntro(t('interviewIntro')));
    setBrief(EMPTY_BRIEF);
    setResearchGoalDraft('');
    setReadyToGenerate(false);
    setInput('');
    setStreamDraft('');
    setStreamStage(null);
    inputRef.current?.focus();
  }, [sending, isGenerating, t]);

  const handleSend = useCallback(
    async (raw?: string) => {
      const content = (raw ?? input).trim();
      if (!content || sending || isGenerating) return;

      const history: PlanInterviewMessage[] = messages.map(
        ({ role, content: c }) => ({ role, content: c })
      );
      const userMsg: ChatMessage = {
        id: uid(),
        role: 'user',
        content
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setSending(true);
      setStreamStage('thinking');
      setStreamDraft('');

      try {
        const result = await sendPlanInterviewTurnStream(
          history,
          content,
          {
            onStatus: (stage) => setStreamStage(stage),
            onDelta: (text) => setStreamDraft((curr) => curr + text)
          },
          contentLanguage
        );
        setMessages((prev) => [
          ...prev,
          {
            id: uid(),
            role: 'assistant',
            content: result.assistantReply
          }
        ]);
        setBrief(result.brief);
        setResearchGoalDraft(result.researchGoalDraft);
        setReadyToGenerate(result.readyToGenerate);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : t('interviewFailed')
        );
      } finally {
        setSending(false);
        setStreamStage(null);
        setStreamDraft('');
        inputRef.current?.focus();
      }
    },
    [input, sending, isGenerating, messages, contentLanguage, t]
  );

  const handleGenerate = useCallback(async () => {
    if (!generateEnabled) return;
    let goal = researchGoalDraft.trim();
    if (brief.titleHint.trim()) {
      goal = `Survey title: ${brief.titleHint.trim()}\n\n${goal}`;
    }
    if (goal.length < 10) {
      toast.error(t('needClearerGoal'));
      return;
    }

    setIsGenerating(true);
    try {
      const plan = await createPlanWithAI({
        researchGoal: goal,
        contentLanguage
      });
      clearInterviewDraft();
      toast.success(t('planGenerated'), {
        description: t('planGeneratedDesc')
      });
      router.push(`/dashboard/plans/${plan.id}`);
    } catch (err) {
      toast.error(t('couldNotGenerate'), {
        description:
          err instanceof Error && err.message
            ? err.message
            : t('saveFailedDesc')
      });
      setIsGenerating(false);
    }
  }, [
    generateEnabled,
    researchGoalDraft,
    brief.titleHint,
    contentLanguage,
    router,
    t
  ]);

  if (authLoading || (user && !canEdit)) {
    return (
      <div className='flex h-full w-full flex-1 items-center justify-center'>
        <Icons.spinner className='text-muted-foreground size-6 animate-spin' />
      </div>
    );
  }

  return (
    <div className='flex h-full w-full min-h-0 flex-1 flex-col overflow-hidden border-t border-foreground/[0.08] bg-background'>
      <header className='relative shrink-0 border-b-[0.5px] border-foreground/10 bg-[color-mix(in_srgb,var(--brand)_38%,var(--background))] px-4 py-4 sm:px-6'>
        <div
          className='pointer-events-none absolute inset-0 opacity-[0.12]'
          style={{
            backgroundImage:
              'linear-gradient(to right, color-mix(in srgb, var(--foreground) 16%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--foreground) 16%, transparent) 1px, transparent 1px)',
            backgroundSize: '22px 22px'
          }}
          aria-hidden
        />
        <div className='relative flex flex-wrap items-end justify-between gap-x-4 gap-y-3'>
          <div className='min-w-0 flex-1 basis-[14rem]'>
            <h1 className='font-display text-2xl font-bold uppercase tracking-[-0.045em] text-foreground '>
              {brief.titleHint.trim() || t('newPlanTitle')}
            </h1>
            <p className='mt-1 max-w-xl text-sm font-medium leading-snug text-muted-foreground'>
              {t('newPlanSubtitle')}
            </p>
          </div>

          <div className='flex min-w-0 flex-wrap items-center justify-end gap-2'>
            <ContentLanguagePicker
              value={contentLanguage}
              onChange={setContentLanguage}
              disabled={sending || isGenerating}
              density='compact'
              tone='onBrand'
            />
            <Link
              href='/dashboard/surveys'
              className={cn(quietActionClass, 'inline-flex items-center gap-1 px-2.5')}
            >
              <Icons.chevronLeft className='size-4' />
              {tSurveys('title')}
            </Link>
            {hasProgress ? (
              <Button
                type='button'
                variant='ghost'
                disabled={sending || isGenerating}
                onClick={handleStartOver}
                className={cn(quietActionClass, 'h-9 px-2.5')}
              >
                {t('startOver')}
              </Button>
            ) : null}
            <Button
              type='button'
              disabled={!generateEnabled}
              onClick={() => void handleGenerate()}
              className={cn(
                'h-9 shrink-0 gap-1.5 rounded-lg border border-foreground/25 bg-foreground px-3.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-brand shadow-none transition-opacity hover:opacity-90 disabled:opacity-40'
              )}
            >
              {isGenerating ? (
                <Icons.spinner className='size-3.5 animate-spin' />
              ) : (
                <Icons.sparkles className='size-3.5' />
              )}
              {t('generatePlan')}
            </Button>
          </div>
        </div>
      </header>

      <div className='flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row'>
        <aside className='flex max-h-[38vh] w-full shrink-0 flex-col overflow-hidden border-b border-foreground/20 bg-card lg:max-h-none lg:h-full lg:w-[22rem] lg:border-r lg:border-b-0 xl:w-[24rem]'>
          <div className='shrink-0 border-b border-foreground/20 bg-muted/40 px-4 py-3.5'>
            <div className='flex items-start justify-between gap-3'>
              <div className='min-w-0'>
                <p className='font-display text-sm font-bold uppercase tracking-[-0.03em] text-foreground'>
                  {t('briefSoFar')}
                </p>
                <p className='mt-0.5 text-[11px] leading-snug text-muted-foreground'>
                  {t('briefHint')}
                </p>
              </div>
              <div className='shrink-0 rounded-lg border border-foreground/20 bg-brand px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-brand-foreground'>
                {briefFilled}/{briefTotal}
              </div>
            </div>
            <div
              className='mt-3 h-1 overflow-hidden rounded-lg bg-foreground/10'
              role='progressbar'
              aria-valuenow={briefFilled}
              aria-valuemin={0}
              aria-valuemax={briefTotal}
              aria-label={t('briefCompleteness')}
            >
              <div
                className='h-full rounded-lg bg-foreground transition-[width] duration-300 ease-out'
                style={{
                  width: `${Math.round((briefFilled / briefTotal) * 100)}%`
                }}
              />
            </div>
          </div>

            <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3'>
              {briefHasContent(brief) || researchGoalDraft.trim() ? (
                <div className='space-y-4'>
                  <BriefSection label={t('briefCore')} hint={t('briefCoreHint')}>
                    <EditableBriefField
                      icon='page'
                      label={t('workingTitle')}
                      value={brief.titleHint}
                      emphasize
                      disabled={briefBusy}
                      onChange={(titleHint) =>
                        setBrief((prev) => ({ ...prev, titleHint }))
                      }
                    />
                    <EditableBriefField
                      icon='text'
                      label={t('summary')}
                      value={brief.summary}
                      multiline
                      disabled={briefBusy}
                      onChange={(summary) =>
                        setBrief((prev) => ({ ...prev, summary }))
                      }
                    />
                    <EditableBriefField
                      icon='sparkles'
                      label={t('researchGoal')}
                      value={researchGoalDraft}
                      multiline
                      disabled={briefBusy}
                      onChange={setResearchGoalDraft}
                    />
                  </BriefSection>

                  <BriefSection label={t('briefScope')} hint={t('briefScopeHint')}>
                    <EditableChipList
                      icon='users'
                      label={t('audiences')}
                      items={brief.audiences}
                      tone='brand'
                      disabled={briefBusy}
                      onChange={(audiences) =>
                        setBrief((prev) => ({ ...prev, audiences }))
                      }
                    />
                    <EditableChipList
                      icon='checks'
                      label={t('decisions')}
                      items={brief.decisions}
                      tone='neutral'
                      disabled={briefBusy}
                      onChange={(decisions) =>
                        setBrief((prev) => ({ ...prev, decisions }))
                      }
                    />
                    <EditableChipList
                      icon='adjustments'
                      label={t('constraints')}
                      items={brief.constraints}
                      tone='neutral'
                      disabled={briefBusy}
                      onChange={(constraints) =>
                        setBrief((prev) => ({ ...prev, constraints }))
                      }
                    />
                  </BriefSection>
                </div>
              ) : (
                <BriefEmptyState
                  busy={briefBusy}
                  onPickStarter={(text) => void handleSend(text)}
                />
              )}
            </div>

          </aside>

          <div className='flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'>
            <div
              aria-live='polite'
              className='relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6 md:px-8'
              style={{
                backgroundImage: `
                  radial-gradient(
                    ellipse 80% 40% at 50% 0%,
                    color-mix(in srgb, var(--brand) 28%, transparent),
                    transparent 70%
                  ),
                  radial-gradient(
                    color-mix(in srgb, var(--foreground) 6%, transparent) 1px,
                    transparent 1px
                  )
                `,
                backgroundSize: 'auto, 18px 18px',
                backgroundColor: 'var(--background)'
              }}
            >
              <div className='mx-auto flex w-full max-w-4xl flex-col gap-4'>
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      'flex gap-3 animate-in fade-in slide-in-from-bottom-1 duration-300 fill-mode-both',
                      msg.role === 'user' ? 'justify-end' : 'justify-start'
                    )}
                  >
                    {msg.role === 'assistant' ? <AssistantAvatar /> : null}
                    <div
                      className={cn(
                        'max-w-[min(100%,48rem)] space-y-1.5 rounded-lg px-3.5 py-2.5 text-sm leading-snug shadow-none',
                        msg.role === 'user'
                          ? 'border border-primary/20 bg-primary text-primary-foreground'
                          : 'border border-foreground/15 bg-brand-wash text-foreground'
                      )}
                    >
                      <p className='whitespace-pre-wrap break-words'>
                        {msg.content}
                      </p>
                    </div>
                  </div>
                ))}

                {userTurnCount === 0 && !sending ? (
                  <div className='flex flex-col gap-2 lg:hidden'>
                    <p className={planFieldLabelClass}>{t('starters')}</p>
                    <div className='grid gap-2'>
                      {STARTERS.map((starter) => {
                        const Icon = Icons[starter.icon];
                        return (
                          <button
                            key={starter.key}
                            type='button'
                            disabled={sending || isGenerating}
                            onClick={() => void handleSend(t(starter.key))}
                            className='group flex items-start gap-3 rounded-lg border border-foreground/20 bg-card px-3 py-3 text-left transition-colors hover:border-foreground/40 hover:bg-brand-wash disabled:opacity-60'
                          >
                            <span className='flex size-8 shrink-0 items-center justify-center rounded-lg border border-foreground/20 bg-brand text-brand-foreground'>
                              <Icon className='size-3.5' />
                            </span>
                            <span className='min-w-0 flex-1 pt-0.5 text-xs font-medium leading-snug text-foreground'>
                              {t(starter.key)}
                            </span>
                            <Icons.arrowRight className='mt-1 size-3.5 shrink-0 text-foreground/30 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground' />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {sending ? (
                  <div
                    className='flex gap-3 animate-in fade-in duration-200'
                    aria-label={
                      streamDraft
                        ? t('answeringAria')
                        : streamStage === 'thinking'
                          ? t('stageThinking')
                          : streamStage === 'answering'
                            ? t('stageAnswering')
                            : t('workingAria')
                    }
                  >
                    <AssistantAvatar />
                    <div className='max-w-[min(100%,48rem)] space-y-1.5 rounded-lg border border-foreground/15 bg-brand-wash px-3.5 py-2.5 text-sm leading-snug text-foreground shadow-none'>
                      {streamDraft ? (
                        <p className='whitespace-pre-wrap break-words'>
                          {streamDraft}
                        </p>
                      ) : (
                        <div className='flex items-center gap-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground'>
                          <span className='flex items-center gap-1.5'>
                            {[0, 1, 2].map((dot) => (
                              <span
                                key={dot}
                                className='size-1.5 animate-bounce rounded-full bg-foreground/45'
                                style={{
                                  animationDelay: `${dot * 140}ms`,
                                  animationDuration: '900ms'
                                }}
                              />
                            ))}
                          </span>
                          <span>
                            {streamStage === 'thinking'
                              ? t('stageThinking')
                              : streamStage === 'answering'
                                ? t('stageAnswering')
                                : t('working')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}

                {readyToGenerate && !isGenerating && !sending ? (
                  <div className='rounded-lg border border-foreground/25 bg-brand p-4 text-brand-foreground'>
                    <p className='font-display text-lg font-bold uppercase tracking-[-0.03em]'>
                      {t('readyWhenYouAre')}
                    </p>
                    <p className='mt-1 text-sm leading-relaxed text-brand-foreground/75'>
                      {t('readyBannerBody')}
                    </p>
                    <Button
                      type='button'
                      className={cn(onMintCtaClass, 'mt-4 h-11 w-full sm:w-auto')}
                      onClick={() => void handleGenerate()}
                    >
                      <Icons.sparkles className='size-3.5' />
                      {t('generatePlan')}
                    </Button>
                  </div>
                ) : null}

                <div ref={endRef} />
              </div>
            </div>

            <div className='shrink-0 border-t border-foreground/25 bg-[color-mix(in_srgb,var(--brand)_38%,var(--background))] px-4 py-4 sm:px-6 md:px-8'>
              <div className='mx-auto w-full max-w-4xl'>
                {isGenerating ? (
                  <p className='text-center font-mono text-[11px] uppercase tracking-wide text-muted-foreground'>
                    {t('generatingStay')}
                  </p>
                ) : (
                  <div className='relative'>
                    <Input
                      ref={inputRef}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={
                        sending ? t('typing') : t('inputPlaceholder')
                      }
                      disabled={sending || isGenerating}
                      className={cn(
                        'h-12 rounded-lg border border-foreground/30 bg-card pr-14 text-sm shadow-none focus-visible:border-foreground focus-visible:bg-background focus-visible:ring-0 disabled:opacity-70'
                      )}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSend();
                        }
                      }}
                    />
                    <Button
                      size='icon'
                      onClick={() => void handleSend()}
                      disabled={!input.trim() || sending || isGenerating}
                      aria-label={t('sendMessage')}
                      className='absolute top-1/2 right-1.5 size-9 -translate-y-1/2 rounded-lg border border-foreground/25 bg-foreground p-0 text-brand shadow-none hover:opacity-90 disabled:opacity-40'
                    >
                      <Icons.send className='size-3.5' />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

      <Dialog
        open={isGenerating}
        onOpenChange={(next) => {
          if (!next && isGenerating) return;
        }}
      >
        <DialogContent
          className='sm:max-w-md gap-0 overflow-visible border-0 bg-transparent p-0 shadow-none ring-0'
          showCloseButton={false}
        >
          <DialogTitle className='sr-only'>{t('generatingPlanTitle')}</DialogTitle>
          <PlanGenerationProgress
            active={isGenerating}
            goalPreview={researchGoalDraft}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AssistantAvatar() {
  return (
    <div
      className='flex size-7 shrink-0 items-center justify-center rounded-lg border border-foreground/15 bg-brand-wash text-foreground shadow-none'
      aria-hidden
    >
      <Icons.sparkles className='size-3' />
    </div>
  );
}

function BriefEmptyState({
  busy,
  onPickStarter
}: {
  busy: boolean;
  onPickStarter: (text: string) => void;
}) {
  const t = useTranslations('plan');

  return (
    <div className='flex h-full min-h-[18rem] flex-col gap-5 px-1 py-1'>
      <div className='rounded-lg border border-dashed border-foreground/25 bg-muted/20 px-3.5 py-4'>
        <p className='font-display text-sm font-bold uppercase tracking-[-0.03em] text-foreground'>
          {t('nothingCaptured')}
        </p>
        <p className='mt-1.5 text-xs leading-relaxed text-muted-foreground'>
          {t('nothingCapturedHint')}
        </p>
      </div>

      <div className='flex min-h-0 flex-1 flex-col gap-2.5'>
        <div className='flex items-baseline justify-between gap-2 px-0.5'>
          <p className='font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground'>
            {t('starters')}
          </p>
          <span className='font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground'>
            {t('startersPickOne')}
          </span>
        </div>

        <ul className='space-y-2'>
          {STARTERS.map((starter) => {
            const Icon = Icons[starter.icon];
            return (
              <li key={starter.key}>
                <button
                  type='button'
                  disabled={busy}
                  onClick={() => onPickStarter(t(starter.key))}
                  className='group flex w-full items-start gap-3 rounded-lg border border-foreground/20 bg-background px-3 py-3.5 text-left transition-colors hover:border-foreground/40 hover:bg-brand-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/35 disabled:opacity-60'
                >
                  <span className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-foreground/20 bg-brand text-brand-foreground transition-colors group-hover:bg-foreground group-hover:text-brand'>
                    <Icon className='size-3.5' />
                  </span>
                  <span className='min-w-0 flex-1 pt-0.5 text-xs font-medium leading-snug text-foreground'>
                    {t(starter.key)}
                  </span>
                  <Icons.arrowRight className='mt-1.5 size-3.5 shrink-0 text-foreground/30 transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-foreground' />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function BriefSection({
  label,
  hint,
  children
}: {
  label: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <section className='space-y-2'>
      <div className='border-b border-foreground/10 px-0.5 pb-2'>
        <p className='font-mono text-[11px] font-semibold tracking-[0.08em] text-foreground uppercase'>
          {label}
        </p>
        <p className='mt-0.5 text-xs leading-snug text-muted-foreground'>{hint}</p>
      </div>
      <div className='space-y-2'>{children}</div>
    </section>
  );
}

function EditableBriefField({
  label,
  value,
  icon,
  emphasize = false,
  multiline = false,
  disabled = false,
  onChange
}: {
  label: string;
  value: string;
  icon: keyof typeof Icons;
  emphasize?: boolean;
  multiline?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const t = useTranslations('plan');
  const Icon = Icons[icon];
  const filled = Boolean(value.trim());
  const sharedClass = cn(
    'w-full resize-none border-0 bg-transparent p-0 text-foreground shadow-none outline-none placeholder:text-muted-foreground/70 focus-visible:ring-0',
    emphasize
      ? 'font-display text-[0.95rem] font-bold tracking-tight'
      : 'text-sm leading-relaxed',
    disabled && 'cursor-default opacity-70'
  );

  return (
    <label
      className={cn(
        'group block cursor-text rounded-lg border bg-background px-3 py-2.5 transition-[border-color,background-color] shadow-none',
        filled
          ? 'border-foreground/15'
          : 'border-dashed border-foreground/20',
        'focus-within:border-foreground/30 focus-within:bg-card'
      )}
    >
      <div className='mb-1.5 flex items-center justify-between gap-2'>
        <div className='flex items-center gap-1.5'>
          <span
            className={cn(
              'flex size-5 items-center justify-center rounded-lg border border-foreground/15 transition-colors',
              filled
                ? 'bg-brand text-brand-foreground'
                : 'bg-muted text-muted-foreground'
            )}
          >
            <Icon className='size-3' />
          </span>
          <span className={planFieldLabelClass}>{label}</span>
        </div>
        {filled ? (
          <span className='border border-foreground/15 bg-brand-wash px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums text-foreground'>
            {value.trim().length}
          </span>
        ) : (
          <span className='font-mono text-[9px] font-medium tracking-wide text-muted-foreground/80 uppercase'>
            {t('empty')}
          </span>
        )}
      </div>
      {multiline ? (
        <Textarea
          value={value}
          disabled={disabled}
          rows={emphasize ? 2 : 3}
          placeholder={t('addField', { label: label.toLowerCase() })}
          className={sharedClass}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <Input
          value={value}
          disabled={disabled}
          placeholder={t('addField', { label: label.toLowerCase() })}
          className={cn(sharedClass, 'h-auto')}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}

function EditableChipList({
  label,
  items,
  icon,
  tone = 'neutral',
  disabled = false,
  onChange
}: {
  label: string;
  items: string[];
  icon: keyof typeof Icons;
  tone?: 'brand' | 'neutral';
  disabled?: boolean;
  onChange: (items: string[]) => void;
}) {
  const t = useTranslations('plan');
  const Icon = Icons[icon];
  const [draft, setDraft] = useState('');
  const filled = items.length > 0;
  const singular = label.toLowerCase().replace(/s$/, '');

  function commitDraft() {
    const next = draft.trim();
    if (!next || disabled) return;
    if (items.some((item) => item.toLowerCase() === next.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...items, next]);
    setDraft('');
  }

  return (
    <div
      className={cn(
        'rounded-lg border bg-background px-3 py-2.5 shadow-none transition-[border-color]',
        filled ? 'border-foreground/15' : 'border-dashed border-foreground/20'
      )}
    >
      <div className='mb-2 flex items-center justify-between gap-2'>
        <div className='flex items-center gap-1.5'>
          <span
            className={cn(
              'flex size-5 items-center justify-center rounded-lg border border-foreground/15',
              filled
                ? 'bg-brand text-brand-foreground'
                : 'bg-muted text-muted-foreground'
            )}
          >
            <Icon className='size-3' />
          </span>
          <p className={planFieldLabelClass}>{label}</p>
        </div>
        <span className='border border-foreground/15 bg-brand-wash px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums text-foreground'>
          {items.length}
        </span>
      </div>

      {filled ? (
        <div className='mb-2 flex flex-wrap gap-1.5'>
          {items.map((item) => (
            <span
              key={item}
              className={cn(
                'inline-flex max-w-full items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium leading-snug text-foreground',
                tone === 'brand'
                  ? 'border border-foreground/20 bg-brand text-brand-foreground'
                  : 'border border-foreground/15 bg-muted/50'
              )}
            >
              <span className='truncate'>{item}</span>
              <button
                type='button'
                disabled={disabled}
                aria-label={t('removeItem', { item })}
                className='text-muted-foreground hover:text-destructive rounded-lg transition-colors disabled:opacity-50'
                onClick={() =>
                  onChange(items.filter((entry) => entry !== item))
                }
              >
                <Icons.close className='size-2.5' />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className='text-muted-foreground mb-2 text-[11px] leading-snug'>
          {t('noItemsYet', { label: singular })}
        </p>
      )}

      <div className='relative'>
        <Input
          value={draft}
          disabled={disabled}
          placeholder={t('addField', { label: singular })}
          className={cn(
            planFieldControlClass,
            'h-8 pr-9 text-[11px]'
          )}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft();
            }
          }}
          onBlur={commitDraft}
        />
        <button
          type='button'
          disabled={disabled || !draft.trim()}
          aria-label={t('addItem', { item: singular })}
          onClick={commitDraft}
          className='absolute top-1/2 right-1 flex size-6 -translate-y-1/2 items-center justify-center rounded-lg border border-foreground/20 bg-foreground text-brand transition-opacity disabled:opacity-30'
        >
          <Icons.add className='size-3' />
        </button>
      </div>
    </div>
  );
}
