import { queryOptions } from '@tanstack/react-query';
import { getOverview } from './service';

export const overviewKeys = {
  all: ['overview'] as const,
  detail: (tenant: string) => [...overviewKeys.all, 'detail', tenant] as const
};

/** Tenant-scoped so account/org switches never reuse another workspace's cache. */
export const overviewQueryOptions = (tenant: string) =>
  queryOptions({
    queryKey: overviewKeys.detail(tenant || 'none'),
    queryFn: getOverview,
    enabled: Boolean(tenant),
    staleTime: 60_000,
    refetchOnWindowFocus: false
  });
