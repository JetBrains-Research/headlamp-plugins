import {
  registerOverviewChartsProcessor,
  registerResourceTableColumnsProcessor,
  registerRoute,
  registerSidebarEntry,
} from '@kinvolk/headlamp-plugin/lib';
import { ResourceTableColumn } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import Node from '@kinvolk/headlamp-plugin/lib/K8s/node';
import Pod from '@kinvolk/headlamp-plugin/lib/K8s/pod';
import type * as Api from './api';
import { AbbreviatedValue, NodeGpuCell, PodGpuCell } from './components/GpuColumn';
import { GpuOverviewChart } from './components/GpuOverview';
import GpuTopology from './components/Topology';
import { nodeAllocatableGpus, nodeLabel, podGpuLimits, shortTopology } from './gpu';
import { TopologyTier } from './types';

/**
 * Append a column to a built-in table, idempotently: re-running the processor on
 * every render is a no-op once the column is present, which is what prevents the
 * column from being duplicated on re-draws.
 */
function registerColumn<T>(tableId: string, column: ResourceTableColumn<T>) {
  registerResourceTableColumnsProcessor(({ id, columns }) => {
    if (id !== tableId) return columns;
    // Built-in columns are plain strings; only custom ones carry an id.
    if (columns.some(existing => typeof existing !== 'string' && existing.id === column.id)) {
      return columns;
    }
    // The table id fixes the row type, which the processor's generic signature can't express.
    return [...columns, column as unknown as (typeof columns)[number]];
  });
}

/**
 * A topology column, hidden by default (opt-in via the column chooser).
 * The cell shows the short topology id with the full value on hover.
 */
function topologyColumn(id: string, tier: TopologyTier): ResourceTableColumn<Node> {
  return {
    id,
    label: `GPU ${tier.name}`,
    show: false,
    getValue: (node: Node) => nodeLabel(node, tier.label),
    render: (node: Node) => {
      const value = nodeLabel(node, tier.label);
      if (!value) return null;
      return <AbbreviatedValue value={value} transformFunc={shortTopology} />;
    },
  };
}

// Typed by the public declaration so the two can't drift apart.
export const registerGpuPlugin: typeof Api.registerGpuPlugin = provider => {
  registerSidebarEntry({
    parent: 'map',
    name: 'gpu',
    label: 'GPU Topology',
    url: '/gpu',
  });

  registerRoute({
    path: '/gpu',
    sidebar: 'gpu',
    name: 'gpu',
    exact: true,
    component: () => <GpuTopology provider={provider} />,
  });

  registerOverviewChartsProcessor({
    id: 'gpu',
    processor: charts => [
      ...charts,
      {
        id: 'gpu',
        component: () => <GpuOverviewChart provider={provider} />,
      },
    ],
  });

  registerColumn<Node>('headlamp-nodes', {
    id: 'gpu',
    label: 'GPU',
    disableFiltering: true,
    getValue: (node: Node) => nodeAllocatableGpus(node),
    render: (node: Node) => <NodeGpuCell node={node} />,
  });

  registerColumn<Node>('headlamp-nodes', {
    id: 'gpu-accelerator',
    label: 'GPU Accelerator',
    getValue: (node: Node) => nodeLabel(node, provider.acceleratorLabel),
  });

  registerColumn<Node>('headlamp-nodes', {
    id: 'gpu-driver',
    label: 'GPU Driver Version',
    getValue: (node: Node) => nodeLabel(node, provider.driverVersionLabel),
  });

  registerColumn<Node>('headlamp-nodes', topologyColumn('gpu-block', provider.block));
  registerColumn<Node>('headlamp-nodes', topologyColumn('gpu-sub-block', provider.subblock));

  registerColumn<Pod>('headlamp-pods', {
    id: 'gpu',
    label: 'GPU',
    gridTemplate: 'min-content',
    disableFiltering: true,
    getValue: (pod: Pod) => podGpuLimits(pod),
    render: (pod: Pod) => <PodGpuCell pod={pod} />,
  });
};
