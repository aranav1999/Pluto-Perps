/**
 * Utility functions for parsing and handling transaction simulation errors
 * in a user-friendly way for perps operations
 */

export const parseSimulationError = (error: any, operation: 'deposit' | 'withdraw' = 'deposit'): string => {
  const errorMessage = error?.message || error?.toString() || '';
  
  console.log('🔍 parseSimulationError called with:', {
    operation,
    errorType: typeof error,
    errorConstructor: error?.constructor?.name,
    errorMessage: errorMessage.substring(0, 200) + '...' // First 200 chars for debugging
  });
  
  // Handle Solana simulation errors with program logs
  if (errorMessage.includes('Simulation failed') || errorMessage.includes('Transaction simulation failed')) {
    console.log('🔍 Detected simulation error, parsing logs...');
    
    // Try to extract logs array - handle both single line and multi-line formats
    const logsMatch = errorMessage.match(/Logs:\s*\[([\s\S]*?)\]/);
    if (logsMatch) {
      const logsString = logsMatch[1];
      console.log('📋 Found logs section, length:', logsString.length);
      console.log('📋 Logs content (first 300 chars):', logsString.substring(0, 300));
      
      // Look for the exact "insufficient funds" error from the logs
      // Handle both quoted and unquoted versions
      if (logsString.includes('"Program log: Error: insufficient funds"') || 
          logsString.includes('Program log: Error: insufficient funds')) {
        console.log('💰 Found insufficient funds error in logs');
        return operation === 'deposit' 
          ? 'Insufficient funds in your wallet for this deposit.'
          : 'Insufficient funds in your perps account for this withdrawal.';
      }
      
      // Look for AnchorError patterns first (more specific)
      if (logsString.includes('AnchorError occurred') || logsString.includes('Error Code:')) {
        console.log('🔍 Found AnchorError pattern, parsing...');
        
        // Look for "Error Code: InsufficientCollateral"
        if (logsString.includes('Error Code: InsufficientCollateral') || logsString.includes('InsufficientCollateral')) {
          console.log('💰 Found InsufficientCollateral error');
          return operation === 'withdraw' 
            ? 'Insufficient collateral. Your positions require this collateral as margin. Try withdrawing a smaller amount.'
            : 'Insufficient collateral for this trade. Try reducing your leverage or deposit more funds.';
        }
        
        // Look for other common AnchorError codes
        if (logsString.includes('Error Code: InsufficientFunds') || logsString.includes('InsufficientFunds')) {
          console.log('💰 Found InsufficientFunds error');
          return operation === 'deposit' 
            ? 'Insufficient funds in your wallet for this deposit.'
            : 'Insufficient funds in your perps account for this withdrawal.';
        }
        
        // Look for margin requirement errors
        if (logsString.includes('initial_margin_requirement') || logsString.includes('margin requirement')) {
          console.log('📊 Found margin requirement error');
          return 'Cannot withdraw due to margin requirements. Your positions need this collateral. Try withdrawing a smaller amount.';
        }
      }
      
      // Look for other specific program log errors
      const programErrorPatterns = [
        // Match quoted program log errors
        /"Program log: Error: ([^"]+)"/g,
        // Match unquoted program log errors  
        /Program log: Error: ([^\n,\]]+)/g,
        // Match any program log with error keyword
        /"Program log: ([^"]*(?:error|Error|ERROR)[^"]*)"?/g
      ];
      
      for (const pattern of programErrorPatterns) {
        const matches = [...logsString.matchAll(pattern)];
        for (const match of matches) {
          const programError = match[1]?.trim();
          if (programError) {
            console.log('🎯 Found program error via pattern:', programError);
            
            // Map common program errors to user-friendly messages
            const lowerError = programError.toLowerCase();
            
            if (lowerError.includes('insufficient funds')) {
              console.log('💰 Matched insufficient funds pattern');
              return operation === 'deposit' 
                ? 'Insufficient funds in your wallet for this deposit.'
                : 'Insufficient funds in your perps account for this withdrawal.';
            }
            
            if (lowerError.includes('insufficient balance')) {
              return 'Insufficient balance for this transaction.';
            }
            
            if (lowerError.includes('insufficientcollateral') || lowerError.includes('insufficient collateral')) {
              return operation === 'withdraw' 
                ? 'Insufficient collateral. Your positions require this collateral as margin. Try withdrawing a smaller amount or close some positions first.'
                : 'Insufficient collateral for this trade. Try reducing your leverage or deposit more funds.';
            }
            
            if (lowerError.includes('invalid market')) {
              return 'Invalid market selected. Please try again.';
            }
            
            if (lowerError.includes('market not found')) {
              return 'Market not found. Please try again.';
            }
            
            if (lowerError.includes('user not found')) {
              return operation === 'deposit'
                ? 'Trading account not found. Creating account...'
                : 'Trading account not found. Please create your account first.';
            }
            
            if (lowerError.includes('margin requirement')) {
              return 'Cannot withdraw due to margin requirements. Close positions or reduce leverage first.';
            }
            
            if (lowerError.includes('free collateral')) {
              return 'Insufficient free collateral. Close positions or reduce leverage to withdraw more.';
            }
            
            // Return the program error cleaned up if no specific mapping
            return `Transaction failed: ${programError}`;
          }
        }
      }
      
      // Look for custom program error codes (like 0x1773 = InsufficientCollateral)
      if (logsString.includes('failed: custom program error')) {
        const customErrorMatch = logsString.match(/failed: custom program error: (0x[0-9a-fA-F]+)/);
        if (customErrorMatch) {
          const errorCode = customErrorMatch[1];
          console.log('🎯 Found custom program error code:', errorCode);
          
          // Map common error codes
          switch (errorCode) {
            case '0x1':
              console.log('💰 Error code 0x1 = insufficient funds');
              return operation === 'deposit' 
                ? 'Insufficient funds in your wallet for this deposit.'
                : 'Insufficient funds in your perps account for this withdrawal.';
            case '0x1773':
              console.log('💰 Error code 0x1773 = InsufficientCollateral');
              return operation === 'withdraw' 
                ? 'Insufficient collateral. Your positions require this collateral as margin. Try withdrawing a smaller amount.'
                : 'Insufficient collateral for this trade. Try reducing your leverage or deposit more funds.';
            case '0x0':
              return 'Transaction failed due to invalid account state.';
            default:
              return `Transaction failed with error code: ${errorCode}`;
          }
        }
      }
    } else {
      console.log('⚠️ No logs section found in simulation error');
    }
    
    // If we can't parse the logs, continue with general simulation error handling
    console.log('⚠️ Could not parse specific error from logs, using general patterns');
  }
  
  // Common simulation error patterns (fallback)
  if (errorMessage.toLowerCase().includes('insufficient funds')) {
    console.log('💰 Found insufficient funds in general error message');
    return operation === 'deposit' 
      ? 'Insufficient funds in your wallet for this deposit.'
      : 'Insufficient funds in your perps account for this withdrawal.';
  }
  
  if (errorMessage.includes('Token account not found') || errorMessage.includes('token account')) {
    return 'Token account issue. Please try again or contact support.';
  }
  
  if (errorMessage.includes('slippage') || errorMessage.includes('Slippage')) {
    return 'Price moved too much during transaction. Please try again.';
  }
  
  if (errorMessage.includes('blockhash') || errorMessage.includes('Blockhash')) {
    return 'Transaction expired. Please try again.';
  }
  
  if (errorMessage.includes('simulation failed')) {
    return 'Transaction simulation failed. Please check your balance and try again.';
  }
  
  if (errorMessage.includes('network') || errorMessage.includes('Network')) {
    return 'Network connection issue. Please check your internet and try again.';
  }
  
  if (errorMessage.includes('timeout') || errorMessage.includes('Timeout')) {
    return 'Request timed out. Please try again.';
  }
  
  if (errorMessage.includes('rejected') || errorMessage.includes('denied')) {
    return 'Transaction was rejected. Please try again.';
  }
  
  if (errorMessage.includes('insufficient') && errorMessage.includes('lamports')) {
    return 'Insufficient SOL for transaction fees. Please add more SOL to your wallet.';
  }
  
  if (errorMessage.includes('Market is closed') || errorMessage.includes('market closed')) {
    return 'Market is currently closed. Please try again later.';
  }
  
  if (errorMessage.includes('User account does not exist')) {
    return operation === 'deposit'
      ? 'Trading account not found. Creating account...'
      : 'Trading account not found. Please create your account first.';
  }
  
  // Withdraw-specific errors
  if (operation === 'withdraw') {
    if (errorMessage.includes('margin requirement') || errorMessage.includes('Margin requirement')) {
      return 'Cannot withdraw due to margin requirements. Close positions or reduce leverage first.';
    }
    
    if (errorMessage.includes('free collateral') || errorMessage.includes('Free collateral')) {
      return 'Insufficient free collateral. Close positions or reduce leverage to withdraw more.';
    }
  }
  
  // Return the original error message if no pattern matches, but clean it up
  const cleanError = errorMessage
    .replace(/^Error:\s*/i, '')
    .replace(/^\w+Error:\s*/i, '')
    .replace(/Simulation failed\.\s*Message:\s*/i, '')
    .replace(/Transaction simulation failed:\s*/i, '')
    .trim();
    
  console.log('⚠️ No specific error pattern matched, returning cleaned error:', cleanError.substring(0, 100));
  return cleanError || 'An unexpected error occurred. Please try again.';
};

export const getOperationMessages = (operation: 'deposit' | 'withdraw') => {
  return {
    processing: operation === 'deposit' ? 'Processing deposit...' : 'Processing withdrawal...',
    success: operation === 'deposit' ? 'Deposit successful!' : 'Withdrawal successful!',
    failed: operation === 'deposit' ? 'Deposit failed. Please try again.' : 'Withdrawal failed. Please try again.',
  };
}; 