#!/usr/bin/env node

// Use built-in fetch (Node.js 18+)

const SERVER_URL = 'http://localhost:8080';

// Test data
const TEST_DATA = {
  referralCode: '6C06C9',
  testIP: '192.168.1.100',
  webUserAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  appUserAgent: 'PlutoWallet/1.0 CFNetwork/1404.0.5 Darwin/22.3.0',
  testUserId: `test-user-${Date.now()}`
};

// Simulate device fingerprint generation (server-side logic)
function generateDeviceFingerprint(userAgent, ipAddress) {
  // Enhanced OS detection for both web and native app user agents
  const deviceOS = (userAgent.includes('iPhone') || userAgent.includes('iPad') || 
                   userAgent.includes('Darwin') || userAgent.includes('CFNetwork')) ? 'ios' : 
                  userAgent.includes('Android') ? 'android' : 'other';
  return Buffer.from(`${ipAddress}-${deviceOS}`).toString('base64').substring(0, 32);
}

async function testStep(stepName, testFunction) {
  console.log(`\n🧪 Testing: ${stepName}`);
  console.log('─'.repeat(50));
  try {
    await testFunction();
    console.log(`✅ ${stepName} - PASSED`);
  } catch (error) {
    console.log(`❌ ${stepName} - FAILED:`, error.message);
    return false;
  }
  return true;
}

async function step1_validateReferralCode() {
  const response = await fetch(`${SERVER_URL}/api/referrals/validate/${TEST_DATA.referralCode}`);
  const data = await response.json();
  
  if (!data.success || !data.valid) {
    throw new Error(`Referral code ${TEST_DATA.referralCode} is not valid`);
  }
  
  console.log(`📝 Referral code: ${TEST_DATA.referralCode}`);
  console.log(`👤 Referrer ID: ${data.referrerId}`);
}

async function step2_simulateWebClick() {
  const webFingerprint = generateDeviceFingerprint(TEST_DATA.webUserAgent, TEST_DATA.testIP);
  console.log(`🌐 Web User-Agent: ${TEST_DATA.webUserAgent.substring(0, 50)}...`);
  console.log(`🔍 Web Fingerprint: ${webFingerprint}`);
  
  const response = await fetch(`${SERVER_URL}/api/referrals/track-click`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      code: TEST_DATA.referralCode,
      userAgent: TEST_DATA.webUserAgent,
      ipAddress: TEST_DATA.testIP
    }),
  });

  const data = await response.json();
  
  if (!data.success) {
    throw new Error(`Web click tracking failed: ${data.error}`);
  }
  
  console.log(`✅ Device fingerprint stored: ${data.deviceFingerprint}`);
}

async function step3_simulateAppCheck() {
  const appFingerprint = generateDeviceFingerprint(TEST_DATA.appUserAgent, TEST_DATA.testIP);
  console.log(`📱 App User-Agent: ${TEST_DATA.appUserAgent}`);
  console.log(`🔍 App Fingerprint: ${appFingerprint}`);
  
  const response = await fetch(`${SERVER_URL}/api/referrals/check-pending`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': TEST_DATA.appUserAgent,
      'X-Forwarded-For': TEST_DATA.testIP,
    },
    body: JSON.stringify({
      userId: TEST_DATA.testUserId
    }),
  });

  const data = await response.json();
  
  console.log(`📊 Check result:`, data);
  
  if (!data.success) {
    throw new Error(`Pending referral check failed: ${data.error}`);
  }
  
  if (!data.found) {
    throw new Error('No pending referral found - device fingerprint mismatch!');
  }
  
  if (data.referralCode !== TEST_DATA.referralCode) {
    throw new Error(`Wrong referral code found: ${data.referralCode} vs ${TEST_DATA.referralCode}`);
  }
  
  console.log(`✅ Found referral: ${data.referralCode}`);
  console.log(`🔧 Processed: ${data.processed}`);
  console.log(`💬 Message: ${data.message}`);
}

async function step4_createTestUser() {
  console.log(`👤 Creating test user: ${TEST_DATA.testUserId}`);
  
  const response = await fetch(`${SERVER_URL}/api/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      id: TEST_DATA.testUserId,
      username: `test_${Date.now()}`,
      provider: 'test',
    }),
  });

  // Check if user creation endpoint exists
  if (response.status === 404) {
    console.log(`⚠️  User creation endpoint not available - this is expected`);
    console.log(`📝 In real app, user gets created during wallet connection`);
    return;
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(`User creation failed: ${data.error || 'Unknown error'}`);
  }
  
  console.log(`✅ Test user created successfully`);
}

async function step5_testFingerprintMatching() {
  console.log('\n🔍 DEVICE FINGERPRINT ANALYSIS:');
  console.log('─'.repeat(50));
  
  const webFingerprint = generateDeviceFingerprint(TEST_DATA.webUserAgent, TEST_DATA.testIP);
  const appFingerprint = generateDeviceFingerprint(TEST_DATA.appUserAgent, TEST_DATA.testIP);
  
  console.log(`Web fingerprint: ${webFingerprint}`);
  console.log(`App fingerprint: ${appFingerprint}`);
  console.log(`Match: ${webFingerprint === appFingerprint ? '✅ YES' : '❌ NO'}`);
  
  if (webFingerprint !== appFingerprint) {
    throw new Error('Device fingerprints do not match! This is the core issue.');
  }
  
  console.log('\n🔍 FINGERPRINT BREAKDOWN:');
  console.log(`IP Address: ${TEST_DATA.testIP}`);
  console.log(`Web OS Detection: ${TEST_DATA.webUserAgent.includes('iPhone') ? 'ios' : 'other'}`);
  console.log(`App OS Detection: ${TEST_DATA.appUserAgent.includes('iPhone') ? 'ios' : 'other'}`);
}

async function runCompleteTest() {
  console.log('🚀 REFERRAL SYSTEM DRY RUN TEST');
  console.log('='.repeat(60));
  console.log(`Test User ID: ${TEST_DATA.testUserId}`);
  console.log(`Server: ${SERVER_URL}`);
  
  const steps = [
    ['Validate Referral Code', step1_validateReferralCode],
    ['Simulate Web Click (Store Fingerprint)', step2_simulateWebClick],
    ['Test Fingerprint Matching Logic', step5_testFingerprintMatching],
    ['Simulate App Check (Find Fingerprint)', step3_simulateAppCheck],
    ['Create Test User (Optional)', step4_createTestUser],
  ];
  
  let passedSteps = 0;
  
  for (const [stepName, stepFunction] of steps) {
    const passed = await testStep(stepName, stepFunction);
    if (passed) passedSteps++;
  }
  
  console.log('\n' + '='.repeat(60));
  console.log(`📊 TEST RESULTS: ${passedSteps}/${steps.length} steps passed`);
  
  if (passedSteps === steps.length) {
    console.log('🎉 ALL TESTS PASSED! Your referral system is working correctly!');
  } else {
    console.log('⚠️  Some tests failed. Check the errors above.');
  }
}

// Run the test
runCompleteTest().catch(error => {
  console.error('\n💥 Test script failed:', error);
  process.exit(1);
}); 