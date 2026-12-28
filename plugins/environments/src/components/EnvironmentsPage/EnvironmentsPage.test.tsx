import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fetchApiRef } from '@backstage/frontend-plugin-api';
import { renderInTestApp } from '@backstage/frontend-test-utils';
import { catalogApiRef } from '@backstage/plugin-catalog-react';
import { catalogApiMock } from '@backstage/plugin-catalog-react/testUtils';
import { entityRouteRef } from '@backstage/plugin-catalog-react';
import { EnvironmentsPage } from './EnvironmentsPage';

const resource = (name: string, type: string, parent?: string) => ({
  apiVersion: 'backstage.io/v1alpha1',
  kind: 'Resource',
  metadata: { name },
  spec: { type, owner: 'qa-team', system: 'lab' },
  relations: parent
    ? [{ type: 'dependsOn', targetRef: `resource:default/${parent}` }]
    : [],
});

describe('EnvironmentsPage', () => {
  it('lists environments, ignores other resources and filters', async () => {
    const fetch = jest.fn(async (url: string) =>
      Response.json(
        url.includes('/history')
          ? { items: [] }
          : {
              items: [
                {
                  environment: 'resource:default/vm-qa-02',
                  holder: 'user:default/alice',
                },
              ],
              runs: [],
              deployEnabled: false,
              viewer: { ref: 'user:default/guest', isAdmin: false },
            },
      ),
    );

    renderInTestApp(<EnvironmentsPage />, {
      apis: [
        [fetchApiRef, { fetch: fetch as typeof window.fetch }],
        [
          catalogApiRef,
          catalogApiMock({
            entities: [
              resource('srv-01', 'physical-server'),
              resource('vm-qa-02', 'virtual-machine', 'srv-01'),
              resource('orders-db', 'database'),
            ],
          }),
        ],
      ],
      mountedRoutes: { '/catalog/:namespace/:kind/:name': entityRouteRef },
    });

    expect(
      await screen.findByRole('rowheader', { name: /vm-qa-02/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('alice')).toBeInTheDocument();
    expect(screen.queryByText('orders-db')).not.toBeInTheDocument();

    await userEvent.type(screen.getByRole('searchbox'), 'srv');
    expect(
      screen.queryByRole('rowheader', { name: /vm-qa-02/ }),
    ).not.toBeInTheDocument();
  });
});
