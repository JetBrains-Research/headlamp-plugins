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
  SelectorGroup,
  selectorLines,
} from '@jetbrains/graph-core';
import { LabelSelector } from '@kinvolk/headlamp-plugin/lib/K8s/cluster';
import Namespace from '@kinvolk/headlamp-plugin/lib/K8s/namespace';
import {
  KubeNetworkPolicy,
  NetworkPolicyPeer,
} from '@kinvolk/headlamp-plugin/lib/K8s/networkpolicy';
import Pod from '@kinvolk/headlamp-plugin/lib/K8s/pod';
import { Box, Chip, Stack, useTheme } from '@mui/material';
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
import { useMemo } from 'react';
import { Direction, effectivePolicyTypes, formatPorts, NetworkPolicySpec } from '../policy';

const NODE_WIDTH = 300;
const NODE_GAP = 30;
const COLUMN_GAP = 210;
const FIT_VIEW_OPTIONS = {
  padding: '6.5%',
  maxZoom: 1,
} as const;

/** A node in one of the side columns, plus the edge connecting it to the target. */
interface ColumnEntry {
  id: string;
  content: NodeContent;
  edgeLabel: string;
  blocked?: boolean;
}

interface PeerContext {
  policyNamespace: string;
  pods: Pod[] | null;
  namespaces: Namespace[] | null;
}

/**
 * The name of the single namespace a selector matches when it only uses the
 * well-known `kubernetes.io/metadata.name` label, or null otherwise.
 */
function namespaceName(selector?: LabelSelector): string | null {
  if (selector?.matchExpressions?.length) return null;
  const labels = Object.entries(selector?.matchLabels ?? {});
  if (labels.length === 1 && labels[0][0] === 'kubernetes.io/metadata.name') {
    return labels[0][1];
  }
  return null;
}

/**
 * One-line summary of a selector for the collapsed card:
 * its first requirement and how many more.
 */
function selectorSummary(lines: string[], fallback: string): string {
  if (!lines.length) return fallback;
  return lines.length > 1 ? `${lines[0]} +${lines.length - 1}` : lines[0];
}

/**
 * Describes a single `from`/`to` peer.
 * A `null` peer stands for a rule with no peers listed,
 * which per the Kubernetes spec allows all sources/destinations.
 */
