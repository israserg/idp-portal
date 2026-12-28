import { Card, CardBody, CardHeader, Text } from '@backstage/ui';
import { buildTree, Environment, TreeNode } from '../../data/model';
import { Badge } from './Badge';

type Props = {
  environments: Environment[];
  selectedId?: string;
  onSelect: (id: string) => void;
};

const Branch = ({
  nodes,
  selectedId,
  onSelect,
}: { nodes: TreeNode[] } & Omit<Props, 'environments'>) => (
  <ul style={{ listStyle: 'none', paddingLeft: 18, margin: 0 }}>
    {nodes.map(({ env, children }) => (
      <li
        key={env.id}
        style={{ borderLeft: '2px solid #8884', paddingLeft: 10 }}
      >
        <button
          type="button"
          onClick={() => onSelect(env.id)}
          aria-pressed={env.id === selectedId}
          style={{
            background: env.id === selectedId ? '#1565c033' : 'none',
            border: 0,
            borderRadius: 4,
            padding: '4px 8px',
            cursor: 'pointer',
            color: 'inherit',
            font: 'inherit',
          }}
        >
          <strong>{env.title}</strong> · <Badge value={env.health} />
        </button>
        {children.length > 0 && (
          <Branch
            nodes={children}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        )}
      </li>
    ))}
  </ul>
);

export const Topology = ({ environments, ...props }: Props) => {
  const sites = [...new Set(environments.map(e => e.site))].sort();
  return (
    <Card>
      <CardHeader>
        <Text variant="title-small">Topology</Text>
      </CardHeader>
      <CardBody>
        {sites.map(site => (
          <section key={site}>
            <Text as="h3" weight="bold">
              {site}
            </Text>
            <Branch
              nodes={buildTree(environments.filter(e => e.site === site))}
              {...props}
            />
          </section>
        ))}
      </CardBody>
    </Card>
  );
};
