import { useApi } from '@backstage/frontend-plugin-api';
import { catalogApiRef } from '@backstage/plugin-catalog-react';
import useAsyncRetry from 'react-use/esm/useAsyncRetry';
import { useEnvironmentsApi } from './api';
import { getMockHealth } from './mockHealth';
import { ENVIRONMENT_TYPES, toEnvironment } from './model';

/** Inventory from the catalog, merged with live state from the backend */
export function useEnvironments() {
  const catalogApi = useApi(catalogApiRef);
  const api = useEnvironmentsApi();

  return useAsyncRetry(async () => {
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
    const environments = items
      .map(entity =>
        toEnvironment(
          entity,
          getMockHealth(entity.metadata.name),
          byRef.get(
            `resource:${entity.metadata.namespace ?? 'default'}/${
              entity.metadata.name
            }`,
          ),
        ),
      )
      .sort((a, b) => a.title.localeCompare(b.title));
    return { environments, viewer: states.viewer };
  }, [catalogApi, api]);
}
