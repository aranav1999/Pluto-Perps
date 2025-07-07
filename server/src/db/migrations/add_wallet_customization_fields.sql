-- Migration: Add wallet customization fields to users table
-- Description: Adds wallet_name and wallet_emoji columns to allow users to customize their wallet display

ALTER TABLE users 
ADD COLUMN IF NOT EXISTS wallet_name VARCHAR(20),
ADD COLUMN IF NOT EXISTS wallet_emoji VARCHAR(10);

-- Set default values for existing users
UPDATE users 
SET wallet_name = 'My Wallet', 
    wallet_emoji = '😀' 
WHERE wallet_name IS NULL OR wallet_emoji IS NULL; 