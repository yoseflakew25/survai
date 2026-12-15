// ============================================================
// Builder Service — live FastAPI (Gemini builder)
// ============================================================

import {
  apiErrorMessage,
  apiFetch,
  toUserFacingError
} from '@/lib/api';
import { serviceMsg } from '@/lib/service-messages';

import type {
  ConditionalLogic,
  Question,
  QuestionOption,
  QuestionType,
  Section,
  Survey,
  SurveyListResponse,
  ValidationRules
} from './types';

const AI_TIMEOUT_MS = 180_000;

type ApiQuestionOption = { id: string; label: string; value: string };

type ApiQuestion = {
  id: string;
  section_id: string;
  survey_id: string;
  type: QuestionType;
  prompt_text: string;
  help_text: string | null;
  is_required: boolean;
  order_index: number;
  options: ApiQuestionOption[] | null;
  validation_rules: Record<string, number | string> | null;
  conditional_logic: Record<string, unknown> | null;
  source: 'ai_generated' | 'manual' | 'ai_edited';
  created_at: string;
  updated_at: string;
};

type ApiSection = {
  id: string;
  survey_id: string;
  title: string;
  description: string | null;
  order_index: number;
  questions: ApiQuestion[];
  created_at: string;
  updated_at: string;
};

type ApiSurvey = {
  id: string;
  plan_id: string | null;
  organization_id: string | null;
  created_by: string;
  title: string;
  description: string | null;
  status: Survey['status'];
  content_language?: 'en' | 'am';
  anonymous_collection: boolean;
  current_version_id: string | null;
  response_quota?: number | null;
  closes_at?: string | null;
  instrument_family_id?: string | null;
  wave_label?: string | null;
  sections: ApiSection[];
  created_at: string;
  updated_at: string;
};

export type AgentToolTraceEntry = {
  tool?: string | null;
  ok?: boolean;
  step?: number;
  error?: string;
  count?: number;
};

type ApiGenerateResponse = {
  survey: ApiSurvey;
  notes: string | null;
  tool_trace?: AgentToolTraceEntry[] | null;
};

export type SurveyGenerateResult = {
  survey: Survey;
  notes: string | null;
  toolTrace: AgentToolTraceEntry[];
};

async function readError(res: Response, fallback: string): Promise<never> {
  const data = await res.json().catch(() => ({}));
  throw new Error(
    toUserFacingError(
      new Error(apiErrorMessage(data, fallback)),
      fallback
    )
  );
}

function mapOptions(
  options: ApiQuestionOption[] | null
): QuestionOption[] | null {
  if (!options) return null;
  return options.map((o) => ({ id: o.id, label: o.label, value: o.value }));
}

function mapValidation(
  rules: Record<string, number | string> | null
): ValidationRules | null {
  if (!rules) return null;
  return {
    min: typeof rules.min === 'number' ? rules.min : undefined,
    max: typeof rules.max === 'number' ? rules.max : undefined,
    minLength:
      typeof rules.min_length === 'number' ? rules.min_length : undefined,
    maxLength:
      typeof rules.max_length === 'number' ? rules.max_length : undefined,
    regex: typeof rules.regex === 'string' ? rules.regex : undefined,
    survaiKey:
      typeof rules.survai_key === 'string' ? rules.survai_key : undefined
  };
}

function mapConditionalLogic(
  raw: Record<string, unknown> | null
): ConditionalLogic | null {
  if (!raw || typeof raw !== 'object') return null;
  const operator = raw.operator === 'OR' ? 'OR' : 'AND';
  const rulesRaw = Array.isArray(raw.rules) ? raw.rules : [];
  const rules = rulesRaw.flatMap((r) => {
    if (!r || typeof r !== 'object') return [];
    const row = r as Record<string, unknown>;
    const questionId = String(row.question_id ?? row.questionId ?? '');
    const op = String(row.op ?? 'eq') as ConditionalLogic['rules'][number]['op'];
    if (!questionId) return [];
    return [
      {
        questionId,
        op,
        value: row.value as string | number
      }
    ];
  });
  if (rules.length === 0) return null;
  return { operator, rules };
}

