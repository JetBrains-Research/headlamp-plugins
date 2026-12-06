/** Topology tier: nodes that share its label value sit in the same network domain. */
export interface TopologyTier {
  /** Display name, e.g. `Block`. */
  name: string;
  /** Node label holding the tier id. */
  label: string;
}

/** Node labels a cloud provider sets on its GPU nodes. */
export interface GpuProvider {
  /** Outer topology tier; the topology view groups nodes by it. */
  block: TopologyTier;
  /** Inner tier within a block; nodes sharing it are even closer. */
  subblock: TopologyTier;
  /** Label carrying the accelerator type. */
  acceleratorLabel: string;
  /** Label carrying the installed NVIDIA driver version. */
  driverVersionLabel: string;
}
