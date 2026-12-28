import { LoggerService } from '@backstage/backend-plugin-api';
import { ConflictError, ServiceUnavailableError } from '@backstage/errors';
import { randomUUID } from 'node:crypto';
import { RunAction, Runner } from './runner';
import { Actor, EnvironmentStore, Run } from './store';

/** Ask the runner about one run at most this often */
const CHECK_EVERY = 4_000;
/** A run that never shows up is treated as failed */
const GIVE_UP_AFTER = 5 * 60_000;

export class Runs {
  constructor(
    private readonly store: EnvironmentStore,
    private readonly logger: LoggerService,
    private readonly runner?: Runner,
  ) {}

  get enabled() {
    return !!this.runner;
  }

  async start(command: {
    environment: string;
    shared: boolean;
    action: RunAction;
    actor: Actor;
  }): Promise<Run> {
    if (!this.runner) {
      throw new ConflictError(
        'Deploy is not set up: ENVIRONMENTS_GITHUB_TOKEN is missing',
      );
    }
    const run = await this.store.createRun({ ...command, id: randomUUID() });
    try {
      await this.runner.start(run);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Could not start run ${run.id}: ${message}`);
      await this.store.updateRun(run.id, {
        status: 'failed',
        error: message,
      });
      throw new ServiceUnavailableError(
        `Could not start the workflow. ${message}`,
      );
    }
    return run;
  }

  /** Brings unfinished runs up to date. Called when somebody reads states. */
  async refresh(now = new Date()) {
    if (!this.runner) return;
    for (const run of await this.store.runsToCheck(
      new Date(now.getTime() - CHECK_EVERY),
    )) {
      try {
        const progress = await this.runner.progress(run.id);
        const lost =
          !progress &&
          now.getTime() - new Date(run.createdAt).getTime() > GIVE_UP_AFTER;
        await this.store.updateRun(
          run.id,
          lost
            ? { status: 'failed', error: 'The workflow run was not found' }
            : progress ?? {},
          now,
        );
      } catch (error) {
        // Keep the last known status; the next read tries again
        this.logger.warn(`Could not check run ${run.id}: ${error}`);
        await this.store.updateRun(run.id, {}, now);
      }
    }
  }
}
