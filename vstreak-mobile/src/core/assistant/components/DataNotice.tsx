import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/ui/Button';
import { Icon, icons, type IconSpec } from '@/ui/Icon';
import { LinkButton } from '@/ui/LinkButton';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useScreenEdges } from '@/ui/useScreenEdges';

type Props = {
  /** The modules it can look things up in, as words: "Money and Tasks". */
  modules: { all: string; any: string };
  /** Whether there is a mic. */
  speech: boolean;
  onContinue: () => void;
  onNotNow: () => void;
};

function Fact({ icon, title, text }: { icon: IconSpec; title: string; text: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View accessible style={styles.fact}>
      <Icon icon={icon} color={colors.textMuted} />
      <View style={styles.factText}>
        <Text variant="headline">{title}</Text>
        <Text tone="muted">{text}</Text>
      </View>
    </View>
  );
}

/** What is sent and to whom, shown before the first message. */
export function DataNotice({ modules, speech, onContinue, onNotNow }: Props) {
  const styles = useStyles();
  const edges = useScreenEdges();
  return (
    <SafeAreaView style={styles.root} edges={edges}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.facts}>
          <Text variant="title" accessibilityRole="header">
            Before your first message
          </Text>
          <Fact
            icon={icons.send}
            title="What is sent"
            text={`Your messages, what the assistant looks up in ${modules.all}, the date, your time zone and currency, and the screen you opened it from.`}
          />
          <Fact icon={icons.info} title="Who receives it" text="DeepSeek, a company based in China." />
          {speech ? (
            <Fact
              icon={icons.mic}
              title="If you speak"
              text="Your phone’s speech service turns speech into text. Its provider may process the audio. VSTREAK stores no audio."
            />
          ) : null}
          <Fact
            icon={icons.check}
            title="What you control"
            text={`Chats are not stored. Turn ${modules.any} off in Settings to keep them out.`}
          />
        </View>
        <View style={styles.actions}>
          <Button title="Continue" onPress={onContinue} />
          <LinkButton title="Not now" centered onPress={onNotNow} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: theme.spacing.lg,
    paddingHorizontal: theme.spacing.gutter,
    paddingVertical: theme.spacing.lg,
  },
  facts: { gap: theme.spacing.lg },
  fact: { flexDirection: 'row', gap: theme.spacing.md },
  factText: { flex: 1, gap: theme.spacing.xs },
  actions: { gap: theme.spacing.xs },
}));
