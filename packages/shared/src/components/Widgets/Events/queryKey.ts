interface EventResourceScope {
  module: string;
  cluster?: string;
  namespace?: string;
  name?: string;
  uid?: string;
  kind?: string;
}

export function getEventQueryKey({
  module,
  cluster,
  namespace,
  name,
  uid,
  kind,
}: EventResourceScope) {
  return [module, 'event', cluster, namespace, name, uid, kind];
}
