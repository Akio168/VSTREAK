import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import { useAuth } from '@/core/auth/AuthProvider';
import { useTaskActions } from '@/modules/tasks/hooks/useTaskActions';
import { clearNotice, report, useNotice } from '@/modules/tasks/components/notice';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

const SHOWN_MS = 8000;
// It lies over the list, so its text stops growing before it covers it.
const MAX_SCALE = 1.6;

export function UndoBar() {
  const styles = useStyles();
  const { session } = useAuth();
  const notice = useNotice(session?.user.id);
  const { undo } = useTaskActions();

  useEffect(() => {
    if (!notice) return;
    AccessibilityInfo.announceForAccessibility(notice.text);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    // With a screen reader it stays until the next action: eight seconds are too few to find it.
    void AccessibilityInfo.isScreenReaderEnabled().then((on) => {
      if (!on && !gone) timer = setTimeout(clearNotice, SHOWN_MS);
    });
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [notice]);

  if (!notice) return null;
  const { result } = notice;
  return (
    <View style={styles.bar}>
      <Text variant="subhead" style={styles.text} numberOfLines={2} maxFontSizeMultiplier={MAX_SCALE}>
        {notice.text}
      </Text>
      {result ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            const undone = undo(result);
            if (undone.ok) clearNotice();
            else report(undone, '');
          }}
          style={({ pressed }) => [styles.undo, pressed && styles.pressed]}
        >
          <Text variant="headline" maxFontSizeMultiplier={MAX_SCALE}>
            Undo
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  bar: {
    alignSelf: 'stretch',
    minHeight: 52,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.md,
    backgroundColor: colors.fill,
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.2)',
  },
  text: { flexGrow: 1, flexShrink: 1 },
  undo: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  pressed: { opacity: 0.5 },
}));