function peerContent(
  peer: NetworkPolicyPeer | null,
  direction: Direction,
  ctx: PeerContext
): NodeContent {
  if (!peer) {
    return {
      icon: 'mdi:earth',
      caption: 'Any peer',
      title: direction === 'Ingress' ? 'All sources' : 'All destinations',
      subtitle: 'any pod or IP address',
    };
  }

  if (peer.ipBlock) {
    const except = peer.ipBlock.except ?? [];
    return {
      icon: 'mdi:ip-network-outline',
      caption: except.length ? `IP block with ${count(except.length, 'exception')}` : 'IP block',
      title: peer.ipBlock.cidr,
      lines: except.map(cidr => `except ${cidr}`),
    };
  }

  const podLines = selectorLines(peer.podSelector);
  // The title shows a single requirement in full, so only longer selectors are listed.
  const podSelectors: SelectorGroup[] =
    podLines.length > 1
      ? [
          {
            caption: 'pods matching',
            items: podLines,
          },
        ]
      : [];

  if (peer.namespaceSelector) {
    const singleNamespace = namespaceName(peer.namespaceSelector);
    const namespaceLines = selectorLines(peer.namespaceSelector);
    const matchedNamespaces = singleNamespace
      ? null
      : ctx.namespaces?.filter(namespace =>
          matchesSelector(namespace.metadata.labels, peer.namespaceSelector)
        );
    const namespaceInTitle = !peer.podSelector && namespaceLines.length <= 1;
    const namespaceSelectors: SelectorGroup[] =
      singleNamespace || namespaceInTitle
        ? []
        : [
            {
              caption: 'namespaces matching',
              items: namespaceLines.length ? namespaceLines : ['all namespaces'],
            },
          ];

    let footer: string | undefined;
    if (peer.podSelector && ctx.pods) {
      const namespaceNames = singleNamespace
        ? new Set([singleNamespace])
        : new Set((matchedNamespaces ?? []).map(namespace => namespace.getName()));
      const matchedPods = ctx.pods.filter(
        pod =>
          namespaceNames.has(pod.metadata.namespace ?? '') &&
          matchesSelector(pod.metadata.labels, peer.podSelector)
      );
      footer = singleNamespace
        ? `matches ${count(matchedPods.length, 'pod')}`
        : `matches ${count(matchedPods.length, 'pod')} in ${count(
            namespaceNames.size,
            'namespace'
          )}`;
    } else if (!peer.podSelector && matchedNamespaces) {
      footer = `matches ${count(matchedNamespaces.length, 'namespace')}`;
    }

    const where = singleNamespace ? `in namespace ${singleNamespace}` : 'in matching namespaces';
    return {
      icon: peer.podSelector ? 'mdi:cube-outline' : 'mdi:folder-network-outline',
      caption: peer.podSelector ? `Pods ${where}` : `All pods ${where}`,
      title: peer.podSelector
        ? selectorSummary(podLines, 'all pods')
        : singleNamespace ?? selectorSummary(namespaceLines, 'all namespaces'),
      selectors: [...podSelectors, ...namespaceSelectors],
      footer,
    };
  }

  const matchedPods = ctx.pods?.filter(
    pod =>
      pod.metadata.namespace === ctx.policyNamespace &&
      matchesSelector(pod.metadata.labels, peer.podSelector)
  );
  return {
    icon: 'mdi:cube-outline',
    caption: `Pods in namespace ${ctx.policyNamespace}`,
    title: selectorSummary(podLines, 'all pods'),
    selectors: podSelectors,
    footer: matchedPods ? `matches ${count(matchedPods.length, 'pod')}` : undefined,
  };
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

function directionChip(direction: Direction, applies: boolean, ruleCount: number) {
  if (!applies) {
    return (
      <Chip size="small" variant="outlined" label={`${direction}: not restricted by this policy`} />
    );
  }
  if (ruleCount === 0) {
    return (
      <Chip
        size="small"
        variant="outlined"
        color="error"
        label={`${direction}: all traffic blocked`}
      />
    );
  }
  return (
    <Chip
      size="small"
      variant="outlined"
      color="success"
      label={`${direction}: ${count(ruleCount, 'rule')} allow traffic`}
    />
  );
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

export interface NetworkPolicyMapProps {
  policy: KubeNetworkPolicy;
}

export default function NetworkPolicyMap({ policy }: NetworkPolicyMapProps) {
  const theme = useTheme();
  const spec: NetworkPolicySpec = policy.spec ?? { podSelector: {} };
  const policyNamespace = policy.metadata.namespace ?? 'default';

  const types = effectivePolicyTypes(spec);
  const ingressApplies = types.includes('Ingress');
  const egressApplies = types.includes('Egress');
  const ingressRules = spec.ingress ?? [];
  const egressRules = spec.egress ?? [];

  // Counting pods matched by a peer with a `namespaceSelector`
  // requires pods from other namespaces.
  // Otherwise, the policy's own namespace is enough.
  const needsAllPods = [
    ...(ingressApplies ? ingressRules.flatMap(rule => rule.from ?? []) : []),
    ...(egressApplies ? egressRules.flatMap(rule => rule.to ?? []) : []),
  ].some(peer => peer.namespaceSelector && peer.podSelector);

  const [pods] = Pod.useList(needsAllPods ? {} : { namespace: policyNamespace });
  const [namespaces] = Namespace.useList();

  const { nodes, edges, contentHeight } = useMemo(() => {
    const ctx: PeerContext = { policyNamespace, pods, namespaces };
    const allowColor = theme.palette.success.main;
    const blockColor = theme.palette.error.main;

    function buildColumn(direction: Direction): ColumnEntry[] {
      const applies = direction === 'Ingress' ? ingressApplies : egressApplies;
      if (!applies) {
        return [];
      }
      const rules =
        direction === 'Ingress'
          ? ingressRules.map(rule => ({ ports: rule.ports, peers: rule.from }))
          : egressRules.map(rule => ({ ports: rule.ports, peers: rule.to }));
      const prefix = direction.toLowerCase();
      if (rules.length === 0) {
        return [
          {
            id: `${prefix}-blocked`,
            content: {
              icon: 'mdi:cancel',
              caption: 'Blocked',
              title: direction === 'Ingress' ? 'All ingress blocked' : 'All egress blocked',
              subtitle: `no ${direction === 'Ingress' ? 'inbound' : 'outbound'} traffic allowed`,
              accent: blockColor,
            },
            edgeLabel: 'no traffic',
            blocked: true,
          },
        ];
      }
      return rules.flatMap((rule, ruleIndex) => {
        const peers = rule.peers ?? [];
        const edgeLabel = formatPorts(rule.ports);
        const peerList: (NetworkPolicyPeer | null)[] = peers.length ? peers : [null];
        return peerList.map((peer, peerIndex) => ({
          id: `${prefix}-${ruleIndex}-${peerIndex}`,
          content: peerContent(peer, direction, ctx),
          edgeLabel,
        }));
      });
    }

    const left = buildColumn('Ingress');
    const right = buildColumn('Egress');

    const podsInNamespace = pods?.filter(pod => pod.metadata.namespace === policyNamespace);
    const selectsAllPods = isSelectorEmpty(spec.podSelector);
    const selectedPods = selectsAllPods
      ? podsInNamespace
      : podsInNamespace?.filter(pod => matchesSelector(pod.metadata.labels, spec.podSelector));
    let targetFooter: string | undefined;
    if (selectedPods && podsInNamespace) {
      targetFooter = selectsAllPods
        ? `${count(podsInNamespace.length, 'pod')} in namespace`
        : `matches ${selectedPods.length} of ${count(podsInNamespace.length, 'pod')}`;
    }
    const targetContent: NodeContent = {
      icon: 'mdi:cube',
      caption: `Selected pods in namespace ${policyNamespace}`,
      title: selectorSummary(selectorLines(spec.podSelector), 'all pods'),
      selectors:
        selectorLines(spec.podSelector).length > 1
          ? [
              {
                caption: 'pods matching',
                items: selectorLines(spec.podSelector),
              },
            ]
          : [],
      footer: targetFooter,
      accent: theme.palette.primary.main,
    };

    // y = 0 is the target's center, and each side column is centered on it,
    // so the middle entry's edge is straight.
    const rowHeight = NODE_HEIGHT + NODE_GAP;
    const stackColumn = (entries: ColumnEntry[], x: number): Node[] =>
      entries.map((entry, index) =>
        makeNode(
          entry.id,
          { x, y: (index - (entries.length - 1) / 2) * rowHeight - NODE_HEIGHT / 2 },
          entry.content
        )
      );

    const centerX = NODE_WIDTH + COLUMN_GAP;
    const graphNodes: Node[] = [
      ...stackColumn(left, 0),
      makeNode('target', { x: centerX, y: -NODE_HEIGHT / 2 }, targetContent),
      ...stackColumn(right, 2 * centerX),
    ];

    const makeEdge = (entry: ColumnEntry, direction: Direction): Edge => {
      const color = entry.blocked ? blockColor : allowColor;
      return {
        id: `edge-${entry.id}`,
        source: direction === 'Ingress' ? entry.id : 'target',
        target: direction === 'Ingress' ? 'target' : entry.id,
        label: entry.edgeLabel,
        type: 'smoothstep',
        style: {
          stroke: color,
          strokeWidth: 1.5,
          ...(entry.blocked ? { strokeDasharray: '6 4' } : {}),
        },
        labelStyle: {
          fill: theme.palette.text.primary,
          fontSize: 11,
        },
        labelBgStyle: {
          fill: theme.palette.background.default,
          fillOpacity: 0.9,
        },
        markerEnd: entry.blocked ? undefined : { type: MarkerType.ArrowClosed, color },
      };
    };

    const graphEdges: Edge[] = [
      ...left.map(entry => makeEdge(entry, 'Ingress')),
      ...right.map(entry => makeEdge(entry, 'Egress')),
    ];

    return {
      nodes: graphNodes,
      edges: graphEdges,
      contentHeight: Math.max(left.length, right.length, 1) * rowHeight - NODE_GAP,
    };
  }, [policy, pods, namespaces, theme]);

  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
        {directionChip('Ingress', ingressApplies, ingressRules.length)}
        {directionChip('Egress', egressApplies, egressRules.length)}
      </Stack>
      <GraphFrame contentHeight={contentHeight}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          forceColorMode={theme.palette.mode}
          fitView
          fitViewOptions={FIT_VIEW_OPTIONS}
          minZoom={0.2}
          maxZoom={1.5}
          nodesConnectable={false}
          nodesDraggable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          zoomOnScroll={false}
          preventScrolling={false}
        >
          <Background variant={BackgroundVariant.Dots} color={theme.palette.divider} size={2} />
          <Controls showInteractive={false} showFitView={false} showZoom={false}>
            <FlowControls />
          </Controls>
        </ReactFlow>
      </GraphFrame>
    </Box>
  );
}
