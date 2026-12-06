import type { NodeLink } from '@jetbrains/graph-core';

/** The parts of an owner reference the graph needs. */
export interface OwnerRef {
  apiVersion: string;
  kind: string;
  name: string;
  uid: string;
}

/** A pod's or controller's managing controller, once read from the API. */
export interface Controller extends OwnerRef {
  /** Details view, when Headlamp has one for the kind. */
  link?: NodeLink;
  /** This controller's own controller. */
  owner?: OwnerRef;
  /** Why the controller couldn't be read. Its own controller is then unknown. */
  error?: string;
}

export interface PodItem {
  uid: string;
  name: string;
  controller?: OwnerRef;
  healthy: boolean;
  /** The pod has problems worth a badge, such as failing or matching another budget. */
  troubled: boolean;
  /** The pod's phase when it's terminal. Evictions skip budgets for such pods. */
  finished?: 'succeeded' | 'failed';
}

/** Pods under a controller. Finished pods aren't active, like in a ReplicaSet's own count. */
export interface PodCounts {
  active: number;
  healthy: number;
  troubled: number;
  succeeded: number;
  failed: number;
}

const NO_COUNTS: PodCounts = {
  active: 0,
  healthy: 0,
  troubled: 0,
  succeeded: 0,
  failed: 0,
};

function addCounts(into: PodCounts, counts: PodCounts) {
  for (const key of Object.keys(counts) as (keyof PodCounts)[]) {
    into[key] += counts[key];
  }
}

const countPod = (pod: PodItem): PodCounts => ({
  active: pod.finished ? 0 : 1,
  healthy: pod.healthy ? 1 : 0,
  troubled: pod.troubled ? 1 : 0,
  succeeded: pod.finished === 'succeeded' ? 1 : 0,
  failed: pod.finished === 'failed' ? 1 : 0,
});

export function countPods(pods: PodItem[]): PodCounts {
  const counts = { ...NO_COUNTS };
  pods.forEach(pod => addCounts(counts, countPod(pod)));
  return counts;
}

export type TreeItem<P extends PodItem> =
  | { type: 'pod'; id: string; pod: P }
  | {
      type: 'controller';
      id: string;
      /** A bare reference while the controller is still loading. */
      controller: Controller;
      children: TreeItem<P>[];
      counts: PodCounts;
    };

function sortKey(item: TreeItem<PodItem>): string {
  return item.type === 'pod'
    ? `1/${item.pod.name}`
    : `0/${item.controller.kind}/${item.controller.name}`;
}

/**
 * Groups pods under their controller chains.
 * Returns the top-level items: controllers without a controller of their own,
 * and pods without a controller.
 */
export function buildTree<P extends PodItem>(
  pods: P[],
  controllers: Map<string, Controller>
): TreeItem<P>[] {
  const items = new Map<string, TreeItem<P>>();
  const parentOf = new Map<string, string>();

  const isAncestor = (candidate: string, of: string) => {
    for (let id: string | undefined = of; id !== undefined; id = parentOf.get(id)) {
      if (id === candidate) return true;
    }
    return false;
  };

  for (const pod of pods) {
    items.set(pod.uid, {
      type: 'pod',
      id: pod.uid,
      pod,
    });
    let child = pod.uid;
    let ref = pod.controller;
    // Stop at a chain that an earlier pod already linked, and at ownership cycles.
    while (ref && !parentOf.has(child) && !isAncestor(child, ref.uid)) {
      if (!items.has(ref.uid)) {
        items.set(ref.uid, {
          type: 'controller',
          id: ref.uid,
          controller: controllers.get(ref.uid) ?? ref,
          children: [],
          counts: { ...NO_COUNTS },
        });
      }
      parentOf.set(child, ref.uid);
      child = ref.uid;
      ref = controllers.get(ref.uid)?.owner;
    }
  }

  const roots: TreeItem<P>[] = [];
  for (const item of items.values()) {
    const parent = items.get(parentOf.get(item.id) ?? '');
    if (parent?.type === 'controller') {
      parent.children.push(item);
    } else {
      roots.push(item);
    }
  }

  const finish = (item: TreeItem<P>): PodCounts => {
    if (item.type === 'pod') {
      return countPod(item.pod);
    }
    item.children.sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    for (const child of item.children) {
      addCounts(item.counts, finish(child));
    }
    return item.counts;
  };
  roots.forEach(finish);
  return roots.sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
}

export interface LayoutNode {
  id: string;
  height: number;
  children: LayoutNode[];
}

export interface Placement {
  id: string;
  x: number;
  y: number;
  depth: number;
}

/**
 * Left-to-right tree layout with one column per depth.
 * Every node in a column gets a slot as tall as the column's tallest node,
 * so siblings sit at even intervals.
 *
 * Each subtree gets its own vertical band, so nodes never overlap,
 * and a parent lines up with its middle child (or between the 2 middle ones),
 * so that edge is straight.
 */
export function layoutTree(
  root: LayoutNode,
  { columnWidth, rowGap }: { columnWidth: number; rowGap: number }
): { placements: Placement[]; height: number } {
  const slots: number[] = [];
  const collect = (node: LayoutNode, depth: number) => {
    slots[depth] = Math.max(slots[depth] ?? 0, node.height);
    node.children.forEach(child => collect(child, depth + 1));
  };
  collect(root, 0);

  const bands = new Map<LayoutNode, { band: number; span: number }>();
  const measure = (node: LayoutNode, depth: number): number => {
    const span = node.children.reduce(
      (sum, child, index) => sum + measure(child, depth + 1) + (index > 0 ? rowGap : 0),
      0
    );
    const band = Math.max(slots[depth], span);
    bands.set(node, { band, span });
    return band;
  };

  const placements: Placement[] = [];
  // Returns the node's vertical center.
  const place = (node: LayoutNode, depth: number, top: number): number => {
    const { band, span } = bands.get(node)!;
    let y = top + (band - span) / 2;
    const centers: number[] = [];
    for (const child of node.children) {
      centers.push(place(child, depth + 1, y));
      y += bands.get(child)!.band + rowGap;
    }
    const middle = (centers.length - 1) / 2;
    const center = centers.length
      ? (centers[Math.floor(middle)] + centers[Math.ceil(middle)]) / 2
      : top + band / 2;
    const half = node.height / 2;
    const clamped = Math.min(Math.max(center, top + half), top + band - half);
    placements.push({
      id: node.id,
      x: depth * columnWidth,
      y: clamped - half,
      depth,
    });
    return clamped;
  };

  const height = measure(root, 0);
  place(root, 0, 0);
  return { placements, height };
}
