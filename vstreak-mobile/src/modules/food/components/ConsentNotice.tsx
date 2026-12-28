import { Modal, Platform, ScrollView, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { NOTICE, NOTICE_TITLE } from '@/modules/food/messages';
import { Button } from '@/ui/Button';
import { LinkButton } from '@/ui/LinkButton';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';
import { useReduceMotion } from '@/ui/useReduceMotion';

type Props = {
  visible: boolean;
  onAgree: () => void;
  onDecline: () => void;
  /** Swiped down or closed with Back: nothing is sent and nothing else happens. */
  onDismiss: () => void;
};

/** What happens to the photos, shown before the first estimate. */
export function ConsentNotice({ visible, onAgree, onDecline, onDismiss }: Props) {
  const styles = useStyles();
  const reduceMotion = useReduceMotion();
  return (
    <Modal
      visible={visible}
      animationType={reduceMotion === false ? 'slide' : 'fade'}
      presentationStyle="pageSheet"
      allowSwipeDismissal
      onRequestClose={onDismiss}
    >
      {/* A modal is a window of its own, so it measures its own safe area. */}
      <SafeAreaProvider>
        {/* An iOS sheet starts below the status bar already. */}
        <SafeAreaView style={styles.root} edges={Platform.OS === 'ios' ? ['bottom'] : ['top', 'right', 'bottom', 'left']}>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.text}>
              <Text variant="title" accessibilityRole="header">
                {NOTICE_TITLE}
              </Text>
              <Text>{NOTICE}</Text>
            </View>
            <View style={styles.actions}>
              <Button title="Agree and estimate" onPress={onAgree} />
              <LinkButton title="Enter it myself" centered onPress={onDecline} />
            </View>
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const useStyles = createStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.card },
  content: {
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: theme.spacing.lg,
    padding: theme.spacing.lg,
    paddingTop: theme.spacing.xl,
  },
  text: { gap: theme.spacing.md },
  actions: { gap: theme.spacing.xs },
}));
