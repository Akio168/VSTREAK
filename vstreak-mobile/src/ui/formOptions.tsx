import { useRouter } from 'expo-router';
import { LinkButton } from '@/ui/LinkButton';

function Cancel() {
  const router = useRouter();
  return <LinkButton title="Cancel" onPress={() => router.back()} />;
}

/** The header of a form in a stack: it is left with Cancel, not with a back arrow. */
export const formOptions = (title: string) => ({ title, headerBackVisible: false, headerLeft: () => <Cancel /> });
