-- Create drift_account_transactions table for deposit/withdraw history
CREATE TABLE IF NOT EXISTS drift_account_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Account references (matching drift_accounts pattern)
  wallet_address TEXT NOT NULL,
  drift_account_address TEXT NOT NULL,
  
  -- Transaction details (minimal)
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('deposit', 'withdraw')),
  amount_usdc NUMERIC NOT NULL, -- Always in USDC, converted if needed
  transaction_signature TEXT NOT NULL UNIQUE,
  
  -- Source token info (for reference only)
  source_token_symbol TEXT, -- Original token if different from USDC
  source_amount NUMERIC, -- Original amount before conversion
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_drift_account_transactions_wallet_address ON drift_account_transactions(wallet_address);
CREATE INDEX IF NOT EXISTS idx_drift_account_transactions_drift_account_address ON drift_account_transactions(drift_account_address);
CREATE INDEX IF NOT EXISTS idx_drift_account_transactions_type ON drift_account_transactions(transaction_type);
CREATE INDEX IF NOT EXISTS idx_drift_account_transactions_created_at ON drift_account_transactions(created_at);
CREATE INDEX IF NOT EXISTS idx_drift_account_transactions_signature ON drift_account_transactions(transaction_signature);

-- Create composite index for efficient wallet + drift account queries
CREATE INDEX IF NOT EXISTS idx_drift_account_transactions_wallet_drift ON drift_account_transactions(wallet_address, drift_account_address);

-- Create composite index for history queries (wallet + type + timestamp)
CREATE INDEX IF NOT EXISTS idx_drift_account_transactions_history ON drift_account_transactions(wallet_address, transaction_type, created_at DESC);
