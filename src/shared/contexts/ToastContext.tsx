import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';

interface ToastContextType {
  toastVisible: boolean;
  toastMessage: string;
  toastIsError: boolean;
  toastShowLoading: boolean;
  toastIsSuccess: boolean;
  showToast: (message: string, isError?: boolean, showLoading?: boolean, isSuccess?: boolean) => void;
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
  const [toastShowLoading, setToastShowLoading] = useState(false);
  const [toastIsSuccess, setToastIsSuccess] = useState(false);

  const showToast = useCallback((message: string, isError: boolean = false, showLoading: boolean = false, isSuccess: boolean = false) => {
    console.log('🎯 ToastContext showToast called with:', { message, isError, showLoading, isSuccess });
    setToastMessage(message);
    setToastIsError(isError);
    setToastShowLoading(showLoading);
    setToastIsSuccess(isSuccess);
    setToastVisible(true);
    console.log('🎯 ToastContext state updated, toastVisible set to true');
  }, []);

  const hideToast = useCallback(() => {
    console.log('🎯 ToastContext hideToast called, setting toastVisible to false');
    setToastVisible(false);
    setToastShowLoading(false);
  }, []);

  const value: ToastContextType = {
    toastVisible,
    toastMessage,
    toastIsError,
    toastShowLoading,
    toastIsSuccess,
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