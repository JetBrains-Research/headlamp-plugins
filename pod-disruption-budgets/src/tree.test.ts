import { buildTree, Controller, LayoutNode, layoutTree, OwnerRef, PodItem, TreeItem } from './tree';

const ref = (kind: string, name: string, apiVersion = 'apps/v1'): OwnerRef => ({
  apiVersion,
  kind,
  name,
  uid: `${kind}/${name}`,
});

const pod = (
  name: string,
  controller?: OwnerRef,
  healthy = true,
  finished?: PodItem['finished']
): PodItem => ({
  uid: `Pod/${name}`,
  name,
  controller,
  healthy,
  troubled: !healthy && finished !== 'succeeded',
  finished,
});

/** Compact `Kind/name(children)` rendering of a tree, for readable assertions. */
function shape(items: TreeItem<PodItem>[]): string[] {
  return items.map(item =>
    item.type === 'pod'
      ? `Pod/${item.pod.name}`
      : `${item.controller.kind}/${item.controller.name}(${shape(item.children).join(' ')})`
  );
}

describe('buildTree', () => {
  const deployment = ref('Deployment', 'web');
  const replicaSet = ref('ReplicaSet', 'web-7d9f');
  const statefulSet = ref('StatefulSet', 'db');
  const controllers = new Map<string, Controller>([
    [replicaSet.uid, { ...replicaSet, owner: deployment }],
    [deployment.uid, deployment],
    [statefulSet.uid, statefulSet],
  ]);

  it('groups pods under their controller chains', () => {
    const roots = buildTree(
      [
        pod('web-7d9f-b', replicaSet),
        pod('standalone'),
        pod('db-0', statefulSet),
        pod('web-7d9f-a', replicaSet, false),
      ],
      controllers
    );
    expect(shape(roots)).toEqual([
      'Deployment/web(ReplicaSet/web-7d9f(Pod/web-7d9f-a Pod/web-7d9f-b))',
      'StatefulSet/db(Pod/db-0)',
      'Pod/standalone',
    ]);
    const web = roots[0];
    expect(web.type === 'controller' && web.counts).toEqual({
      active: 2,
      healthy: 1,
      troubled: 1,
      succeeded: 0,
      failed: 0,
    });
  });

  it('counts finished pods apart from active ones', () => {
    const roots = buildTree(
      [
        pod('web-7d9f-a', replicaSet),
        pod('web-7d9f-b', replicaSet, false, 'succeeded'),
        pod('web-7d9f-c', replicaSet, false, 'failed'),
      ],
      controllers
    );
    const web = roots[0];
    expect(web.type === 'controller' && web.counts).toEqual({
      active: 1,
      healthy: 1,
      troubled: 1,
      succeeded: 1,
      failed: 1,
    });
  });

  it('shows an unread controller as the top of its chain', () => {
    const job = ref('Job', 'train', 'batch/v1');
    expect(shape(buildTree([pod('train-x', job)], new Map()))).toEqual(['Job/train(Pod/train-x)']);
  });

  it('follows custom controllers like any other kind', () => {
    const rayJob = ref('RayJob', 'sweep', 'ray.io/v1');
    const rayCluster = ref('RayCluster', 'sweep-raycluster', 'ray.io/v1');
    const submitter = ref('Job', 'sweep', 'batch/v1');
    const roots = buildTree(
      [pod('head', rayCluster), pod('submitter', submitter)],
      new Map<string, Controller>([
        [rayCluster.uid, { ...rayCluster, owner: rayJob }],
        [submitter.uid, { ...submitter, owner: rayJob }],
        [rayJob.uid, rayJob],
      ])
    );
    expect(shape(roots)).toEqual([
      'RayJob/sweep(Job/sweep(Pod/submitter) RayCluster/sweep-raycluster(Pod/head))',
    ]);
  });

  it('stops at ownership cycles', () => {
    const a = ref('Thing', 'a');
    const b = ref('Thing', 'b');
    const roots = buildTree(
      [pod('under-a', a), pod('under-b', b)],
      new Map<string, Controller>([
        [a.uid, { ...a, owner: b }],
        [b.uid, { ...b, owner: a }],
      ])
    );
    expect(shape(roots)).toEqual(['Thing/b(Thing/a(Pod/under-a) Pod/under-b)']);
  });
});

describe('layoutTree', () => {
  const node = (id: string, height: number, children: LayoutNode[] = []): LayoutNode => ({
    id,
    height,
    children,
  });

  const root = node('root', 200, [
    node('a', 60, [node('a1', 60), node('a2', 90), node('a3', 60)]),
    node('b', 90, [node('b1', 40)]),
    node('c', 60, [node('c1', 60), node('c2', 60)]),
  ]);
  const heights = new Map<string, number>();
  const collect = (n: LayoutNode) => {
    heights.set(n.id, n.height);
    n.children.forEach(collect);
  };
  collect(root);

  const { placements, height } = layoutTree(root, { columnWidth: 300, rowGap: 10 });
  const at = new Map(placements.map(p => [p.id, p]));
  const center = (id: string) => at.get(id)!.y + heights.get(id)! / 2;

  it("gives every node in a column a slot as tall as the column's tallest node", () => {
    expect(at.get('a1')!.x).toBe(600);
    // Column 2 slots are 90 high: a1 (60) sits centered in its slot.
    expect(at.get('a1')!.y).toBe(15);
    expect(height).toBe(3 * 90 + 2 * 10 + 10 + 90 + 10 + 2 * 90 + 10);
  });

  it('lines parents up with their middle child', () => {
    expect(center('a')).toBe(center('a2'));
    expect(center('b')).toBe(center('b1'));
    expect(center('root')).toBe(center('b'));
    expect(center('c')).toBe((center('c1') + center('c2')) / 2);
  });

  it('never overlaps nodes in a column', () => {
    for (const column of [1, 2]) {
      const stacked = placements.filter(p => p.depth === column).sort((p, q) => p.y - q.y);
      for (let i = 1; i < stacked.length; i++) {
        expect(stacked[i].y).toBeGreaterThanOrEqual(
          stacked[i - 1].y + heights.get(stacked[i - 1].id)!
        );
      }
    }
  });
});
