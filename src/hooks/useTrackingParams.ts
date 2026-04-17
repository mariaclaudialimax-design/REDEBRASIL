import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { persistTrackingParamsFromUrl } from '@/src/lib/tracking';

export function useTrackingParams() {
  const location = useLocation();

  useEffect(() => {
    persistTrackingParamsFromUrl(location.search);
  }, [location.search]);
}
