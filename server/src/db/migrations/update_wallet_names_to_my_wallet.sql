-- Migration: Update all "Wallet 1" names to "My Wallet"
-- This migration updates existing users who have the default "Wallet 1" name

UPDATE users 
SET wallet_name = 'My Wallet' 
WHERE wallet_name = 'Wallet 1' OR wallet_name IS NULL;

-- Also update any records that might have been set to NULL to use the new default
UPDATE users 
SET wallet_name = 'My Wallet' 
WHERE wallet_name IS NULL; 