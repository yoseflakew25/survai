'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';

import { ChatMarkdown } from '@/components/chat-markdown';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  SurvaiPanel,
  brandCtaClass,
  onMintCtaClass,
  panelWashClass,
  planFieldControlClass,
  softActionClass
} from '@/components/survai-panel';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';

import {
  assistantKeys,
  assistantMessagesOptions,
  assistantThreadsOptions
} from '../api/queries';
import {
  createThread,
  deleteThread,
  sendMessageStream,
  updateThread
} from '../api/service';
import type {
  AssistantCitation,
  AssistantMessage,
  AssistantThread,
  AssistantThreadList
} from '../api/types';

const STARTER_KEYS = ['starter1', 'starter2', 'starter3'] as const;
const MAX_VISIBLE_CITATIONS = 4;

function citationDisplayLabel(
  citation: AssistantCitation,
  metricsLabel: string
): string {
  if (citation.sourceType === 'metrics') return metricsLabel;
  const raw = (citation.title || citation.sourceType || 'Source').trim();
  if (citation.sourceType === 'cso_profile') {
    const section = raw.replace(/^CSO profile\s*[—–-]\s*/i, '').trim();
    return section ? `Profile · ${section}` : 'Profile';
  }
  return raw;
}

function CitationChips({
  citations,
  metricsLabel,
  moreLabel
}: {
  citations: AssistantCitation[];
  metricsLabel: string;
  moreLabel: (count: number) => string;
}) {
  const unique: AssistantCitation[] = [];
  const seen = new Set<string>();
  for (const citation of citations) {
    const key = `${citation.sourceType}:${citation.chunkId ?? citation.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(citation);
  }

  const visible = unique.slice(0, MAX_VISIBLE_CITATIONS);
  const overflow = unique.length - visible.length;

  return (
    <div className='mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-[#1a1a1a]/12 pt-2'>
      {visible.map((citation, index) => {
        const label = citationDisplayLabel(citation, metricsLabel);
        const fullTitle =
          citation.sourceType === 'metrics'
            ? citation.metricRefs?.join(', ') || metricsLabel
            : citation.title || label;
        const Icon =
          citation.sourceType === 'metrics'
            ? Icons.analytics
            : citation.sourceType === 'cso_profile'
              ? Icons.profile
              : citation.sourceType === 'report'
                ? Icons.report
                : citation.sourceType === 'review'
                  ? Icons.review
                  : Icons.survey;

        const chipClass = cn(
          'inline-flex max-w-[min(100%,15rem)] items-center gap-1.5 border px-2 py-1 text-left text-[11px] font-medium leading-none tracking-normal transition-colors',
          citation.sourceType === 'metrics'
            ? 'border-[#1a1a1a]/20 bg-[#1a1a1a]/8 text-[#1a1a1a]/85'
            : 'border-[#1a1a1a]/15 bg-white/85 text-[#1a1a1a]/80 hover:border-[#1a1a1a]/30 hover:bg-white'
        );

        const inner = (
          <>
            <Icon className='size-3 shrink-0 opacity-70' aria-hidden />
            <span className='min-w-0 truncate'>{label}</span>
          </>
        );

        if (citation.href) {
          return (
            <Link
              key={`${citation.chunkId ?? 'm'}-${index}`}
              href={citation.href}
              title={fullTitle}
              className={chipClass}
            >
              {inner}
            </Link>
          );
        }

        return (
          <span
            key={`${citation.chunkId ?? 'm'}-${index}`}
            title={fullTitle}
            className={chipClass}
          >
            {inner}
          </span>
        );
      })}
      {overflow > 0 ? (
        <span
          className='inline-flex items-center border border-dashed border-[#1a1a1a]/20 bg-transparent px-2 py-1 text-[11px] font-medium text-[#1a1a1a]/60'
          title={unique
            .slice(MAX_VISIBLE_CITATIONS)
            .map((c) => citationDisplayLabel(c, metricsLabel))
            .join(', ')}
        >
          {moreLabel(overflow)}
        </span>
      ) : null}
    </div>
  );
}

const STAGE_KEYS: Record<
  string,
  'stageSaving' | 'stageRetrieving' | 'stagePlanning' | 'stageTools' | 'stageAnswering'
> = {
  saving: 'stageSaving',
  retrieving: 'stageRetrieving',
  planning: 'stagePlanning',
  tools: 'stageTools',
  answering: 'stageAnswering'
};

const TOOL_LABELS: Record<string, string> = {
  get_survey_analytics_summary: 'analytics',
  list_saved_views: 'saved views',
  get_report: 'report'
};

function formatRelative(
  iso: string,
  locale: string,
  tCommon: (key: string, values?: { count: number }) => string
): string {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return tCommon('justNow');
  if (mins < 60) return tCommon('minutesAgo', { count: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return tCommon('hoursAgo', { count: hours });
  return d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

function ThreadListSkeleton() {
  return (
    <div className='space-y-2 p-2'>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className='space-y-1.5 rounded-none px-2.5 py-2'>
          <Skeleton className='h-3.5 w-3/4 rounded-none' />
          <Skeleton className='h-3 w-1/3 rounded-none' />
        </div>
      ))}
    </div>
  );
}

function primeEmptyThread(
  queryClient: ReturnType<typeof useQueryClient>,
  thread: AssistantThread
) {
  queryClient.setQueryData(assistantKeys.messages(thread.id), []);
  queryClient.setQueryData<AssistantThreadList>(
    assistantKeys.threads(),
    (old) => {
      if (!old) return { threads: [thread], total: 1 };
      if (old.threads.some((t) => t.id === thread.id)) return old;
      return {
        threads: [thread, ...old.threads],
        total: old.total + 1
      };
    }
  );
}

export function AssistantWorkspace() {
  const tAssistant = useTranslations('assistant');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const queryClient = useQueryClient();

  const stageLabel = (stage: string | null, tool?: string | null) => {
    if (stage === 'tools' && tool) {
      return tAssistant('stageToolsNamed', {
        tool: TOOL_LABELS[tool] ?? tool
      });
    }
    const key = stage ? STAGE_KEYS[stage] : undefined;
    return key ? tAssistant(key) : tAssistant('working');
  };
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [streamStage, setStreamStage] = useState<string | null>(null);
  const [streamTool, setStreamTool] = useState<string | null>(null);
  const [streamDraft, setStreamDraft] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const threadsQuery = useQuery(assistantThreadsOptions());
  const threads = threadsQuery.data?.threads ?? [];

  useEffect(() => {
    if (!activeId && threads.length > 0) {
      setActiveId(threads[0].id);
    }
  }, [activeId, threads]);

  const messagesQuery = useQuery(assistantMessagesOptions(activeId));
  const messages = messagesQuery.data ?? [];
  const isBlankActiveChat =
    Boolean(activeId) &&
    !messagesQuery.isLoading &&
    messages.length === 0 &&
    !sending;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending, streamDraft, streamStage]);

  const refreshThreads = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: assistantKeys.threads() });
  }, [queryClient]);

  const createThreadMutation = useMutation({
    mutationFn: () => createThread(),
    onSuccess: (thread) => {
      primeEmptyThread(queryClient, thread);
      setActiveId(thread.id);
      setInput('');
      setRenamingId(null);
      requestAnimationFrame(() => inputRef.current?.focus());
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : tAssistant('couldNotCreateChat')
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: assistantKeys.threads() });
    }
  });
  const creatingThread = createThreadMutation.isPending;

  const handleNewThread = useCallback(() => {
    if (creatingThread || sending) return;

    // Already on an empty chat — reuse it instead of spawning duplicates
    if (isBlankActiveChat) {
      setInput('');
      inputRef.current?.focus();
      return;
    }

    createThreadMutation.mutate();
  }, [creatingThread, sending, isBlankActiveChat, createThreadMutation.mutate]);

  const handleDelete = useCallback(
    async (thread: AssistantThread) => {
      try {
        await deleteThread(thread.id);
        if (activeId === thread.id) setActiveId(null);
        await refreshThreads();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : tAssistant('couldNotDeleteChat')
        );
      }
    },
    [activeId, refreshThreads]
  );

  const handleRename = useCallback(
    async (threadId: string) => {
      const title = renameValue.trim();
      if (!title) {
        setRenamingId(null);
        return;
      }
      try {
        await updateThread(threadId, title);
        setRenamingId(null);
        await refreshThreads();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : tAssistant('couldNotRenameChat')
        );
      }
    },
    [renameValue, refreshThreads]
  );

  const handleSend = useCallback(
    async (override?: string) => {
      const content = (override ?? input).trim();
      if (!content || sending || creatingThread) return;

      let threadId = activeId;
      setSending(true);
      setStreamStage('saving');
      setStreamDraft('');
      try {
        if (!threadId) {
          const thread = await createThread();
          threadId = thread.id;
          primeEmptyThread(queryClient, thread);
          setActiveId(threadId);
          void queryClient.invalidateQueries({
            queryKey: assistantKeys.threads()
          });
        }

        const optimistic: AssistantMessage = {
          id: `temp-${Date.now()}`,
          role: 'user',
          content,
          citations: null,
          createdAt: new Date().toISOString()
        };
        const prev = queryClient.getQueryData<AssistantMessage[]>(
          assistantKeys.messages(threadId)
        );
        queryClient.setQueryData(assistantKeys.messages(threadId), [
          ...(prev ?? []),
          optimistic
        ]);
        setInput('');

        const result = await sendMessageStream(threadId, content, {
          onStatus: ({ stage, tool }) => {
            setStreamStage(stage);
            setStreamTool(tool ?? null);
          },
          onDelta: (text) => setStreamDraft((curr) => curr + text)
        });
        queryClient.setQueryData(
          assistantKeys.messages(threadId),
          result.messages
        );
        await refreshThreads();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : tAssistant('couldNotSendMessage')
        );
        if (threadId) {
          await queryClient.invalidateQueries({
            queryKey: assistantKeys.messages(threadId)
          });
        }
      } finally {
        setSending(false);
        setStreamStage(null);
        setStreamTool(null);
        setStreamDraft('');
      }
    },
    [activeId, input, sending, creatingThread, queryClient, refreshThreads]
  );

  return (
    <div className='flex h-full w-full min-h-0 flex-1 flex-col overflow-hidden'>
      <SurvaiPanel className='flex h-full w-full min-h-0 flex-1 flex-col overflow-hidden'>
        <div className='relative shrink-0 border-b border-brand-foreground/15 bg-brand px-4 py-4 text-brand-foreground sm:px-6'>
          <div className='relative flex flex-wrap items-start justify-between gap-3'>
            <div className='min-w-0 flex-1'>
              <h2 className='font-display text-2xl font-semibold tracking-[-0.03em] text-brand-foreground'>
                {tAssistant('title')}
              </h2>
              <p className='text-sm leading-relaxed text-brand-foreground/75'>
                {tAssistant('subtitle')}
              </p>
            </div>
            <Button
              type='button'
              onClick={handleNewThread}
              disabled={creatingThread || sending}
              aria-busy={creatingThread}
              aria-label={
                creatingThread ? tAssistant('creating') : tAssistant('newChat')
              }
              className={cn(
                onMintCtaClass,
                'h-11 min-w-[9.5rem] shrink-0 gap-2 rounded-none px-6 text-sm font-semibold'
              )}
            >
              {creatingThread ? (
                <Icons.spinner className='size-4 animate-spin' />
              ) : (
                <Icons.add className='size-4' />
              )}
              {creatingThread ? tAssistant('creating') : tAssistant('newChat')}
            </Button>
          </div>
        </div>

        <div className='flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row'>
          {/* Thread rail */}
          <aside className='flex max-h-[36vh] w-full shrink-0 flex-col overflow-hidden border-b border-border lg:max-h-none lg:h-full lg:w-72 lg:border-r lg:border-b-0'>
            <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
              {threadsQuery.isLoading ? (
                <ThreadListSkeleton />
              ) : threadsQuery.isError ? (
                <div className='flex flex-col items-center px-4 py-10 text-center'>
                  <div className='mb-3 flex size-10 items-center justify-center rounded-none bg-destructive/10 text-destructive'>
                    <Icons.alertCircle className='size-4' />
                  </div>
                  <p className='font-display text-sm font-bold tracking-tight'>
                    {tAssistant('loadFailed')}
                  </p>
                  <p className=' text-xs text-muted-foreground'>
                    {tAssistant('loadFailedHint')}
                  </p>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    className='mt-3 rounded-none'
                    onClick={() => void threadsQuery.refetch()}
                  >
                    {tCommon('retry')}
                  </Button>
                </div>
              ) : threads.length === 0 && !creatingThread ? (
                <div className='flex flex-col items-center px-4 py-10 text-center'>
                  <div className='mb-3 flex size-10 items-center justify-center rounded-none bg-muted text-muted-foreground'>
                    <Icons.chat className='size-4' />
                  </div>
                  <p className='font-display text-sm font-bold tracking-tight'>
                    {tAssistant('noChats')}
                  </p>
                  <p className='mb-3 text-xs leading-relaxed text-muted-foreground'>
                    {tAssistant('noChatsHint')}
                  </p>
                  <Button
                    type='button'
                    size='sm'
                    onClick={handleNewThread}
                    disabled={creatingThread || sending}
                    className='rounded-none'
                  >
                    <Icons.add className='size-3.5' />
                    {tAssistant('newChat')}
                  </Button>
                </div>
              ) : (
                <div className='space-y-0.5 p-1.5'>
                  {creatingThread ? (
                    <div
                      className='flex items-start gap-2 rounded-none border border-dashed border-[color-mix(in_srgb,var(--brand)_45%,var(--border))] bg-brand-soft/60 px-2.5 py-2 animate-in fade-in duration-200'
                      aria-live='polite'
                    >
                      <Icons.spinner className='mt-0.5 size-3.5 shrink-0 animate-spin text-primary' />
                      <div className='min-w-0 flex-1 space-y-1'>
                        <div className='text-sm font-medium text-foreground'>
                          {tAssistant('creatingChat')}
                        </div>
                        <div className='font-mono text-xs text-muted-foreground'>
                          {tCommon('justNow')}
                        </div>
                      </div>
                    </div>
                  ) : null}
                  {threads.map((thread) => {
                    const active = thread.id === activeId;
                    return (
                      <div
                        key={thread.id}
                        className={cn(
                          'group flex items-start gap-0.5 rounded-none px-2 py-2 transition-colors',
                          active
                            ? 'border border-border bg-brand-wash'
                            : 'hover:bg-muted/70'
                        )}
                      >
                        <button
                          type='button'
                          className='min-w-0 flex-1 text-left disabled:opacity-60'
                          disabled={creatingThread}
                          onClick={() => {
                            if (creatingThread) return;
                            setActiveId(thread.id);
                            setInput('');
                          }}
                        >
                          {renamingId === thread.id ? (
                            <Input
                              autoFocus
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              onBlur={() => void handleRename(thread.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleRename(thread.id);
                                }
                                if (e.key === 'Escape') setRenamingId(null);
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className='h-7 rounded-lg text-xs'
                            />
                          ) : (
                            <>
                              <div className='truncate text-sm font-medium text-foreground'>
                                {thread.title}
                              </div>
                              <div className='font-mono text-xs text-muted-foreground'>
                                {formatRelative(thread.updatedAt, locale, tCommon)}
                              </div>
                            </>
                          )}
                        </button>
                        <div className='flex shrink-0 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100'>
                          <button
                            type='button'
                            aria-label={tAssistant('rename')}
                            className='rounded-lg p-1 text-muted-foreground hover:bg-card hover:text-foreground'
                            onClick={() => {
                              setRenamingId(thread.id);
                              setRenameValue(thread.title);
                            }}
                          >
                            <Icons.edit className='size-3.5' />
                          </button>
                          <button
                            type='button'
                            aria-label={tAssistant('deleteChat')}
                            className='rounded-lg p-1 text-muted-foreground hover:bg-card hover:text-destructive'
                            onClick={() => void handleDelete(thread)}
                          >
                            <Icons.close className='size-3.5' />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>

          {/* Chat column */}
          <div className='flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'>
          <div
            aria-live='polite'
            className='flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain bg-background px-4 py-4 sm:px-6 md:px-8'
          >
            {creatingThread ? (
              <div
                className='flex flex-col items-center justify-center gap-3 px-1 py-16 text-center animate-in fade-in zoom-in-95 duration-300'
                aria-live='polite'
              >
                <div className='flex size-10 items-center justify-center rounded-none border border-border bg-brand-soft text-foreground'>
                  <Icons.spinner className='size-4 animate-spin' />
                </div>
                <div className='space-y-1'>
                  <p className='font-display text-base font-bold tracking-tight text-foreground'>
                    {tAssistant('newChatStarting')}
                  </p>
                  <p className='text-sm text-muted-foreground'>
                    {tAssistant('newChatHint')}
                  </p>
                </div>
              </div>
            ) : messagesQuery.isLoading &&
              activeId &&
              messagesQuery.data === undefined ? (
              <div className='space-y-3 px-1 py-2'>
                <Skeleton className='ml-auto h-16 w-2/3 rounded-none' />
                <Skeleton className='h-20 w-3/4 rounded-none' />
                <Skeleton className='ml-auto h-12 w-1/2 rounded-none' />
              </div>
            ) : messages.length === 0 && !sending ? (
              <div
                key={activeId ?? 'empty'}
                className='max-w-2xl animate-in fade-in slide-in-from-bottom-2 duration-300'
              >
                <div className='overflow-hidden rounded-none border border-border bg-card'>
                  <div className={cn(panelWashClass, 'px-4 py-3 sm:px-5')}>
                    <div className='flex items-start gap-2.5'>
                      <div className='min-w-0 space-y-1'>
                        <h2 className='text-xl font-bold tracking-tight text-foreground'>
                          {tAssistant('askAnything')}
                        </h2>
                        <p className='text-muted-foreground text-xs leading-snug sm:text-sm'>
                          {tAssistant('askAnythingHint')}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className='space-y-1.5 px-4 py-3 sm:px-5'>
                    {STARTER_KEYS.map((key) => (
                      <button
                        key={key}
                        type='button'
                        disabled={sending || creatingThread}
                        onClick={() => void handleSend(tAssistant(key))}
                        className={cn(
                          softActionClass,
                          'h-auto w-full justify-start px-3 py-2.5 text-left text-xs font-medium leading-snug disabled:opacity-50'
                        )}
                      >
                        {tAssistant(key)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  'flex gap-2.5 animate-in fade-in slide-in-from-bottom-1 duration-300 fill-mode-both',
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                )}
              >
                {msg.role === 'assistant' ? (
                  <span
                    className='flex size-7 shrink-0 items-center justify-center rounded-none border border-[#1a1a1a]/15 bg-[color-mix(in_srgb,#a1ffcb_72%,#ffffff)] text-[#1a1a1a]'
                    aria-hidden
                  >
                    <Icons.sparkles className='size-3' />
                  </span>
                ) : null}
                <div
                  className={cn(
                    'max-w-[min(100%,36rem)] space-y-1.5 text-sm leading-snug',
                    msg.role === 'user'
                      ? 'rounded-none border border-primary/20 bg-primary px-3 py-2 text-primary-foreground'
                      : 'rounded-none border border-[#1a1a1a]/12 bg-[color-mix(in_srgb,#a1ffcb_72%,#ffffff)] px-3 py-2 text-[#1a1a1a]'
                  )}
                >
                  {msg.role === 'assistant' ? (
                    <ChatMarkdown content={msg.content} tone='onBrand' />
                  ) : (
                    <p className='whitespace-pre-wrap break-words'>
                      {msg.content}
                    </p>
                  )}
                  {msg.role === 'assistant' &&
                  msg.citations &&
                  msg.citations.length > 0 ? (
                    <CitationChips
                      citations={msg.citations}
                      metricsLabel={tCommon('metrics')}
                      moreLabel={(count) =>
                        tAssistant('moreCitations', { count })
                      }
                    />
                  ) : null}
                </div>
              </div>
            ))}

            {sending ? (
              <div
                className='flex gap-2.5 animate-in fade-in duration-200'
                aria-label={
                  streamDraft
                    ? tAssistant('isAnswering')
                    : stageLabel(streamStage, streamTool)
                }
              >
                <span
                  className='flex size-7 shrink-0 items-center justify-center rounded-none border border-[#1a1a1a]/15 bg-[color-mix(in_srgb,#a1ffcb_72%,#ffffff)] text-[#1a1a1a]'
                  aria-hidden
                >
                  <Icons.sparkles className='size-3' />
                </span>
                <div className='max-w-[min(100%,36rem)] space-y-2 rounded-none border border-[#1a1a1a]/12 bg-[color-mix(in_srgb,#a1ffcb_72%,#ffffff)] px-3 py-2 text-sm leading-snug text-[#1a1a1a]'>
                  {streamDraft ? (
                    <ChatMarkdown content={streamDraft} tone='onBrand' />
                  ) : (
                    <div className='flex items-center gap-2 text-xs text-[#1a1a1a]/70'>
                      <span className='flex items-center gap-1.5'>
                        {[0, 1, 2].map((dot) => (
                          <span
                            key={dot}
                            className='size-1.5 animate-bounce rounded-full bg-[#1a1a1a]/45'
                            style={{
                              animationDelay: `${dot * 140}ms`,
                              animationDuration: '900ms'
                            }}
                          />
                        ))}
                      </span>
                      <span>{stageLabel(streamStage, streamTool)}</span>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
            <div ref={endRef} />
          </div>

          <div className='relative shrink-0 border-t border-border bg-background px-4 py-2.5 sm:px-6 md:px-8'>
              <Input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  creatingThread
                    ? tAssistant('starting')
                    : sending
                      ? tAssistant('typing')
                      : tAssistant('placeholder')
                }
                disabled={sending || creatingThread}
                className={cn(planFieldControlClass, 'h-9 pr-11 disabled:opacity-70')}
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
                disabled={!input.trim() || sending || creatingThread}
                aria-label={tAssistant('sendMessage')}
                className={cn(
                  brandCtaClass,
                  'absolute top-1/2 right-6 size-8 -translate-y-1/2 rounded-none p-0 sm:right-8 md:right-10'
                )}
              >
                <Icons.send className='size-3.5' />
              </Button>
          </div>
          </div>
        </div>
      </SurvaiPanel>
    </div>
  );
}
