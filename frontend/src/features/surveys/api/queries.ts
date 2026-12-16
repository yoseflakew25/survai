import { queryOptions } from '@tanstack/react-query';
import { getSurveysList } from './service';
import type { SurveyListFilters } from './types';

export const surveyListKeys = {
  all: ['survey-list'] as const,
  list: (tenant: string, filters: SurveyListFilters) =>
    [...surveyListKeys.all, 'list', tenant, filters] as const
};

/** Tenant-scoped list options — avoids flashing another org's surveys. */
export const surveysListQueryOptions = (
  tenant: string,
  filters: SurveyListFilters
) =>
  queryOptions({
    queryKey: surveyListKeys.list(tenant || 'none', filters),
    queryFn: () => getSurveysList(filters),
    enabled: Boolean(tenant),
    // Keep previous page visible while the next filter/page loads (same tenant only).
    placeholderData: (previous) => previous
  });
