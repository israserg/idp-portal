import { EntityRefLink } from '@backstage/plugin-catalog-react';
import { Card, CardBody, CardHeader, Text } from '@backstage/ui';
import { Environment, ENVIRONMENT_TYPES } from '../../data/model';
import { userName, Viewer } from '../../data/types';
import { Actions } from './Actions';
import { Badge } from './Badge';

type Props = { env: Environment; viewer: Viewer; onChange: () => void };

export const Details = ({ env, viewer, onChange }: Props) => {
  const rows = [
    ['Type', ENVIRONMENT_TYPES[env.type]],
    ['Location', env.site],
    ['Owner team', env.team],
    ['Address', env.address],
    ['Platform', env.platform],
    ['Capacity', env.capacity],
    ['Health', <Badge value={env.health} />],
    ['Usage', <Badge value={env.usage} />],
    ['Held by', env.holder],
    ['Until', env.until],
    ['Note', env.note],
    ['Locked by', env.lockedBy],
    ['Lock reason', env.lockNote],
  ] as const;

  return (
    <Card>
      <CardHeader>
        <Text variant="title-small">{env.title}</Text>
        <Text as="p" color="secondary">
          {env.description}
        </Text>
      </CardHeader>
      <CardBody>
        <dl
          style={{
            display: 'grid',
            gridTemplateColumns: 'max-content 1fr',
            gap: '6px 16px',
            margin: 0,
          }}
        >
          {rows
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label} style={{ display: 'contents' }}>
                <dt style={{ opacity: 0.7 }}>{label}</dt>
                <dd style={{ margin: 0 }}>{value}</dd>
              </div>
            ))}
        </dl>
        <Actions
          key={env.id}
          env={env}
          viewer={{ ...viewer, ref: userName(viewer.ref)! }}
          onChange={onChange}
        />
        <p>
          <EntityRefLink entityRef={env.entity}>Open in catalog</EntityRefLink>
        </p>
      </CardBody>
    </Card>
  );
};
