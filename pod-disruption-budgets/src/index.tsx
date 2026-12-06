import { DetailsViewSectionProps, registerDetailsViewSection } from '@kinvolk/headlamp-plugin/lib';
import { SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import type PDB from '@kinvolk/headlamp-plugin/lib/K8s/podDisruptionBudget';
import DisruptionBudgetMap from './components/DisruptionBudgetMap';

registerDetailsViewSection(({ resource }: DetailsViewSectionProps) => {
  if (resource?.kind !== 'PodDisruptionBudget') return null;
  return (
    <SectionBox title="Affected workloads">
      <DisruptionBudgetMap key={resource.metadata.uid} budget={resource as PDB} />
    </SectionBox>
  );
});
