import { registerGpuPlugin } from '@jetbrains/nvidia-gpu-core';

/**
 * Crusoe GPU node labels.
 *
 * The Crusoe control plane sets the InfiniBand fabric labels:
 * Nodes that share an `ib.partition.id` sit on the same isolated fabric.
 * Nodes that also share a `pod.id` (rail-optimized pod) hang off the same leaf switches.
 *
 * Accelerator type and driver version come from NVIDIA GPU Feature Discovery,
 * which Crusoe's NVIDIA GPU Operator add-on installs.
 */
registerGpuPlugin({
  block: {
    name: 'IB Partition',
    label: 'crusoe.ai/ib.partition.id',
  },
  subblock: {
    name: 'IB Pod',
    label: 'crusoe.ai/pod.id',
  },
  acceleratorLabel: 'nvidia.com/gpu.product',
  driverVersionLabel: 'nvidia.com/cuda.driver-version.full',
});
