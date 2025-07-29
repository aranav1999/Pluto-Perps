-- Migration: Ensure only one active push token per user
-- This prevents duplicate active tokens for the same user across all devices

-- Drop the existing device-specific unique constraint
DROP INDEX IF EXISTS idx_push_tokens_user_device_unique;

-- Create new unique constraint: only one active token per user (regardless of device)
CREATE UNIQUE INDEX IF NOT EXISTS idx_push_tokens_user_active_unique 
ON push_tokens(user_id) 
WHERE is_active = TRUE;

-- Add comment explaining the new constraint
COMMENT ON INDEX idx_push_tokens_user_active_unique IS 'Ensures each user can only have one active push token at a time';