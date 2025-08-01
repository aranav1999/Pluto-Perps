# Database Migration Instructions

Run the following SQL statements in your Supabase SQL Editor:

## 0_setup_execute_sql_function.sql
```sql
-- Create a function that can execute arbitrary SQL
-- This needs to be run by a superuser/admin in Supabase
CREATE OR REPLACE FUNCTION execute_sql(sql_string TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER -- This runs with the privileges of the function creator
AS $$
BEGIN
  EXECUTE sql_string;
  RETURN jsonb_build_object('success', true);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object(
    'success', false,
    'error', SQLERRM,
    'detail', SQLSTATE
  );
END;
$$; 
```

## create_referral_clicks_table.sql
```sql
-- Migration: Create referral_clicks table for TestFlight compatibility
-- This table stores temporary click data to automatically match users when they sign up

CREATE TABLE IF NOT EXISTS referral_clicks (
  id SERIAL PRIMARY KEY,
  referral_code VARCHAR(10) NOT NULL,
  device_fingerprint VARCHAR(50) NOT NULL,
  ip_address VARCHAR(45),
  user_agent TEXT,
  clicked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_referral_clicks_device_fingerprint ON referral_clicks(device_fingerprint);
CREATE INDEX IF NOT EXISTS idx_referral_clicks_expires_at ON referral_clicks(expires_at);
CREATE INDEX IF NOT EXISTS idx_referral_clicks_referral_code ON referral_clicks(referral_code);

-- Add foreign key constraint to referral_links table
ALTER TABLE referral_clicks 
ADD CONSTRAINT fk_referral_clicks_code 
FOREIGN KEY (referral_code) REFERENCES referral_links(code) ON DELETE CASCADE;

-- Add comment explaining the table purpose
COMMENT ON TABLE referral_clicks IS 'Temporary storage for referral link clicks to enable automatic matching for TestFlight users';
COMMENT ON COLUMN referral_clicks.device_fingerprint IS 'Base64 encoded fingerprint of IP + User-Agent for matching';
COMMENT ON COLUMN referral_clicks.expires_at IS 'Click data expires after 24 hours to prevent stale matches'; 
```

## create_tokens_table.sql
```sql
-- Create tokens table
CREATE TABLE IF NOT EXISTS tokens (
  id UUID PRIMARY KEY,
  address TEXT NOT NULL,
  name TEXT NOT NULL,
  symbol TEXT NOT NULL,
  logo_uri TEXT,
  creator_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  initial_price DECIMAL NOT NULL,
  current_price DECIMAL,
  price_change_24h DECIMAL,
  total_supply TEXT NOT NULL,
  holders INTEGER,
  protocol_type TEXT NOT NULL CHECK (protocol_type IN ('pumpfun', 'raydium', 'tokenmill', 'meteora'))
);

-- Create index on creator_id for faster lookup
CREATE INDEX IF NOT EXISTS tokens_creator_id_idx ON tokens(creator_id);

-- Add RLS policies
ALTER TABLE tokens ENABLE ROW LEVEL SECURITY;

-- Allow anyone to read tokens
CREATE POLICY tokens_read_policy ON tokens
  FOR SELECT
  USING (true);

-- Only allow the creator to update or delete their own tokens
CREATE POLICY tokens_update_policy ON tokens
  FOR UPDATE
  USING (auth.uid()::text = creator_id);

CREATE POLICY tokens_delete_policy ON tokens
  FOR DELETE
  USING (auth.uid()::text = creator_id);

-- Only allow authenticated users to insert tokens (and must set creator_id to their user ID)
CREATE POLICY tokens_insert_policy ON tokens
  FOR INSERT
  WITH CHECK (auth.uid()::text = creator_id);

-- Add a function to update current_price and price_change_24h
CREATE OR REPLACE FUNCTION update_token_prices()
RETURNS TRIGGER AS $$
BEGIN
  -- Calculate price change percentage
  IF OLD.current_price IS NOT NULL AND NEW.current_price IS NOT NULL AND OLD.current_price > 0 THEN
    NEW.price_change_24h := ((NEW.current_price - OLD.current_price) / OLD.current_price) * 100;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create a trigger to update price_change_24h whenever current_price is updated
CREATE TRIGGER update_token_prices_trigger
BEFORE UPDATE ON tokens
FOR EACH ROW
WHEN (OLD.current_price IS DISTINCT FROM NEW.current_price)
EXECUTE FUNCTION update_token_prices(); 
```

## create_users_table.sql
```sql
-- Create users table if it doesn't exist
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  provider TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login TIMESTAMPTZ NOT NULL,
  profile_pic_url TEXT,
  description TEXT
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS users_username_idx ON users(username);
CREATE INDEX IF NOT EXISTS users_provider_idx ON users(provider); 
```

## create_drift_accounts_table.sql
```sql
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
```

## create_position_history_table.sql
```sql
-- Create position_history table for tracking closed perps positions with PnL
CREATE TABLE IF NOT EXISTS position_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wallet_address TEXT NOT NULL,
  market_index INTEGER NOT NULL,
  market_symbol TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('LONG', 'SHORT')),
  entry_price DECIMAL NOT NULL,
  close_price DECIMAL NOT NULL,
  size DECIMAL NOT NULL,
  leverage DECIMAL NOT NULL,
  realized_pnl DECIMAL NOT NULL,
  opened_at TIMESTAMPTZ NOT NULL,
  closed_at TIMESTAMPTZ NOT NULL,
  close_transaction_signature TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_position_history_user_id ON position_history(user_id);
CREATE INDEX IF NOT EXISTS idx_position_history_wallet_address ON position_history(wallet_address);
CREATE INDEX IF NOT EXISTS idx_position_history_market_index ON position_history(market_index);
CREATE INDEX IF NOT EXISTS idx_position_history_closed_at ON position_history(closed_at);
CREATE INDEX IF NOT EXISTS idx_position_history_direction ON position_history(direction);

-- Add RLS policies
ALTER TABLE position_history ENABLE ROW LEVEL SECURITY;

-- Allow users to read their own position history
CREATE POLICY position_history_read_policy ON position_history
  FOR SELECT
  USING (auth.uid()::text = user_id);

-- Allow users to insert their own position history
CREATE POLICY position_history_insert_policy ON position_history
  FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);
```

