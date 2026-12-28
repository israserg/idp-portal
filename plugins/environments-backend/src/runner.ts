export type RunAction = 'deploy' | 'destroy';
export type RunStatus = 'queued' | 'running' | 'success' | 'failed';

export type RunRequest = {
  id: string;
  environment: string;
  action: RunAction;
};

export type RunProgress = { status: RunStatus; url?: string };

/** Whatever executes a deploy or destroy */
export interface Runner {
  start(request: RunRequest): Promise<void>;
  /** undefined while the run cannot be found yet */
  progress(id: string): Promise<RunProgress | undefined>;
}

export type GitHubRunnerOptions = {
  repository: string;
  workflow: string;
  ref: string;
  token: string;
  fetch?: typeof fetch;
};

/** Starts a workflow_dispatch workflow and reads back the status of its run */
export class GitHubRunner implements Runner {
  constructor(private readonly options: GitHubRunnerOptions) {}

  async start({ id, environment, action }: RunRequest) {
    await this.call('/dispatches', {
      method: 'POST',
      body: JSON.stringify({
        ref: this.options.ref,
        inputs: { environment, action, request_id: id },
      }),
    });
  }

  async progress(id: string): Promise<RunProgress | undefined> {
    const response = await this.call(
      '/runs?event=workflow_dispatch&per_page=50',
    );
    const { workflow_runs: runs } = (await response.json()) as {
      workflow_runs: Array<{
        display_title: string;
        status: string;
        conclusion: string | null;
        html_url: string;
      }>;
    };
    // The workflow puts the request id into its run name
    const run = runs.find(r => r.display_title.includes(`[${id}]`));
    if (!run) return undefined;

    let status: RunStatus = run.status === 'in_progress' ? 'running' : 'queued';
    if (run.status === 'completed') {
      status = run.conclusion === 'success' ? 'success' : 'failed';
    }
    return { status, url: run.html_url };
  }

  private async call(path: string, init?: RequestInit) {
    const { repository, workflow, token } = this.options;
    const request = this.options.fetch ?? fetch;
    const response = await request(
      `https://api.github.com/repos/${repository}/actions/workflows/${workflow}${path}`,
      {
        ...init,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
        },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      throw new Error(
        `GitHub answered ${response.status}: ${
          body.message ?? response.statusText
        }`,
      );
    }
    return response;
  }
}
