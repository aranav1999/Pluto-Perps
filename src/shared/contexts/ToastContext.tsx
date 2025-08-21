import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { ToastItem } from '@/shared/components/MultiToastManager';

interface ToastContextType {
  // ✅ LEGACY: Keep existing single toast props for backward compatibility
  toastVisible: boolean;
  toastMessage: string;
  toastIsError: boolean;
  toastIsSuccess: boolean;
  toastMarketLogo?: string;
  showToast: (message: string, isError?: boolean, isSuccess?: boolean, marketLogo?: string) => void;
  hideToast: () => void;
  
  // ✅ NEW: Multi-toast support
  toasts: ToastItem[];
  addToast: (message: string, isError?: boolean, isSuccess?: boolean, marketLogo?: string, priority?: 'high' | 'normal' | 'low') => string;
  removeToast: (id: string) => void;
  clearAllToasts: () => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

interface ToastProviderProps {
  children: ReactNode;
}

export const ToastProvider: React.FC<ToastProviderProps> = ({ children }) => {
  // ✅ LEGACY: Keep existing single toast state for backward compatibility
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastIsError, setToastIsError] = useState(false);
  const [toastIsSuccess, setToastIsSuccess] = useState(false);
  const [toastMarketLogo, setToastMarketLogo] = useState<string | undefined>(undefined);

  // ✅ NEW: Multi-toast state
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // ✅ NEW: addToast - creates a new toast and adds to queue
  const addToast = useCallback((
    message: string, 
    isError: boolean = false, 
    isSuccess: boolean = false, 
    marketLogo?: string, 
    priority: 'high' | 'normal' | 'low' = 'normal'
  ): string => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const newToast: ToastItem = {
      id,
      message,
      isError,
      isSuccess,
      marketLogo,
      priority,
      autoHide: true,
      duration: isError ? 7000 : 5000, // Errors stay longer
      timestamp: Date.now(),
    };

    console.log('🎯 Adding new toast to queue:', newToast);
    
    setToasts(prev => {
      // Remove duplicates (same message + type)
      const filtered = prev.filter(toast => 
        !(toast.message === message && toast.isError === isError && toast.isSuccess === isSuccess)
      );
      
      // Add new toast to the beginning
      return [newToast, ...filtered];
    });

    return id;
  }, []);

  // ✅ LEGACY: showToast - now adds to multi-toast queue AND updates legacy state
  const showToast = useCallback((message: string, isError: boolean = false, isSuccess: boolean = false, marketLogo?: string) => {
    console.log('🎯 ToastContext showToast called with:', { message, isError, isSuccess, marketLogo });
    
    // Update legacy state for backward compatibility
    setToastMessage(message);
    setToastIsError(isError);
    setToastIsSuccess(isSuccess);
    setToastMarketLogo(marketLogo);
    setToastVisible(true);
    
    // Add to multi-toast queue
    const toastId = addToast(message, isError, isSuccess, marketLogo, isError ? 'high' : 'normal');
    
    console.log('🎯 ToastContext state updated, toastVisible set to true, toast added to queue:', toastId);
  }, [addToast]);

  // ✅ NEW: removeToast - removes toast from queue and syncs legacy state
  const removeToast = useCallback((id: string) => {
    console.log('🗑️ Removing toast from queue:', id);
    setToasts(prev => {
      const filtered = prev.filter(toast => toast.id !== id);
      
      // ✅ SYNC: If removing the current legacy toast, clear legacy state
      const removedToast = prev.find(toast => toast.id === id);
      if (removedToast && removedToast.message === toastMessage) {
        setToastVisible(false);
        setToastMarketLogo(undefined);
      }
      
      return filtered;
    });
  }, [toastMessage]);

  // ✅ NEW: clearAllToasts - clears entire queue and legacy state
  const clearAllToasts = useCallback(() => {
    console.log('🗑️ Clearing all toasts from queue');
    setToasts([]);
    // ✅ SYNC: Also clear legacy state
    setToastVisible(false);
    setToastMarketLogo(undefined);
  }, []);

  // ✅ LEGACY: hideToast - now also removes from multi-toast queue
  const hideToast = useCallback(() => {
    console.log('🎯 ToastContext hideToast called, setting toastVisible to false');
    setToastVisible(false);
    setToastMarketLogo(undefined);
    
    // Also remove the most recent toast from queue if it matches current legacy toast
    setToasts(prev => {
      if (prev.length > 0 && prev[0].message === toastMessage) {
        return prev.slice(1);
      }
      return prev;
    });
  }, [toastMessage]);

  const value: ToastContextType = {
    // Legacy props
    toastVisible,
    toastMessage,
    toastIsError,
    toastIsSuccess,
    toastMarketLogo,
    showToast,
    hideToast,
    
    // ✅ NEW: Multi-toast props
    toasts,
    addToast,
    removeToast,
    clearAllToasts,
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextType => {
  const context = useContext(ToastContext);
  if (context === undefined) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};