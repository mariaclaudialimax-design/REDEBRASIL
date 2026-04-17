import { useEffect, useState } from 'react';
import { ensureTrackingIdentity, getKnownVisitorId } from '@/src/lib/tracking';

export function useVisitorId() {
  const [visitorId, setVisitorId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return getKnownVisitorId();
  });

  useEffect(() => {
    let cancelled = false;

    void ensureTrackingIdentity()
      .then((identity) => {
        if (!cancelled) setVisitorId(identity.visitorId);
      })
      .catch(() => {
        // ignore tracking bootstrap errors
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return visitorId;
}
