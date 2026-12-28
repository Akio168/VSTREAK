import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';
import { dayLabel, fullDate } from '@/core/dates';
import { amountText, formatMoney, readAmount } from '@/core/money/amount';
import { useCurrency } from '@/core/money/useCurrency';
import { useToday } from '@/core/useToday';
import { firstLoadedDay, type EntryChanges } from '@/modules/money/api';
import { CATEGORIES, categoryOf, hasCategory } from '@/modules/money/categories';
import { AmountInput } from '@/modules/money/components/AmountInput';
import { CategoryPicker } from '@/modules/money/components/CategoryPicker';
import { DateRow } from '@/ui/DateRow';
import { entryName } from '@/modules/money/components/EntryRow';
import { LoadState } from '@/ui/LoadState';
import { useLeaveForm } from '@/ui/useLeaveForm';
import { useEntries } from '@/modules/money/hooks/useEntries';
import { useMoneyActions } from '@/modules/money/hooks/useMoneyActions';
import { useMoneyLoad } from '@/modules/money/hooks/useMoneyLoad';
import type { Entry, EntryKind } from '@/modules/money/types';
import { Button } from '@/ui/Button';
import { List } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

const KINDS: readonly { value: EntryKind; label: string }[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
];
// The header covers the top, and the tab bar is hidden.
const EDGES = ['right', 'bottom', 'left'] as const;

/** A new entry, or the one the route names. */
export function EntryForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id === undefined ? <Form /> : <ExistingEntry id={id} />;
}

function ExistingEntry({ id }: { id: string }) {
  const { data } = useEntries();
  const load = useMoneyLoad();
  const found = data?.find((e) => e.id === id);
  // As it was when editing began: a later fetch must not overwrite what is being typed, and deleting it
  // takes it out of the list before the screen has closed.
  const [before, setBefore] = useState(found);
  if (!before && found) setBefore(found);

  return (
    <>
      <Stack.Screen options={{ title: 'Edit entry' }} />
      {before ? (
        <Form key={before.id} before={before} />
      ) : (
        <Screen edges={EDGES}>
          {data ? <Text tone="muted">Entry not found.</Text> : <LoadState failed={load.failed} what="money" retry={load.retry} />}
        </Screen>
      )}
    </>
  );
}

function Form({ before }: { before?: Entry }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { today } = useToday();
  const current = useCurrency();
  // An entry keeps its currency.
  const currency = before?.currency ?? current;
  const { addEntry, editEntry, deleteEntry } = useMoneyActions();

  const initialText = before ? amountText(before.amountMinor, before.currency) : '';
  const [kind, setKind] = useState<EntryKind>(before?.kind ?? 'expense');
  const [text, setText] = useState(initialText);
  const [category, setCategory] = useState(before?.category ?? '');
  const [title, setTitle] = useState(before?.title ?? '');
  // Null until one is picked: a new entry is for today, which waits for the profile's time zone.
  const [picked, setPicked] = useState<string | null>(before?.localDate ?? null);
  const [problem, setProblem] = useState<string | null>(null);
  const date = picked ?? today;
  const amount = readAmount(text, currency);

  // Only what was changed is sent, so that an old date or an unknown category is left as it is.
  const changes: EntryChanges = {};
  if (before) {
    if (kind !== before.kind) changes.kind = kind;
    if (text !== initialText && amount) changes.amountMinor = amount;
    if (category !== before.category) changes.category = category;
    if (title !== before.title) changes.title = title;
    if (date && date !== before.localDate) changes.localDate = date;
  }
  const unsaved = before
    ? text !== initialText || Object.keys(changes).length > 0
    : text !== '' || title !== '' || category !== '' || picked !== null;
  const { left, leave } = useLeaveForm(unsaved);

  const changeKind = (next: EntryKind) => {
    setKind(next);
    if (category && !hasCategory(next, category)) setCategory('');
  };

  const save = () => {
    if (left() || !amount || !category || !date) return;
    const result = before
      ? editEntry(before, changes)
      : addEntry({ kind, amountMinor: amount, category, title, localDate: date });
    if (!result.ok) {
      setProblem(result.message);
      return;
    }
    leave();
  };

  const confirmDelete = (entry: Entry) =>
    Alert.alert('Delete this entry?', `${entryName(entry)}, ${formatMoney(entry.amountMinor, entry.currency)}.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (left()) return;
          const result = deleteEntry(entry);
          if (!result.ok) {
            setProblem(result.message);
            return;
          }
          leave();
        },
      },
    ]);

  return (
    <Screen
      keyboard
      liftFooter
      edges={EDGES}
      footer={
        <View style={styles.footer}>
          {problem ? (
            <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
              {problem}
            </Text>
          ) : null}
          <Button
            title={amount ? `Save ${formatMoney(amount, currency)}` : 'Save'}
            disabled={!amount || !category || !date}
            onPress={save}
          />
        </View>
      }
    >
      <SegmentedControl label="Expense or income" options={KINDS} value={kind} onChange={changeKind} />
      <AmountInput value={text} onChangeText={setText} currency={currency} autoFocus={!before} />
      <CategoryPicker
        categories={CATEGORIES[kind]}
        value={category ? categoryOf(kind, category).id : ''}
        onChange={setCategory}
      />
      <List>
        <TextInput
          accessibilityLabel="Title (optional)"
          value={title}
          onChangeText={setTitle}
          placeholder="Title (optional)"
          placeholderTextColor={colors.textMuted}
          maxLength={80}
          autoCapitalize="sentences"
          style={styles.title}
        />
        {date && today ? (
          <DateRow
            label="Date"
            value={date}
            shown={date === today || dayLabel(date, today) === 'Yesterday' ? dayLabel(date, today) : fullDate(date)}
            min={firstLoadedDay(today)}
            max={today}
            onChange={setPicked}
          />
        ) : null}
      </List>
      {before?.source === 'meal' ? (
        <Text variant="footnote" tone="muted">
          From your meal log
        </Text>
      ) : null}
      {before ? <Button title="Delete entry" variant="danger" onPress={() => confirmDelete(before)} /> : null}
    </Screen>
  );
}

const useStyles = createStyles(({ colors }) => ({
  footer: {
    paddingHorizontal: theme.spacing.gutter,
    paddingVertical: theme.spacing.sm,
    gap: theme.spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  title: { minHeight: 48, fontSize: theme.font.body.fontSize, color: colors.text, paddingHorizontal: theme.spacing.md },
}));
