import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readBase64, type PreparedPhoto } from '@/core/photos/preparePhoto';
import { requestEstimate, type EstimateResult } from '@/modules/food/estimate';

/**
 * One estimate at a time. `cancel` stops waiting: the server may still finish, and the attempt counts.
 * Nothing is kept in the query or mutation cache.
 */
export function useEstimate() {
  const [running, setRunning] = useState(false);
  // True once the photos are read and the request is out.
  const [sent, setSent] = useState(false);
  // Only the answer to the latest call is passed on.
  const latest = useRef(0);

  useEffect(
    () => () => {
      latest.current += 1;
    },
    [],
  );

  const estimate = useCallback(async (photos: PreparedPhoto[], note: string): Promise<EstimateResult | null> => {
    const mine = (latest.current += 1);
    setRunning(true);
    setSent(false);
    let result: EstimateResult;
    try {
      const data = await Promise.all(photos.map(readBase64));
      if (mine !== latest.current) return null;
      setSent(true);
      result = await requestEstimate(data, note);
    } catch {
      // `requestEstimate` never throws, so a photo could not be read.
      result = { ok: false, reason: 'invalid_request' };
    }
    if (mine !== latest.current) return null;
    setRunning(false);
    return result;
  }, []);

  const cancel = useCallback(() => {
    latest.current += 1;
    setRunning(false);
  }, []);

  return useMemo(() => ({ running, sent, estimate, cancel }), [running, sent, estimate, cancel]);
}
