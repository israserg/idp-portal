import {
  DatabaseService,
  resolvePackagePath,
} from '@backstage/backend-plugin-api';
import { ConflictError, NotAllowedError } from '@backstage/errors';
import { Knex } from 'knex';
import { RunAction, RunStatus } from './runner';

export type Actor = { ref: string; isAdmin: boolean };

export type EnvironmentState = {
  environment: string;
  holder?: string;
  until?: string;
  note?: string;
  lockedBy?: string;
  lockNote?: string;
};

export type HistoryEntry = {
  action: Action | RunAction;
  actor: string;
  note?: string;
  at: string;
};

export type Action = 'allocate' | 'release' | 'lock' | 'unlock';

export type Run = {
  id: string;
  environment: string;
  action: RunAction;
  actor: string;
  status: RunStatus;
  url?: string;
  error?: string;
  createdAt: string;
};

export type Command = {
  environment: string;
  shared: boolean;
  action: Action;
  actor: Actor;
  days?: number;
  note?: string;
};

type StateRow = {
  environment: string;
  holder: string | null;
  until: Date | null;
  note: string | null;
  locked_by: string | null;
  lock_note: string | null;
};

const STATE = 'environment_state';
const HISTORY = 'environment_history';
const RUN = 'environment_run';
const ACTIVE: RunStatus[] = ['queued', 'running'];
const DAY = 86_400_000;

export class EnvironmentStore {
  static async create(database: DatabaseService) {
    const db = await database.getClient();
    if (!database.migrations?.skip) {
      await db.migrate.latest({
        directory: resolvePackagePath(
          '@internal/backstage-plugin-environments-backend',
          'migrations',
        ),
      });
    }
    return new EnvironmentStore(db);
  }

  private constructor(private readonly db: Knex) {}

  async list(now = new Date()): Promise<EnvironmentState[]> {
    const rows = await this.db<StateRow>(STATE).select();
    return rows.map(row => toState(row, now));
  }

  async history(environment: string): Promise<HistoryEntry[]> {
    const rows = await this.db(HISTORY)
      .where({ environment })
      .orderBy('id', 'desc')
      .limit(20);
    return rows.map(row => ({
      action: row.action,
      actor: row.actor,
      note: row.note ?? undefined,
      at: new Date(row.at).toISOString(),
    }));
  }

  /**
   * Records a deploy or destroy that is about to start. The state row is locked
   * for the transaction, so a lock cannot slip in between check and insert.
   */
  async createRun(
    command: {
      id: string;
      environment: string;
      shared: boolean;
      action: RunAction;
      actor: Actor;
    },
    now = new Date(),
  ): Promise<Run> {
    const { id, environment, action, actor } = command;
    return this.db.transaction(async tx => {
      await tx(STATE)
        .insert({ environment })
        .onConflict('environment')
        .ignore();
      const row = await tx<StateRow>(STATE)
        .where({ environment })
        .forUpdate()
        .first();
      const state = toState(row!, now);

      if (state.lockedBy) {
        throw new ConflictError(`Locked by ${state.lockedBy.split('/').pop()}`);
      }
      if (!actor.isAdmin && (command.shared || state.holder !== actor.ref)) {
        throw new NotAllowedError(
          command.shared
            ? `Only the platform team can ${action} a shared environment`
            : `Allocate it first: only the holder or the platform team can ${action}`,
        );
      }

      const [inserted] = await tx(RUN)
        .insert({
          id,
          environment,
          action,
          actor: actor.ref,
          status: 'queued',
          created_at: now,
        })
        // The unique index allows one unfinished run per environment
        .onConflict()
        .ignore()
        .returning('*');
      if (!inserted) {
        throw new ConflictError('A deploy or destroy is already in progress');
      }
      await tx(HISTORY).insert({
        environment,
        action,
        actor: actor.ref,
        at: now,
      });
      return toRun(inserted);
    });
  }

  async updateRun(
    id: string,
    change: { status?: RunStatus; url?: string; error?: string },
    now = new Date(),
  ) {
    await this.db(RUN)
      .where({ id })
      .update({
        ...change,
        error: change.error?.slice(0, 500),
        checked_at: now,
      });
  }

