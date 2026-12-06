import type { LabelSelector } from '@kinvolk/headlamp-plugin/lib/K8s/cluster';
import type { GraphControlButtonsProps, NodeContent } from './types';

export type { GraphControlButtonsProps, NodeContent, NodeLink, SelectorGroup } from './types';

/** Renders a label selector as `key=value` / set-based requirement strings. */
export declare function selectorLines(selector?: LabelSelector | null): string[];

export declare function isSelectorEmpty(selector?: LabelSelector | null): boolean;

/**
 * Client-side equivalent of Kubernetes label selector matching.
 * A missing selector matches everything.
 */
export declare function matchesSelector(
  labels: { [key: string]: string } | undefined,
  selector?: LabelSelector | null
): boolean;

/** `1 pod`, `2 pods`, etc. */
export declare function count(n: number, noun: string): string;

/** Height of every node card: one caption row and one title row. */
export declare const NODE_HEIGHT: number;

/**
 * Style for a React Flow node that holds a `NodeCard`.
 * The card draws the border and background.
 * React Flow turns off pointer events on nodes that can't be selected,
 * dragged or clicked, which would also stop the card from expanding on hover,
 * so the style turns them back on.
 */
export declare function cardNodeStyle(width: number): React.CSSProperties;

/**
 * Card drawn inside a graph node: the caption and title,
 * `NODE_HEIGHT` tall, plus a badge for problems or success.
 * It expands over its neighbors while hovered or focused to show the rest.
 * Give the node `cardNodeStyle`.
 */
export declare function NodeCard(props: { content: NodeContent }): JSX.Element;

/** Bordered container sized to the graph's content, between 320 and 640 pixels tall. */
export declare function GraphFrame(props: {
  contentHeight: number;
  children?: React.ReactNode;
}): JSX.Element;

/** Zoom buttons. Plugins wire them to their own `@xyflow/react` instance. */
export declare function GraphControlButtons(props: GraphControlButtonsProps): JSX.Element;
