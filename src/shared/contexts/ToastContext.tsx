import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';

interface ToastContextType {
  toastVisible: boolean;
  toastMessage: string;
  toastIsError: boolean;
  toastIsSuccess: boolean;
  toastMarketLogo?: string;
  showToast: (message: string, isError?: boolean, isSuccess?: boolean, marketLogo?: string) => void;
  hideToast: () => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

interface ToastProviderProps {
  children: ReactNode;
}

export const ToastProvider: React.FC<ToastProviderProps> = ({ children }) => {
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastIsError, setToastIsError] = useState(false);
  const [toastIsSuccess, setToastIsSuccess] = useState(false);
  const [toastMarketLogo, setToastMarketLogo] = useState<string | undefined>(undefined);

  const showToast = useCallback((message: string, isError: boolean = false, isSuccess: boolean = false, marketLogo?: string) => {
    console.log('🎯 ToastContext showToast called with:', { message, isError, isSuccess, marketLogo });
    setToastMessage(message);
    setToastIsError(isError);
    setToastIsSuccess(isSuccess);
    setToastMarketLogo(marketLogo);
    setToastVisible(true);
    console.log('🎯 ToastContext state updated, toastVisible set to true');
  }, []);

  const hideToast = useCallback(() => {
    console.log('🎯 ToastContext hideToast called, setting toastVisible to false');
    setToastVisible(false);
    setToastMarketLogo(undefined);
  }, []);

  const value: ToastContextType = {
    toastVisible,
    toastMessage,
    toastIsError,
    toastIsSuccess,
    toastMarketLogo,
    showToast,
    hideToast,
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