import { Health, Usage } from '../../data/types';

const colors: Record<Health | Usage, string> = {
  healthy: '#2e7d32',
  degraded: '#ed6c02',
  'not-deployed': '#757575',
  unknown: '#757575',
  free: '#2e7d32',
  allocated: '#1565c0',
  locked: '#c62828',
  shared: '#6a1b9a',
};

/** A coloured dot with a label, so meaning never depends on colour alone. */
export const Badge = ({ value }: { value: Health | Usage }) => (
  <span style={{ whiteSpace: 'nowrap' }}>
    <span
      aria-hidden
      style={{
        display: 'inline-block',
        width: 8,
        height: 8,
        borderRadius: '50%',
        marginRight: 6,
        background: colors[value],
      }}
    />
    {value.replace('-', ' ')}
  </span>
);