function mapQuestion(q: ApiQuestion): Question {
  return {
    id: q.id,
    sectionId: q.section_id,
    surveyId: q.survey_id,
    type: q.type,
    promptText: q.prompt_text,
    helpText: q.help_text,
    isRequired: q.is_required,
    orderIndex: q.order_index,
    options: mapOptions(q.options),
    validationRules: mapValidation(q.validation_rules),
    conditionalLogic: mapConditionalLogic(q.conditional_logic),
    pendingConditionalLogic: null,
    source: q.source,
    createdAt: q.created_at,
    updatedAt: q.updated_at
  };
}

function mapSection(s: ApiSection): Section {
  return {
    id: s.id,
    surveyId: s.survey_id,
    title: s.title,
    description: s.description,
    orderIndex: s.order_index,
    questions: (s.questions ?? [])
      .map(mapQuestion)
      .toSorted((a, b) => a.orderIndex - b.orderIndex),
    createdAt: s.created_at,
    updatedAt: s.updated_at
  };
}

function mapSurvey(s: ApiSurvey): Survey {
  return {
    id: s.id,
    planId: s.plan_id,
    organizationId: s.organization_id,
    createdBy: s.created_by,
    title: s.title,
    description: s.description,
    status: s.status,
    contentLanguage: s.content_language === 'am' ? 'am' : 'en',
    anonymousCollection: s.anonymous_collection,
    currentVersionId: s.current_version_id,
    responseQuota: s.response_quota ?? null,
    closesAt: s.closes_at ?? null,
    instrumentFamilyId: s.instrument_family_id ?? null,
    waveLabel: s.wave_label ?? null,
    sections: (s.sections ?? [])
      .map(mapSection)
      .toSorted((a, b) => a.orderIndex - b.orderIndex),
    createdAt: s.created_at,
    updatedAt: s.updated_at
  };
}

export async function getSurveys(): Promise<SurveyListResponse> {
  const res = await apiFetch('/surveys?page=1&limit=100');
  if (!res.ok) await readError(res, serviceMsg('surveys', 'loadError'));
  const data = (await res.json()) as { surveys: ApiSurvey[]; total: number };
  return {
    surveys: (data.surveys ?? []).map(mapSurvey),
    total: data.total ?? 0
  };
}

export async function getSurveyById(id: string): Promise<Survey | null> {
  const res = await apiFetch(`/surveys/${id}`);
  if (res.status === 404) return null;
  if (!res.ok) await readError(res, serviceMsg('review', 'loadFailed'));
  return mapSurvey((await res.json()) as ApiSurvey);
}

/**
 * Create survey from plan and run Gemini builder (hard-replaces any empty tree).
 * Same survey id is returned — regenerate later keeps that id.
 */
export async function createSurveyFromPlan(
  planId: string,
  title: string
): Promise<Survey> {
  const res = await apiFetch(
    '/surveys/from-plan',
    {
      method: 'POST',
      body: JSON.stringify({
        plan_id: planId,
        title,
        generate: true
      })
    },
    AI_TIMEOUT_MS
  );
  if (!res.ok) {
    await readError(res, serviceMsg('builder', 'couldNotCreateFromPlan'));
  }
  const payload = (await res.json()) as ApiGenerateResponse;
  return mapSurvey(payload.survey);
}

export async function updateSurveyTitle(
  id: string,
  title: string
): Promise<Survey | null> {
  const res = await apiFetch(`/surveys/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ title })
  });
  if (res.status === 404) return null;
  if (!res.ok) await readError(res, serviceMsg('builder', 'couldNotUpdateTitle'));
  return mapSurvey((await res.json()) as ApiSurvey);
}

/** Permanently delete a survey and its sections/questions (plan row is kept). */
export async function deleteSurvey(id: string): Promise<boolean> {
  const res = await apiFetch(`/surveys/${id}`, { method: 'DELETE' });
  if (res.status === 404) return false;
  if (!res.ok) await readError(res, serviceMsg('review', 'deleteFailed'));
  return true;
}

export async function updateSurveyDescription(
  id: string,
  description: string
): Promise<Survey | null> {
  const res = await apiFetch(`/surveys/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ description })
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    await readError(res, serviceMsg('builder', 'couldNotUpdateDescription'));
  }
  return mapSurvey((await res.json()) as ApiSurvey);
}

