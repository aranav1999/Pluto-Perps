#!/usr/bin/env node

/**
 * Authentication System Test Script
 * 
 * This script tests the complete authentication flow:
 * 1. Nonce generation
 * 2. Message signing simulation
 * 3. JWT authentication
 * 4. Protected endpoint access
 * 5. Token refresh
 * 
 * Run with: node test-auth.js
 */

const axios = require('axios');
const crypto = require('crypto');

const SERVER_URL = process.env.SERVER_URL || 'http://localhost:8080';

// Test configuration
const TEST_CONFIG = {
  walletAddress: 'HYFjr2SfQSgCN1PGsJzDqxLB1fkPk7p3AXAS7VYyCG4F', // Test wallet address
  provider: 'privy',
  nonce: '',
  message: '',
  signature: 'test-signature-placeholder', // In real implementation, this would be a wallet signature
  tokens: {
    accessToken: null,
    refreshToken: null
  }
};

// Test results tracking
const TEST_RESULTS = {
  nonceGeneration: false,
  authentication: false,
  protectedEndpoint: false,
  tokenRefresh: false,
  errors: []
};

/**
 * Generate test signature (placeholder for real wallet signature)
 */
function generateTestSignature(message) {
  // In a real test, this would use a test wallet to sign the message
  // For now, we'll use a hash of the message as a placeholder
  return crypto.createHash('sha256').update(message).digest('hex');
}

/**
 * Test 1: Generate authentication nonce
 */
async function testNonceGeneration() {
  console.log('\n🧪 Test 1: Nonce Generation');
  
  try {
    const response = await axios.post(`${SERVER_URL}/api/auth/generate-nonce`, {
      walletAddress: TEST_CONFIG.walletAddress
    });
    
    if (response.data.success && response.data.nonce && response.data.message) {
      TEST_CONFIG.nonce = response.data.nonce;
      TEST_CONFIG.message = response.data.message;
      TEST_CONFIG.signature = generateTestSignature(response.data.message);
      
      console.log('✅ Nonce generated successfully');
      console.log(`   Nonce: ${TEST_CONFIG.nonce.substring(0, 16)}...`);
      console.log(`   Message length: ${TEST_CONFIG.message.length} chars`);
      
      TEST_RESULTS.nonceGeneration = true;
    } else {
      throw new Error('Invalid response format');
    }
  } catch (error) {
    console.log('❌ Nonce generation failed');
    console.log(`   Error: ${error.response?.data?.error || error.message}`);
    TEST_RESULTS.errors.push(`Nonce generation: ${error.message}`);
  }
}

/**
 * Test 2: JWT Authentication
 */
async function testAuthentication() {
  console.log('\n🧪 Test 2: JWT Authentication');
  
  if (!TEST_CONFIG.nonce) {
    console.log('❌ Skipping - nonce generation failed');
    return;
  }
  
  try {
    const response = await axios.post(`${SERVER_URL}/api/auth/authenticate`, {
      walletAddress: TEST_CONFIG.walletAddress,
      signature: TEST_CONFIG.signature,
      message: TEST_CONFIG.message,
      nonce: TEST_CONFIG.nonce,
      provider: TEST_CONFIG.provider
    });
    
    if (response.data.success && response.data.accessToken && response.data.refreshToken) {
      TEST_CONFIG.tokens.accessToken = response.data.accessToken;
      TEST_CONFIG.tokens.refreshToken = response.data.refreshToken;
      
      console.log('✅ JWT authentication successful');
      console.log(`   Access token: ${response.data.accessToken.substring(0, 20)}...`);
      console.log(`   Expires in: ${response.data.expiresIn} seconds`);
      
      TEST_RESULTS.authentication = true;
    } else {
      throw new Error('Invalid authentication response');
    }
  } catch (error) {
    console.log('❌ JWT authentication failed');
    console.log(`   Error: ${error.response?.data?.error || error.message}`);
    
    // For testing purposes, if signature verification fails (expected with placeholder),
    // we'll note it but continue with other tests
    if (error.response?.data?.code === 'INVALID_SIGNATURE') {
      console.log('   Note: Expected failure due to placeholder signature in test');
    }
    
    TEST_RESULTS.errors.push(`Authentication: ${error.response?.data?.error || error.message}`);
  }
}

/**
 * Test 3: Access protected endpoint
 */
async function testProtectedEndpoint() {
  console.log('\n🧪 Test 3: Protected Endpoint Access');
  
  if (!TEST_CONFIG.tokens.accessToken) {
    console.log('❌ Skipping - authentication failed');
    return;
  }
  
  try {
    const response = await axios.get(`${SERVER_URL}/api/profile?userId=${TEST_CONFIG.walletAddress}`, {
      headers: {
        'Authorization': `Bearer ${TEST_CONFIG.tokens.accessToken}`
      }
    });
    
    console.log('✅ Protected endpoint access successful');
    console.log(`   Response: ${response.data.success ? 'Success' : 'Error'}`);
    
    TEST_RESULTS.protectedEndpoint = true;
  } catch (error) {
    console.log('❌ Protected endpoint access failed');
    console.log(`   Status: ${error.response?.status}`);
    console.log(`   Error: ${error.response?.data?.error || error.message}`);
    TEST_RESULTS.errors.push(`Protected endpoint: ${error.response?.data?.error || error.message}`);
  }
}

