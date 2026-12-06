import type { NodeLink } from '@jetbrains/graph-core';
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { clusterRequest } from '@kinvolk/headlamp-plugin/lib/ApiProxy';
import { KubeObjectClass, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/K8s/KubeObject';
import { useEffect, useRef, useState } from 'react';
import { Controller, OwnerRef } from './tree';

/** One entry of an API group version's discovery document. */
interface ApiResource {
  name: string;
  kind: string;
  namespaced: boolean;
}

/** The owner reference with `controller: true`, the one the disruption controller follows. */
export function controllerOf(object: KubeObjectInterface): OwnerRef | undefined {
  return object.metadata.ownerReferences?.find(ref => ref.controller);
}

const groupOf = (apiVersion: string) => (apiVersion.includes('/') ? apiVersion.split('/')[0] : '');

// Discovery documents rarely change, so they're shared by every graph for the session.
const discoveryCache = new Map<string, Promise<ApiResource[]>>();

function discover(apiVersion: string, cluster: string): Promise<ApiResource[]> {
  const key = `${cluster}/${apiVersion}`;
  let resources = discoveryCache.get(key);
  if (!resources) {
    const path = apiVersion.includes('/') ? `/apis/${apiVersion}` : `/api/${apiVersion}`;
    resources = clusterRequest(path, { cluster }).then((list: { resources?: ApiResource[] }) =>
      // Skip subresources such as `deployments/scale`.
      (list.resources ?? []).filter(resource => !resource.name.includes('/'))
    );
    resources.catch(() => discoveryCache.delete(key));
    discoveryCache.set(key, resources);
  }
  return resources;
}

function detailsLink(
  ref: OwnerRef,
  resource: ApiResource,
  namespace: string,
  cluster: string
): NodeLink | undefined {
  const group = groupOf(ref.apiVersion);
  const builtIn = (Object.values(K8s.ResourceClasses) as KubeObjectClass[]).find(
    cls =>
      cls.kind === ref.kind &&
      [cls.apiVersion].flat().some(apiVersion => groupOf(apiVersion) === group)
  );
  if (builtIn) {
    return {
      routeName: builtIn.detailsRoute,
      params: resource.namespaced
        ? {
            name: ref.name,
            namespace,
          }
        : {
            name: ref.name,
          },
      activeCluster: cluster,
    };
  }
  if (group && resource.namespaced) {
    return {
      routeName: 'customresource',
      params: {
        crd: `${resource.name}.${group}`,
        namespace,
        crName: ref.name,
      },
      activeCluster: cluster,
    };
  }
  return undefined;
}

/** Reads a controller of any kind, built-in or custom, through API discovery. Never rejects. */
async function fetchController(
  ref: OwnerRef,
  namespace: string,
  cluster: string
): Promise<Controller> {
  const base: Controller = {
    apiVersion: ref.apiVersion,
    kind: ref.kind,
    name: ref.name,
    uid: ref.uid,
  };
  let resource: ApiResource | undefined;
  try {
    resource = (await discover(ref.apiVersion, cluster)).find(it => it.kind === ref.kind);
  } catch (error) {
    return { ...base, error: `could not discover ${ref.apiVersion}: ${(error as Error).message}` };
  }
  if (!resource) {
    return { ...base, error: `${ref.apiVersion} has no ${ref.kind} resource` };
  }
  const link = detailsLink(ref, resource, namespace, cluster);
  const prefix = ref.apiVersion.includes('/') ? '/apis' : '/api';
  const scope = resource.namespaced ? `/namespaces/${namespace}` : '';
  try {
    const object: KubeObjectInterface = await clusterRequest(
      `${prefix}/${ref.apiVersion}${scope}/${resource.name}/${ref.name}`,
      { cluster }
    );
    return { ...base, link, owner: controllerOf(object) };
  } catch (error) {
    return { ...base, link, error: `could not read: ${(error as Error).message}` };
  }
}

/**
 * Reads the controllers above `objects`, then the controllers above those,
 * until reaching objects with no controller.
 * `loading` is true while any controller in the chain is unread.
 */
export function useControllers(
  objects: KubeObjectInterface[],
  namespace: string,
  cluster: string
): { controllers: Map<string, Controller>; loading: boolean } {
  const [controllers, setControllers] = useState(() => new Map<string, Controller>());
  const requested = useRef(new Set<string>());
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const wanted = [
    ...objects.map(controllerOf),
    ...Array.from(controllers.values(), controller => controller.owner),
  ].filter((ref): ref is OwnerRef => ref !== undefined);

  useEffect(() => {
    for (const ref of wanted) {
      if (requested.current.has(ref.uid)) continue;
      requested.current.add(ref.uid);
      fetchController(ref, namespace, cluster).then(controller => {
        if (mounted.current) {
          setControllers(previous => new Map(previous).set(controller.uid, controller));
        }
      });
    }
  });

  return { controllers, loading: wanted.some(ref => !controllers.has(ref.uid)) };
}
