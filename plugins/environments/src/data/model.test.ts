import { buildTree, Environment } from './model';

const env = (id: string, parentId?: string) =>
  ({ id, parentId } as Environment);

describe('buildTree', () => {
  it('nests children and keeps orphans as roots', () => {
    const tree = buildTree([env('vm', 'host'), env('host'), env('ns', 'gone')]);
    expect(tree.map(n => n.env.id)).toEqual(['host', 'ns']);
    expect(tree[0].children.map(n => n.env.id)).toEqual(['vm']);
  });
});