/**
 * Test 4: Token refresh
 */
async function testTokenRefresh() {
  console.log('\n🧪 Test 4: Token Refresh');
  
  if (!TEST_CONFIG.tokens.refreshToken) {
    console.log('❌ Skipping - no refresh token available');
    return;
  }
  
  try {
    const response = await axios.post(`${SERVER_URL}/api/auth/refresh`, {
      refreshToken: TEST_CONFIG.tokens.refreshToken
    });
    
    if (response.data.success && response.data.accessToken) {
      console.log('✅ Token refresh successful');
      console.log(`   New access token: ${response.data.accessToken.substring(0, 20)}...`);
      
      TEST_RESULTS.tokenRefresh = true;
    } else {
      throw new Error('Invalid refresh response');
    }
  } catch (error) {
    console.log('❌ Token refresh failed');
    console.log(`   Error: ${error.response?.data?.error || error.message}`);
    TEST_RESULTS.errors.push(`Token refresh: ${error.response?.data?.error || error.message}`);
  }
}

/**
 * Test 5: Authentication verification
 */
async function testTokenVerification() {
  console.log('\n🧪 Test 5: Token Verification');
  
  if (!TEST_CONFIG.tokens.accessToken) {
    console.log('❌ Skipping - no access token available');
    return;
  }
  
  try {
    const response = await axios.get(`${SERVER_URL}/api/auth/verify`, {
      headers: {
        'Authorization': `Bearer ${TEST_CONFIG.tokens.accessToken}`
      }
    });
    
    if (response.data.success && response.data.user) {
      console.log('✅ Token verification successful');
      console.log(`   Wallet: ${response.data.user.walletAddress}`);
      console.log(`   Provider: ${response.data.user.provider}`);
      console.log(`   Permissions: ${response.data.user.permissions?.length || 0}`);
    } else {
      throw new Error('Invalid verification response');
    }
  } catch (error) {
    console.log('❌ Token verification failed');
    console.log(`   Error: ${error.response?.data?.error || error.message}`);
    TEST_RESULTS.errors.push(`Token verification: ${error.response?.data?.error || error.message}`);
  }
}

/**
 * Test server health and basic connectivity
 */
async function testServerHealth() {
  console.log('\n🧪 Preliminary: Server Health Check');
  
  try {
    const response = await axios.get(`${SERVER_URL}/api/auth/verify`);
    // We expect this to fail with 401, which means the server is running
    console.log('❌ Unexpected response - server may not have auth middleware');
  } catch (error) {
    if (error.response?.status === 401) {
      console.log('✅ Server is running with authentication middleware');
    } else {
      console.log(`❌ Server health check failed: ${error.message}`);
      throw error;
    }
  }
}

/**
 * Print test summary
 */
function printSummary() {
  console.log('\n' + '='.repeat(50));
  console.log('🧪 AUTHENTICATION TEST SUMMARY');
  console.log('='.repeat(50));
  
  const tests = [
    { name: 'Nonce Generation', passed: TEST_RESULTS.nonceGeneration },
    { name: 'JWT Authentication', passed: TEST_RESULTS.authentication },
    { name: 'Protected Endpoint', passed: TEST_RESULTS.protectedEndpoint },
    { name: 'Token Refresh', passed: TEST_RESULTS.tokenRefresh },
  ];
  
  let passedTests = 0;
  
  tests.forEach(test => {
    const status = test.passed ? '✅ PASS' : '❌ FAIL';
    console.log(`${status} - ${test.name}`);
    if (test.passed) passedTests++;
  });
  
  console.log(`\nResults: ${passedTests}/${tests.length} tests passed`);
  
  if (TEST_RESULTS.errors.length > 0) {
    console.log('\n❌ Errors encountered:');
    TEST_RESULTS.errors.forEach(error => {
      console.log(`   - ${error}`);
    });
  }
  
  console.log('\n📝 Notes:');
  console.log('   - This test uses placeholder signatures');
  console.log('   - Real implementation requires actual wallet signing');
  console.log('   - Some failures are expected without proper wallet integration');
  console.log('='.repeat(50));
}

/**
 * Main test execution
 */
async function runTests() {
  console.log('🚀 Starting Pluto Wallet Authentication Tests');
  console.log(`📡 Server: ${SERVER_URL}`);
  console.log(`🔑 Test Wallet: ${TEST_CONFIG.walletAddress}`);
  
  try {
    await testServerHealth();
    await testNonceGeneration();
    await testAuthentication();
    await testProtectedEndpoint();
    await testTokenRefresh();
    await testTokenVerification();
  } catch (error) {
    console.error('\n💥 Test execution failed:', error.message);
  }
  
  printSummary();
}

// Run tests if script is executed directly
if (require.main === module) {
  runTests().catch(console.error);
}

module.exports = {
  runTests,
  TEST_CONFIG,
  TEST_RESULTS
};