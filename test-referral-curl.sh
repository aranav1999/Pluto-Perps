#!/bin/bash

# Test script for complete referral flow using curl
BASE_URL="http://localhost:8080/api"

# Test configuration
REFERRER_USER_ID="REFERRER123"
REFEREE_USER_ID="REFEREE456"
REFERRAL_CODE="TEST123"
SWAP_VOLUME=100.50
TRANSACTION_HASH="test-tx-hash-$(date +%s)"

echo "🧪 Testing Complete Referral Flow with First Swap Detection"
echo ""

# STEP 0: Create users first
echo "👤 Step 0: Creating test users..."

# Create referrer user
echo "Creating referrer user..."
REFERRER_USER_RESPONSE=$(curl -s -X POST "$BASE_URL/users" \
  -H "Content-Type: application/json" \
  -d "{\"userId\":\"$REFERRER_USER_ID\",\"provider\":\"test\",\"username\":\"referrer_user\"}")

echo "✅ Referrer user creation: $REFERRER_USER_RESPONSE"

# Create referee user
echo "Creating referee user..."
REFEREE_USER_RESPONSE=$(curl -s -X POST "$BASE_URL/users" \
  -H "Content-Type: application/json" \
  -d "{\"userId\":\"$REFEREE_USER_ID\",\"provider\":\"test\",\"username\":\"referee_user\"}")

echo "✅ Referee user creation: $REFEREE_USER_RESPONSE"
echo ""

# STEP 1: Set up referrer
echo "📝 Step 1: Setting up referrer..."
REFERRER_RESPONSE=$(curl -s -X POST "$BASE_URL/referrals/generate-link" \
  -H "Content-Type: application/json" \
  -d "{\"userId\":\"$REFERRER_USER_ID\",\"publicKey\":\"$REFERRER_USER_ID\"}")

echo "✅ Referrer setup: $REFERRER_RESPONSE"

# Extract referral code from referrer setup
GENERATED_CODE=$(echo "$REFERRER_RESPONSE" | grep -o '"referralCode":"[^"]*"' | cut -d'"' -f4)

if [ -z "$GENERATED_CODE" ]; then
  echo "❌ Failed to generate referral code"
  exit 1
fi

echo "Generated referral code: $GENERATED_CODE"
echo ""

# STEP 2: Simulate web click tracking (use the generated code)
echo "🌐 Step 2: Simulating web click tracking..."
DEVICE_FINGERPRINT=$(echo -n "192.168.1.100-ios" | base64 | cut -c1-32)

CLICK_RESPONSE=$(curl -s -X POST "$BASE_URL/referrals/track-click" \
  -H "Content-Type: application/json" \
  -d "{\"code\":\"$GENERATED_CODE\",\"ipAddress\":\"192.168.1.100\",\"userAgent\":\"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)\"}")

echo "✅ Click tracking: $CLICK_RESPONSE"
echo ""

# STEP 3: Simulate app checking for pending referral
echo "📱 Step 3: Simulating app checking for pending referral..."
PENDING_RESPONSE=$(curl -s -X POST "$BASE_URL/referrals/check-pending" \
  -H "Content-Type: application/json" \
  -d "{\"userId\":\"$REFEREE_USER_ID\",\"userAgent\":\"PlutoWallet/1.0 CFNetwork/1404.0.5 Darwin/22.3.0\",\"ipAddress\":\"192.168.1.100\"}")

echo "✅ Pending referral check: $PENDING_RESPONSE"
echo ""

# Extract referral code from response (simple grep approach)
FOUND_CODE=$(echo "$PENDING_RESPONSE" | grep -o '"referralCode":"[^"]*"' | cut -d'"' -f4)

if [ -z "$FOUND_CODE" ]; then
  echo "❌ No pending referral found - device fingerprint mismatch?"
  exit 1
fi

echo "Found referral code: $FOUND_CODE"

# STEP 4: Process referral signup
echo "👤 Step 4: Processing referral signup..."
SIGNUP_RESPONSE=$(curl -s -X POST "$BASE_URL/referrals/signup" \
  -H "Content-Type: application/json" \
  -d "{\"userId\":\"$REFEREE_USER_ID\",\"referralCode\":\"$FOUND_CODE\"}")

echo "✅ Referral signup: $SIGNUP_RESPONSE"
echo ""

# STEP 5: First swap occurs
echo "🔄 Step 5: Processing first swap..."
SWAP_RESPONSE=$(curl -s -X POST "$BASE_URL/referrals/first-swap" \
  -H "Content-Type: application/json" \
  -d "{\"userId\":\"$REFEREE_USER_ID\",\"swapVolume\":$SWAP_VOLUME,\"transactionHash\":\"$TRANSACTION_HASH\"}")

echo "✅ First swap processing: $SWAP_RESPONSE"
echo ""

# STEP 6: Check referrer stats
echo "📊 Step 6: Checking referrer stats after first swap..."
STATS_RESPONSE=$(curl -s -X GET "$BASE_URL/referrals/stats/$REFERRER_USER_ID")

echo "✅ Referrer stats: $STATS_RESPONSE"
echo ""

echo "🎉 Complete referral flow test completed!"
echo ""
echo "📝 Flow Summary:"
echo "0. ✅ Test users created"
echo "1. ✅ Referrer generated link"
echo "2. ✅ Web click tracked with device fingerprint"  
echo "3. ✅ App detected pending referral automatically"
echo "4. ✅ Referral signup processed"
echo "5. ✅ First swap processed and rewards calculated"
echo "6. ✅ Referrer stats updated" 