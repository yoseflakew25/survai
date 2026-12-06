'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { surveyByIdOptions, surveyKeys } from '@/features/builder/api/queries';
import { surveyListKeys } from '@/features/surveys/api/queries';
import { latestReviewOptions, reviewerKeys } from '../api/queries';
import { triggerReview, updateFindingStatus } from '../api/service';
import type { ReviewerFinding, ReviewerReport } from '../api/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Icons } from '@/components/icons';
import { AlertModal } from '@/components/modal/alert-modal';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet';
import { QualityScore } from './quality-score';
import { FindingsList } from './findings-list';
import {
  addQuestion,
  deleteSurvey,
  generateSurveyDraft,
  updateQuestion
} from '@/features/builder/api/service';
import { toast } from '@/lib/toast';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSurveyActivity } from '@/features/surveys/components/survey-activity-provider';
import type {
  Section,
  Survey,
  Question,
  QuestionType,
  QuestionOption
} from '@/features/builder/api/types';
import { getQuestionTypeMeta, QUESTION_TYPES } from '@/features/builder/api/types';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader,
  SurvaiBrandCard,
  SurvaiRailRow,
  brandCtaClass,
  dialogHeaderSoftClass,
  panelHeaderToneClass,
  panelWashClass,
  planFieldControlClass,
  planFieldLabelClass,
  questionMetaBadgeRowClass,
  questionOptionChipClass,
  quietActionClass,
  sectionIndexClass,
  softActionClass,
  primaryCtaClass,
  onMintCtaClass,
  onMintSoftActionClass
} from '@/components/survai-panel';
import {
  displaySurveyDescription,
  displaySurveyTitle
} from '@/lib/survey-display';
import { AuthQueryBoundary } from '@/components/layout/auth-query-boundary';
import { SurveyActivityFallback } from '@/features/surveys/components/survey-activity-fallback';
import { canEditOrg, useAuth } from '@/lib/auth-context';
import { useTranslations } from 'next-intl';

const QUESTION_TYPE_KEY: Record<
  QuestionType,
  | 'shortText'
  | 'longText'
  | 'singleChoice'
  | 'multipleChoice'
  | 'dropdown'
  | 'ratingScale'
  | 'number'
  | 'date'
> = {
  short_text: 'shortText',
  long_text: 'longText',
  single_choice: 'singleChoice',
  multiple_choice: 'multipleChoice',
  dropdown: 'dropdown',
  rating_scale: 'ratingScale',
  number: 'number',
  date: 'date'
};

const QUESTION_TYPE_DESC_KEY: Record<
  QuestionType,
  | 'shortTextDesc'
  | 'longTextDesc'
  | 'singleChoiceDesc'
  | 'multipleChoiceDesc'
  | 'dropdownDesc'
  | 'ratingScaleDesc'
  | 'numberDesc'
  | 'dateDesc'
> = {
  short_text: 'shortTextDesc',
  long_text: 'longTextDesc',
  single_choice: 'singleChoiceDesc',
  multiple_choice: 'multipleChoiceDesc',
  dropdown: 'dropdownDesc',
  rating_scale: 'ratingScaleDesc',
  number: 'numberDesc',
  date: 'dateDesc'
};

function isOptionsType(type: QuestionType) {
  return (
    type === 'single_choice' ||
    type === 'multiple_choice' ||
    type === 'dropdown'
  );
}

function optionValueFromLabel(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || 'option';
}

function patchQuestionInSurveyCache(
  survey: Survey | undefined,
  updated: Question
): Survey | undefined {
  if (!survey) return survey;
  return {
    ...survey,
    sections: survey.sections.map((section) =>
      section.id !== updated.sectionId
        ? section
        : {
            ...section,
            questions: section.questions.map((q) =>
              q.id === updated.id ? updated : q
            )
          }
    ),
    updatedAt: updated.updatedAt
  };
}

function appendQuestionInSurveyCache(
  survey: Survey | undefined,
  created: Question
): Survey | undefined {
  if (!survey) return survey;
  return {
    ...survey,
    sections: survey.sections.map((section) =>
      section.id !== created.sectionId
        ? section
        : {
            ...section,
            questions: [...section.questions, created]
          }
    ),
    updatedAt: created.updatedAt
  };
}

interface ReviewerViewProps {
  surveyId: string;
}

export function ReviewerView({ surveyId }: ReviewerViewProps) {
  return (
    <AuthQueryBoundary
      fallback={<SurveyActivityFallback activity='fetch-review' />}
    >
      <ReviewerContent surveyId={surveyId} />
    </AuthQueryBoundary>
  );
}

