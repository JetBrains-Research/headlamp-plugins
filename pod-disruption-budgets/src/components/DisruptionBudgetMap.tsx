import '@xyflow/react/dist/style.css';
import {
  cardNodeStyle,
  count,
  GraphControlButtons,
  GraphFrame,
  isSelectorEmpty,
  matchesSelector,
  NODE_HEIGHT,
  NodeCard,
  NodeContent,
  selectorLines,
} from '@jetbrains/graph-core';
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { Loader } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { LabelSelector } from '@kinvolk/headlamp-plugin/lib/K8s/cluster';
import Pod from '@kinvolk/headlamp-plugin/lib/K8s/pod';
import type PDB from '@kinvolk/headlamp-plugin/lib/K8s/podDisruptionBudget';
import { Box, Chip, Stack, Typography, useTheme } from '@mui/material';
import {
  Background,
  BackgroundVariant,
  Controls,
  Edge,
  MarkerType,
  Node,
  Position,
  ReactFlow,
  useOptionsStore,
  useReactFlow,
  useViewportStore,
} from '@xyflow/react';
import { useMemo, useState } from 'react';
import { controllerOf, useControllers } from '../controllers';
import {
  buildTree,
  countPods,
  LayoutNode,
  layoutTree,
  PodCounts,
  PodItem,
  TreeItem,
} from '../tree';

const NODE_WIDTH = 280;
const COLUMN_GAP = 90;
const ROW_GAP = 16;
const ROOT_ID = 'budget';
const FIT_VIEW_OPTIONS = {
  padding: '6.5%',
  maxZoom: 1,
} as const;
const NO_PODS: Pod[] = [];

/**
 * The `spec` and `status` fields the graph reads.
 * Headlamp's own PDB type marks some of them wrong.
 */
interface BudgetSpec {
  selector?: LabelSelector | null;
  minAvailable?: number | string;
  maxUnavailable?: number | string;
  unhealthyPodEvictionPolicy?: string;
}

interface BudgetStatus {
  currentHealthy?: number;
  desiredHealthy?: number;
  disruptionsAllowed?: number;
  expectedPods?: number;
  disruptedPods?: { [pod: string]: string };
  conditions?: { type: string; status: string; reason?: string; message?: string }[];
}

const specOf = (budget: PDB) => (budget.jsonData.spec ?? {}) as unknown as BudgetSpec;

interface PodEntry extends PodItem {
  content: NodeContent;
  overlapping: boolean;
}

/**
 * Same rule as the disruption controller: a pod is healthy when its `Ready` condition is `true`.
 */
function isReady(pod: Pod): boolean {
  return (
    pod.status?.conditions?.some(
      condition => condition.type === 'Ready' && condition.status === 'True'
    ) ?? false
  );
}

function finishedPhase(pod: Pod): PodItem['finished'] {
  switch (pod.status?.phase) {
    case 'Succeeded':
      return 'succeeded';
    case 'Failed':
      return 'failed';
    default:
      return undefined;
  }
}

function podEntry(pod: Pod, status: BudgetStatus, others: PDB[]): PodEntry {
  const healthy = isReady(pod);
  const finished = finishedPhase(pod);
  const phase = pod.status?.phase ?? 'unknown phase';
  const problems: string[] = [];
  let footer: string | undefined;
  if (pod.metadata.deletionTimestamp) {
    footer = 'terminating';
  } else if (finished === 'succeeded') {
    footer = 'completed, so the budget ignores it';
  } else if (finished === 'failed') {
    footer = 'finished, so the budget ignores it';
    const reason = (pod.status as { reason?: string } | undefined)?.reason;
    problems.push(reason ? `failed (${reason})` : 'failed');
  } else if (status.disruptedPods?.[pod.getName()]) {
    footer = 'eviction in progress';
  } else if (healthy) {
    footer = 'healthy';
  } else {
    problems.push(`not ready (${phase})`);
  }
  // Evicting a finished pod skips every budget, so overlapping ones don't matter.
  const overlapping = others.length > 0 && !finished;
  if (overlapping) {
    problems.push(
      `also selected by ${others.map(other => other.getName()).join(', ')}, so evicting it fails`
    );
  }
  return {
    uid: pod.metadata.uid,
    name: pod.getName(),
    controller: controllerOf(pod.jsonData),
    healthy,
    troubled: problems.length > 0,
    finished,
    overlapping,
    content: {
      caption: 'Pod',
      title: pod.getName(),
      link: {
        kubeObject: pod,
      },
      footer,
      problems,
      succeeded: finished === 'succeeded',
    },
  };
}

/** Controller footer. Budgets ignore completed and failed pods, so "of N pods" skips them. */
function podSummary({ active, healthy, succeeded, failed }: PodCounts): string {
  const finished = [
    succeeded > 0 && `${succeeded} completed`,
    failed > 0 && `${failed} failed`,
  ].filter((part): part is string => !!part);
  if (!active && finished.length) {
    return `no active pods, ${finished.join(', ')}`;
  }
  return [`${healthy} of ${count(active, 'pod')} healthy`, ...finished].join(', ');
}

