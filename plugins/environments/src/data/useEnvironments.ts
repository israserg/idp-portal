import { useApi } from '@backstage/frontend-plugin-api';
import { catalogApiRef } from '@backstage/plugin-catalog-react';
import { useEffect } from 'react';
import useAsyncRetry from 'react-use/esm/useAsyncRetry';
import { useEnvironmentsApi } from './api';
import { getMockHealth } from './mockHealth';
import { ENVIRONMENT_TYPES, toEnvironment } from './model';
import { isActive } from './types';

/** Inventory from the catalog, merged with live state from the backend */
export function useEnvironments() {
  const catalogApi = useApi(catalogApiRef);
  const api = useEnvironmentsApi();

  const result = useAsyncRetry(async () => {
    const [{ items }, states] = await Promise.all([
      catalogApi.getEntities({
        filter: {
          kind: 'Resource',
          'spec.type': Object.keys(ENVIRONMENT_TYPES),
        },
      }),
      api.states(),
    ]);
    const byRef = new Map(states.items.map(s => [s.environment, s]));
    const runs = new Map(states.runs.map(r => [r.environment, r]));
    const environments = items
      .map(entity => {
        const { namespace = 'default', name } = entity.metadata;
        const env = toEnvironment(
          entity,
          getMockHealth(name),
          byRef.get(`resource:${namespace}/${name}`),
        );
        return { ...env, run: runs.get(env.id) };
      })
      .sort((a, b) => a.title.localeCompare(b.title));
    const { viewer, deployEnabled } = states;
    return { environments, viewer, deployEnabled };
  }, [catalogApi, api]);

  // While something is being deployed, ask again every few seconds
  const busy = result.value?.environments.some(e => isActive(e.run));
  const { loading, retry } = result;
  useEffect(() => {
    if (!busy || loading) return undefined;
    const timer = setTimeout(retry, 5000);
    return () => clearTimeout(timer);
  }, [busy, loading, retry]);

  return result;
}
