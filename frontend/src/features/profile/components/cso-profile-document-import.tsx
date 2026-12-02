'use client';

import { FileUploader } from '@/components/file-uploader';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelHeader
} from '@/components/survai-panel';
import {
  extractOrganizationProfileFromDocument,
  extractOrganizationProfileFromText,
  type CsoProfileExtractResponse
} from '@/features/profile/api/service';
import {
  countFilledCsoFields,
  csoProfileFromApi,
  mergeCsoProfileForm,
  type CsoProfileFormValues
} from '@/features/profile/cso-profile-schema';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { toast } from '@/lib/toast';

const DOC_ACCEPT = {
  'application/pdf': ['.pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [
    '.docx'
  ],
  'text/plain': ['.txt'],
  'text/markdown': ['.md', '.markdown']
};

const MIN_PASTE_CHARS = 40;
const MAX_PASTE_CHARS = 48_000;

export type CsoDocumentApplyPayload = {
  organizationName?: string | null;
  organizationDescription?: string | null;
  cso: CsoProfileFormValues;
};

type Props = {
  currentCso: CsoProfileFormValues;
  onApply: (payload: CsoDocumentApplyPayload, mode: 'empty' | 'all') => void;
};

export function CsoProfileDocumentImport({ currentCso, onApply }: Props) {
  const t = useTranslations('account.cso.documentImport');
  const tPaste = useTranslations('account.cso.textImport');
  const [isExtracting, setIsExtracting] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pending, setPending] = useState<CsoProfileExtractResponse | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const extractedPreview = useMemo(() => {
    if (!pending) return null;
    const cso = csoProfileFromApi(pending.organization_cso_profile);
    return {
      cso,
      fieldCount: countFilledCsoFields(cso),
      name: pending.organization_name?.trim() || null,
      description: pending.organization_description?.trim() || null
    };
  }, [pending]);

  const beginReview = (result: CsoProfileExtractResponse) => {
    setPending(result);
    setDialogOpen(true);
  };

  const handleUpload = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setIsExtracting(true);
    try {
      const result = await extractOrganizationProfileFromDocument(file);
      beginReview(result);
    } catch (err) {
      toast.error(t('extractFailed'), {
        description: err instanceof Error ? err.message : t('tryAgain')
      });
    } finally {
      setIsExtracting(false);
    }
  };

  const handlePasteExtract = async () => {
    const trimmed = pasteText.trim();
    if (trimmed.length < MIN_PASTE_CHARS) {
      toast.error(tPaste('tooShort'), {
        description: tPaste('tooShortHint', { min: MIN_PASTE_CHARS })
      });
      return;
    }
    setIsExtracting(true);
    try {
      const result = await extractOrganizationProfileFromText(
        trimmed.slice(0, MAX_PASTE_CHARS)
      );
      beginReview(result);
    } catch (err) {
      toast.error(tPaste('extractFailed'), {
        description: err instanceof Error ? err.message : tPaste('tryAgain')
      });
    } finally {
      setIsExtracting(false);
    }
  };

  const apply = (mode: 'empty' | 'all') => {
    if (!pending || !extractedPreview) return;
    try {
      onApply(
        {
          organizationName: pending.organization_name,
          organizationDescription: pending.organization_description,
          cso: mergeCsoProfileForm(currentCso, extractedPreview.cso, mode)
        },
        mode
      );
      setDialogOpen(false);
      setPending(null);
      setPasteText('');
      toast.success(t('applied'), { description: t('appliedHint') });
    } catch (err) {
      toast.error(t('extractFailed'), {
        description: err instanceof Error ? err.message : t('tryAgain')
      });
    }
  };

  const pasteLen = pasteText.trim().length;
  const sourceLabel =
    pending?.source_filename === 'pasted-text'
      ? tPaste('sourceLabel')
      : pending?.source_filename || t('sourceFallback');

  return (
    <>
      <SurvaiPanel>
        <SurvaiPanelHeader
          title={t('title')}
          subtitle={t('subtitle')}
          icon={<Icons.fileTypeDoc className='size-4' aria-hidden />}
        />
        <SurvaiPanelBody className='space-y-3'>
          <p className='text-muted-foreground text-sm'>{t('hint')}</p>
          <FileUploader
            accept={DOC_ACCEPT}
            maxSize={1024 * 1024 * 5}
            maxFiles={1}
            disabled={isExtracting}
            onUpload={handleUpload}
            className='h-40'
          />
          {isExtracting ? (
            <p className='text-muted-foreground flex items-center gap-2 text-sm'>
              <Icons.spinner className='size-4 animate-spin' />
              {t('extracting')}
            </p>
          ) : null}
        </SurvaiPanelBody>
      </SurvaiPanel>

      <SurvaiPanel>
        <SurvaiPanelHeader
          title={tPaste('title')}
          subtitle={tPaste('subtitle')}
          icon={<Icons.text className='size-4' aria-hidden />}
        />
        <SurvaiPanelBody className='space-y-3'>
          <p className='text-muted-foreground text-sm'>{tPaste('hint')}</p>
          <Textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            disabled={isExtracting}
            placeholder={tPaste('placeholder')}
            className='min-h-[160px] rounded-xl'
            maxLength={MAX_PASTE_CHARS}
            aria-label={tPaste('title')}
          />
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <p className='text-muted-foreground font-mono text-xs tabular-nums'>
              {pasteLen.toLocaleString()}/{MAX_PASTE_CHARS.toLocaleString()}
            </p>
            <Button
              type='button'
              onClick={() => void handlePasteExtract()}
              disabled={isExtracting || pasteLen < MIN_PASTE_CHARS}
            >
              {isExtracting ? (
                <>
                  <Icons.spinner className='mr-2 size-4 animate-spin' />
                  {tPaste('extracting')}
                </>
              ) : (
                tPaste('extract')
              )}
            </Button>
          </div>
        </SurvaiPanelBody>
      </SurvaiPanel>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setPending(null);
        }}
      >
        <DialogContent
          className='gap-0 overflow-hidden p-0 sm:max-w-lg'
          showCloseButton={false}
        >
          <DialogHeader className='gap-0 border-b border-border bg-brand-soft px-5 py-4 text-left text-foreground sm:text-left'>
            <div className='flex items-start gap-3'>
              <div className='flex size-10 shrink-0 items-center justify-center border border-border bg-background text-foreground'>
                <Icons.sparkles className='size-5' aria-hidden />
              </div>
              <div className='min-w-0 space-y-1.5'>
                <DialogTitle className='font-display text-lg font-semibold tracking-tight text-foreground'>
                  {t('reviewTitle')}
                </DialogTitle>
                <DialogDescription className='text-muted-foreground text-sm leading-relaxed'>
                  {pending
                    ? t('reviewDescription', {
                        name: sourceLabel,
                        chars: pending.characters_extracted.toLocaleString()
                      })
                    : null}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className='space-y-4 px-5 py-5'>
            <div className='grid grid-cols-2 gap-3'>
              <div className='border border-border bg-brand-soft/40 px-3 py-3'>
                <p className='text-muted-foreground font-mono text-[10px] font-semibold tracking-[0.04em] uppercase'>
                  {t('previewFields')}
                </p>
                <p className='font-display mt-1 text-2xl font-semibold tabular-nums tracking-tight'>
                  {extractedPreview?.fieldCount ?? 0}
                </p>
              </div>
              <div className='border border-border bg-brand-soft/40 px-3 py-3'>
                <p className='text-muted-foreground font-mono text-[10px] font-semibold tracking-[0.04em] uppercase'>
                  {t('previewSource')}
                </p>
                <p
                  className='mt-1 truncate text-sm font-medium'
                  title={sourceLabel}
                >
                  {sourceLabel}
                </p>
              </div>
            </div>

            {extractedPreview?.name || extractedPreview?.description ? (
              <div className='space-y-3 border border-border bg-muted/20 px-3.5 py-3.5'>
                {extractedPreview.name ? (
                  <div className='space-y-0.5'>
                    <p className='text-muted-foreground font-mono text-[10px] font-semibold tracking-[0.04em] uppercase'>
                      {t('previewOrgName')}
                    </p>
                    <p className='text-sm font-semibold'>{extractedPreview.name}</p>
                  </div>
                ) : null}
                {extractedPreview.description ? (
                  <div className='space-y-0.5'>
                    <p className='text-muted-foreground font-mono text-[10px] font-semibold tracking-[0.04em] uppercase'>
                      {t('previewOrgSummary')}
                    </p>
                    <p className='text-muted-foreground line-clamp-4 text-sm leading-relaxed'>
                      {extractedPreview.description}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            <p className='text-muted-foreground text-xs leading-relaxed'>
              {t('reviewMergeHint')}
            </p>
          </div>

          <DialogFooter className='mx-0 mb-0 gap-2 rounded-none border-t border-border bg-brand-soft/70 px-5 py-4 sm:justify-between'>
            <Button
              type='button'
              variant='outline'
              className='w-full sm:w-auto'
              onClick={() => setDialogOpen(false)}
            >
              {t('cancel')}
            </Button>
            <div className='flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row'>
              <Button
                type='button'
                variant='secondary'
                className='w-full sm:w-auto'
                onClick={() => apply('empty')}
              >
                {t('fillEmpty')}
              </Button>
              <Button
                type='button'
                className='w-full sm:w-auto'
                onClick={() => apply('all')}
              >
                {t('replaceAll')}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
