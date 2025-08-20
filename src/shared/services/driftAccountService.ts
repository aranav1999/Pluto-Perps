import { FinalAuthApiService } from './finalAuthApiService';

export interface DriftAccountResponse {
  success: boolean;
  hasAnyAccount: boolean;
  data?: any[];
  error?: string;
}

/**
 * Fetch drift account status from server
 * This provides the persistent server-side account status
 * Used to determine if BalanceSection should be shown
 */
export async function fetchDriftAccountStatus(walletAddress: string): Promise<DriftAccountResponse> {
  try {
    console.log(`[DriftAccountService] Fetching account status for wallet: ${walletAddress.substring(0, 8)}...`);
    
    const response = await FinalAuthApiService.get(`/api/drift/account/${walletAddress}`);
    const data = response.data;
    
    if (data.success) {
      console.log(`[DriftAccountService] Successfully fetched account status:`, {
        hasAnyAccount: data.hasAnyAccount,
        accountCount: data.data?.length || 0
      });
      
      return {
        success: true,
        hasAnyAccount: data.hasAnyAccount || false,
        data: data.data
      };
    } else {
      console.error('[DriftAccountService] Server returned error:', data.error);
      return {
        success: false,
        hasAnyAccount: false,
        error: data.error || 'Unknown server error'
      };
    }
  } catch (error: any) {
    console.error('[DriftAccountService] Network error:', error);
    return {
      success: false,
      hasAnyAccount: false,
      error: error.message || 'Network error'
    };
  }
}