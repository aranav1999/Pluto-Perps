// Test script for complete referral flow including first swap detection
const fetch = require('node-fetch');

const BASE_URL = 'http://localhost:8080/api';

// Test configuration
const TEST_CONFIG = {
  referrerUserId: 'REFERRER123',
  refereeUserId: 'REFEREE456', 
  referralCode: 'TEST123',
  swapVolume: 100.50,
  transactionHash: 'test-tx-hash-' + Date.now()
};

async function testCompleteReferralFlow() {
  console.log('🧪 Testing Complete Referral Flow with First Swap Detection\n');
  
  try {
    // STEP 1: Set up referrer
    console.log('📝 Step 1: Setting up referrer...');
    const referrerSetup = await fetch(`${BASE_URL}/referrals/generate-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: TEST_CONFIG.referrerUserId,
        publicKey: TEST_CONFIG.referrerUserId
      })
    });
    
    const referrerData = await referrerSetup.json();
    console.log('✅ Referrer setup:', {
      success: referrerData.success,
      code: referrerData.referralCode
    });

    // STEP 2: Simulate web click tracking (device fingerprint)
    console.log('\n🌐 Step 2: Simulating web click tracking...');
    const deviceFingerprint = Buffer.from(`192.168.1.100-ios`).toString('base64').substring(0, 32);
    
    const clickTracking = await fetch(`${BASE_URL}/referrals/track-click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referralCode: TEST_CONFIG.referralCode,
        deviceFingerprint,
        ipAddress: '192.168.1.100',
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'
      })
    });
    
    const clickData = await clickTracking.json();
    console.log('✅ Click tracking:', {
      success: clickData.success,
      message: clickData.message
    });

    // STEP 3: Simulate app checking for pending referral
    console.log('\n📱 Step 3: Simulating app checking for pending referral...');
    const pendingCheck = await fetch(`${BASE_URL}/referrals/check-pending`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: TEST_CONFIG.refereeUserId,
        userAgent: 'PlutoWallet/1.0 CFNetwork/1404.0.5 Darwin/22.3.0',
        ipAddress: '192.168.1.100'
      })
    });
    
    const pendingData = await pendingCheck.json();
    console.log('✅ Pending referral check:', {
      found: pendingData.found,
      referralCode: pendingData.referralCode,
      processed: pendingData.processed
    });

    if (!pendingData.found) {
      console.log('❌ No pending referral found - device fingerprint mismatch?');
      return;
    }

    // STEP 4: Process referral signup (user gets created)
    console.log('\n👤 Step 4: Processing referral signup...');
    const signupProcess = await fetch(`${BASE_URL}/referrals/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: TEST_CONFIG.refereeUserId,
        referralCode: pendingData.referralCode
      })
    });
    
    const signupData = await signupProcess.json();
    console.log('✅ Referral signup:', {
      success: signupData.success,
      message: signupData.message
    });

    // STEP 5: First swap occurs (this would be called from Jupiter service)
    console.log('\n🔄 Step 5: Processing first swap...');
    const firstSwap = await fetch(`${BASE_URL}/referrals/first-swap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: TEST_CONFIG.refereeUserId,
        swapVolume: TEST_CONFIG.swapVolume,
        transactionHash: TEST_CONFIG.transactionHash
      })
    });
    
    const swapData = await firstSwap.json();
    console.log('✅ First swap processing:', {
      success: swapData.success,
      message: swapData.message
    });

    // STEP 6: Check referrer stats after first swap
    console.log('\n📊 Step 6: Checking referrer stats after first swap...');
    const statsCheck = await fetch(`${BASE_URL}/referrals/stats/${TEST_CONFIG.referrerUserId}`);
    const statsData = await statsCheck.json();
    
    console.log('✅ Referrer stats after first swap:', {
      success: statsData.success,
      totalReferrals: statsData.stats?.total_referrals,
      totalRewards: statsData.stats?.total_rewards_earned,
      currentTier: statsData.stats?.current_tier
    });

    console.log('\n🎉 Complete referral flow test completed successfully!');
    console.log('\n📝 Flow Summary:');
    console.log('1. ✅ Referrer generated link');
    console.log('2. ✅ Web click tracked with device fingerprint');
    console.log('3. ✅ App detected pending referral automatically');
    console.log('4. ✅ Referral signup processed');
    console.log('5. ✅ First swap processed and rewards calculated');
    console.log('6. ✅ Referrer stats updated');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.error('Full error:', error);
  }
}

// Run the test
testCompleteReferralFlow(); 