import type { KubeObject } from '@kinvolk/headlamp-plugin/lib/K8s/KubeObject';

/**
 * What a node's title links to, as props for Headlamp's `Link`.
 * Like Headlamp's own links, it opens the details pane when that's enabled in the settings.
 */
export type NodeLink =
  | {
      kubeObject: KubeObject;
    }
  | {
      routeName: string;
      params: Record<string, string>;
      activeCluster?: string;
    };

/** Label selector entries, shown one per line under an optional caption. */
export interface SelectorGroup {
  caption?: string;
  items: string[];
}

/**
 * Content rendered inside a graph node.
 * The collapsed card shows the icon, caption and title,
 * plus a badge for problems or success.
 * Everything else appears when it expands.
 */
export interface NodeContent {
  /** Iconify icon name. */
  icon?: string;
  /** Small text above the title, e.g. the resource kind. */
  caption?: string;
  title: string;
  link?: NodeLink;
  subtitle?: string;
  /** Plain monospace lines, e.g. CIDRs. */
  lines?: string[];
  selectors?: SelectorGroup[];
  footer?: string;
  /** Shown below the footer in the error color, and as a red exclamation mark badge on the card. */
  problems?: string[];
  /** Shows a checkmark badge when there are no problems, e.g. for a pod that ran to completion. */
  succeeded?: boolean;
  /** Border and icon color. */
  accent?: string;
}

export interface GraphControlButtonsProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
  onZoomReset: () => void;
  zoomInDisabled?: boolean;
  zoomOutDisabled?: boolean;
}
