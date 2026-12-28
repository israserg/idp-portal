export type Health = 'healthy' | 'degraded' | 'not-deployed' | 'unknown';
export type Usage = 'free' | 'allocated' | 'locked' | 'shared';
export type Action = 'allocate' | 'release' | 'lock' | 'unlock';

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
