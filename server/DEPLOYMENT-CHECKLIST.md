# Pluto Wallet Authentication System - Deployment Checklist

## 🚀 Pre-Deployment Security Checklist

### 1. Environment Configuration ✅

#### Required Environment Variables
- [ ] `JWT_SECRET` - Set to 32+ character random string
- [ ] `JWT_REFRESH_SECRET` - Set to 32+ character random string (different from JWT_SECRET)
- [ ] `NODE_ENV=production`
- [ ] `CORS_ORIGIN` - Set to specific allowed origins (NOT *)
- [ ] `DEV_BYPASS_AUTH=false` (or unset entirely)

#### Example Production .env
```bash
JWT_SECRET=aB3dE6gH9jK2mN5pR8tU1wZ4yC7fI0lO3qS6vY9bE2hK5nQ8tW1zA4dG7jM0pS3v
JWT_REFRESH_SECRET=xY9wV2uT5rP0oL3iH6gF9dA2sZ5nM8kJ1bE4hC7yQ0tW3zA6vU9rO2lI5hG8fD
NODE_ENV=production
CORS_ORIGIN=https://app.plutowallet.io,https://plutomobile.app
DEV_BYPASS_AUTH=false
```

### 2. Security Configuration ✅

#### JWT Configuration
- [ ] Access token expiry: 15 minutes ✅
- [ ] Refresh token expiry: 7 days ✅
- [ ] Signature verification enabled ✅
- [ ] Proper issuer/audience claims ✅

#### Rate Limiting
- [ ] Authentication: 10 attempts / 15 minutes ✅
- [ ] API General: 100 requests / minute ✅
- [ ] Sensitive operations: 5 requests / 5 minutes ✅

#### Security Headers
- [ ] Helmet middleware active ✅
- [ ] CORS properly configured ✅
- [ ] Compression enabled ✅
- [ ] Trust proxy configured ✅

### 3. Database Security ✅

#### Supabase Configuration
- [ ] Row Level Security (RLS) enabled on user tables
- [ ] Proper auth policies configured
- [ ] Database connection secured

#### Data Protection
- [ ] User data encrypted at rest
- [ ] Sensitive operations logged
- [ ] Personal information properly handled

## 🔧 Installation Steps

### 1. Install Dependencies
```bash
cd server
npm install

# Verify all auth dependencies are present
npm list | grep -E "(jsonwebtoken|tweetnacl|bs58|helmet|express-rate-limit)"
```

### 2. Run Security Validation
```bash
# Check JWT secrets are properly configured
node -e "
const config = require('./src/config/security');
const validation = config.validateSecurityConfig();
if (!validation.valid) {
  console.error('❌ Security validation failed:');
  validation.errors.forEach(e => console.error('  -', e));
  process.exit(1);
} else {
  console.log('✅ Security configuration valid');
}
"
```

### 3. Test Authentication System
```bash
# Start server
npm run dev

# In another terminal, run auth tests
node test-auth.js

# Expected results:
# - Nonce generation: ✅ PASS
# - Server health: ✅ PASS
# - JWT structure: ✅ PASS (may fail auth due to test signature)
```

## 🚨 Critical Security Warnings

### ⚠️ NEVER DO THIS IN PRODUCTION:
```bash
# ❌ DANGEROUS - Never set these in production
DEV_BYPASS_AUTH=true
DEBUG_MODE=true
JWT_SECRET=insecure-key
CORS_ORIGIN=*
```

### ✅ Production Best Practices:
```bash
# ✅ SECURE - Always use in production
NODE_ENV=production
DEV_BYPASS_AUTH=false
JWT_SECRET=<32-char-random-string>
CORS_ORIGIN=https://your-domain.com
AUDIT_LOG_ENABLED=true
```

## 📊 Monitoring & Verification

### 1. Health Check Endpoints
```bash
# Basic server health (should return 401 - means auth is working)
curl -X GET https://your-server.com/api/auth/verify

# CORS check
curl -H "Origin: https://your-frontend.com" -X GET https://your-server.com/api/auth/verify

# Rate limiting check (run multiple times)
for i in {1..15}; do curl -X POST https://your-server.com/api/auth/generate-nonce; done
```