function budgetContent(
  budget: PDB,
  spec: BudgetSpec,
  podCount: number | null,
  problems: string[]
): NodeContent {
  const lines = [
    spec.minAvailable !== undefined && `minAvailable: ${spec.minAvailable}`,
    spec.maxUnavailable !== undefined && `maxUnavailable: ${spec.maxUnavailable}`,
    spec.unhealthyPodEvictionPolicy &&
      `unhealthyPodEvictionPolicy: ${spec.unhealthyPodEvictionPolicy}`,
  ].filter((line): line is string => !!line);
  let subtitle: string | undefined;
  if (!spec.selector) {
    subtitle = 'no selector, so no pods';
  } else if (isSelectorEmpty(spec.selector)) {
    subtitle = 'selects every pod in the namespace';
  }
  return {
    caption: 'PodDisruptionBudget',
    title: budget.getName(),
    subtitle,
    lines,
    selectors: subtitle
      ? []
      : [
          {
            caption: 'pods matching',
            items: selectorLines(spec.selector),
          },
        ],
    footer: podCount === null ? undefined : `selects ${count(podCount, 'pod')}`,
    problems,
  };
}

function statusChips(
  status: BudgetStatus | undefined,
  expectedPods: number | undefined,
  workloads: number,
  overlapping: number
) {
  const chips = [];
  if (status?.disruptionsAllowed === undefined) {
    chips.push(
      <Chip key="status" size="small" variant="outlined" label="Status not reported yet" />
    );
  } else if (status.disruptionsAllowed > 0) {
    chips.push(
      <Chip
        key="status"
        size="small"
        variant="outlined"
        color="success"
        label={`${count(status.disruptionsAllowed, 'disruption')} allowed`}
      />
    );
  } else {
    chips.push(
      <Chip
        key="status"
        size="small"
        variant="outlined"
        color="warning"
        label="No disruptions allowed: evictions are refused"
      />
    );
  }
  if (expectedPods !== undefined) {
    chips.push(
      <Chip
        key="healthy"
        size="small"
        variant="outlined"
        label={`${status?.currentHealthy ?? 0} of ${count(expectedPods, 'pod')} healthy, ${
          status?.desiredHealthy ?? 0
        } required`}
      />
    );
  }
  if (workloads > 1) {
    chips.push(
      <Chip
        key="workloads"
        size="small"
        variant="outlined"
        color="warning"
        label={`Selects pods of ${workloads} workloads`}
      />
    );
  }
  if (overlapping > 0) {
    chips.push(
      <Chip
        key="overlap"
        size="small"
        variant="outlined"
        color="error"
        label={`${count(overlapping, 'pod')} also selected by another budget: evicting ${
          overlapping === 1 ? 'it' : 'them'
        } fails`}
      />
    );
  }
  return chips;
}

function makeNode(id: string, position: { x: number; y: number }, content: NodeContent): Node {
  return {
    id,
    position,
    data: {
      label: <NodeCard content={content} />,
    },
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    connectable: false,
    style: cardNodeStyle(NODE_WIDTH),
  };
}

function FlowControls() {
  const zoom = useViewportStore(store => store.transform[2]);
  const minZoomReached = useOptionsStore(store => zoom <= store.minZoom);
  const maxZoomReached = useOptionsStore(store => zoom >= store.maxZoom);
  const { zoomIn, zoomOut, fitView, zoomTo } = useReactFlow();
  return (
    <GraphControlButtons
      onZoomIn={() => zoomIn()}
      onZoomOut={() => zoomOut()}
      onFitView={() => fitView(FIT_VIEW_OPTIONS)}
      onZoomReset={() => zoomTo(1)}
      zoomInDisabled={maxZoomReached}
      zoomOutDisabled={minZoomReached}
    />
  );
}

export interface DisruptionBudgetMapProps {
  budget: PDB;
}