export async function updateCollectionSettings(
  id: string,
  settings: {
    responseQuota?: number | null;
    closesAt?: string | null;
  }
): Promise<Survey | null> {
  const body: Record<string, unknown> = {};
  if (settings.responseQuota === null) {
    body.clear_response_quota = true;
  } else if (settings.responseQuota !== undefined) {
    body.response_quota = settings.responseQuota;
  }
  if (settings.closesAt === null) {
    body.clear_closes_at = true;
  } else if (settings.closesAt !== undefined) {
    body.closes_at = settings.closesAt;
  }
  const res = await apiFetch(`/surveys/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body)
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    await readError(res, serviceMsg('collect', 'settingsSaveFailed'));
  }
  return mapSurvey((await res.json()) as ApiSurvey);
}

export async function duplicateAsEndline(surveyId: string): Promise<Survey> {
  const res = await apiFetch(`/surveys/${surveyId}/duplicate-as-endline`, {
    method: 'POST'
  });
  if (!res.ok) await readError(res, serviceMsg('analytics', 'duplicateFailed'));
  return mapSurvey((await res.json()) as ApiSurvey);
}

export type SurveyCompareResult = {
  familyId: string;
  baseline: {
    id: string;
    title: string;
    waveLabel: string | null;
    responseCount: number;
    status: string;
  };
  endline: {
    id: string;
    title: string;
    waveLabel: string | null;
    responseCount: number;
    status: string;
  };
  unmatchedBaseline: string[];
  unmatchedEndline: string[];
  pairs: Array<{
    promptText: string;
    baselineQuestionId: string | null;
    endlineQuestionId: string | null;
    baselineDistribution: Array<Record<string, unknown>>;
    endlineDistribution: Array<Record<string, unknown>>;
  }>;
};

export async function compareSurveys(
  surveyId: string,
  otherId: string
): Promise<SurveyCompareResult> {
  const res = await apiFetch(
    `/surveys/${surveyId}/compare?other_id=${encodeURIComponent(otherId)}`
  );
  if (!res.ok) {
    await readError(res, serviceMsg('builder', 'couldNotCompareSurveys'));
  }
  const data = (await res.json()) as {
    family_id: string;
    baseline: {
      id: string;
      title: string;
      wave_label: string | null;
      response_count: number;
      status: string;
    };
    endline: {
      id: string;
      title: string;
      wave_label: string | null;
      response_count: number;
      status: string;
    };
    unmatched_baseline: string[];
    unmatched_endline: string[];
    pairs: Array<{
      prompt_text: string;
      baseline_question_id: string | null;
      endline_question_id: string | null;
      baseline_distribution: Array<Record<string, unknown>>;
      endline_distribution: Array<Record<string, unknown>>;
    }>;
  };
  return {
    familyId: data.family_id,
    baseline: {
      id: data.baseline.id,
      title: data.baseline.title,
      waveLabel: data.baseline.wave_label,
      responseCount: data.baseline.response_count,
      status: data.baseline.status
    },
    endline: {
      id: data.endline.id,
      title: data.endline.title,
      waveLabel: data.endline.wave_label,
      responseCount: data.endline.response_count,
      status: data.endline.status
    },
    unmatchedBaseline: data.unmatched_baseline ?? [],
    unmatchedEndline: data.unmatched_endline ?? [],
    pairs: (data.pairs ?? []).map((p) => ({
      promptText: p.prompt_text,
      baselineQuestionId: p.baseline_question_id,
      endlineQuestionId: p.endline_question_id,
      baselineDistribution: p.baseline_distribution ?? [],
      endlineDistribution: p.endline_distribution ?? []
    }))
  };
}

export async function addSection(
  surveyId: string,
  title: string,
  description?: string
): Promise<Section> {
  const res = await apiFetch(`/surveys/${surveyId}/sections`, {
    method: 'POST',
    body: JSON.stringify({
      title,
      description: description ?? null
    })
  });
  if (!res.ok) await readError(res, serviceMsg('builder', 'failedAddSection'));
  return mapSection((await res.json()) as ApiSection);
}

export async function updateSection(
  surveyId: string,
  sectionId: string,
  data: { title?: string; description?: string }
): Promise<Section | null> {
  const body: Record<string, unknown> = {};
  if (data.title !== undefined) body.title = data.title;
  if (data.description !== undefined) body.description = data.description;
  const res = await apiFetch(`/surveys/${surveyId}/sections/${sectionId}`, {
    method: 'PATCH',
    body: JSON.stringify(body)
  });
  if (res.status === 404) return null;
  if (!res.ok) await readError(res, serviceMsg('builder', 'couldNotUpdateSection'));
  return mapSection((await res.json()) as ApiSection);
}

export async function deleteSection(
  surveyId: string,
  sectionId: string
): Promise<boolean> {
  const res = await apiFetch(`/surveys/${surveyId}/sections/${sectionId}`, {
    method: 'DELETE'
  });
  if (res.status === 404) return false;
  if (!res.ok) await readError(res, serviceMsg('builder', 'couldNotDeleteSection'));
  return true;
}

export async function reorderSections(
  surveyId: string,
  sectionIds: string[]
): Promise<void> {
  const res = await apiFetch(`/surveys/${surveyId}/sections/reorder`, {
    method: 'POST',
    body: JSON.stringify({ section_ids: sectionIds })
  });
  if (!res.ok) {
    await readError(res, serviceMsg('builder', 'couldNotReorderSections'));
  }
}

export async function addQuestion(
  surveyId: string,
  sectionId: string,
  type: QuestionType,
  promptText: string
): Promise<Question> {
  const options =
    type === 'single_choice' ||
    type === 'multiple_choice' ||
    type === 'dropdown'
      ? [
          { id: crypto.randomUUID(), label: 'Option 1', value: 'option_1' },
          { id: crypto.randomUUID(), label: 'Option 2', value: 'option_2' }
        ]
      : null;
  const res = await apiFetch(`/surveys/${surveyId}/questions`, {
    method: 'POST',
    body: JSON.stringify({
      section_id: sectionId,
      type,
      prompt_text: promptText,
      is_required: false,
      options
    })
  });
  if (!res.ok) await readError(res, serviceMsg('builder', 'failedAddQuestion'));
  return mapQuestion((await res.json()) as ApiQuestion);
}

export async function updateQuestion(
  surveyId: string,
  questionId: string,
  data: Partial<
    Pick<
      Question,
      | 'promptText'
      | 'helpText'
      | 'isRequired'
      | 'type'
      | 'options'
      | 'validationRules'
      | 'conditionalLogic'
    >
  >
): Promise<Question | null> {
  const body: Record<string, unknown> = {};
  if (data.promptText !== undefined) body.prompt_text = data.promptText;
  if (data.helpText !== undefined) body.help_text = data.helpText;
  if (data.isRequired !== undefined) body.is_required = data.isRequired;
  if (data.type !== undefined) body.type = data.type;
  if (data.options !== undefined) body.options = data.options;
  if (data.conditionalLogic !== undefined) {
    body.conditional_logic = data.conditionalLogic
      ? {
          operator: data.conditionalLogic.operator,
          rules: data.conditionalLogic.rules.map((r) => ({
            question_id: r.questionId,
            op: r.op,
            value: r.value
          }))
        }
      : null;
  }
  if (data.validationRules !== undefined) {
    body.validation_rules = data.validationRules
      ? {
          min: data.validationRules.min,
          max: data.validationRules.max,
          min_length: data.validationRules.minLength,
          max_length: data.validationRules.maxLength,
          regex: data.validationRules.regex
        }
      : null;
  }
  const res = await apiFetch(`/surveys/${surveyId}/questions/${questionId}`, {
    method: 'PATCH',
    body: JSON.stringify(body)
  });
  if (res.status === 404) return null;
  if (!res.ok) await readError(res, serviceMsg('review', 'updateQuestionFailed'));
  return mapQuestion((await res.json()) as ApiQuestion);
}

export async function deleteQuestion(
  surveyId: string,
  questionId: string
): Promise<boolean> {
  const res = await apiFetch(`/surveys/${surveyId}/questions/${questionId}`, {
    method: 'DELETE'
  });
  if (res.status === 404) return false;
  if (!res.ok) {
    await readError(res, serviceMsg('builder', 'couldNotDeleteQuestion'));
  }
  return true;
}

export async function reorderQuestions(
  surveyId: string,
  sectionId: string,
  questionIds: string[]
): Promise<void> {
  const res = await apiFetch(`/surveys/${surveyId}/questions/reorder`, {
    method: 'POST',
    body: JSON.stringify({
      section_id: sectionId,
      question_ids: questionIds
    })
  });
  if (!res.ok) {
    await readError(res, serviceMsg('builder', 'couldNotReorderQuestions'));
  }
}

/** Hard-replace all sections/questions from the linked plan (BLD-01). */
export async function generateSurveyDraft(
  surveyId: string
): Promise<SurveyGenerateResult> {
  return generateSurveyDraftStream(surveyId);
}

export type BuilderStreamStatus = {
  stage: string;
  step?: number;
  tool?: string;
};

export type BuilderStreamHandlers = {
  onStatus?: (status: BuilderStreamStatus) => void;
};

/** SSE generate — live agent/apply status; resolves with final survey. */
export async function generateSurveyDraftStream(
  surveyId: string,
  handlers: BuilderStreamHandlers = {}
): Promise<SurveyGenerateResult> {
  const res = await apiFetch(
    `/surveys/${surveyId}/generate/stream`,
    {
      method: 'POST',
      headers: { Accept: 'text/event-stream' }
    },
    AI_TIMEOUT_MS
  );
  if (!res.ok) {
    await readError(res, serviceMsg('builder', 'aiGenerateDraftFailed'));
  }
  if (!res.body) {
    throw new Error(serviceMsg('builder', 'aiGenerateDraftFailed'));
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let result: SurveyGenerateResult | null = null;
  let streamError: string | null = null;

  const consumeBlock = (block: string) => {
    const lines = block.split('\n');
    let event = 'message';
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (!dataLines.length) return;
    let payload: unknown;
    try {
      payload = JSON.parse(dataLines.join('\n'));
    } catch {
      return;
    }
    if (event === 'status' && payload && typeof payload === 'object') {
      const data = payload as BuilderStreamStatus;
      if (data.stage) handlers.onStatus?.(data);
    } else if (event === 'done' && payload && typeof payload === 'object') {
      const data = payload as ApiGenerateResponse;
      result = {
        survey: mapSurvey(data.survey),
        notes: data.notes ?? null,
        toolTrace: data.tool_trace ?? []
      };
    } else if (event === 'error' && payload && typeof payload === 'object') {
      streamError =
        (payload as { detail?: string }).detail ||
        serviceMsg('builder', 'aiGenerateDraftFailed');
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const block of parts) {
      if (block.trim()) consumeBlock(block);
    }
  }
  if (buffer.trim()) consumeBlock(buffer);

  if (streamError) throw new Error(streamError);
  if (!result) {
    throw new Error(serviceMsg('builder', 'aiGenerateDraftFailed'));
  }
  return result;
}

/** Hard-replace one section's questions (BLD-02). */
export async function regenerateSection(
  surveyId: string,
  sectionId: string
): Promise<SurveyGenerateResult> {
  const res = await apiFetch(
    `/surveys/${surveyId}/sections/${sectionId}/regenerate`,
    { method: 'POST' },
    AI_TIMEOUT_MS
  );
  if (!res.ok) {
    await readError(res, serviceMsg('builder', 'aiRegenerateSectionFailed'));
  }
  const payload = (await res.json()) as ApiGenerateResponse;
  return {
    survey: mapSurvey(payload.survey),
    notes: payload.notes ?? null,
    toolTrace: payload.tool_trace ?? []
  };
}
