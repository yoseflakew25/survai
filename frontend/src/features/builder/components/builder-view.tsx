'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { surveyByIdOptions, surveyKeys } from '../api/queries';
import { reviewerKeys } from '@/features/reviewer/api/queries';
import { notFound } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Icons } from '@/components/icons';
import { toast } from '@/lib/toast';
import type { Survey, Section, Question, QuestionType } from '../api/types';
import { SectionCard } from './section-card';
import { AIGenerationPanel } from './ai-generation-panel';
import { SurveyPreview } from './survey-preview';
import {
  updateSurveyTitle,
  addSection,
  updateSection,
  deleteSection,
  reorderSections,
  addQuestion,
  updateQuestion,
  deleteQuestion,
  reorderQuestions
} from '../api/service';
import Link from 'next/link';
import { useUndoRedo } from '@/hooks/use-undo-redo';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { AuthQueryBoundary } from '@/components/layout/auth-query-boundary';
import { SurveyActivityFallback } from '@/features/surveys/components/survey-activity-fallback';
import { canEditOrg, useAuth } from '@/lib/auth-context';
import { useTranslations } from 'next-intl';

interface BuilderViewProps {
  surveyId: string;
}

interface SurveyState {
  title: string;
  description: string | null;
  sections: Section[];
}

export function BuilderView({ surveyId }: BuilderViewProps) {
  return (
    <AuthQueryBoundary
      fallback={<SurveyActivityFallback activity='fetch-review' />}
    >
      <BuilderContent surveyId={surveyId} />
    </AuthQueryBoundary>
  );
}