/** Graph of the budget, the workloads whose pods it selects, and those pods. */
export default function DisruptionBudgetMap({ budget }: DisruptionBudgetMapProps) {
  const theme = useTheme();
  const namespace = budget.getNamespace() ?? 'default';
  const cluster = budget.cluster;
  const spec = specOf(budget);
  const status: BudgetStatus | undefined = budget.jsonData.status;

  // A missing selector selects no pods, an empty one selects all of them (policy/v1).
  const [listedPods, podsError] = Pod.useList({
    namespace,
    cluster,
    labelSelector: spec.selector ? K8s.labelSelectorToQuery(spec.selector) : undefined,
  });
  const pods = spec.selector ? listedPods : NO_PODS;
  const [budgets] = K8s.ResourceClasses.PodDisruptionBudget.useList({ namespace, cluster });
  const podObjects = useMemo(() => (pods ?? []).map(pod => pod.jsonData), [pods]);
  const { controllers, loading } = useControllers(podObjects, namespace, cluster);

  // Render the graph once the first controller chains are read, so the initial fit covers them.
  const [ready, setReady] = useState(false);
  if (!ready && pods && !loading) {
    setReady(true);
  }

  const syncFailure = status?.conditions?.find(
    condition =>
      condition.type === 'DisruptionAllowed' &&
      condition.status === 'False' &&
      condition.reason === 'SyncFailed'
  );

  const graph = useMemo(() => {
    const entries = (pods ?? []).map(pod => {
      const others = (budgets ?? []).filter(other => {
        const selector = specOf(other).selector;
        return (
          other.metadata.uid !== budget.metadata.uid &&
          !!selector &&
          matchesSelector(pod.metadata.labels, selector)
        );
      });
      return podEntry(pod, status ?? {}, others);
    });
    const roots = buildTree(entries, controllers);
    const counts = countPods(entries);
    const overlapping = entries.filter(entry => entry.overlapping).length;

    const budgetProblems = [
      syncFailure && `the disruption controller could not sync it: ${syncFailure.message}`,
      status?.disruptionsAllowed === 0 && 'no disruptions allowed, so evictions are refused',
      roots.length > 1 && `selects pods of ${roots.length} workloads`,
      overlapping > 0 && `${count(overlapping, 'pod')} also selected by another budget`,
    ].filter((problem): problem is string => !!problem);
    const contents = new Map<string, NodeContent>([
      [
        ROOT_ID,
        {
          ...budgetContent(budget, spec, pods ? pods.length : null, budgetProblems),
          accent: theme.palette.primary.main,
        },
      ],
    ]);
    const toLayout = (item: TreeItem<PodEntry>): LayoutNode => {
      let content: NodeContent;
      if (item.type === 'pod') {
        content = item.pod.content;
      } else {
        const { controller } = item;
        content = {
          caption: controller.kind,
          title: controller.name,
          link: controller.link,
          footer: podSummary(item.counts),
          problems: [
            controller.error,
            item.counts.troubled > 0 && `${count(item.counts.troubled, 'pod')} with problems`,
          ].filter((problem): problem is string => !!problem),
          succeeded: item.counts.active === 0 && item.counts.succeeded > 0,
        };
      }
      contents.set(item.id, content);
      return {
        id: item.id,
        height: NODE_HEIGHT,
        children: item.type === 'controller' ? item.children.map(toLayout) : [],
      };
    };
    const root: LayoutNode = {
      id: ROOT_ID,
      height: NODE_HEIGHT,
      children: roots.map(toLayout),
    };
    const { placements, height } = layoutTree(root, {
      columnWidth: NODE_WIDTH + COLUMN_GAP,
      rowGap: ROW_GAP,
    });

    const nodes = placements.map(placement =>
      makeNode(placement.id, placement, contents.get(placement.id)!)
    );
    const edgeColor = theme.palette.text.secondary;
    const edges: Edge[] = [];
    const addEdges = (parent: LayoutNode) => {
      for (const child of parent.children) {
        edges.push({
          id: `${parent.id}-${child.id}`,
          source: parent.id,
          target: child.id,
          type: 'smoothstep',
          style: {
            stroke: edgeColor,
            strokeWidth: 1.5,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: edgeColor,
          },
        });
        addEdges(child);
      }
    };
    addEdges(root);

    return {
      nodes,
      edges,
      height,
      counts,
      workloads: roots.length,
      overlapping,
    };
  }, [budget, pods, budgets, controllers, theme]);

  // With an integer minAvailable, the disruption controller expects every selected pod
  // (including finished). Evictions skip budgets for those, so the total leaves them out.
  const expectedPods =
    typeof spec.minAvailable === 'number' && pods ? graph.counts.active : status?.expectedPods;

  let body;
  if (podsError) {
    body = <Typography color="error">Could not list pods: {podsError.message}</Typography>;
  } else if (!ready) {
    body = <Loader title="Loading pods and their workloads" />;
  } else if (!pods?.length) {
    body = (
      <Typography color="text.secondary">
        {spec.selector
          ? 'No pods match the selector.'
          : 'Without a selector, the budget covers no pods.'}
      </Typography>
    );
  } else {
    body = (
      <GraphFrame contentHeight={graph.height}>
        <ReactFlow
          nodes={graph.nodes}
          edges={graph.edges}
          forceColorMode={theme.palette.mode}
          fitView
          fitViewOptions={FIT_VIEW_OPTIONS}
          minZoom={0.1}
          maxZoom={1.5}
          nodesConnectable={false}
          nodesDraggable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          onlyRenderVisibleElements
          zoomOnScroll={false}
          preventScrolling={false}
        >
          <Background variant={BackgroundVariant.Dots} color={theme.palette.divider} size={2} />
          <Controls showInteractive={false} showFitView={false} showZoom={false}>
            <FlowControls />
          </Controls>
        </ReactFlow>
      </GraphFrame>
    );
  }

  return (
    <Box>
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 1 }}>
        {statusChips(status, expectedPods, ready ? graph.workloads : 0, graph.overlapping)}
      </Stack>
      {syncFailure && (
        <Typography color="error" variant="body2" sx={{ mb: 1 }}>
          The disruption controller could not sync this budget: {syncFailure.message}
        </Typography>
      )}
      {body}
    </Box>
  );
}
