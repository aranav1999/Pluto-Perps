-- Create drift_accounts table for tracking user drift account status
CREATE TABLE IF NOT EXISTS drift_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wallet_address TEXT NOT NULL,
  account_exists BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  UNIQUE(user_id, wallet_address)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_drift_accounts_user_id ON drift_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_drift_accounts_wallet_address ON drift_accounts(wallet_address);
CREATE INDEX IF NOT EXISTS idx_drift_accounts_exists ON drift_accounts(account_exists);

-- Add RLS policies
ALTER TABLE drift_accounts ENABLE ROW LEVEL SECURITY;

-- Allow users to read their own drift accounts
CREATE POLICY drift_accounts_read_policy ON drift_accounts
  FOR SELECT
  USING (auth.uid()::text = user_id);

-- Allow users to update their own drift accounts
CREATE POLICY drift_accounts_update_policy ON drift_accounts
  FOR ALL
  USING (auth.uid()::text = user_id);

-- Add trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_drift_accounts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_drift_accounts_updated_at
  BEFORE UPDATE ON drift_accounts
  FOR EACH ROW
  EXECUTE FUNCTION update_drift_accounts_updated_at();

-- Add comments
COMMENT ON TABLE drift_accounts IS 'Tracks drift account existence for each user wallet';
COMMENT ON COLUMN drift_accounts.account_exists IS 'Whether the user currently has an active drift account';
COMMENT ON COLUMN drift_accounts.wallet_address IS 'User wallet address associated with the drift account';