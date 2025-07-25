-- Migration: Create push_tokens table for Expo push notifications
-- This table stores user push tokens for sending notifications

CREATE TABLE IF NOT EXISTS push_tokens (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  push_token TEXT NOT NULL,
  device_platform TEXT NOT NULL CHECK (device_platform IN ('android', 'ios')),
  device_id TEXT,
  app_version TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_push_tokens_user_id ON push_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_push_tokens_push_token ON push_tokens(push_token);
CREATE INDEX IF NOT EXISTS idx_push_tokens_active ON push_tokens(is_active);
CREATE INDEX IF NOT EXISTS idx_push_tokens_device_platform ON push_tokens(device_platform);

-- Create unique constraint to prevent duplicate active tokens per user per device
CREATE UNIQUE INDEX IF NOT EXISTS idx_push_tokens_user_device_unique 
ON push_tokens(user_id, device_id) 
WHERE is_active = TRUE;

-- Add foreign key constraint to users table
ALTER TABLE push_tokens 
ADD CONSTRAINT fk_push_tokens_user_id 
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- Create function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_push_tokens_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to automatically update updated_at on row updates
CREATE TRIGGER trigger_push_tokens_updated_at
    BEFORE UPDATE ON push_tokens
    FOR EACH ROW
    EXECUTE FUNCTION update_push_tokens_updated_at();

-- Add comments explaining the table purpose
COMMENT ON TABLE push_tokens IS 'Storage for Expo push tokens to enable push notifications to users';
COMMENT ON COLUMN push_tokens.user_id IS 'Foreign key reference to users table';
COMMENT ON COLUMN push_tokens.push_token IS 'Expo push token for sending notifications';
COMMENT ON COLUMN push_tokens.device_platform IS 'Device platform (android/ios)';
COMMENT ON COLUMN push_tokens.device_id IS 'Unique device identifier to prevent duplicate tokens';
COMMENT ON COLUMN push_tokens.is_active IS 'Whether this token is currently active (handles token rotation)';