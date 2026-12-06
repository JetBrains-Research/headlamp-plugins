import { registerGpuPlugin } from '@jetbrains/nvidia-gpu-core';

/**
 * GKE GPU node labels.
 *
 * Nodes that share a `block` sit in the same NVLink/network domain;
 * nodes that also share a `subblock` are even closer.
 *
 * `gke-accelerator` carries the accelerator type (e.g. `nvidia-h200-141gb`);
 * `gke-gpu-driver-version` carries the installed NVIDIA driver version.
 */
registerGpuPlugin({
  block: {
    name: 'Block',
    label: 'cloud.google.com/gce-topology-block',
  },
  subblock: {
    name: 'Sub-block',
    label: 'cloud.google.com/gce-topology-subblock',
  },
  acceleratorLabel: 'cloud.google.com/gke-accelerator',
  driverVersionLabel: 'cloud.google.com/gke-gpu-driver-version',
});
