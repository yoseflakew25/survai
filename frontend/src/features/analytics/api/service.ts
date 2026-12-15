// ============================================================
// Analytics Service — live FastAPI (deterministic engine)
// ============================================================

import {
  apiErrorMessage,
  apiFetch,
  toUserFacingError
} from '@/lib/api';
import { serviceMsg } from '@/lib/service-messages';

import type {
  AnalyticsSummary,
  CrossTabResult,
  Filter,
  MetricValue,
  QuestionDistribution,
  SavedAnalysis
} from './types';

async function readError(res: Response, fallback: string): Promise<never> {
  const data = await res.json().catch(() => ({}));
  throw new Error(
    toUserFacingError(
      new Error(apiErrorMessage(data, fallback)),
      fallback
    )
  );
}

type ApiMetric = {
  key: string;
  label: string;
  value: number | string;
  unit: MetricValue['unit'];
};

type ApiSummary = {
  survey_id: string;
  survey_version_id: string;
  response_count: number;
  completion_rate: number;
  avg_completion_minutes: number | null;
  metrics: ApiMetric[];
};

type ApiBucket = {
  label: string;
  value: number;
  percent: number;
  filter_key?: string | null;
};

type ApiDistribution = {
  question_id: string;
  question_text: string;
  question_type: string;
  total_responses: number;
  missing_count: number;
  buckets: ApiBucket[];
};

type ApiQueryResponse = {
  survey_id: string;
  survey_version_id: string;
  distributions: ApiDistribution[];
};

type ApiCrossTab = {
  question_a_id: string;
  question_a_text: string;
  question_b_id: string;
  question_b_text: string;
  row_labels: string[];
  col_labels: string[];
  cells: {
    row_label: string;
    col_label: string;
    count: number;
    percent: number;
  }[];
  total_responses: number;
};

function mapSummary(s: ApiSummary): AnalyticsSummary {
  return {
    surveyId: s.survey_id,
    surveyVersionId: s.survey_version_id,
    responseCount: s.response_count,
    completionRate: s.completion_rate,
    avgCompletionMinutes: s.avg_completion_minutes ?? 0,
    metrics: s.metrics.map((m) => ({
      key: m.key,
      label: m.label,
      value: m.value,
      unit: m.unit
    }))
  };
}

function mapDistribution(d: ApiDistribution): QuestionDistribution {
  return {
    questionId: d.question_id,
    questionText: d.question_text,
    questionType: d.question_type,
    totalResponses: d.total_responses,
    missingCount: d.missing_count,
    buckets: d.buckets.map((b) => ({
      label: b.label,
      value: b.value,
      percent: b.percent,
      filterKey: b.filter_key ?? null
    }))
  };
}

function mapCrossTab(c: ApiCrossTab): CrossTabResult {
  return {
    questionAId: c.question_a_id,
    questionAText: c.question_a_text,
    questionBId: c.question_b_id,
    questionBText: c.question_b_text,
    rowLabels: c.row_labels,
    colLabels: c.col_labels,
    cells: c.cells.map((cell) => ({
      rowLabel: cell.row_label,
      colLabel: cell.col_label,
      count: cell.count,
      percent: cell.percent
    })),
    totalResponses: c.total_responses
  };
}

export async function getAnalyticsSummary(
  surveyId: string
): Promise<AnalyticsSummary> {
  const res = await apiFetch(`/surveys/${surveyId}/analytics/summary`);
  if (!res.ok) await readError(res, serviceMsg('analytics', 'loadSummaryFailed'));
  return mapSummary((await res.json()) as ApiSummary);
}

function serializeFilters(filters: Filter[] = []) {
  return filters.map((f) => ({
    question_id: f.questionId,
    op: f.op,
    value: f.value
  }));
}

export async function getQuestionDistributions(
  surveyId: string,
  filters: Filter[] = []
): Promise<QuestionDistribution[]> {
  const res = await apiFetch(`/surveys/${surveyId}/analytics/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filters: serializeFilters(filters) })
  });
  if (!res.ok) {
    await readError(res, serviceMsg('analytics', 'loadDistributionsFailed'));
  }
  const data = (await res.json()) as ApiQueryResponse;
  return data.distributions.map(mapDistribution);
}

export async function getCrossTab(
  surveyId: string,
  questionAId: string,
  questionBId: string,
  filters: Filter[] = []
): Promise<CrossTabResult> {
  const res = await apiFetch(`/surveys/${surveyId}/analytics/crosstab`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question_a_id: questionAId,
      question_b_id: questionBId,
      filters: serializeFilters(filters)
    })
  });
  if (!res.ok) await readError(res, serviceMsg('analytics', 'loadCrosstabFailed'));
  return mapCrossTab((await res.json()) as ApiCrossTab);
}

type ApiSavedAnalysis = {
  id: string;
  survey_id: string;
  name: string;
  filters: {
    question_id?: string;
    questionId?: string;
    op: Filter['op'];
    value: Filter['value'];
  }[];
  chart_config?: Record<string, unknown> | null;
  created_at: string;
};

function mapSaved(a: ApiSavedAnalysis): SavedAnalysis {
  return {
    id: a.id,
    surveyId: a.survey_id,
    surveyVersionId: '',
    name: a.name,
    filters: (a.filters ?? []).map((f) => ({
      questionId: f.questionId ?? f.question_id ?? '',
      op: f.op,
      value: f.value
    })),
    chartConfig: a.chart_config ?? null,
    createdAt: a.created_at
  };
}

export async function getSavedAnalyses(
  surveyId: string
): Promise<SavedAnalysis[]> {
  const res = await apiFetch(`/surveys/${surveyId}/saved-analyses`);
  if (!res.ok) {
    await readError(res, serviceMsg('analytics', 'loadSavedAnalysesFailed'));
  }
  const rows = (await res.json()) as ApiSavedAnalysis[];
  return rows.map(mapSaved);
}

export async function createSavedAnalysis(
  surveyId: string,
  name: string,
  filters: Filter[] = [],
  chartConfig: Record<string, unknown> | null = null
): Promise<SavedAnalysis> {
  const res = await apiFetch(`/surveys/${surveyId}/saved-analyses`, {
    method: 'POST',
    body: JSON.stringify({
      name,
      filters: serializeFilters(filters),
      chart_config: chartConfig
    })
  });
  if (!res.ok) await readError(res, serviceMsg('analytics', 'saveAnalysisFailed'));
  return mapSaved((await res.json()) as ApiSavedAnalysis);
}

export async function deleteSavedAnalysis(
  surveyId: string,
  analysisId: string
): Promise<void> {
  const res = await apiFetch(
    `/surveys/${surveyId}/saved-analyses/${analysisId}`,
    { method: 'DELETE' }
  );
  if (!res.ok) await readError(res, serviceMsg('analytics', 'deleteViewFailed'));
}

export async function exportAnalyticsCsv(surveyId: string): Promise<void> {
  const res = await apiFetch(`/surveys/${surveyId}/analytics/export`, {
    method: 'POST'
  });
  if (!res.ok) {
    await readError(res, serviceMsg('analytics', 'exportCsvFailedDesc'));
  }
  const data = (await res.json()) as {
    content_text: string | null;
  };
  const text = data.content_text ?? '';
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `analytics_${surveyId.slice(0, 8)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
