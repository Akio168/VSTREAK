import { useEffect, useRef } from 'react';

/** Gives `say` what appears or changes while the screen is open; what was already there when it opened is not repeated. */
export function useNewLines(lines: { key: string; text: string }[], say: (text: string) => void) {
  // What was on screen last time, so that an error that comes back is said again.
  const said = useRef<Set<string> | null>(null);
  useEffect(() => {
    const before = said.current;
    said.current = new Set(
      lines.map(({ key, text }) => {
        const id = `${key}\n${text}`;
        if (before && !before.has(id)) say(text);
        return id;
      }),
    );
  });
}