### 2. Security Headers Verification
```bash
# Check security headers are present
curl -I https://your-server.com/api/auth/verify

# Should include:
# X-Content-Type-Options: nosniff
# X-Frame-Options: DENY  
# X-XSS-Protection: 1; mode=block
# Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
```

### 3. Audit Log Verification
```bash
# Check audit logs are being created
ls -la server/logs/

# Should show:
# audit.log - Authentication events
# error.log - Error logging (if configured)
```

## 🎯 Deployment Steps

### 1. Pre-Deployment Testing
```bash
# Run full test suite
npm test

# Run authentication tests
node test-auth.js

# Check for TypeScript errors
npm run build

# Security vulnerability check
npm audit
```

### 2. Environment Setup
```bash
# Copy environment template
cp .env.example .env.production

# Generate secure JWT secrets (32+ characters each)
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('JWT_REFRESH_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"

# Update CORS origins
echo "CORS_ORIGIN=https://your-production-domain.com" >> .env.production
```

### 3. Database Preparation
```bash
# Run migrations
npm run migrate

# Verify tables exist
node -e "
const supabase = require('./src/db/supabase');
supabase.from('users').select('count').then(r => console.log('✅ Users table:', r.count));
"
```

### 4. Deploy to Production
```bash
# Build application
npm run build

# Start production server
NODE_ENV=production npm start

# Verify deployment
curl -f https://your-server.com/api/auth/verify || echo "❌ Deployment failed"
```

## 🧪 Post-Deployment Verification

### 1. Authentication Flow Test
```bash
# Test complete flow with production server
SERVER_URL=https://your-server.com node test-auth.js
```

### 2. Load Testing (Optional)
```bash
# Install artillery for load testing
npm install -g artillery

# Create load test config
cat > auth-load-test.yml << EOF
config:
  target: 'https://your-server.com'
  phases:
    - duration: 60
      arrivalRate: 10
scenarios:
  - name: 'Auth endpoint test'
    requests:
      - post:
          url: '/api/auth/generate-nonce'
          json:
            walletAddress: 'HYFjr2SfQSgCN1PGsJzDqxLB1fkPk7p3AXAS7VYyCG4F'
EOF

# Run load test
artillery run auth-load-test.yml
```

### 3. Security Scan
```bash
# Use security scanning tools
npm install -g retire
retire --js --node

# Check for known vulnerabilities
npm audit --audit-level=moderate
```

## 🔄 Rollback Plan

### If Issues Occur:
1. **Immediate Rollback**:
   - Revert to previous deployment
   - Disable auth middleware temporarily: Set `DEV_BYPASS_AUTH=true`
   - Monitor error logs

2. **Gradual Re-enable**:
   - Fix identified issues
   - Re-deploy with auth disabled
   - Enable auth middleware gradually
   - Monitor success rates

3. **Emergency Bypass** (Last Resort):
   ```bash
   # Only in extreme emergency - removes all auth
   # DO NOT USE unless absolutely necessary
   export DEV_BYPASS_AUTH=true
   pm2 restart pluto-server
   ```

## 📋 Sign-off Checklist

### Technical Lead Review
- [ ] All environment variables configured correctly
- [ ] Security configuration validated
- [ ] JWT secrets are secure (32+ chars, properly random)
- [ ] CORS origins restricted appropriately
- [ ] Rate limiting configured and tested
- [ ] Audit logging enabled and functional
- [ ] Error handling comprehensive
- [ ] Test suite passing

### Security Review  
- [ ] Authentication flow security verified
- [ ] Authorization controls working correctly
- [ ] Sensitive operations properly protected
- [ ] Input validation comprehensive
- [ ] SQL injection protections active
- [ ] XSS protections enabled
- [ ] Security headers configured

### Operations Review
- [ ] Monitoring configured
- [ ] Alerting set up for auth failures
- [ ] Log retention configured  
- [ ] Backup procedures tested
- [ ] Rollback plan documented and tested
- [ ] Performance metrics baseline established

---

## ✅ Deployment Approval

**Date**: _______________  
**Deployed By**: _______________  
**Reviewed By**: _______________  
**Environment**: _______________  

**Notes**: 
_________________________________________________
_________________________________________________

🚀 **Ready for Production Deployment** 

---

*This checklist ensures the Pluto Wallet authentication system is deployed securely and operates reliably in production.*