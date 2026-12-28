import { mockServices, TestDatabases } from '@backstage/backend-test-utils';
import { Runs } from './runs';
import { EnvironmentStore } from './store';

const alice = { ref: 'user:default/alice', isAdmin: false };
const bob = { ref: 'user:default/bob', isAdmin: false };
const admin = { ref: 'user:default/root', isAdmin: true };
const vm = { environment: 'resource:default/vm', shared: false };

const databases = TestDatabases.create({ ids: ['POSTGRES_17'] });

// Each test creates a database in a real PostgreSQL container
jest.setTimeout(60_000);

describe('EnvironmentStore', () => {
  const setup = async () => {
    const knex = await databases.init('POSTGRES_17');
    return EnvironmentStore.create(mockServices.database({ knex }));
  };

  it('gives an environment to only one of two simultaneous users', async () => {
    const store = await setup();
    const results = await Promise.allSettled(
      [alice, bob].map(actor =>
        store.apply({ ...vm, action: 'allocate', actor }),
      ),
    );
    expect(results.map(r => r.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    expect(await store.history(vm.environment)).toHaveLength(1);
  });

  it('enforces who may release, lock and unlock', async () => {
    const store = await setup();
    const run = (action: any, actor: typeof alice) =>
      store.apply({ ...vm, action, actor });

    await run('allocate', alice);
    await expect(run('release', bob)).rejects.toThrow('Only the holder');
    await expect(run('lock', bob)).rejects.toThrow('Only the holder');
    await run('lock', alice);
    await expect(run('unlock', bob)).rejects.toThrow('Only whoever locked');
    await run('release', alice);
    await expect(run('allocate', bob)).rejects.toThrow('Locked by alice');
    await run('unlock', admin);
    expect((await run('allocate', bob)).holder).toBe(bob.ref);
  });

  it('frees an expired allocation and refuses shared ones', async () => {
    const store = await setup();
    const start = new Date('2027-01-01T00:00:00Z');
    const later = new Date('2027-01-03T00:00:00Z');
    await store.apply(
      { ...vm, action: 'allocate', actor: alice, days: 1 },
      start,
    );
    expect((await store.list(later))[0].holder).toBeUndefined();
    await store.apply({ ...vm, action: 'allocate', actor: bob }, later);
    await expect(
      store.apply({ ...vm, shared: true, action: 'allocate', actor: bob }),
    ).rejects.toThrow('Shared');
  });

  it('controls who can deploy and allows one run at a time', async () => {
    const store = await setup();
    const run = (id: string, actor: typeof alice, shared = false) =>
      store.createRun({ ...vm, shared, id, action: 'deploy', actor });

    await expect(run('1', alice)).rejects.toThrow('Allocate it first');
    await expect(run('2', alice, true)).rejects.toThrow('platform team');
    await store.apply({ ...vm, action: 'allocate', actor: alice });
    await run('3', alice);
    await expect(run('4', admin)).rejects.toThrow('already in progress');

    await store.updateRun('3', { status: 'success' });
    await store.apply({ ...vm, action: 'lock', actor: alice });
    await expect(run('5', admin)).rejects.toThrow('Locked by alice');
    expect(await store.latestRuns()).toMatchObject([
      { id: '3', status: 'success' },
    ]);
  });

  it('follows a run until it finishes, and records a failed start', async () => {
    const store = await setup();
    const runner = {
      start: jest.fn(),
      progress: jest.fn().mockResolvedValue({ status: 'success', url: 'u' }),
    };
    const runs = new Runs(store, mockServices.logger.mock(), runner);
    const command = { ...vm, action: 'deploy' as const, actor: admin };

    await runs.start(command);
    await runs.refresh();
    expect(await store.latestRuns()).toMatchObject([
      { status: 'success', url: 'u' },
    ]);

    runner.start.mockRejectedValue(new Error('GitHub answered 401'));
    await expect(runs.start(command)).rejects.toThrow('401');
    expect(await store.latestRuns()).toMatchObject([{ status: 'failed' }]);
  });
});
