export interface SideDrawerProps {
  isVisible: boolean;
  onClose: () => void;
  onLogout: () => void;
}

export interface ExportWalletDrawerProps {
  isVisible: boolean;
  onClose: () => void;
  translateY: any;
  backdropOpacity: any;
  dragY: any;
  onGestureEvent: any;
  onHandlerStateChange: any;
}

export interface TokenOptionsDrawerProps {
  isVisible: boolean;
  onClose: () => void;
  translateY: any;
  backdropOpacity: any;
  dragY: any;
  onGestureEvent: any;
  onHandlerStateChange: any;
  onLaunchViaPumpFun?: () => void;
  onViewMyTokens?: () => void;
}

export interface ManageWalletDrawerProps {
  isVisible: boolean;
  onClose: () => void;
  onExportWallet?: () => void;
  onDeleteWallet?: () => void;
  onDeletePerpsAccount?: () => void;
}

export interface WalletHeaderProps {
  walletAddress: string | null;
  displayTotalValue: number;
  onCopyAddress: () => void;
  isCopied: boolean;
  copyIconOpacity: any;
  checkIconOpacity: any;
  checkIconScale: any;
  copyIconScale: any;
  buttonBackgroundOpacity: any;
  copyIconRotation: any;
  checkIconRotation: any;
  onClose?: () => void; // Optional close function
}

export interface MenuItemsProps {
  onOpenManageWallet: () => void;
  onNavigateToExplorer: () => void;
  onOpenTokenOptionsDrawer: () => void;
  onLanguageToggle: (value: boolean) => void;
  currentLanguage: string;
  onBiometricToggle: (enabled: boolean) => void;
  isBiometricEnabled: boolean;
  isBiometricSupported: boolean;
  isBiometricTogglePending?: boolean;
  onOpenSettings?: () => void;
  onFAQ?: () => void;
  onInviteFriend?: () => void;
}

export interface SocialLinksProps {
  onReview: () => void;
  onFAQ: () => void;
  onSupport: () => void;
  onSocialLink: (url: string) => void;
  onOpenTwitter?: () => void;
}

export interface DeleteWalletWarningDrawerProps {
  isVisible: boolean;
  onClose: () => void;
  translateY: any;
  backdropOpacity: any;
  dragY: any;
  onGestureEvent: any;
  onHandlerStateChange: any;
  onConfirmDelete: () => void;
} 