function ReviewerContent({ surveyId }: { surveyId: string }) {
  const t = useTranslations('review');
  const tBuilder = useTranslations('builder');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canEdit = canEditOrg(user?.role);
  const { run, activeId } = useSurveyActivity();
  const surveyQuery = useQuery(surveyByIdOptions(surveyId));
  const reportQuery = useQuery(latestReviewOptions(surveyId));
  const survey = surveyQuery.data;
  const report = reportQuery.data ?? null;
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmRegenOpen, setConfirmRegenOpen] = useState(false);
  const [collectWarnOpen, setCollectWarnOpen] = useState(false);
  const [findingsOpen, setFindingsOpen] = useState(false);
  const [highlightedQuestionId, setHighlightedQuestionId] = useState<
    string | null
  >(null);
  const isRegenerating = activeId === 'regenerate-survey';
  const isReviewing = activeId === 'run-review';
  const questionsLocked =
    survey?.status === 'published' ||
    survey?.status === 'closed' ||
    survey?.status === 'archived';
  const readOnly = questionsLocked || !canEdit;

  const openFindingsByQuestionId = useMemo(() => {
    const map = new Map<string, number>();
    for (const finding of report?.findings ?? []) {
      if (finding.status !== 'open' || !finding.questionId) continue;
      map.set(
        finding.questionId,
        (map.get(finding.questionId) ?? 0) + 1
      );
    }
    return map;
  }, [report?.findings]);

  const navigateToQuestion = useCallback((questionId: string) => {
    const el = document.getElementById(`review-question-${questionId}`);
    if (!el) {
      toast.error(t('questionNotInDraft'));
      return;
    }
    setHighlightedQuestionId(questionId);
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [t]);

  useEffect(() => {
    if (!highlightedQuestionId) return;
    const timeout = window.setTimeout(() => {
      setHighlightedQuestionId(null);
    }, 2400);
    return () => window.clearTimeout(timeout);
  }, [highlightedQuestionId]);

  const handleFindingUpdate = useCallback(
    (finding: ReviewerFinding) => {
      queryClient.setQueryData<ReviewerReport | null>(
        reviewerKeys.latest(surveyId),
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            findings: prev.findings.map((f) =>
              f.id === finding.id ? finding : f
            )
          };
        }
      );
    },
    [queryClient, surveyId]
  );

  const handleAddQuestion = useCallback(
    async (sectionId: string, type: QuestionType, promptText: string) => {
      if (!canEdit || questionsLocked) {
        toast.error(tCommon('viewOnly'), {
          description: t('viewersCannotReview')
        });
        return;
      }
      try {
        const created = await addQuestion(
          surveyId,
          sectionId,
          type,
          promptText
        );
        queryClient.setQueryData<Survey | null | undefined>(
          surveyKeys.detail(surveyId),
          (prev) =>
            appendQuestionInSurveyCache(prev ?? undefined, created) ?? prev
        );
        toast.success(t('questionAdded'));
      } catch (err) {
        toast.error(t('addQuestionFailed'), {
          description:
            err instanceof Error && err.message
              ? err.message
              : tCommon('pleaseTryAgain')
        });
        throw err;
      }
    },
    [canEdit, questionsLocked, surveyId, queryClient, t, tCommon]
  );

  const handleApplyFix = useCallback(
    async (finding: ReviewerFinding) => {
      if (!canEdit || questionsLocked) return;
      const rewrite = finding.suggestedRewrite?.trim();
      if (!rewrite || !finding.questionId) {
        toast.error(t('applyFixFailed'));
        return;
      }

      try {
        const updated = await updateQuestion(surveyId, finding.questionId, {
          promptText: rewrite
        });
        if (!updated) {
          throw new Error(t('questionNotFound'));
        }
        queryClient.setQueryData<Survey | null | undefined>(
          surveyKeys.detail(surveyId),
          (prev) =>
            patchQuestionInSurveyCache(prev ?? undefined, updated) ?? prev
        );

        const accepted = await updateFindingStatus(finding.id, 'accepted');
        if (accepted) {
          handleFindingUpdate(accepted);
        } else {
          handleFindingUpdate({ ...finding, status: 'accepted' });
        }
        toast.success(t('applyFixSuccess'));
      } catch (err) {
        toast.error(t('applyFixFailed'), {
          description:
            err instanceof Error && err.message
              ? err.message
              : tCommon('pleaseTryAgain')
        });
      }
    },
    [
      canEdit,
      questionsLocked,
      surveyId,
      queryClient,
      handleFindingUpdate,
      t,
      tCommon
    ]
  );

  const handleReview = useCallback(async () => {
    if (!canEdit) {
      toast.error(tCommon('viewOnly'), {
        description: t('viewersCannotReview')
      });
      return;
    }
    if (isReviewing || isRegenerating) return;
    const hasQuestions = survey?.sections.some((s) => s.questions.length > 0);
    if (!hasQuestions) {
      toast.error(t('noQuestionsToReview'), {
        description: t('noQuestionsToReviewDesc')
      });
      return;
    }

    try {
      const next = await run('run-review', async () => {
        const result = await triggerReview(surveyId);
        queryClient.setQueryData(reviewerKeys.latest(surveyId), result);
        return result;
      });
      toast.success(t('reviewComplete'), {
        description:
          next.findings.length === 0
            ? t('reviewCompleteNone')
            : t('reviewCompleteSome', { count: next.findings.length })
      });
      if (next.findings.length > 0) {
        setFindingsOpen(true);
      }
    } catch (err) {
      toast.error(t('reviewFailed'), {
        description:
          err instanceof Error && err.message
            ? err.message
            : t('reviewFailedDesc')
      });
    }
  }, [
    canEdit,
    isReviewing,
    isRegenerating,
    survey?.sections,
    surveyId,
    queryClient,
    run,
    t,
    tCommon
  ]);

  const handleDelete = useCallback(async () => {
    if (!canEdit) {
      toast.error(tCommon('viewOnly'), {
        description: t('viewersCannotDelete')
      });
      return;
    }
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      const ok = await deleteSurvey(surveyId);
      if (!ok) {
        throw new Error(t('surveyNotFoundError'));
      }
      queryClient.removeQueries({ queryKey: surveyKeys.detail(surveyId) });
      queryClient.removeQueries({ queryKey: reviewerKeys.latest(surveyId) });
      await queryClient.invalidateQueries({ queryKey: surveyKeys.list() });
      await queryClient.invalidateQueries({ queryKey: surveyListKeys.all });
      setDeleteOpen(false);
      toast.success(t('surveyDeleted'), {
        description: t('surveyDeletedDesc')
      });
      router.replace('/dashboard/surveys');
    } catch (err) {
      toast.error(t('deleteFailed'), {
        description:
          err instanceof Error && err.message
            ? err.message
            : tCommon('pleaseTryAgain')
      });
    } finally {
      setIsDeleting(false);
    }
  }, [canEdit, isDeleting, surveyId, queryClient, router, t, tCommon]);

  const handleRegenerate = useCallback(async () => {
    if (!canEdit) {
      toast.error(tCommon('viewOnly'), {
        description: t('viewersCannotRegenerate')
      });
      return;
    }
    if (questionsLocked) {
      toast.error(tBuilder('lockedToast'), {
        description: t('publishedCannotRegenerate')
      });
      return;
    }
    if (!survey?.planId) {
      toast.error(tBuilder('noLinkedPlan'), {
        description: t('noLinkedPlanDesc')
      });
      return;
    }
    if (isRegenerating) return;

    setConfirmRegenOpen(false);
    try {
      const next = await run(
        'regenerate-survey',
        async () => {
          const { survey: draft } = await generateSurveyDraft(surveyId);
          // Hard-replace cache — same survey id, no merge with prior sections.
          queryClient.setQueryData(surveyKeys.detail(surveyId), draft);
          await queryClient.invalidateQueries({
            queryKey: surveyKeys.detail(surveyId)
          });
          await queryClient.invalidateQueries({ queryKey: surveyKeys.list() });
          // Backend deletes reviewer reports on hard-replace; keep cache in sync.
          queryClient.setQueryData(reviewerKeys.latest(surveyId), null);
          await queryClient.invalidateQueries({
            queryKey: reviewerKeys.latest(surveyId)
          });
          return draft;
        },
        { previewText: survey?.title }
      );
      toast.success(tBuilder('surveyRegenerated'), {
        description: tBuilder('surveyRegeneratedDesc', {
          count: next.sections.length
        })
      });
    } catch (err) {
      toast.error(t('regenerateFailed'), {
        description:
          err instanceof Error && err.message
            ? err.message
            : tCommon('pleaseTryAgain')
      });
    }
  }, [
    canEdit,
    questionsLocked,
    survey?.planId,
    survey?.title,
    surveyId,
    isRegenerating,
    queryClient,
    run,
    t,
    tBuilder,
    tCommon
  ]);

  if (surveyQuery.isLoading || reportQuery.isLoading) {
    return <SurveyActivityFallback activity='fetch-review' />;
  }

  if (surveyQuery.isError) {
    return (
      <div className='flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center'>
        <p className='text-sm font-medium text-foreground'>
          {surveyQuery.error instanceof Error
            ? surveyQuery.error.message
            : t('loadFailed')}
        </p>
        <Button
          type='button'
          variant='outline'
          size='sm'
          className='rounded-lg'
          onClick={() => {
            void surveyQuery.refetch();
            void reportQuery.refetch();
          }}
        >
          {tCommon('retry')}
        </Button>
      </div>
    );
  }

  if (!survey) {
    return (
      <div className='mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-16 text-center'>
        <div className='flex size-12 items-center justify-center rounded-lg border border-foreground/20 bg-brand text-brand-foreground'>
          <Icons.survey className='size-5 text-foreground' />
        </div>
        <div className='space-y-1.5'>
          <h2 className='font-display text-xl font-extrabold tracking-tight'>
            {t('notFoundTitle')}
          </h2>
          <p className='text-muted-foreground text-sm leading-relaxed'>
            {t('notFoundDesc')}
          </p>
        </div>
        <Button
          nativeButton={false}
          render={<Link href='/dashboard/surveys' aria-label={t('backToSurveysAria')} />}
          className={brandCtaClass}
        >
          {t('backToSurveys')}
          <Icons.arrowRight className='ml-1.5 size-4' />
        </Button>
      </div>
    );
  }

  const title = displaySurveyTitle(survey.title);
  const description = displaySurveyDescription(
    survey.title,
    survey.description
  );
  const sectionCount = survey.sections.length;
  const questionCount = survey.sections.reduce(
    (sum, s) => sum + s.questions.length,
    0
  );
  const statusLabel = questionsLocked
    ? survey.status === 'published'
      ? t('statusLive')
      : survey.status === 'closed'
        ? t('statusClosed')
        : survey.status === 'archived'
          ? t('statusArchived')
          : survey.status
    : t('statusDraft');
  const openFindingCount =
    report?.findings.filter((f) => f.status === 'open').length ?? 0;
  const acceptedFindingCount =
    report?.findings.filter((f) => f.status === 'accepted').length ?? 0;
  const reviewIsStale = Boolean(
    report &&
      survey.updatedAt &&
      report.createdAt &&
      new Date(survey.updatedAt).getTime() >
        new Date(report.createdAt).getTime() + 1000
  );
  const collectHref = `/dashboard/surveys/${surveyId}/collect`;

  function goToCollect() {
    setCollectWarnOpen(false);
    router.push(collectHref);
  }

  function handleCollectClick() {
    if (!questionsLocked && openFindingCount > 0) {
      setCollectWarnOpen(true);
      return;
    }
    goToCollect();
  }

  return (
    <>
    <AlertModal
      isOpen={deleteOpen}
      onClose={() => {
        if (!isDeleting) setDeleteOpen(false);
      }}
      onConfirm={() => void handleDelete()}
      loading={isDeleting}
      title={t('deleteTitle')}
      description={t('deleteDescription')}
      confirmLabel={t('deleteConfirm')}
    />
    <Dialog open={collectWarnOpen} onOpenChange={setCollectWarnOpen}>
      <DialogContent className='sm:max-w-md gap-0 overflow-hidden p-0'>
        <DialogHeader className={dialogHeaderSoftClass}>
          <DialogTitle>{t('openFindingsTitle')}</DialogTitle>
        </DialogHeader>
        <div className='px-4 pt-4 pb-2'>
          <p className='text-muted-foreground text-sm leading-relaxed'>
            {t('openFindingsBody', { count: openFindingCount })}
          </p>
        </div>
        <Separator />
        <div className='flex items-center justify-end gap-2 px-4 py-3'>
          <Button
            type='button'
            variant='outline'
            onClick={() => setCollectWarnOpen(false)}
          >
            {t('stayOnReview')}
          </Button>
          <Button type='button' className={primaryCtaClass} onClick={goToCollect}>
            {t('continueToCollect')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    <Dialog open={confirmRegenOpen} onOpenChange={setConfirmRegenOpen}>
      <DialogContent className='sm:max-w-md gap-0 overflow-hidden p-0'>
        <DialogHeader className={dialogHeaderSoftClass}>
          <DialogTitle>{tBuilder('regenerateTitle')}</DialogTitle>
        </DialogHeader>
        <div className='px-4 pt-4 pb-2'>
          <p className='text-muted-foreground text-sm leading-relaxed'>
            {tBuilder('regenerateBody')}
          </p>
        </div>
        <Separator />
        <div className='flex items-center justify-end gap-2 px-4 py-3'>
          <Button
            type='button'
            variant='outline'
            onClick={() => setConfirmRegenOpen(false)}
            disabled={isRegenerating}
          >
            {tCommon('cancel')}
          </Button>
          <Button
            type='button'
            onClick={() => void handleRegenerate()}
            disabled={
              isRegenerating || !survey.planId || questionsLocked
            }
          >
            <Icons.sparkles className='size-4' />
            {tBuilder('replaceRegenerate')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    <div className='grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(22rem,28rem)]'>
      <div
        className={cn(
          'space-y-5 transition-opacity',
          (isRegenerating || isReviewing) && 'pointer-events-none opacity-50'
        )}
        aria-busy={isRegenerating || isReviewing}
      >
        <SurvaiPanel>
          <SurvaiPanelHeader
            tone='brand'
            title={
              <div className='min-w-0'>
                <h1 className='font-display line-clamp-2 text-xl font-extrabold tracking-tight text-foreground sm:text-2xl'>
                  {title}
                </h1>
                {description ? (
                  <p className='mt-1 line-clamp-2 text-sm leading-snug text-muted-foreground'>
                    {description}
                  </p>
                ) : (
                  <p className='mt-1 text-sm leading-snug text-muted-foreground'>
                    {questionsLocked
                      ? t('lockedSubtitle')
                      : t('draftSubtitle')}
                  </p>
                )}
              </div>
            }
            badge={
              <span className='rounded-lg border border-foreground/20 bg-brand px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-brand-foreground'>
                {statusLabel}
                {questionsLocked ? t('lockedSuffix') : ''}
              </span>
            }
            actions={
              canEdit ? (
                <div className='flex flex-wrap items-center justify-end gap-2'>
                  <Button
                    type='button'
                    onClick={handleCollectClick}
                    className='h-9 gap-1.5 rounded-lg border border-foreground bg-foreground px-3.5 text-sm font-semibold text-background shadow-none transition-colors hover:bg-foreground/90 hover:text-background'
                  >
                    {questionsLocked ? t('openCollect') : t('goToCollect')}
                    <Icons.arrowRight className='size-3.5' />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          type='button'
                          variant='ghost'
                          size='sm'
                          className='h-9 rounded-lg border border-foreground/15 bg-card/70 px-2.5 text-foreground hover:bg-card'
                          aria-label={t('moreActions')}
                        />
                      }
                    >
                      <Icons.ellipsis className='size-4' />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align='end' className='w-52'>
                      {!questionsLocked ? (
                        <>
                          <DropdownMenuItem
                            disabled={
                              isRegenerating ||
                              isReviewing ||
                              questionCount === 0
                            }
                            onClick={() => void handleReview()}
                          >
                            {isReviewing ? (
                              <Icons.spinner className='size-3.5 animate-spin' />
                            ) : (
                              <Icons.review className='size-3.5' />
                            )}
                            {isReviewing
                              ? t('reviewing')
                              : report
                                ? t('reReview')
                                : t('reviewWithAi')}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={
                              isRegenerating || isReviewing || !survey.planId
                            }
                            onClick={() => setConfirmRegenOpen(true)}
                          >
                            {isRegenerating ? (
                              <Icons.spinner className='size-3.5 animate-spin' />
                            ) : (
                              <Icons.sparkles className='size-3.5' />
                            )}
                            {questionCount === 0
                              ? tBuilder('generateQuestions')
                              : t('regenerate')}
                          </DropdownMenuItem>
                        </>
                      ) : null}
                      <DropdownMenuItem
                        variant='destructive'
                        disabled={isRegenerating || isReviewing || isDeleting}
                        onClick={() => setDeleteOpen(true)}
                      >
                        <Icons.trash className='size-3.5' />
                        {t('removeSurvey')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ) : (
                <span className='rounded-lg border border-foreground/20 bg-brand px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-brand-foreground'>
                  {tCommon('viewOnly')}
                </span>
              )
            }
          />
        </SurvaiPanel>

          {survey.sections.length === 0 ? (
            <SurvaiPanel>
              <div className='flex flex-col items-center justify-center gap-3 px-6 py-16 text-center'>
                <div className='flex size-12 items-center justify-center rounded-lg border border-foreground/20 bg-brand text-brand-foreground'>
                  <Icons.forms className='size-5' />
                </div>
                <div>
                  <p className='font-display text-base font-extrabold tracking-tight'>
                    {t('noQuestionsYet')}
                  </p>
                  <p className='text-muted-foreground mx-auto mt-1 max-w-xs text-xs leading-relaxed'>
                    {t('noQuestionsHint')}
                  </p>
                </div>
                {canEdit && !questionsLocked ? (
                  <Button
                    type='button'
                    className={cn(primaryCtaClass, 'mt-1 h-10 w-auto px-4')}
                    onClick={() => setConfirmRegenOpen(true)}
                    disabled={!survey.planId || isRegenerating}
                  >
                    <Icons.sparkles className='size-3.5' />
                    {tBuilder('generateQuestions')}
                  </Button>
                ) : null}
              </div>
            </SurvaiPanel>
          ) : (
            survey.sections.map((section) => (
              <SectionReviewCard
                key={section.id}
                section={section}
                readOnly={readOnly}
                openFindingsByQuestionId={openFindingsByQuestionId}
                highlightedQuestionId={highlightedQuestionId}
                onAddQuestion={
                  readOnly
                    ? undefined
                    : (type, promptText) =>
                        handleAddQuestion(section.id, type, promptText)
                }
              />
            ))
          )}

        </div>

        <div className='sticky top-[4.5rem] self-start space-y-4'>
          <SurvaiBrandCard
            title={
              questionsLocked ? t('collectingResponses') : t('readyToCollect')
            }
            description={
              questionsLocked ? t('lockedCollectHint') : t('readyCollectHint')
            }
          >
            <ul className='space-y-1.5'>
              <SurvaiRailRow icon={<Icons.forms className='size-3.5' />}>
                {t('questionsAcross', {
                  questions: questionCount,
                  sections: sectionCount
                })}
              </SurvaiRailRow>
              <SurvaiRailRow
                active={Boolean(report) && openFindingCount === 0 && !reviewIsStale}
                icon={
                  report && openFindingCount === 0 && !reviewIsStale ? (
                    <Icons.check className='size-3.5' strokeWidth={2.5} />
                  ) : (
                    <Icons.review className='size-3.5' />
                  )
                }
              >
                {report
                  ? reviewIsStale
                    ? t('reviewStale')
                    : t('findingsSummary', {
                        open: openFindingCount,
                        accepted: acceptedFindingCount
                      })
                  : t('reviewNotRun')}
              </SurvaiRailRow>
            </ul>
            <div className='space-y-2'>
              {canEdit && !questionsLocked && questionCount > 0 ? (
                <Button
                  type='button'
                  disabled={isRegenerating || isReviewing}
                  onClick={() => void handleReview()}
                  className={cn(onMintSoftActionClass, 'w-full justify-center')}
                >
                  {isReviewing ? (
                    <Icons.spinner className='size-3.5 animate-spin' />
                  ) : (
                    <Icons.review className='size-3.5' />
                  )}
                  {isReviewing
                    ? t('reviewing')
                    : report
                      ? t('reReview')
                      : t('runReview')}
                </Button>
              ) : null}
              <Button
                type='button'
                className={cn(onMintCtaClass, 'w-full justify-between')}
                onClick={handleCollectClick}
              >
                {questionsLocked ? t('openCollect') : t('goToCollect')}
                <Icons.arrowRight className='size-4' />
              </Button>
              {report && !questionsLocked ? (
                <p className='text-center text-[11px] leading-relaxed text-brand-foreground/70'>
                  {reviewIsStale
                    ? t('reviewStaleHint')
                    : openFindingCount > 0
                      ? t('openFindingsReminder')
                      : t('noOpenFindingsReady')}
                </p>
              ) : null}
            </div>
          </SurvaiBrandCard>

          {report?.overallQualityScore != null && !reviewIsStale ? (
            <QualityScore
              score={report.overallQualityScore}
              criteria={report.scoreCriteria}
              estimatedMinutes={report.estimatedCompletionMinutes ?? 0}
              requiredQuestionCount={report.requiredQuestionCount ?? 0}
            />
          ) : canEdit && !questionsLocked ? (
            <SurvaiPanel>
              <SurvaiPanelHeader
                icon={<Icons.review className='size-3.5' />}
                title={t('qualityAssessment')}
                subtitle={
                  reviewIsStale ? t('reviewStale') : t('qualityUseAi')
                }
              />
              <SurvaiPanelBody className='space-y-3'>
                <p className='text-sm leading-relaxed text-foreground'>
                  {reviewIsStale
                    ? t('reviewStaleHint')
                    : t('qualityEmptyHint')}
                </p>
                <Button
                  type='button'
                  disabled={
                    isRegenerating || isReviewing || questionCount === 0
                  }
                  onClick={() => void handleReview()}
                  className={cn(primaryCtaClass, 'w-full')}
                >
                  {isReviewing ? (
                    <Icons.spinner className='size-3.5 animate-spin' />
                  ) : (
                    <Icons.review className='size-3.5' />
                  )}
                  {isReviewing
                    ? t('reviewing')
                    : report
                      ? t('reReview')
                      : t('runReview')}
                </Button>
              </SurvaiPanelBody>
            </SurvaiPanel>
          ) : null}

          {report ? (
            <FindingsList
              findings={report.findings}
              open={findingsOpen}
              onOpenChange={setFindingsOpen}
              onFindingUpdate={
                readOnly ? undefined : handleFindingUpdate
              }
              onApplyFix={readOnly ? undefined : handleApplyFix}
              onNavigateToQuestion={navigateToQuestion}
              readOnly={readOnly}
            />
          ) : null}
        </div>
    </div>
    </>
  );
}

function SectionReviewCard({
  section,
  readOnly = false,
  openFindingsByQuestionId,
  highlightedQuestionId,
  onAddQuestion
}: {
  section: Section;
  readOnly?: boolean;
  openFindingsByQuestionId: Map<string, number>;
  highlightedQuestionId: string | null;
  onAddQuestion?: (type: QuestionType, promptText: string) => Promise<void>;
}) {
  const t = useTranslations('review');
  const questionCount = section.questions.length;
  const requiredCount = section.questions.filter((q) => q.isRequired).length;

  return (
    <SurvaiPanel>
      <div
        className={cn(
          panelHeaderToneClass.soft,
          'flex items-center gap-3 px-4 py-3 sm:px-5'
        )}
      >
        <div className='min-w-0 flex-1'>
          <h2 className='text-base font-bold tracking-tight text-foreground'>
            {section.title}
          </h2>
          <p className='mt-0.5 text-sm font-medium leading-snug text-muted-foreground'>
            {section.description?.trim() ||
              (requiredCount > 0
                ? t('sectionMetaRequired', {
                    count: questionCount,
                    required: requiredCount
                  })
                : t('sectionMeta', { count: questionCount }))}
          </p>
        </div>
        <Badge variant='outline' className='shrink-0 tabular-nums'>
          {questionCount}
        </Badge>
      </div>

      <div className='divide-y divide-border'>
        {section.questions.length === 0 ? (
          <div className='flex flex-col items-center justify-center gap-2 px-5 py-8 text-center'>
            <p className='text-sm text-muted-foreground'>
              {t('noQuestionsInSection')}
            </p>
            {onAddQuestion ? (
              <p className='text-muted-foreground/80 max-w-xs text-xs leading-relaxed'>
                {t('addQuestionHint')}
              </p>
            ) : null}
          </div>
        ) : (
          section.questions.map((question, qIdx) => (
            <QuestionReviewItem
              key={question.id}
              question={question}
              index={qIdx}
              readOnly={readOnly}
              openFindingCount={
                openFindingsByQuestionId.get(question.id) ?? 0
              }
              highlighted={highlightedQuestionId === question.id}
            />
          ))
        )}
      </div>

      {onAddQuestion ? (
        <div className='border-t border-border px-3 py-3 sm:px-4'>
          <AddQuestionControl onAdd={onAddQuestion} />
        </div>
      ) : null}
    </SurvaiPanel>
  );
}

function AddQuestionControl({
  onAdd
}: {
  onAdd: (type: QuestionType, promptText: string) => Promise<void>;
}) {
  const t = useTranslations('review');
  const tBuilder = useTranslations('builder');
  const tCommon = useTranslations('common');
  const [open, setOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<QuestionType>('short_text');
  const [promptText, setPromptText] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  const selectedMeta = getQuestionTypeMeta(selectedType);
  const SelectedIcon =
    Icons[selectedMeta.icon as keyof typeof Icons] ?? Icons.forms;
  const previewPrompt = promptText.trim() || t('questionPlaceholder');
  const canSubmit = Boolean(promptText.trim()) && !isAdding;

  function resetForm() {
    setPromptText('');
    setSelectedType('short_text');
  }

  async function handleConfirm() {
    const trimmed = promptText.trim();
    if (!trimmed || isAdding) return;
    setIsAdding(true);
    try {
      await onAdd(selectedType, trimmed);
      resetForm();
      setOpen(false);
    } catch {
      /* toast handled by parent */
    } finally {
      setIsAdding(false);
    }
  }

  return (
    <>
      <Button
        type='button'
        variant='outline'
        className={cn(quietActionClass, 'h-9 w-full border-dashed')}
        onClick={() => setOpen(true)}
      >
        <Icons.add className='size-3.5' />
        {tBuilder('addQuestion')}
      </Button>

      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (isAdding) return;
          if (!next) resetForm();
          setOpen(next);
        }}
      >
        <SheetContent
          side='right'
          className='w-full gap-0 overflow-hidden border-l border-border bg-background p-0 sm:!w-1/2 sm:!max-w-[50vw]'
        >
          <SheetHeader className={cn(panelWashClass, 'space-y-0 px-5 py-4 pr-14')}>
            <div className='min-w-0 space-y-1'>
              <SheetTitle className='font-display text-xl font-bold tracking-[-0.035em] text-foreground'>
                {tBuilder('addQuestion')}
              </SheetTitle>
              <SheetDescription className='text-sm font-medium leading-snug text-foreground/70'>
                {t('addQuestionHint')}
              </SheetDescription>
            </div>
          </SheetHeader>

          <div className='flex min-h-0 flex-1 flex-col overflow-hidden'>
            <div className='min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5'>
              <section className='space-y-2.5'>
                <div className='flex items-end justify-between gap-3'>
                  <Label
                    htmlFor='add-question-prompt'
                    className={planFieldLabelClass}
                  >
                    {t('questionLabel')}
                  </Label>
                  <span className='font-mono text-[10px] font-semibold tabular-nums text-muted-foreground'>
                    {promptText.trim().length}
                  </span>
                </div>
                <Textarea
                  id='add-question-prompt'
                  value={promptText}
                  rows={4}
                  autoFocus
                  placeholder={t('questionPlaceholder')}
                  onChange={(e) => setPromptText(e.target.value)}
                  className={cn(
                    planFieldControlClass,
                    'min-h-[7rem] resize-none border-2 px-3.5 py-3 text-base font-medium leading-relaxed'
                  )}
                />
              </section>

              <section className='space-y-2.5'>
                <div className='flex items-center justify-between gap-2'>
                  <p className={planFieldLabelClass}>{tBuilder('questionType')}</p>
                  <span className='inline-flex items-center gap-1.5 border border-foreground/15 bg-brand-soft px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.04em] text-foreground uppercase'>
                    <SelectedIcon className='size-3' />
                    {tBuilder(QUESTION_TYPE_KEY[selectedType])}
                  </span>
                </div>

                <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                  {QUESTION_TYPES.map((qt) => {
                    const Icon =
                      Icons[qt.icon as keyof typeof Icons] ?? Icons.forms;
                    const active = selectedType === qt.type;
                    return (
                      <button
                        key={qt.type}
                        type='button'
                        onClick={() => setSelectedType(qt.type)}
                        aria-pressed={active}
                        className={cn(
                          'group flex items-start gap-3 border px-3 py-3 text-left transition-[border-color,background-color]',
                          active
                            ? 'border-foreground/30 bg-brand-soft'
                            : 'border-foreground/12 bg-card hover:border-foreground/25 hover:bg-brand-soft/40'
                        )}
                      >
                        <span
                          className={cn(
                            'mt-0.5 flex size-8 shrink-0 items-center justify-center border border-foreground/15 transition-colors',
                            active
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted text-muted-foreground group-hover:bg-primary group-hover:text-primary-foreground'
                          )}
                        >
                          <Icon className='size-3.5' />
                        </span>
                        <span className='min-w-0 flex-1 space-y-0.5'>
                          <span className='block text-sm font-semibold tracking-tight text-foreground'>
                            {tBuilder(QUESTION_TYPE_KEY[qt.type])}
                          </span>
                          <span className='block text-[11px] leading-snug text-muted-foreground'>
                            {tBuilder(QUESTION_TYPE_DESC_KEY[qt.type])}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'mt-1 flex size-4 shrink-0 items-center justify-center border transition-colors',
                            active
                              ? 'border-foreground bg-foreground text-background'
                              : 'border-foreground/20 text-transparent'
                          )}
                          aria-hidden
                        >
                          <Icons.check className='size-2.5' strokeWidth={3} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className='border border-foreground/15 bg-muted/20'>
                <div className='flex items-center justify-between gap-2 border-b border-foreground/10 px-3 py-2'>
                  <p className={planFieldLabelClass}>{t('addQuestionPreview')}</p>
                  <span className='font-mono text-[10px] font-semibold text-muted-foreground uppercase'>
                    {t('sourceManual')}
                  </span>
                </div>
                <div className='flex items-start gap-3 px-3 py-3.5'>
                  <span className={sectionIndexClass}>+</span>
                  <div className='min-w-0 flex-1 space-y-2'>
                    <p
                      className={cn(
                        'text-sm font-medium leading-snug',
                        promptText.trim()
                          ? 'text-foreground'
                          : 'text-muted-foreground italic'
                      )}
                    >
                      {previewPrompt}
                    </p>
                    <div className={questionMetaBadgeRowClass}>
                      <span className={questionOptionChipClass}>
                        <SelectedIcon className='size-3' />
                        {tBuilder(QUESTION_TYPE_KEY[selectedType])}
                      </span>
                      <span className={questionOptionChipClass}>
                        {tCommon('optional')}
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            <SheetFooter className='mt-0 border-t border-border bg-brand-soft/50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between'>
              <p className='text-[11px] leading-relaxed text-foreground/65 sm:max-w-[14rem]'>
                {tBuilder(QUESTION_TYPE_DESC_KEY[selectedType])}
              </p>
              <div className='flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row'>
                <Button
                  type='button'
                  variant='outline'
                  disabled={isAdding}
                  onClick={() => setOpen(false)}
                  className={cn(quietActionClass, 'h-10')}
                >
                  {tCommon('cancel')}
                </Button>
                <Button
                  type='button'
                  disabled={!canSubmit}
                  onClick={() => void handleConfirm()}
                  className={cn(primaryCtaClass, 'h-10')}
                >
                  {isAdding ? (
                    <Icons.spinner className='size-3.5 animate-spin' />
                  ) : (
                    <Icons.add className='size-3.5' />
                  )}
                  {tBuilder('addQuestion')}
                </Button>
              </div>
            </SheetFooter>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function QuestionReviewItem({
  question,
  index,
  readOnly = false,
  openFindingCount = 0,
  highlighted = false
}: {
  question: Question;
  index: number;
  readOnly?: boolean;
  openFindingCount?: number;
  highlighted?: boolean;
}) {
  const t = useTranslations('review');
  const tBuilder = useTranslations('builder');
  const tCommon = useTranslations('common');
  const [isEditing, setIsEditing] = useState(false);
  const [editPrompt, setEditPrompt] = useState(question.promptText);
  const [editHelpText, setEditHelpText] = useState(question.helpText ?? '');
  const [editOptions, setEditOptions] = useState<QuestionOption[]>(
    question.options ?? []
  );
  const [editType, setEditType] = useState<QuestionType>(question.type);
  const [editIsRequired, setEditIsRequired] = useState(question.isRequired);
  const [isSaving, setIsSaving] = useState(false);
  const queryClient = useQueryClient();

  // Keep display state aligned after regenerate / refetch (not while editing).
  useEffect(() => {
    if (isEditing) return;
    setEditPrompt(question.promptText);
    setEditHelpText(question.helpText ?? '');
    setEditOptions(question.options ?? []);
    setEditType(question.type);
    setEditIsRequired(question.isRequired);
  }, [question, isEditing]);

  const typeMeta = getQuestionTypeMeta(isEditing ? editType : question.type);
  const TypeIcon = Icons[typeMeta.icon as keyof typeof Icons];
  const showOptionsEditor = isEditing && isOptionsType(editType);
  const canRemoveOption = editOptions.length > 2;

  const sourceBadgeLabel =
    question.source === 'ai_generated'
      ? t('sourceAi')
      : question.source === 'ai_edited'
        ? t('sourceAiEdited')
        : t('sourceManual');

  const hasChanges =
    editPrompt !== question.promptText ||
    editHelpText !== (question.helpText ?? '') ||
    editType !== question.type ||
    editIsRequired !== question.isRequired ||
    JSON.stringify(editOptions) !== JSON.stringify(question.options ?? []);

  const handleSave = useCallback(async () => {
    const trimmed = editPrompt.trim();
    if (!trimmed) {
      toast.error(t('questionTextRequired'));
      return;
    }

    let nextOptions: QuestionOption[] | null = null;
    if (isOptionsType(editType)) {
      const filled = editOptions
        .map((o) => ({
          ...o,
          label: o.label.trim(),
          value: optionValueFromLabel(o.label)
        }))
        .filter((o) => o.label.length > 0);
      if (filled.length < 2) {
        toast.error(t('minTwoOptions'));
        return;
      }
      // Ensure unique option values
      const seen = new Set<string>();
      nextOptions = filled.map((o) => {
        let value = o.value;
        let n = 2;
        while (seen.has(value)) {
          value = `${o.value}_${n}`;
          n += 1;
        }
        seen.add(value);
        return { ...o, value };
      });
    }

    setIsSaving(true);
    try {
      const updated = await updateQuestion(question.surveyId, question.id, {
        promptText: trimmed,
        helpText: editHelpText.trim() || null,
        type: editType,
        isRequired: editIsRequired,
        options: nextOptions,
        ...(editType === 'rating_scale'
          ? { validationRules: { min: 1, max: 5 } }
          : question.type === 'rating_scale'
            ? { validationRules: null }
            : {})
      });
      if (!updated) {
        throw new Error(t('questionNotFound'));
      }

      queryClient.setQueryData<Survey | null | undefined>(
        surveyKeys.detail(question.surveyId),
        (prev) => patchQuestionInSurveyCache(prev ?? undefined, updated) ?? prev
      );
      setIsEditing(false);
      toast.success(t('questionUpdated'), {
        description:
          updated.source === 'ai_edited'
            ? t('markedAiEdited')
            : undefined
      });
    } catch (err) {
      toast.error(t('updateQuestionFailed'), {
        description:
          err instanceof Error && err.message
            ? err.message
            : tCommon('pleaseTryAgain')
      });
    } finally {
      setIsSaving(false);
    }
  }, [
    question.id,
    question.surveyId,
    question.type,
    question.validationRules,
    editPrompt,
    editHelpText,
    editType,
    editIsRequired,
    editOptions,
    queryClient,
    t,
    tCommon
  ]);

  const handleCancel = useCallback(() => {
    setEditPrompt(question.promptText);
    setEditHelpText(question.helpText ?? '');
    setEditOptions(question.options ?? []);
    setEditType(question.type);
    setEditIsRequired(question.isRequired);
    setIsEditing(false);
  }, [question]);

  const handleSheetOpenChange = useCallback(
    (open: boolean) => {
      if (open) return;
      if (isSaving) return;
      handleCancel();
    },
    [handleCancel, isSaving]
  );

  const startEditing = useCallback(() => {
    if (readOnly) return;
    setEditPrompt(question.promptText);
    setEditHelpText(question.helpText ?? '');
    setEditOptions(
      question.options?.length
        ? question.options
        : isOptionsType(question.type)
          ? [
              { id: crypto.randomUUID(), label: tBuilder('optionN', { n: 1 }), value: 'option_1' },
              { id: crypto.randomUUID(), label: tBuilder('optionN', { n: 2 }), value: 'option_2' }
            ]
          : []
    );
    setEditType(question.type);
    setEditIsRequired(question.isRequired);
    setIsEditing(true);
  }, [question, readOnly, tBuilder]);

  const handleTypeChange = useCallback((newType: QuestionType) => {
    setEditType(newType);
    if (isOptionsType(newType)) {
      setEditOptions((prev) =>
        prev.length >= 2
          ? prev
          : [
              {
                id: crypto.randomUUID(),
                label: tBuilder('optionN', { n: 1 }),
                value: 'option_1'
              },
              {
                id: crypto.randomUUID(),
                label: tBuilder('optionN', { n: 2 }),
                value: 'option_2'
              }
            ]
      );
    } else {
      setEditOptions([]);
    }
  }, [tBuilder]);

  const addOption = useCallback(() => {
    setEditOptions((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        label: '',
        value: `option_${prev.length + 1}`
      }
    ]);
  }, []);

  const updateOption = useCallback((optId: string, label: string) => {
    setEditOptions((prev) =>
      prev.map((opt) =>
        opt.id === optId
          ? {
              ...opt,
              label,
              value: optionValueFromLabel(label)
            }
          : opt
      )
    );
  }, []);

  const removeOption = useCallback((optId: string) => {
    setEditOptions((prev) => prev.filter((opt) => opt.id !== optId));
  }, []);

  const readTypeMeta = getQuestionTypeMeta(question.type);
  const ReadTypeIcon = Icons[readTypeMeta.icon as keyof typeof Icons];

  return (
    <>
      <div
        id={`review-question-${question.id}`}
        className={cn(
          'group relative flex scroll-mt-24 items-start gap-3 px-4 py-3.5 transition-[background-color,box-shadow] sm:px-5',
          !readOnly && 'hover:bg-muted/40',
          highlighted &&
            'bg-brand-soft/70 ring-2 ring-inset ring-[color-mix(in_srgb,var(--brand)_55%,transparent)]'
        )}
      >
        <span
          className={cn(sectionIndexClass, 'mt-0.5')}
          aria-label={t('questionAria', { index: index + 1 })}
        >
          {index + 1}
        </span>

        <div className='min-w-0 flex-1 space-y-2.5'>
          <div className='flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4'>
            <div className='min-w-0 flex-1'>
              <p className='text-base font-semibold leading-snug tracking-tight text-foreground'>
                {question.promptText}
              </p>
              {question.helpText ? (
                <p className='mt-1 text-sm font-medium leading-relaxed text-muted-foreground'>
                  {question.helpText}
                </p>
              ) : null}
            </div>

            <div className={questionMetaBadgeRowClass}>
              {openFindingCount > 0 ? (
                <Badge variant='destructive' className='h-8 px-3 font-sans normal-case tracking-normal'>
                  {t('openCount', { count: openFindingCount })}
                </Badge>
              ) : null}
              <Badge variant='meta' className='gap-1.5'>
                {ReadTypeIcon ? (
                  <ReadTypeIcon className='size-3.5 shrink-0 opacity-70' />
                ) : null}
                {tBuilder(QUESTION_TYPE_KEY[question.type])}
              </Badge>
              <Badge variant={question.isRequired ? 'accent' : 'meta'}>
                {question.isRequired ? tCommon('required') : tCommon('optional')}
              </Badge>
              {question.source !== 'manual' ? (
                <Badge variant='soft' className='gap-1'>
                  <Icons.sparkles className='size-3 shrink-0 opacity-80' />
                  {sourceBadgeLabel}
                </Badge>
              ) : null}
              {!readOnly ? (
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  className='h-8 px-2.5'
                  onClick={startEditing}
                >
                  <Icons.edit className='size-3.5' />
                  {tCommon('edit')}
                </Button>
              ) : null}
            </div>
          </div>

          {question.options && question.options.length > 0 ? (
            <ul className='flex flex-wrap gap-1.5'>
              {question.options.map((opt) => (
                <li key={opt.id} className={questionOptionChipClass}>
                  <span
                    className={cn(
                      'size-1.5 shrink-0 bg-primary/70',
                      question.type === 'multiple_choice'
                        ? 'rounded-[1px]'
                        : 'rounded-lg'
                    )}
                    aria-hidden
                  />
                  {opt.label}
                </li>
              ))}
            </ul>
          ) : null}

          {question.type === 'rating_scale' && question.validationRules ? (
            <div className='flex flex-wrap items-center gap-1'>
              {Array.from(
                {
                  length:
                    Math.min(
                      7,
                      (question.validationRules.max ?? 5) -
                        (question.validationRules.min ?? 1) +
                        1
                    ) || 5
                },
                (_, i) => (question.validationRules?.min ?? 1) + i
              ).map((n) => (
                <span
                  key={n}
                  className='flex size-6 items-center justify-center rounded-md border border-border bg-muted/40 font-mono text-xs tabular-nums text-muted-foreground'
                >
                  {n}
                </span>
              ))}
              {(question.validationRules.max ?? 5) -
                (question.validationRules.min ?? 1) +
                1 >
              7 ? (
                <span className='text-muted-foreground text-[11px]'>
                  …{question.validationRules.max}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <Sheet open={isEditing} onOpenChange={handleSheetOpenChange}>
        <SheetContent
          side='right'
          className='w-full gap-0 overflow-hidden border-l border-border bg-background p-0 sm:!w-1/2 sm:!max-w-[50vw]'
        >
          <SheetHeader className={cn(panelWashClass, 'space-y-0 px-5 py-4 pr-14')}>
            <div className='flex flex-wrap items-start justify-between gap-3'>
              <div className='min-w-0 space-y-1'>
                <SheetTitle className='font-display text-xl font-bold tracking-[-0.035em] text-foreground'>
                  {t('editQuestionN', { index: index + 1 })}
                </SheetTitle>
                <SheetDescription className='text-sm font-medium leading-snug text-foreground/70'>
                  {t('editQuestionHint')}
                </SheetDescription>
              </div>
              <div className='flex flex-wrap items-center gap-1.5'>
                <span className='inline-flex items-center gap-1.5 border border-foreground/15 bg-card/80 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.04em] text-foreground uppercase'>
                  {TypeIcon ? <TypeIcon className='size-3' /> : null}
                  {tBuilder(QUESTION_TYPE_KEY[editType])}
                </span>
                <span className='inline-flex items-center border border-foreground/15 bg-card/80 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.04em] text-foreground uppercase'>
                  {editIsRequired ? tCommon('required') : tCommon('optional')}
                </span>
                {question.source !== 'manual' ? (
                  <span className='inline-flex items-center gap-1 border border-foreground/15 bg-card/80 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.04em] text-foreground uppercase'>
                    <Icons.sparkles className='size-3' />
                    {sourceBadgeLabel}
                  </span>
                ) : null}
              </div>
            </div>
          </SheetHeader>

          <div className='flex min-h-0 flex-1 flex-col overflow-hidden'>
            <div className='min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5'>
              <section className='space-y-2.5'>
                <div className='flex items-end justify-between gap-3'>
                  <Label
                    htmlFor={`q-prompt-${question.id}`}
                    className={planFieldLabelClass}
                  >
                    {t('questionLabel')}
                  </Label>
                  <span className='font-mono text-[10px] font-semibold tabular-nums text-muted-foreground'>
                    {editPrompt.trim().length}
                  </span>
                </div>
                <Textarea
                  id={`q-prompt-${question.id}`}
                  value={editPrompt}
                  onChange={(e) => setEditPrompt(e.target.value)}
                  rows={4}
                  autoFocus
                  placeholder={t('questionPlaceholder')}
                  className={cn(
                    planFieldControlClass,
                    'min-h-[7rem] resize-none border-2 px-3.5 py-3 text-base font-medium leading-relaxed'
                  )}
                />
              </section>

              <section className='space-y-2.5'>
                <div className='flex items-center justify-between gap-2'>
                  <Label
                    htmlFor={`q-help-${question.id}`}
                    className={planFieldLabelClass}
                  >
                    {t('helpText')}
                    <span className='ml-1 font-normal normal-case tracking-normal text-muted-foreground'>
                      {t('optionalInline')}
                    </span>
                  </Label>
                </div>
                <Input
                  id={`q-help-${question.id}`}
                  value={editHelpText}
                  onChange={(e) => setEditHelpText(e.target.value)}
                  placeholder={t('helpPlaceholder')}
                  className={cn(planFieldControlClass, 'h-11')}
                />
              </section>

              <section className='space-y-2.5'>
                <div className='flex items-center justify-between gap-2'>
                  <p className={planFieldLabelClass}>{tBuilder('questionType')}</p>
                  <span className='inline-flex items-center gap-1.5 border border-foreground/15 bg-brand-soft px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.04em] text-foreground uppercase'>
                    {TypeIcon ? <TypeIcon className='size-3' /> : null}
                    {tBuilder(QUESTION_TYPE_KEY[editType])}
                  </span>
                </div>
                <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                  {QUESTION_TYPES.map((qt) => {
                    const Icon =
                      Icons[qt.icon as keyof typeof Icons] ?? Icons.forms;
                    const active = qt.type === editType;
                    return (
                      <button
                        key={qt.type}
                        type='button'
                        onClick={() => handleTypeChange(qt.type)}
                        aria-pressed={active}
                        className={cn(
                          'group flex items-start gap-3 border px-3 py-3 text-left transition-[border-color,background-color]',
                          active
                            ? 'border-foreground/30 bg-brand-soft'
                            : 'border-foreground/12 bg-card hover:border-foreground/25 hover:bg-brand-soft/40'
                        )}
                      >
                        <span
                          className={cn(
                            'mt-0.5 flex size-8 shrink-0 items-center justify-center border border-foreground/15 transition-colors',
                            active
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted text-muted-foreground group-hover:bg-primary group-hover:text-primary-foreground'
                          )}
                        >
                          <Icon className='size-3.5' />
                        </span>
                        <span className='min-w-0 flex-1 space-y-0.5'>
                          <span className='block text-sm font-semibold tracking-tight text-foreground'>
                            {tBuilder(QUESTION_TYPE_KEY[qt.type])}
                          </span>
                          <span className='block text-[11px] leading-snug text-muted-foreground'>
                            {tBuilder(QUESTION_TYPE_DESC_KEY[qt.type])}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'mt-1 flex size-4 shrink-0 items-center justify-center border transition-colors',
                            active
                              ? 'border-foreground bg-foreground text-background'
                              : 'border-foreground/20 text-transparent'
                          )}
                          aria-hidden
                        >
                          <Icons.check className='size-2.5' strokeWidth={3} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className='flex items-center justify-between gap-3 border border-foreground/15 bg-card px-3.5 py-3'>
                <div className='min-w-0'>
                  <p className='text-sm font-semibold text-foreground'>
                    {editIsRequired ? tCommon('required') : tCommon('optional')}
                  </p>
                  <p className='text-[11px] leading-snug text-muted-foreground'>
                    {t('editQuestionHint')}
                  </p>
                </div>
                <Switch
                  checked={editIsRequired}
                  onCheckedChange={setEditIsRequired}
                  aria-label={
                    editIsRequired ? tCommon('required') : tCommon('optional')
                  }
                />
              </section>

              {showOptionsEditor ? (
                <section className='space-y-2.5'>
                  <div className='flex items-center justify-between gap-2'>
                    <p className={planFieldLabelClass}>{tBuilder('options')}</p>
                    <span className='font-mono text-[10px] font-semibold tabular-nums text-muted-foreground'>
                      {editOptions.length}
                    </span>
                  </div>
                  <ul className='space-y-2'>
                    {editOptions.map((opt, optIdx) => (
                      <li
                        key={opt.id}
                        className='group/opt flex items-center gap-2'
                      >
                        <span
                          className='flex size-8 shrink-0 items-center justify-center border border-foreground/15 bg-muted font-mono text-xs font-bold tabular-nums text-foreground'
                          aria-hidden
                        >
                          {String(optIdx + 1).padStart(2, '0')}
                        </span>
                        <Input
                          value={opt.label}
                          onChange={(e) => updateOption(opt.id, e.target.value)}
                          placeholder={tBuilder('optionN', { n: optIdx + 1 })}
                          className={cn(planFieldControlClass, 'h-10 flex-1')}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addOption();
                            }
                          }}
                        />
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon-sm'
                          className='size-8 shrink-0 rounded-lg border border-transparent text-muted-foreground hover:border-foreground/15 hover:text-destructive group-hover/opt:opacity-100'
                          disabled={!canRemoveOption}
                          aria-label={t('removeOption', { index: optIdx + 1 })}
                          onClick={() => removeOption(opt.id)}
                        >
                          <Icons.close className='size-3.5' />
                        </Button>
                      </li>
                    ))}
                  </ul>
                  <Button
                    type='button'
                    variant='outline'
                    className={cn(
                      quietActionClass,
                      'h-9 w-full border-dashed'
                    )}
                    onClick={addOption}
                  >
                    <Icons.add className='size-3.5' />
                    {tBuilder('addOption')}
                  </Button>
                </section>
              ) : null}

              {editType === 'rating_scale' ? (
                <section className='border border-foreground/15 bg-muted/20 px-3.5 py-3'>
                  <p className={planFieldLabelClass}>{tBuilder('ratingScale')}</p>
                  <p className='mt-1.5 text-sm text-foreground'>
                    {t('scaleRange', {
                      min: question.validationRules?.min ?? 1,
                      max: question.validationRules?.max ?? 5
                    })}
                  </p>
                  <div className='mt-2.5 flex flex-wrap items-center gap-1'>
                    {Array.from({ length: 5 }, (_, i) => i + 1).map((n) => (
                      <span
                        key={n}
                        className='flex size-7 items-center justify-center border border-foreground/15 bg-card font-mono text-xs font-semibold tabular-nums text-foreground'
                      >
                        {n}
                      </span>
                    ))}
                  </div>
                </section>
              ) : null}

              <section className='border border-foreground/15 bg-muted/20'>
                <div className='flex items-center justify-between gap-2 border-b border-foreground/10 px-3 py-2'>
                  <p className={planFieldLabelClass}>{t('addQuestionPreview')}</p>
                  <span className='font-mono text-[10px] font-semibold text-muted-foreground uppercase'>
                    {hasChanges ? tCommon('unsavedChanges') : sourceBadgeLabel}
                  </span>
                </div>
                <div className='flex items-start gap-3 px-3 py-3.5'>
                  <span className={sectionIndexClass}>{index + 1}</span>
                  <div className='min-w-0 flex-1 space-y-2'>
                    <p className='text-sm font-medium leading-snug text-foreground'>
                      {editPrompt.trim() || t('questionPlaceholder')}
                    </p>
                    {editHelpText.trim() ? (
                      <p className='text-xs leading-relaxed text-muted-foreground'>
                        {editHelpText.trim()}
                      </p>
                    ) : null}
                    <div className={questionMetaBadgeRowClass}>
                      <span className={questionOptionChipClass}>
                        {TypeIcon ? <TypeIcon className='size-3' /> : null}
                        {tBuilder(QUESTION_TYPE_KEY[editType])}
                      </span>
                      <span className={questionOptionChipClass}>
                        {editIsRequired
                          ? tCommon('required')
                          : tCommon('optional')}
                      </span>
                    </div>
                    {showOptionsEditor && editOptions.some((o) => o.label.trim()) ? (
                      <ul className='flex flex-wrap gap-1.5 pt-0.5'>
                        {editOptions
                          .filter((o) => o.label.trim())
                          .map((opt) => (
                            <li key={opt.id} className={questionOptionChipClass}>
                              {opt.label.trim()}
                            </li>
                          ))}
                      </ul>
                    ) : null}
                  </div>
                </div>
              </section>
            </div>

            <SheetFooter className='mt-0 border-t border-border bg-brand-soft/50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between'>
              <p className='text-[11px] leading-relaxed text-foreground/65 sm:max-w-[16rem]'>
                {hasChanges
                  ? tCommon('unsavedChanges')
                  : tBuilder(QUESTION_TYPE_DESC_KEY[editType])}
              </p>
              <div className='flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row'>
                <Button
                  type='button'
                  variant='outline'
                  disabled={isSaving}
                  onClick={handleCancel}
                  className={cn(quietActionClass, 'h-10')}
                >
                  {tCommon('cancel')}
                </Button>
                <Button
                  type='button'
                  disabled={isSaving || !hasChanges || !editPrompt.trim()}
                  onClick={() => void handleSave()}
                  className={cn(primaryCtaClass, 'h-10')}
                >
                  {isSaving ? (
                    <Icons.spinner className='size-3.5 animate-spin' />
                  ) : (
                    <Icons.check className='size-3.5' />
                  )}
                  {tCommon('save')}
                </Button>
              </div>
            </SheetFooter>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

