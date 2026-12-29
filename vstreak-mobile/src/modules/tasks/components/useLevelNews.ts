// A new level is said once. The highest one already said is kept on the phone, for each user.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { Level } from '@/core/xp/levels';

const keyOf = (userId: string) => `tasks.level.${userId}`;
// A phone that cannot store it says nothing, or says it again.
const keep = (userId: string, from: number) => void AsyncStorage.setItem(keyOf(userId), String(from)).catch(() => undefined);

export function useLevelNews(userId: string | undefined, level: Level | undefined) {
  // The threshold of the highest level said, with whose it is. Null until it has been read.
  const [said, setSaid] = useState<{ userId: string; from: number } | null>(null);
  const from = level?.from;

  useEffect(() => {
    if (!userId || from === undefined) return;
    let stale = false;
    void AsyncStorage.getItem(keyOf(userId)).then(
      (stored) => {
        if (stale) return;
        // The first time, the level is taken as known: it was not reached just now.
        if (stored === null) keep(userId, from);
        setSaid({ userId, from: stored === null ? from : Number(stored) });
      },
      () => undefined,
    );
    return () => {
      stale = true;
    };
  }, [userId, from]);

  const news = level && said && said.userId === userId && level.from > said.from ? level : null;
  return {
    news,
    dismiss: () => {
      if (!news || !userId) return;
      setSaid({ userId, from: news.from });
      keep(userId, news.from);
    },
  };
}
