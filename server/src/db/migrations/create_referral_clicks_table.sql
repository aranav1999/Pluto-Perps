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