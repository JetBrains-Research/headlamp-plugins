// Consumers type-check against this, not the sources, so they never load this package's node_modules.
import { GpuProvider } from './types';

export type { GpuProvider, TopologyTier } from './types';

/** Register the GPU sidebar entry, topology view, Overview chart and table columns. */
export declare function registerGpuPlugin(provider: GpuProvider): void;
