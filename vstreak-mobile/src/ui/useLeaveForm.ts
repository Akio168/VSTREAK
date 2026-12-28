import { usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

/**
 * Leaving a form: asks before unsaved changes are thrown away, and goes back once after `leave()`.
 * `left` is true from the first call, so that a double press saves once.
 */
export function useLeaveForm(unsaved: boolean): { left: () => boolean; leave: () => void } {
  const router = useRouter();
  const [leaving, setLeaving] = useState<'done' | 'discarded' | null>(null);
  const gone = useRef(false);
  const allowLeaving = usePreventRemove(unsaved && leaving === null, ({ repeat }) => {
    Alert.alert('Discard your changes?', 'They have not been saved.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setLeaving('discarded');
          repeat();
        },
      },
    ]);
  });

  useEffect(() => {
    if (leaving !== 'done') return;
    allowLeaving();
    router.back();
  }, [leaving, allowLeaving, router]);

  return {
    left: () => gone.current,
    leave: () => {
      gone.current = true;
      setLeaving('done');
    },
  };
}
