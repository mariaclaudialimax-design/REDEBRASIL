import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { setCookie, getUrlParam } from '@/src/lib/tracking';

export function useTrackingParams() {
  const location = useLocation();

  useEffect(() => {
    const params = ['gclid', 'fbclid', 'utm_source', 'utm_campaign', 'utm_medium', 'utm_content'];
    
    params.forEach(param => {
      const value = getUrlParam(param);
      if (value) {
        setCookie(param, value);
      }
    });
  }, [location]);
}