  async runsToCheck(checkedBefore: Date): Promise<Run[]> {
    const rows = await this.db(RUN)
      .whereIn('status', ACTIVE)
      .andWhere(q =>
        q.whereNull('checked_at').orWhere('checked_at', '<=', checkedBefore),
      );
    return rows.map(toRun);
  }

  /** The most recent run of every environment */
  async latestRuns(): Promise<Run[]> {
    const rows = await this.db(RUN)
      .distinctOn('environment')
      .orderBy([
        { column: 'environment' },
        { column: 'created_at', order: 'desc' },
      ]);
    return rows.map(toRun);
  }

  /**
   * Applies one action. Every change is a single conditional UPDATE, so two
   * simultaneous requests cannot both succeed.
   */
  async apply(command: Command, now = new Date()): Promise<EnvironmentState> {
    const { environment, action, actor, note } = command;
    if (action === 'allocate' && command.shared) {
      throw new ConflictError('Shared environments cannot be allocated');
    }

    return this.db.transaction(async tx => {
      await tx(STATE)
        .insert({ environment })
        .onConflict('environment')
        .ignore();

      const row = () => tx<StateRow>(STATE).where({ environment });
      const free = (q: Knex.QueryBuilder) =>
        q.whereNull('holder').orWhere('until', '<=', now);

      let changed: number;
      if (action === 'allocate') {
        changed = await row()
          .whereNull('locked_by')
          .andWhere(free)
          .update({
            holder: actor.ref,
            until: new Date(now.getTime() + (command.days ?? 3) * DAY),
            note: note ?? null,
          });
      } else if (action === 'release') {
        const query = row().whereNotNull('holder').andWhere('until', '>', now);
        if (!actor.isAdmin) query.andWhere({ holder: actor.ref });
        changed = await query.update({ holder: null, until: null, note: null });
      } else if (action === 'lock') {
        const query = row().whereNull('locked_by');
        if (!actor.isAdmin) {
          query.andWhere(q => free(q).orWhere({ holder: actor.ref }));
        }
        changed = await query.update({
          locked_by: actor.ref,
          lock_note: note ?? null,
        });
      } else {
        const query = row().whereNotNull('locked_by');
        if (!actor.isAdmin) query.andWhere({ locked_by: actor.ref });
        changed = await query.update({ locked_by: null, lock_note: null });
      }

      const current = toState((await row().first())!, now);
      if (changed !== 1) throw refusal(action, current);

      await tx(HISTORY).insert({
        environment,
        action,
        actor: actor.ref,
        note: note ?? null,
        at: now,
      });
      return current;
    });
  }
}

function toRun(row: any): Run {
  return {
    id: row.id,
    environment: row.environment,
    action: row.action,
    actor: row.actor,
    status: row.status,
    url: row.url ?? undefined,
    error: row.error ?? undefined,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

/** An expired allocation reads as free, so no cleanup job is needed. */
function toState(row: StateRow, now: Date): EnvironmentState {
  const active = row.holder && row.until && new Date(row.until) > now;
  return {
    environment: row.environment,
    holder: active ? row.holder! : undefined,
    until: active ? new Date(row.until!).toISOString() : undefined,
    note: active ? row.note ?? undefined : undefined,
    lockedBy: row.locked_by ?? undefined,
    lockNote: row.lock_note ?? undefined,
  };
}

function refusal(action: Action, state: EnvironmentState) {
  const name = (ref?: string) => ref?.split('/').pop();
  if (action === 'allocate') {
    return new ConflictError(
      state.lockedBy
        ? `Locked by ${name(state.lockedBy)}`
        : `Already allocated to ${name(state.holder)}`,
    );
  }
  if (action === 'release') {
    return state.holder
      ? new NotAllowedError('Only the holder or the platform team can release')
      : new ConflictError('It is not allocated');
  }
  if (action === 'lock') {
    return state.lockedBy
      ? new ConflictError(`Already locked by ${name(state.lockedBy)}`)
      : new NotAllowedError('Only the holder or the platform team can lock it');
  }
  return state.lockedBy
    ? new NotAllowedError(
        'Only whoever locked it or the platform team can unlock',
      )
    : new ConflictError('It is not locked');
}
