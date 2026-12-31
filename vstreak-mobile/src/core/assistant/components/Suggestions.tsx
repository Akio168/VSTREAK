import type { IconSpec } from '@/ui/Icon';
import { List, ListRow } from '@/ui/List';

export type Suggestion = { icon: IconSpec; title: string; onPress: () => void };

/** Rows to start from: things to ask, or, while not connected, things to do by hand. */
export function Suggestions({ items, disabled }: { items: readonly Suggestion[]; disabled?: boolean }) {
  return (
    <List>
      {items.map((item) => (
        <ListRow key={item.title} icon={item.icon} title={item.title} strong={false} disabled={disabled} onPress={item.onPress} />
      ))}
    </List>
  );
}
