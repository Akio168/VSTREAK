import { useRouter } from 'expo-router';
import { Platform, View } from 'react-native';
import { LinkButton } from '@/ui/LinkButton';
import { createStyles, theme } from '@/ui/theme';

function Leave({ title }: { title: string }) {
  const router = useRouter();
  const styles = useStyles();
  return (
    <View style={styles.cancel}>
      <LinkButton title={title} onPress={() => router.back()} />
    </View>
  );
}

/** The header of a form in a stack: it is left with Cancel, not with a back arrow. */
export const formOptions = (title: string) => ({ title, headerBackVisible: false, headerLeft: () => <Leave title="Cancel" /> });

/** The header of a modal that has nothing to lose: it is left with Close. */
export const closeOptions = (title: string) => ({ title, headerBackVisible: false, headerLeft: () => <Leave title="Close" /> });

// Android puts the title right against the left button; iOS centres it.
const useStyles = createStyles(() => ({
  cancel: { marginRight: Platform.OS === 'android' ? theme.spacing.gutter : 0 },
}));
