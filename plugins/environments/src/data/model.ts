import { Entity, RELATION_DEPENDS_ON } from '@backstage/catalog-model';
import { EnvironmentState, Health, Run, Usage, userName } from './types';

export const ENVIRONMENT_TYPES: Record<string, string> = {
  'physical-server': 'Physical server',
  'virtual-machine': 'Virtual machine',
  'kubernetes-cluster': 'Kubernetes cluster',
  namespace: 'Namespace',
};

export type Environment = {
  health: Health;
  usage: Usage;
  shared: boolean;
  holder?: string;
  until?: string;
  note?: string;
  lockedBy?: string;
  lockNote?: string;
  run?: Run;
  id: string;
  name: string;
  title: string;
  description: string;
  type: string;
  site: string;
  team: string;
  address: string;
  platform: string;
  capacity: string;
  /** id of the environment this one runs on */
  parentId?: string;
  entity: Entity;
};

const shortName = (ref: unknown) => String(ref ?? '').replace(/^.*\//, '');

export function toEnvironment(
  entity: Entity,
  health: Health,
  state?: EnvironmentState,
): Environment {
  const { name, title, description, annotations = {} } = entity.metadata;
  const shared = annotations['israhub.io/shared'] === 'true';
  const idle = shared ? 'shared' : 'free';
  const inUse = state?.holder ? 'allocated' : idle;
  return {
    health,
    shared,
    usage: state?.lockedBy ? 'locked' : inUse,
    holder: userName(state?.holder),
    until: state?.until?.slice(0, 10),
    note: state?.note,
    lockedBy: userName(state?.lockedBy),
    lockNote: state?.lockNote,
    id: `resource:${entity.metadata.namespace ?? 'default'}/${name}`,
    name,
    title: title ?? name,
    description: description ?? '',
    type: String(entity.spec?.type),
    site: shortName(entity.spec?.system),
    team: shortName(entity.spec?.owner),
    address: annotations['israhub.io/address'] ?? '',
    platform: annotations['israhub.io/platform'] ?? '',
    capacity: annotations['israhub.io/capacity'] ?? '',
    parentId: entity.relations?.find(
      r =>
        r.type === RELATION_DEPENDS_ON && r.targetRef.startsWith('resource:'),
    )?.targetRef,
    entity,
  };
}

export type TreeNode = { env: Environment; children: TreeNode[] };

/** Builds "what runs on what". An environment with an unknown parent is a root. */
export function buildTree(environments: Environment[]): TreeNode[] {
  const nodes = new Map(
    environments.map(env => [env.id, { env, children: [] as TreeNode[] }]),
  );
  const roots: TreeNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.env.parentId ? nodes.get(node.env.parentId) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  return roots;
}