function BuilderContent({ surveyId }: { surveyId: string }) {
  const t = useTranslations('builder');
  const tCommon = useTranslations('common');
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canEdit = canEditOrg(user?.role);
  const { data: survey, refetch } = useSuspenseQuery(surveyByIdOptions(surveyId));
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);

  if (!survey) {
    notFound();
  }

  const questionsLocked =
    survey.status === 'published' ||
    survey.status === 'closed' ||
    survey.status === 'archived';
  const readOnly = questionsLocked || !canEdit;

  const assertEditable = useCallback(() => {
    if (!canEdit) {
      toast.error(tCommon('viewOnly'), {
        description: t('viewersCannotEdit')
      });
      return false;
    }
    if (!questionsLocked) return true;
    toast.error(t('lockedToast'), {
      description: t('lockedDescription')
    });
    return false;
  }, [canEdit, questionsLocked, t, tCommon]);

  // Initialize undo/redo state
  const initialState: SurveyState = {
    title: survey.title,
    description: survey.description,
    sections: survey.sections
  };

  const {
    state: surveyState,
    setState: setSurveyState,
    undo,
    redo,
    canUndo,
    canRedo
  } = useUndoRedo<SurveyState>(initialState, { maxHistory: 30 });

  const { title, description, sections } = surveyState;

  // Track last saved state
  const lastSavedRef = useRef<string>(JSON.stringify(initialState));

  useEffect(() => {
    lastSavedRef.current = JSON.stringify(initialState);
  }, [initialState]);

  const hasUnsavedChanges = useCallback(() => {
    return JSON.stringify(surveyState) !== lastSavedRef.current;
  }, [surveyState]);

  const handleSave = useCallback(async () => {
    setIsSaving(true);
    try {
      await updateSurveyTitle(surveyId, title);
      lastSavedRef.current = JSON.stringify(surveyState);
      toast.success(t('surveySaved'), {
        description: t('surveySavedDesc')
      });
    } catch {
      toast.error(t('failedToSave'), {
        description: tCommon('pleaseTryAgain')
      });
    } finally {
      setIsSaving(false);
    }
  }, [surveyId, title, surveyState, t, tCommon]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        void handleSave();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      }
      if (
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'z') ||
        ((e.ctrlKey || e.metaKey) && e.key === 'y')
      ) {
        e.preventDefault();
        redo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSave, undo, redo]);

  // Section handlers
  const handleAddSection = useCallback(async () => {
    if (!assertEditable()) return;
    try {
      const newSection = await addSection(surveyId, t('newSection'), '');
      setSurveyState((prev) => ({
        ...prev,
        sections: [...prev.sections, newSection]
      }));
      toast.success(t('sectionAdded'));
    } catch (err) {
      toast.error(t('failedAddSection'), {
        description:
          err instanceof Error && err.message
            ? err.message
            : tCommon('pleaseTryAgain')
      });
    }
  }, [surveyId, setSurveyState, assertEditable, t, tCommon]);

  const handleUpdateSection = useCallback(
    async (sectionId: string, data: { title?: string; description?: string }) => {
      if (!assertEditable()) return;
      try {
        await updateSection(surveyId, sectionId, data);
        setSurveyState((prev) => ({
          ...prev,
          sections: prev.sections.map((s) =>
            s.id === sectionId
              ? { ...s, ...data, updatedAt: new Date().toISOString() }
              : s
          )
        }));
      } catch (err) {
        toast.error(t('failedUpdateSection'), {
          description:
            err instanceof Error && err.message
              ? err.message
              : tCommon('pleaseTryAgain')
        });
      }
    },
    [surveyId, setSurveyState, assertEditable, t, tCommon]
  );

  const handleDeleteSection = useCallback(
    async (sectionId: string) => {
      if (!assertEditable()) return;
      try {
        await deleteSection(surveyId, sectionId);
        setSurveyState((prev) => ({
          ...prev,
          sections: prev.sections.filter((s) => s.id !== sectionId)
        }));
        toast.success(t('sectionDeleted'));
      } catch (err) {
        toast.error(t('failedDeleteSection'), {
          description:
            err instanceof Error && err.message
              ? err.message
              : tCommon('pleaseTryAgain')
        });
      }
    },
    [surveyId, setSurveyState, assertEditable, t, tCommon]
  );

  const handleReorderSections = useCallback(
    async (sectionIds: string[]) => {
      if (!assertEditable()) return;
      try {
        await reorderSections(surveyId, sectionIds);
        setSurveyState((prev) => {
          const sectionMap = new Map(prev.sections.map((s) => [s.id, s]));
          return {
            ...prev,
            sections: sectionIds
              .map((id, i) => {
                const section = sectionMap.get(id);
                if (section) section.orderIndex = i;
                return section;
              })
              .filter(Boolean) as Section[]
          };
        });
      } catch (err) {
        toast.error(t('failedReorderSections'), {
          description:
            err instanceof Error && err.message
              ? err.message
              : tCommon('pleaseTryAgain')
        });
      }
    },
    [surveyId, setSurveyState, assertEditable, t, tCommon]
  );

  // Question handlers
  const handleAddQuestion = useCallback(
    async (sectionId: string, type: QuestionType) => {
      if (!assertEditable()) return;
      try {
        const newQuestion = await addQuestion(
          surveyId,
          sectionId,
          type,
          t('newQuestion')
        );
        setSurveyState((prev) => ({
          ...prev,
          sections: prev.sections.map((s) =>
            s.id === sectionId
              ? { ...s, questions: [...s.questions, newQuestion] }
              : s
          )
        }));
      } catch (err) {
        toast.error(t('failedAddQuestion'), {
          description:
            err instanceof Error && err.message
              ? err.message
              : tCommon('pleaseTryAgain')
        });
      }
    },
    [surveyId, setSurveyState, assertEditable, t, tCommon]
  );

  const handleUpdateQuestion = useCallback(
    async (
      questionId: string,
      data: Partial<
        Pick<
          Question,
          'promptText' | 'helpText' | 'isRequired' | 'type' | 'options'
        >
      >
    ) => {
      if (!assertEditable()) return;
      try {
        await updateQuestion(surveyId, questionId, data);
        setSurveyState((prev) => ({
          ...prev,
          sections: prev.sections.map((s) => ({
            ...s,
            questions: s.questions.map((q) =>
              q.id === questionId
                ? { ...q, ...data, updatedAt: new Date().toISOString() }
                : q
            )
          }))
        }));
      } catch (err) {
        toast.error(t('failedUpdateQuestion'), {
          description:
            err instanceof Error && err.message
              ? err.message
              : tCommon('pleaseTryAgain')
        });
      }
    },
    [surveyId, setSurveyState, assertEditable, t, tCommon]
  );

  const handleDeleteQuestion = useCallback(
    async (questionId: string, sectionId: string) => {
      if (!assertEditable()) return;
      try {
        await deleteQuestion(surveyId, questionId);
        setSurveyState((prev) => ({
          ...prev,
          sections: prev.sections.map((s) =>
            s.id === sectionId
              ? {
                  ...s,
                  questions: s.questions.filter((q) => q.id !== questionId)
                }
              : s
          )
        }));
        toast.success(t('questionDeleted'));
      } catch (err) {
        toast.error(t('failedDeleteQuestion'), {
          description:
            err instanceof Error && err.message
              ? err.message
              : tCommon('pleaseTryAgain')
        });
      }
    },
    [surveyId, setSurveyState, assertEditable, t, tCommon]
  );

  const handleReorderQuestions = useCallback(
    async (sectionId: string, questionIds: string[]) => {
      if (!assertEditable()) return;
      try {
        await reorderQuestions(surveyId, sectionId, questionIds);
        setSurveyState((prev) => ({
          ...prev,
          sections: prev.sections.map((s) => {
            if (s.id !== sectionId) return s;
            const questionMap = new Map(s.questions.map((q) => [q.id, q]));
            return {
              ...s,
              questions: questionIds
                .map((id, i) => {
                  const q = questionMap.get(id);
                  if (q) q.orderIndex = i;
                  return q;
                })
                .filter(Boolean) as Question[]
            };
          })
        }));
      } catch (err) {
        toast.error(t('failedReorderQuestions'), {
          description:
            err instanceof Error && err.message
              ? err.message
              : tCommon('pleaseTryAgain')
        });
      }
    },
    [surveyId, setSurveyState, assertEditable, t, tCommon]
  );

  // AI generate already hard-replaced on the server — sync editor from response.
  const handleAIGenerateApplied = useCallback(
    (next: Survey) => {
      setSurveyState({
        title: next.title,
        description: next.description,
        sections: next.sections
      });
      lastSavedRef.current = JSON.stringify({
        title: next.title,
        description: next.description,
        sections: next.sections
      });
      queryClient.setQueryData(surveyKeys.detail(surveyId), next);
      queryClient.setQueryData(reviewerKeys.latest(surveyId), null);
    },
    [setSurveyState, queryClient, surveyId]
  );

  const totalQuestions = sections.reduce((sum, s) => sum + s.questions.length, 0);
  const aiQuestions = sections.reduce(
    (sum, s) => sum + s.questions.filter((q) => q.source === 'ai_generated').length,
    0
  );

  return (
    <div className='flex h-[calc(100vh-4rem)] flex-col'>
      {/* Header */}
      <div className='border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60'>
        <div className='flex items-center justify-between px-4 py-3 md:px-6'>
          <div className='flex items-center gap-4'>
            {isEditingTitle ? (
              <div className='flex items-center gap-2'>
                <Input
                  ref={titleInputRef}
                  value={title}
                  onChange={(e) => setSurveyState((prev) => ({ ...prev, title: e.target.value }))}
                  className='h-8 w-64 text-base font-semibold'
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setIsEditingTitle(false);
                      handleSave();
                    }
                    if (e.key === 'Escape') {
                      setSurveyState((prev) => ({ ...prev, title: survey.title }));
                      setIsEditingTitle(false);
                    }
                  }}
                  onBlur={() => setIsEditingTitle(false)}
                />
              </div>
            ) : (
              <div className='flex items-center gap-2'>
                <h1 className='text-base font-semibold'>{title}</h1>
                {!readOnly ? (
                  <Button
                    variant='ghost'
                    size='icon-sm'
                    onClick={() => setIsEditingTitle(true)}
                  >
                    <Icons.edit className='h-3.5 w-3.5' />
                  </Button>
                ) : null}
              </div>
            )}
            <div className='flex items-center gap-2'>
              {questionsLocked ? (
                <Badge variant='outline'>
                  {t('lockedBadge', {
                    status:
                      survey.status === 'published'
                        ? t('statusPublished')
                        : survey.status === 'closed'
                          ? t('statusClosed')
                          : survey.status === 'archived'
                            ? t('statusArchived')
                            : survey.status
                  })}
                </Badge>
              ) : !canEdit ? (
                <Badge variant='outline'>{tCommon('viewOnly')}</Badge>
              ) : null}
              {hasUnsavedChanges() && !readOnly ? (
                <Badge variant='outline' className='border-amber-500 text-amber-600'>
                  {tCommon('unsaved')}
                </Badge>
              ) : null}
              <Badge variant='secondary'>
                {t('sectionQuestionCount', {
                  sections: sections.length,
                  questions: totalQuestions
                })}
              </Badge>
            </div>
          </div>
          <div className='flex items-center gap-2'>
            {canEdit ? (
              <>
                <Button
                  variant='ghost'
                  size='default'
                  onClick={undo}
                  disabled={!canUndo || readOnly}
                >
                  <Icons.chevronsLeft className='mr-1 h-4 w-4' />
                  {t('undo')}
                </Button>
                <Button
                  variant='ghost'
                  size='default'
                  onClick={redo}
                  disabled={!canRedo || readOnly}
                >
                  {t('redo')}
                  <Icons.chevronsRight className='ml-1 h-4 w-4' />
                </Button>
                <Separator orientation='vertical' className='h-6' />
                <Button
                  variant='outline'
                  size='default'
                  onClick={handleSave}
                  disabled={isSaving || readOnly}
                >
                  {isSaving ? (
                    <Icons.spinner className='mr-2 h-4 w-4 animate-spin' />
                  ) : (
                    <Icons.check className='mr-2 h-4 w-4' />
                  )}
                  {tCommon('save')}
                </Button>
              </>
            ) : null}
            <Link href={`/dashboard/surveys/${surveyId}/review`}>
              <Button size='default'>
                {t('continueToReview')}
                <Icons.arrowRight className='ml-2 h-4 w-4' />
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className='flex flex-1 overflow-hidden'>
        {/* Sections list */}
        <div className='flex-1 overflow-y-auto p-4 md:p-6'>
          <div className='mx-auto max-w-3xl space-y-4'>
            {sections.length === 0 ? (
              <div className='flex flex-col items-center justify-center rounded-lg border border-dashed py-16 text-center'>
                <Icons.forms className='text-muted-foreground/40 mb-4 h-12 w-12' />
                <h3 className='text-lg font-semibold'>{t('noSections')}</h3>
                <p className='text-muted-foreground  text-sm'>
                  {t('emptyHint')}
                </p>
                {!readOnly ? (
                  <Button className='mt-4' onClick={handleAddSection}>
                    <Icons.add className='mr-2 h-4 w-4' />
                    {t('addSection')}
                  </Button>
                ) : null}
              </div>
            ) : (
              sections.map((section, index) => (
                <SectionCard
                  key={section.id}
                  section={section}
                  index={index}
                  totalSections={sections.length}
                  readOnly={readOnly}
                  onUpdate={(data) => handleUpdateSection(section.id, data)}
                  onDelete={() => handleDeleteSection(section.id)}
                  onAddQuestion={(type) => handleAddQuestion(section.id, type)}
                  onUpdateQuestion={(questionId, data) =>
                    handleUpdateQuestion(questionId, data)
                  }
                  onDeleteQuestion={(questionId) =>
                    handleDeleteQuestion(questionId, section.id)
                  }
                  onReorderQuestions={(questionIds) =>
                    handleReorderQuestions(section.id, questionIds)
                  }
                />
              ))
            )}

            {sections.length > 0 && !readOnly ? (
              <Button
                variant='outline'
                className='w-full border-dashed'
                onClick={handleAddSection}
              >
                <Icons.add className='mr-2 h-4 w-4' />
                {t('addSection')}
              </Button>
            ) : null}
          </div>
        </div>

        {/* Sidebar */}
        <div className='hidden w-80 border-l bg-muted/30 lg:block'>
          <div className='h-full overflow-y-auto p-4'>
            <div className='space-y-4'>
              {/* AI Generation */}
              {canEdit ? (
                <AIGenerationPanel
                  surveyId={surveyId}
                  planId={survey.planId}
                  goalPreview={survey.title}
                  locked={questionsLocked}
                  onApplied={handleAIGenerateApplied}
                />
              ) : null}

              <Separator />

              {/* Survey Stats */}
              <div className='rounded-lg border bg-background p-4'>
                <h3 className='mb-3 text-sm font-semibold'>{t('surveyStats')}</h3>
                <div className='space-y-2 text-sm'>
                  <div className='flex justify-between'>
                    <span className='text-muted-foreground'>{t('sections')}</span>
                    <span className='font-medium'>{sections.length}</span>
                  </div>
                  <div className='flex justify-between'>
                    <span className='text-muted-foreground'>{t('questions')}</span>
                    <span className='font-medium'>{totalQuestions}</span>
                  </div>
                  <div className='flex justify-between'>
                    <span className='text-muted-foreground'>{t('aiGenerated')}</span>
                    <span className='font-medium'>{aiQuestions}</span>
                  </div>
                  <div className='flex justify-between'>
                    <span className='text-muted-foreground'>{t('manual')}</span>
                    <span className='font-medium'>{totalQuestions - aiQuestions}</span>
                  </div>
                  <Separator className='my-2' />
                  <div className='flex justify-between'>
                    <span className='text-muted-foreground'>{t('required')}</span>
                    <span className='font-medium'>
                      {sections.reduce(
                        (sum, s) => sum + s.questions.filter((q) => q.isRequired).length,
                        0
                      )}
                    </span>
                  </div>
                  <div className='flex justify-between'>
                    <span className='text-muted-foreground'>{tCommon('optional')}</span>
                    <span className='font-medium'>
                      {sections.reduce(
                        (sum, s) => sum + s.questions.filter((q) => !q.isRequired).length,
                        0
                      )}
                    </span>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Preview */}
              <SurveyPreview
                title={title}
                sections={sections}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
