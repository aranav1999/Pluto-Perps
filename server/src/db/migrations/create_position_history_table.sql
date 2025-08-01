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

-- Add comments
COMMENT ON TABLE position_history IS 'Stores closed perps positions with final PnL for historical tracking';
COMMENT ON COLUMN position_history.market_index IS 'Drift market index for the position';
COMMENT ON COLUMN position_history.direction IS 'Position direction - LONG or SHORT';
COMMENT ON COLUMN position_history.size IS 'Position size (absolute value of base asset amount)';
COMMENT ON COLUMN position_history.realized_pnl IS 'Final realized PnL when position was closed';
COMMENT ON COLUMN position_history.close_transaction_signature IS 'Transaction signature of the position close';