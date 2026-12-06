import { LabelSelector } from '@kinvolk/headlamp-plugin/lib/K8s/cluster';

/** Renders a label selector as `key=value` / set-based requirement strings. */
export function selectorLines(selector?: LabelSelector | null): string[] {
  if (!selector) {
    return [];
  }
  const lines = Object.entries(selector.matchLabels ?? {}).map(([key, value]) => `${key}=${value}`);
  for (const expression of selector.matchExpressions ?? []) {
    switch (expression.operator) {
      case 'In':
        lines.push(`${expression.key} in (${(expression.values ?? []).join(', ')})`);
        break;
      case 'NotIn':
        lines.push(`${expression.key} notin (${(expression.values ?? []).join(', ')})`);
        break;
      case 'Exists':
        lines.push(expression.key);
        break;
      case 'DoesNotExist':
        lines.push(`!${expression.key}`);
        break;
    }
  }
  return lines;
}

export function isSelectorEmpty(selector?: LabelSelector | null): boolean {
  return selectorLines(selector).length === 0;
}

/**
 * Client-side equivalent of Kubernetes label selector matching.
 * A missing selector matches everything.
 */
export function matchesSelector(
  labels: { [key: string]: string } | undefined,
  selector?: LabelSelector | null
): boolean {
  const resourceLabels = labels ?? {};
  for (const [key, value] of Object.entries(selector?.matchLabels ?? {})) {
    if (resourceLabels[key] !== value) {
      return false;
    }
  }
  for (const expression of selector?.matchExpressions ?? []) {
    const value = resourceLabels[expression.key];
    switch (expression.operator) {
      case 'In':
        if (value === undefined || !(expression.values ?? []).includes(value)) {
          return false;
        }
        break;
      case 'NotIn':
        if (value !== undefined && (expression.values ?? []).includes(value)) {
          return false;
        }
        break;
      case 'Exists':
        if (value === undefined) {
          return false;
        }
        break;
      case 'DoesNotExist':
        if (value !== undefined) {
          return false;
        }
        break;
      default:
        return false;
    }
  }
  return true;
}

/** `1 pod`, `2 pods`, etc. */
export function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}
