import { useState } from 'react';
import { Progress, ResponseErrorPanel } from '@backstage/core-components';
import {
  CellText,
  Cell,
  ColumnConfig,
  Container,
  Flex,
  Header,
  ButtonLink,
  SearchField,
  Select,
  Table,
  Text,
  useTable,
} from '@backstage/ui';
import { Environment, ENVIRONMENT_TYPES } from '../../data/model';
import { useEnvironments } from '../../data/useEnvironments';
import { Badge } from './Badge';
import { Details } from './Details';
import { Topology } from './Topology';

const columns: ColumnConfig<Environment>[] = [
  {
    id: 'title',
    label: 'Environment',
    isRowHeader: true,
    cell: e => <CellText title={e.title} description={e.address} />,
  },
  {
    id: 'type',
    label: 'Type',
    cell: e => <CellText title={ENVIRONMENT_TYPES[e.type]} />,
  },
  { id: 'site', label: 'Location', cell: e => <CellText title={e.site} /> },
  {
    id: 'health',
    label: 'Health',
    cell: e => (
      <Cell>
        <Badge value={e.health} />
      </Cell>
    ),
  },
  {
    id: 'usage',
    label: 'Usage',
    cell: e => (
      <Cell>
        <Badge value={e.usage} />
      </Cell>
    ),
  },
  {
    id: 'holder',
    label: 'Held by',
    cell: e => (
      <CellText
        title={e.holder ?? '-'}
        description={e.until ? `until ${e.until}` : undefined}
      />
    ),
  },
];

const EnvironmentTable = ({
  data,
  onSelect,
}: {
  data: Environment[];
  onSelect: (id: string) => void;
}) => {
  const { tableProps } = useTable({
    mode: 'complete',
    data,
    paginationOptions: { pageSize: 100 },
  });
  return (
    <Table
      columnConfig={columns}
      {...tableProps}
      pagination={{ type: 'none' }}
      rowConfig={{ onClick: e => onSelect(e.id) }}
      emptyState="No environments match"
    />
  );
};

const summary = [
  ['Total', () => true],
  ['Free', (e: Environment) => e.usage === 'free'],
  ['Allocated', (e: Environment) => e.usage === 'allocated'],
  ['Locked', (e: Environment) => e.usage === 'locked'],
  [
    'Need attention',
    (e: Environment) => e.health === 'degraded' || e.health === 'unknown',
  ],
] as const;

export const EnvironmentsPage = () => {
  const { value: data, loading, error, retry } = useEnvironments();
  const all = data?.environments ?? [];
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [selectedId, setSelectedId] = useState<string>();

  // Keep the page on screen while it reloads after an action
  if (loading && !data) return <Progress />;
  if (error) return <ResponseErrorPanel error={error} />;

  const text = search.trim().toLocaleLowerCase('en-US');
  const visible = all.filter(
    e =>
      (type === 'all' || e.type === type) &&
      [e.title, e.address, e.site, e.holder ?? '']
        .join(' ')
        .toLocaleLowerCase('en-US')
        .includes(text),
  );
  const selected = all.find(e => e.id === selectedId) ?? visible[0];

  return (
    <>
      <Header
        title="Environments"
        customActions={
          <ButtonLink href="/create/templates/default/add-environment">
            Add environment
          </ButtonLink>
        }
      />
      <Container>
        <Flex direction="column" gap="4">
          <Text color="secondary">
            Health is sample data: nothing monitors the environments yet.
          </Text>
          <Flex gap="6" style={{ flexWrap: 'wrap' }}>
            {summary.map(([label, match]) => (
              <div key={label}>
                <Text as="p" variant="title-medium">
                  {all.filter(match).length}
                </Text>
                <Text color="secondary">{label}</Text>
              </div>
            ))}
          </Flex>
          <Flex gap="3" align="end">
            <SearchField
              aria-label="Search environments"
              placeholder="Search name, address, location, holder"
              value={search}
              onChange={setSearch}
            />
            <Select
              aria-label="Type"
              value={type}
              onChange={key => setType(String(key))}
              options={[
                { value: 'all', label: 'All types' },
                ...Object.entries(ENVIRONMENT_TYPES).map(([value, label]) => ({
                  value,
                  label,
                })),
              ]}
            />
          </Flex>
          <EnvironmentTable data={visible} onSelect={setSelectedId} />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: 16,
              alignItems: 'start',
            }}
          >
            {selected && data && (
              <Details
                env={selected}
                viewer={data.viewer}
                deployEnabled={data.deployEnabled}
                onChange={retry}
              />
            )}
            <Topology
              environments={all}
              selectedId={selected?.id}
              onSelect={setSelectedId}
            />
          </div>
        </Flex>
      </Container>
    </>
  );
};
