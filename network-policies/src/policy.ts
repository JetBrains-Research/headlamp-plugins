import { LabelSelector } from '@kinvolk/headlamp-plugin/lib/K8s/cluster';
import {
  NetworkPolicyEgressRule,
  NetworkPolicyIngressRule,
  NetworkPolicyPort,
} from '@kinvolk/headlamp-plugin/lib/K8s/networkpolicy';

export type Direction = 'Ingress' | 'Egress';

export interface NetworkPolicySpec {
  podSelector: LabelSelector;
  policyTypes?: string[];
  ingress?: Partial<NetworkPolicyIngressRule>[];
  egress?: Partial<NetworkPolicyEgressRule>[];
}

/**
 * Resolves the policy types that actually apply.
 * Per the Kubernetes spec, when `policyTypes` is omitted it defaults to `Ingress`,
 * plus `Egress` if the policy has an egress section.
 */
export function effectivePolicyTypes(spec: NetworkPolicySpec): Direction[] {
  if (spec.policyTypes?.length) {
    return spec.policyTypes as Direction[];
  }
  return spec.egress !== undefined ? ['Ingress', 'Egress'] : ['Ingress'];
}

/**
 * Formats a rule's port list.
 * An empty or missing list means the rule applies to all ports.
 * The protocol defaults to TCP and `endPort` denotes a range.
 */
export function formatPorts(ports?: NetworkPolicyPort[]): string {
  if (!ports?.length) {
    return 'all ports';
  }
  return ports
    .map(port => {
      const protocol = port.protocol ?? 'TCP';
      if (port.port === undefined) {
        return `${protocol}/*`;
      }
      if (typeof port.port === 'number' && port.endPort !== undefined) {
        return `${protocol}/${port.port}-${port.endPort}`;
      }
      return `${protocol}/${port.port}`;
    })
    .join(', ');
}
