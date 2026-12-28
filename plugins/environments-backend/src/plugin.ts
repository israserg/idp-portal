import {
  coreServices,
  createBackendPlugin,
} from '@backstage/backend-plugin-api';
import { catalogServiceRef } from '@backstage/plugin-catalog-node';
import { createRouter } from './router';
import { EnvironmentStore } from './store';

/**
 * Allocation and locking of environments.
 *
 * @public
 */
export const environmentsPlugin = createBackendPlugin({
  pluginId: 'environments',
  register(env) {
    env.registerInit({
      deps: {
        database: coreServices.database,
        httpAuth: coreServices.httpAuth,
        httpRouter: coreServices.httpRouter,
        userInfo: coreServices.userInfo,
        catalog: catalogServiceRef,
      },
      async init({ database, httpRouter, ...deps }) {
        const store = await EnvironmentStore.create(database);
        httpRouter.use(await createRouter({ ...deps, store }));
      },
    });
  },
});
