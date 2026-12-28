/** MOCK DATA: nothing monitors the environments yet. */
import { Health } from './types';

const health: Record<string, Health> = {
  'srv-01': 'healthy',
  'vm-qa-01': 'healthy',
  'vm-qa-02': 'healthy',
  'k3s-mini': 'degraded',
  'eks-shared': 'healthy',
  'ns-dev-alpha': 'healthy',
  'ns-dev-beta': 'not-deployed',
};

export const getMockHealth = (name: string): Health =>
  health[name] ?? 'unknown';
