-- Modify drift_accounts table schema
-- Change user_id to wallet_address and wallet_address to drift_account_address

-- Step 1: Drop existing constraints and indexes
DROP TRIGGER IF EXISTS trigger_drift_accounts_updated_at ON drift_accounts;
DROP INDEX IF EXISTS idx_drift_accounts_user_id;
DROP INDEX IF EXISTS idx_drift_accounts_wallet_address;
DROP INDEX IF EXISTS idx_drift_accounts_exists;

-- Step 2: Drop foreign key constraint
ALTER TABLE drift_accounts DROP CONSTRAINT IF EXISTS drift_accounts_user_id_fkey;

-- Step 3: Rename columns
ALTER TABLE drift_accounts RENAME COLUMN user_id TO wallet_address;
ALTER TABLE drift_accounts RENAME COLUMN wallet_address TO drift_account_address;

-- Step 4: Modify the unique constraint
DROP INDEX IF EXISTS drift_accounts_user_id_wallet_address_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_drift_accounts_unique 
ON drift_accounts(wallet_address, drift_account_address);

-- Step 5: Recreate indexes for performance
CREATE INDEX IF NOT EXISTS idx_drift_accounts_wallet_address ON drift_accounts(wallet_address);
CREATE INDEX IF NOT EXISTS idx_drift_accounts_drift_account_address ON drift_accounts(drift_account_address);
CREATE INDEX IF NOT EXISTS idx_drift_accounts_exists ON drift_accounts(account_exists);

-- Step 6: Recreate the updated_at trigger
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

-- Step 7: Update RLS policies if they exist
DROP POLICY IF EXISTS drift_accounts_read_policy ON drift_accounts;
DROP POLICY IF EXISTS drift_accounts_write_policy ON drift_accounts;

-- Allow users to read/write their own drift accounts based on wallet address
CREATE POLICY drift_accounts_read_policy ON drift_accounts
  FOR SELECT USING (true);  -- Allow all reads for now

CREATE POLICY drift_accounts_write_policy ON drift_accounts
  FOR ALL USING (true);  -- Allow all writes for now

-- Step 8: Add column comments for clarity
COMMENT ON COLUMN drift_accounts.wallet_address IS 'User wallet address (primary identifier)';
COMMENT ON COLUMN drift_accounts.drift_account_address IS 'Drift protocol account address';
COMMENT ON COLUMN drift_accounts.account_exists IS 'Whether the drift account exists and is active';

-- Verification query
SELECT 
  column_name, 
  data_type, 
  is_nullable,
  column_default
FROM information_schema.columns 
WHERE table_name = 'drift_accounts' 
ORDER BY ordinal_position;