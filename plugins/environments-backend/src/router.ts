import {
  HttpAuthService,
  UserInfoService,
} from '@backstage/backend-plugin-api';
import { parseEntityRef, stringifyEntityRef } from '@backstage/catalog-model';
import { InputError, NotFoundError } from '@backstage/errors';
import { CatalogService } from '@backstage/plugin-catalog-node';
import express from 'express';
import Router from 'express-promise-router';
import { z } from 'zod/v3';
import { Runs } from './runs';
import { Actor, EnvironmentStore } from './store';

const ADMIN_GROUP = 'group:default/platform-team';
const ENVIRONMENT_TYPES = [
  'physical-server',
  'virtual-machine',
  'kubernetes-cluster',
  'namespace',
];

const actionSchema = z.object({
  environment: z.string(),
  action: z.enum([
    'allocate',
    'release',
    'lock',
    'unlock',
    'deploy',
    'destroy',
  ]),
  days: z.number().int().min(1).max(30).optional(),
  note: z.string().max(200).optional(),
});

export async function createRouter({
  httpAuth,
  userInfo,
  catalog,
  store,
  runs,
}: {
  httpAuth: HttpAuthService;
  userInfo: UserInfoService;
  catalog: CatalogService;
  store: EnvironmentStore;
  runs: Runs;
}): Promise<express.Router> {
  const router = Router();
  router.use(express.json());

  async function identify(req: express.Request) {
    const credentials = await httpAuth.credentials(req, { allow: ['user'] });
    const info = await userInfo.getUserInfo(credentials);
    const actor: Actor = {
      ref: info.userEntityRef,
      isAdmin: info.ownershipEntityRefs.includes(ADMIN_GROUP),
    };
    return { credentials, actor };
  }

  router.get('/states', async (req, res) => {
    const { actor } = await identify(req);
    await runs.refresh();
    res.json({
      items: await store.list(),
      runs: await store.latestRuns(),
      deployEnabled: runs.enabled,
      viewer: actor,
    });
  });

  router.get('/history', async (req, res) => {
    await identify(req);
    res.json({ items: await store.history(String(req.query.environment)) });
  });

  router.post('/actions', async (req, res) => {
    const { credentials, actor } = await identify(req);
    const parsed = actionSchema.safeParse(req.body);
    if (!parsed.success) throw new InputError(parsed.error.message);
    const { action, days, note } = parsed.data;

    let ref: string;
    try {
      ref = stringifyEntityRef(parseEntityRef(parsed.data.environment));
    } catch {
      throw new InputError('Invalid environment reference');
    }
    const entity = await catalog.getEntityByRef(ref, { credentials });
    if (
      entity?.kind !== 'Resource' ||
      !ENVIRONMENT_TYPES.includes(String(entity.spec?.type))
    ) {
      throw new NotFoundError(`No environment ${ref}`);
    }

    const target = {
      environment: ref,
      shared: entity.metadata.annotations?.['israhub.io/shared'] === 'true',
      actor,
    };
    if (action === 'deploy' || action === 'destroy') {
      res.status(202).json(await runs.start({ ...target, action }));
      return;
    }
    res.json(
      await store.apply({
        ...target,
        action,
        days,
        note: note?.trim() || undefined,
      }),
    );
  });

  return router;
}
