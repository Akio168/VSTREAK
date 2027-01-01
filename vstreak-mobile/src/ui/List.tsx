import { Children, Fragment, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, icons, type IconSpec } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

const spoken = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(', ');

/** A grouped card of rows with hairline separators. Children that are null or false leave no line behind. */
export function List({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.list}>
      {Children.toArray(children).map((child, index) => (
        // Children.toArray has already given every child a stable key.
        <Fragment key={(child as { key?: string }).key ?? index}>
          {index > 0 ? <View testID="list-separator" style={styles.separator} /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

export function Chevron({ open = false }: { open?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={open && styles.open}>
      <Icon icon={icons.chevron} size={16} color={colors.textMuted} />
    </View>
  );
}

type RowTextProps = { title: string; subtitle?: string; value?: string; note?: string | null };

/** `strong` is for a row with a tile, whose title leads. */
function RowText({ title, subtitle, value, note, strong }: RowTextProps & { strong?: boolean }) {
  const styles = useStyles();
  return (
    <>
      <View style={styles.titles}>
        <Text variant={strong ? 'label' : 'body'}>{title}</Text>
        {subtitle ? (
          <Text variant="footnote" tone="muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {!value ? null : note === undefined ? (
        <Text tone="muted" style={styles.value}>
          {value}
        </Text>
      ) : (
        // A figure with its explanation, as in a list of records.
        <View style={styles.figure}>
          <Text style={[styles.right, styles.numeric]}>{value}</Text>
          {note ? (
            <Text variant="footnote" tone="muted" style={styles.right}>
              {note}
            </Text>
          ) : null}
        </View>
      )}
    </>
  );
}

// Sits outside the row's padding, so it needs its own at the card's edge.
function Accessory({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return children ? <View style={styles.accessory}>{children}</View> : null;
}

// Decorative, like the tile it sits in.
function Leading({ icon }: { icon?: IconSpec }) {
  const styles = useStyles();
  const { colors } = useTheme();
  if (!icon) return null;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.leading}>
      <Icon icon={icon} color={colors.text} />
    </View>
  );
}

type RowProps = {
  title: string;
  /** A tile before the title. */
  icon?: IconSpec;
  /** A second line under the title. */
  subtitle?: string;
  value?: string;
  /** Shows a chevron and makes the row a button. */
  onPress?: () => void;
  /** Replaces the chevron. It stays a separate target, so it may be a control of its own. */
  accessory?: ReactNode;
  /** The smaller, heavier title of a row with a tile, for one without. */
  strong?: boolean;
  /** Fades the button, and it does nothing. */
  disabled?: boolean;
};

export function ListRow({ title, icon, subtitle, value, onPress, accessory, strong = !!icon, disabled }: RowProps) {
  const styles = useStyles();
  if (!onPress) {
    return (
      <View style={styles.row}>
        {/* Title and value are read together. */}
        <View accessible style={[styles.main, icon ? styles.tile : null]}>
          <Leading icon={icon} />
          <RowText title={title} subtitle={subtitle} value={value} strong={strong} />
        </View>
        <Accessory>{accessory}</Accessory>
      </View>
    );
  }
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spoken(title, subtitle, value)}
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [styles.main, icon ? styles.tile : null, pressed && styles.pressed, disabled && styles.disabled]}
      >
        <Leading icon={icon} />
        <RowText title={title} subtitle={subtitle} value={value} strong={strong} />
        {accessory ? null : <Chevron />}
      </Pressable>
      <Accessory>{accessory}</Accessory>
    </View>
  );
}

/**
 * A row that opens to show its content below it. The content is padded to line up with the title. With nothing
 * to show, it is a plain row without a chevron.
 */
export function DisclosureRow({
  title,
  subtitle,
  value,
  note,
  children,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  /** A second line under the value. When given, even as null, the value is shown as a figure rather than muted. */
  note?: string | null;
  children: ReactNode;
}) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  if (Children.toArray(children).length === 0) {
    return (
      <View accessible style={[styles.main, styles.disclosure, subtitle ? styles.tall : null]}>
        <RowText title={title} subtitle={subtitle} value={value} note={note} />
      </View>
    );
  }
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spoken(title, subtitle, value, note ?? undefined)}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={({ pressed }) => [styles.main, styles.disclosure, subtitle ? styles.tall : null, pressed && styles.pressed]}
      >
        <RowText title={title} subtitle={subtitle} value={value} note={note} />
        <Chevron open={open} />
      </Pressable>
      {open ? <View style={styles.content}>{children}</View> : null}
    </View>
  );
}

const useStyles = createStyles(({ scheme, colors }) => ({
  list: {
    backgroundColor: colors.card,
    borderRadius: theme.radius.lg,
    overflow: 'hidden',
    ...(scheme === 'light' && { boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)' }),
  },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: theme.spacing.md, backgroundColor: colors.separator },
  row: { flexDirection: 'row', alignItems: 'center' },
  main: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  // Outside a horizontal row, flex: 1 would size the header by its parent's height.
  disclosure: { flex: 0 },
  tall: { minHeight: 64 },
  tile: { minHeight: 64, gap: 12 },
  leading: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.sm,
    backgroundColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accessory: { paddingRight: theme.spacing.md },
  titles: { flex: 1 },
  value: { flexShrink: 1, maxWidth: '60%', textAlign: 'right' },
  figure: { flexShrink: 1, maxWidth: '60%', alignItems: 'flex-end' },
  right: { textAlign: 'right' },
  numeric: { fontVariant: ['tabular-nums'] },
  open: { transform: [{ rotate: '90deg' }] },
  pressed: { backgroundColor: colors.fill },
  disabled: { opacity: 0.5 },
  content: { paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.md, gap: theme.spacing.sm },
}));
