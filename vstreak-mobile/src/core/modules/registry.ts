import type { ComponentType } from 'react';

/** Third-party material that must be credited. Settings lists them. */
export type ModuleCredit = { text: string; url: string };

export type ModuleManifest = {
  /** Unique, stable id, for example "gym". */
  id: string;
  title: string;
  /** An Ionicons glyph name. */
  icon: string;
  /** Route file name under src/app/(tabs)/, for example "gym". */
  route: string;
  tabOrder: number;
  DashboardWidget?: ComponentType;
  widgetOrder?: number;
  credits?: readonly ModuleCredit[];
};

export function createRegistry(manifests: readonly ModuleManifest[]) {
  const ids = new Set<string>();
  const routes = new Set<string>();
  for (const m of manifests) {
    if (ids.has(m.id)) throw new Error(`Duplicate module id: ${m.id}`);
    if (routes.has(m.route)) throw new Error(`Duplicate module route: ${m.route}`);
    ids.add(m.id);
    routes.add(m.route);
  }

  const tabs = (): ModuleManifest[] => [...manifests].sort((a, b) => a.tabOrder - b.tabOrder);

  return {
    all: (): ModuleManifest[] => [...manifests],
    tabs,
    credits: (): ModuleCredit[] => tabs().flatMap((m) => m.credits ?? []),
    widgets: (): ModuleManifest[] =>
      manifests.filter((m) => m.DashboardWidget).sort((a, b) => (a.widgetOrder ?? 0) - (b.widgetOrder ?? 0)),
  };
}

export type ModuleRegistry = ReturnType<typeof createRegistry>;
