import { ResponseError } from '@backstage/errors';
import { fetchApiRef, useApi } from '@backstage/frontend-plugin-api';
import { useMemo } from 'react';
import { Action, EnvironmentState, HistoryEntry, Run, Viewer } from './types';

const BASE = 'plugin://environments';

export function useEnvironmentsApi() {
  const { fetch } = useApi(fetchApiRef);

  return useMemo(() => {
    const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
      const response = await fetch(`${BASE}${path}`, init);
      if (!response.ok) throw await ResponseError.fromResponse(response);
      return response.json();
    };
    return {
      states: () =>
        request<{
          items: EnvironmentState[];
          runs: Run[];
          deployEnabled: boolean;
          viewer: Viewer;
        }>('/states'),
      history: (environment: string) =>
        request<{ items: HistoryEntry[] }>(
          `/history?environment=${encodeURIComponent(environment)}`,
        ),
      act: (body: {
        environment: string;
        action: Action;
        days?: number;
        note?: string;
      }) =>
        request<EnvironmentState>('/actions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
    };
  }, [fetch]);
}
