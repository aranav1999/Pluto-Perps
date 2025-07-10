import { useEffect, useState } from 'react';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';

export const usePrefetchStatus = () => {
  const [isPrefetching, setIsPrefetching] = useState(false);
  const [isDataReady, setIsDataReady] = useState(false);

  useEffect(() => {
    const checkStatus = () => {
      const prefetchedData = dataPrefetchService.getPrefetchedData();
      setIsDataReady(prefetchedData.isReady);
      
      // If data is not ready, we assume prefetching is happening
      // This is a simple heuristic - in a more complex app you might want more sophisticated state tracking
      setIsPrefetching(!prefetchedData.isReady);
    };

    // Initial check
    checkStatus();

    // Check every 500ms if data is not ready yet
    const interval = setInterval(() => {
      if (!isDataReady) {
        checkStatus();
      }
    }, 500);

    return () => clearInterval(interval);
  }, [isDataReady]);

  return {
    isPrefetching,
    isDataReady,
  };
}; 