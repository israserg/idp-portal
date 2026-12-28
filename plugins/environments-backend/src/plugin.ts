import {
  coreServices,
  createBackendPlugin,
} from '@backstage/backend-plugin-api';
import { catalogServiceRef } from '@backstage/plugin-catalog-node';
import { createRouter } from './router';
import { GitHubRunner } from './runner';
import { Runs } from './runs';
import { EnvironmentStore } from './store';

/**
 * Allocation, locking and deployment of environments.
 *
 * @public
 */
export const environmentsPlugin = createBackendPlugin({
  pluginId: 'environments',
  register(env) {
    env.registerInit({
      deps: {
        config: coreServices.rootConfig,
        database: coreServices.database,
        logger: coreServices.logger,
        httpAuth: coreServices.httpAuth,
        httpRouter: coreServices.httpRouter,
        userInfo: coreServices.userInfo,
        catalog: catalogServiceRef,
      },
      async init({ config, database, logger, httpRouter, ...deps }) {
        const store = await EnvironmentStore.create(database);
        const github = config.getOptionalConfig('environments.github');
        const token = github?.getOptionalString('token');
        const runner =
          github && token
            ? new GitHubRunner({
                repository: github.getString('repository'),
                workflow: github.getString('workflow'),
                ref: github.getString('ref'),
                token,
              })
            : undefined;
        if (!runner) logger.info('Deploy and destroy are off: no GitHub token');
        const runs = new Runs(store, logger, runner);
        httpRouter.use(await createRouter({ ...deps, store, runs }));
      },
    });
  },
});
