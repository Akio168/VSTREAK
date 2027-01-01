import { useEffect, type ReactNode } from 'react';
import { useSession, type AssistantSources } from '@/core/assistant/AssistantProvider';
import type { ModuleTool, ModuleTools } from '@/core/assistant/types';
import { localDateString, resolveTimeZone } from '@/core/dates';
import { DEFAULT_CURRENCY } from '@/core/money/currencies';
import { useProfile } from '@/core/profile/profile';

/** `module` is the id of the module a tool belongs to. */
export type Tools = Omit<ModuleTools, 'tools'> & { tools: (ModuleTool & { module: string })[] };
type Child = { children: (tools: Tools) => ReactNode };
type Loaded = { id: string; module: ModuleTools };

const NOT_LOADED: Tools = { ready: false, failed: false, retry: () => undefined, tools: [] };

/**
 * Loads the tools of every module while the assistant's screen is open. Leaving it aborts the request; a question that
 * waits is prepared again when the screen is back.
 */
export function ToolSources({ screen, children }: Child & { screen: string | null }) {
  const { sources, off } = useSession();
  // Nothing of a module before it is known whether it is switched off.
  if (!off) return <>{children(NOT_LOADED)}</>;
  return (
    <Nest sources={sources.filter(({ id }) => !off.includes(id))} loaded={[]}>
      {(loaded) => (
        <Publish screen={screen !== null && off.includes(screen) ? null : screen} tools={join(loaded)}>
          {children}
        </Publish>
      )}
    </Nest>
  );
}

type NestProps = { sources: AssistantSources; loaded: Loaded[]; children: (loaded: Loaded[]) => ReactNode };

/** Each module's component around the next one's: they are components, because they load with hooks. */
function Nest({ sources, loaded, children }: NestProps) {
  if (sources.length === 0) return <>{children(loaded)}</>;
  const [{ id, assistant }, ...rest] = sources;
  return (
    <assistant.Tools>
      {(module) => (
        <Nest sources={rest} loaded={[...loaded, { id, module }]}>
          {children}
        </Nest>
      )}
    </assistant.Tools>
  );
}

function join(loaded: Loaded[]): Tools {
  const tools = loaded.flatMap(({ id, module }) => module.tools.map((tool) => ({ ...tool, module: id })));
  const names = new Set<string>();
  for (const { name } of tools) {
    if (names.has(name)) throw new Error(`Two tools are called ${name}`);
    names.add(name);
  }
  return {
    ready: loaded.every(({ module }) => module.ready),
    failed: loaded.some(({ module }) => module.failed),
    retry: () => loaded.filter(({ module }) => module.failed).forEach(({ module }) => module.retry()),
    tools,
  };
}

/** Keeps the newest tools where the conversation finds them. */
function Publish({ screen, tools, children }: Child & { screen: string | null; tools: Tools }) {
  const { turn, live, env } = useSession();
  const { data: profile } = useProfile();
  // Every request names the day, which needs the profile's time zone.
  const ready = tools.ready && !!profile;

  useEffect(() => {
    live.current = {
      ready,
      tools: tools.tools,
      getContext: () => {
        const timeZone = resolveTimeZone(profile?.timezone);
        const currency = profile?.currency ?? DEFAULT_CURRENCY;
        return { today: localDateString(new Date(), timeZone), timeZone, currency, screen };
      },
    };
  });

  useEffect(() => {
    const current = env();
    if (ready && current) void turn.resume(current);
  }, [ready, turn, env]);

  useEffect(
    () => () => {
      turn.stop();
      live.current = null;
    },
    [turn, live],
  );

  return <>{children({ ...tools, ready })}</>;
}
