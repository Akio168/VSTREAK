import { useState } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import { newId } from '@/core/offline/ids';
import { isBlank, ItemFields } from '@/modules/food/components/ItemFields';
import { TotalCard } from '@/modules/food/components/TotalCard';
import { editDraft, emptyDraft, MAX_ITEMS, readDrafts, scaleDraft, type ItemDraft, type Portion } from '@/modules/food/draft';
import type { FoodItem } from '@/modules/food/types';
import { List } from '@/ui/List';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

/** The food as its fields stand, also before it has a name. Null while a number is missing or wrong. */
function preview(draft: ItemDraft): FoodItem | null {
  const result = readDrafts([{ ...draft, name: draft.name.trim() || 'New food' }]);
  return result.ok ? result.items[0] : null;
}

type Problem = { id: string | null; message: string };

/** The foods of the form being filled in. */
export function useMealForm(initial: () => ItemDraft[]) {
  const [drafts, setDrafts] = useState(initial);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState<Problem | null>(null);
  // Shown where there are no foods yet but typing must be possible.
  const [spare] = useState(() => emptyDraft(newId()));

  const toggle = (id: string) =>
    setOpen((ids) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return {
    drafts,
    spare,
    open,
    problem,
    toggle,
    /** Foods the user has put something in. */
    filled: drafts.filter((draft) => !isBlank(draft)),
    replace(next: ItemDraft[], opened: string[] = []) {
      setDrafts(next);
      setOpen(new Set(opened));
      setProblem(null);
    },
    /** Opens an empty food to type into, unless there are foods already. */
    startTyping() {
      setDrafts((list) => (list.length > 0 ? list : [spare]));
      setOpen((ids) => new Set([...ids, spare.id]));
    },
    change(id: string, changes: Partial<ItemDraft>) {
      // Typing into the spare food keeps it open once it is a food like the others.
      if (id === spare.id && drafts.length === 0) setOpen((ids) => new Set([...ids, id]));
      setDrafts((list) => {
        const all = list.length === 0 && id === spare.id ? [spare] : list;
        return all.map((draft) => (draft.id === id ? editDraft(draft, changes) : draft));
      });
      setProblem((current) => (current?.id === id ? null : current));
    },
    scale(id: string, times: Portion) {
      setDrafts((list) => list.map((draft) => (draft.id === id ? scaleDraft(draft, times) : draft)));
      setProblem((current) => (current?.id === id ? null : current));
    },
    add() {
      const draft = emptyDraft(newId());
      setDrafts((list) => [...(list.length === 0 ? [spare] : list), draft]);
      setOpen((ids) => new Set([...ids, ...(drafts.length === 0 ? [spare.id] : []), draft.id]));
      setProblem(null);
    },
    remove(id: string) {
      setDrafts((list) => list.filter((draft) => draft.id !== id));
      setProblem(null);
    },
    /** The foods to save. Null when something is wrong, which is then shown at the food concerned. */
    read(): FoodItem[] | null {
      // A food that was added and left empty is not a mistake, as long as there are others.
      const filled = drafts.filter((draft) => !isBlank(draft));
      const result = readDrafts(filled.length > 0 ? filled : drafts);
      if (result.ok) return result.items;
      const { id, message } = result;
      setProblem({ id, message });
      if (id !== null) setOpen((ids) => new Set([...ids, id]));
      AccessibilityInfo.announceForAccessibility(message);
      return null;
    },
  };
}

export type MealFormState = ReturnType<typeof useMealForm>;

const shownDrafts = (form: MealFormState) => (form.drafts.length > 0 ? form.drafts : [form.spare]);

/** The foods that can be counted as the fields stand. */
export const formItems = (form: MealFormState): FoodItem[] =>
  shownDrafts(form).flatMap((draft) => {
    const item = preview(draft);
    return item ? [item] : [];
  });

type Props = {
  form: MealFormState;
  hint?: string;
  /** False when the screen shows the total elsewhere, or not at all. */
  total?: boolean;
  /** Offers the portion buttons on estimated foods. */
  portions?: boolean;
};

/** The foods and their total. */
export function MealForm({ form, hint, total = true, portions = false }: Props) {
  const styles = useStyles();
  const shown = shownDrafts(form);
  const rows = shown.map((draft) => ({ draft, item: preview(draft) }));
  const counted = total ? formItems(form) : [];

  return (
    <>
      <View style={styles.section}>
        <SectionHeader title="Foods" />
        {hint ? (
          <Text variant="footnote" tone="muted">
            {hint}
          </Text>
        ) : null}
        <List>
          {rows.map(({ draft, item }) => (
            <ItemFields
              key={draft.id}
              draft={draft}
              item={item}
              // The spare food is there to be typed into, so it is open.
              open={form.drafts.length === 0 || form.open.has(draft.id)}
              problem={form.problem?.id === draft.id ? form.problem.message : undefined}
              onToggle={() => form.toggle(draft.id)}
              onChange={(changes) => form.change(draft.id, changes)}
              onRemove={() => form.remove(draft.id)}
              onPortion={portions && draft.original?.isEstimate ? (times) => form.scale(draft.id, times) : undefined}
            />
          ))}
          {shown.length < MAX_ITEMS ? (
            <Pressable accessibilityRole="button" onPress={form.add} style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
              <Text tone="accent">Add food</Text>
            </Pressable>
          ) : null}
        </List>
      </View>
      {counted.length > 0 ? <TotalCard title="Meal total" items={counted} /> : null}
    </>
  );
}

/** Says what stops the meal from being saved, next to the button, because the food may be out of sight. */
export function FormProblem({ form }: { form: MealFormState }) {
  const { problem, drafts } = form;
  if (!problem) return null;
  const draft = drafts.find(({ id }) => id === problem.id);
  const name = draft?.name.trim();
  return (
    <Text variant="footnote" tone="danger">
      {name ? `Check ${name}: ${problem.message}` : problem.message}
    </Text>
  );
}

const useStyles = createStyles(({ colors }) => ({
  section: { gap: theme.spacing.sm },
  add: { minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm },
  pressed: { backgroundColor: colors.fill },
}));
