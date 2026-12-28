export type Health = 'healthy' | 'degraded' | 'not-deployed' | 'unknown';
export type Usage = 'free' | 'allocated' | 'locked' | 'shared';
export type Action =
  | 'allocate'
  | 'release'
  | 'lock'
  | 'unlock'
  | 'deploy'
  | 'destroy';

export type Run = {
  id: string;
  environment: string;
  action: 'deploy' | 'destroy';
  actor: string;
  status: 'queued' | 'running' | 'success' | 'failed';
  url?: string;
  error?: string;
  createdAt: string;
};

export const isActive = (run?: Run) =>
  run?.status === 'queued' || run?.status === 'running';

/** What the environments backend returns for one environment */
export type EnvironmentState = {
  environment: string;
  holder?: string;
  until?: string;
  note?: string;
  lockedBy?: string;
  lockNote?: string;
};

export type Viewer = { ref: string; isAdmin: boolean };

export type HistoryEntry = {
  action: Action;
  actor: string;
  note?: string;
  at: string;
};

export const userName = (ref?: string) => ref?.split('/').pop();
