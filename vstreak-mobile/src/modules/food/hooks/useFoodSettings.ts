import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { useWriteRecord } from '@/core/offline/writes';
import { supabase } from '@/core/supabase/client';
import type { ClockOptions } from '@/core/useToday';
import { foodKeys } from '@/modules/food/keys';
import { rowToSettings, type SettingsRow } from '@/modules/food/mappers';
import { validateTargets } from '@/modules/food/targets';
import type { FoodSettings } from '@/modules/food/types';

export function useFoodSettings() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: foodKeys.settings(userId),
    enabled: !!userId,
    queryFn: async (): Promise<FoodSettings> => {
      const { data, error } = await supabase
        .from('food_settings')
        .select('kcal_target,protein_target_g,photo_consent_at')
        .eq('user_id', userId!)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return rowToSettings(data as SettingsRow | null);
    },
  });
}

export type SaveTargetsResult = { ok: true } | { ok: false; message: string };

export function useFoodSettingsActions(options?: ClockOptions) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const { mutate: write } = useWriteRecord();
  const userId = session?.user.id;
  const clock = options?.now ?? (() => new Date());

  /** Each write names only its own columns, so saving targets never touches the consent and the other way round. */
  const save = useCallback(
    (uid: string, columns: Partial<SettingsRow>, change: Partial<FoodSettings>) => {
      write({ table: 'food_settings', row: { user_id: uid, ...columns }, onConflict: 'user_id' });
      const queryKey = foodKeys.settings(uid);
      if (queryClient.getQueryData(queryKey) === undefined) return;
      void queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<FoodSettings>(queryKey, (settings) => settings && { ...settings, ...change });
    },
    [queryClient, write],
  );

  const saveTargets = useCallback(
    (kcalTarget: number | null, proteinTargetG: number | null): SaveTargetsResult => {
      if (!userId) return { ok: false, message: 'You are signed out. Sign in again to save your targets.' };
      const problem = validateTargets(kcalTarget, proteinTargetG);
      if (problem) return { ok: false, message: problem };
      save(userId, { kcal_target: kcalTarget, protein_target_g: proteinTargetG }, { kcalTarget, proteinTargetG });
      return { ok: true };
    },
    [userId, save],
  );

  const setPhotoConsent = useCallback(
    (agreed: boolean) => {
      if (!userId) return;
      const photoConsentAt = agreed ? clock().toISOString() : null;
      save(userId, { photo_consent_at: photoConsentAt }, { photoConsentAt });
    },
    [userId, save],
  );

  return useMemo(() => ({ saveTargets, setPhotoConsent }), [saveTargets, setPhotoConsent]);
}
