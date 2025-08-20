# Pluto Wallet Authentication System

## Overview

This document describes the comprehensive JWT-based authentication system implemented for Pluto Wallet, providing enterprise-grade security for all user-specific operations while maintaining seamless UX.

## 🚀 Quick Start

### Prerequisites

1. **Environment Variables** (Server)
```bash
# Copy example environment file
cp server/.env.example server/.env

# Configure required secrets (minimum 32 characters each)
JWT_SECRET=your-super-secret-jwt-key-change-in-production-minimum-32-characters
JWT_REFRESH_SECRET=your-super-secret-refresh-key-change-in-production-minimum-32-characters
```

2. **Install Dependencies**
```bash
# Server dependencies
cd server && npm install

# Frontend dependencies  
cd .. && npm install
```

3. **Start Services**
```bash
# Start server
cd server && npm run dev

# Start mobile app (in separate terminal)
cd .. && npm run dev
```

## 🔐 Authentication Flow

### 1. User Login Process

```mermaid
sequenceDiagram
    participant User as User
    participant App as Mobile App  
    participant Wallet as Wallet Provider
    participant Server as Pluto Server

    User->>App: Login (Google/Apple/Email)
    App->>Wallet: Authenticate with provider
    Wallet-->>App: Wallet address + signing capability

    App->>Server: POST /api/auth/generate-nonce
    Server-->>App: { nonce, message }
    
    App->>Wallet: Sign authentication message
    Wallet-->>App: Signed message
    
    App->>Server: POST /api/auth/authenticate
    Server->>Server: Verify signature
    Server-->>App: { accessToken, refreshToken }
    
    App->>App: Store tokens securely
    App->>Server: API calls with Authorization: Bearer <token>
```

### 2. Token Management

- **Access Token**: 15-minute expiry, used for API requests
- **Refresh Token**: 7-day expiry, used to obtain new access tokens
- **Automatic Refresh**: Handled transparently by frontend services

## 🛡️ Security Features

### JWT Token Structure
```typescript
interface PlutoJWTPayload {
  iss: 'pluto-wallet-server';
  sub: string; // wallet address
  aud: 'pluto-wallet-mobile';
  exp: number; // expiration timestamp
  iat: number; // issued at timestamp
  
  // Pluto-specific claims
  walletAddress: string;
  provider: 'privy' | 'mwa' | 'turnkey';
  sessionId: string;
  permissions: string[];
  
  // Signature verification
  messageHash: string;
  signature: string;
  nonce: string;
}
```

### Security Middleware Stack
1. **Helmet**: Security headers
2. **CORS**: Cross-origin request protection
3. **Rate Limiting**: Per-user and global limits
4. **Authentication**: JWT verification
5. **Authorization**: Permission-based access
6. **Audit Logging**: Security event tracking

### Rate Limiting
- **Authentication**: 10 attempts per 15 minutes
- **API General**: 100 requests per minute per user
- **Sensitive Operations**: 5 requests per 5 minutes
- **External APIs**: 20 requests per minute per user

## 📡 API Endpoints

### Authentication Endpoints
```bash
# Generate nonce for wallet signing
POST /api/auth/generate-nonce
Body: { walletAddress: string }

# Authenticate with wallet signature  
POST /api/auth/authenticate
Body: { walletAddress, signature, message, nonce, provider }

# Refresh access token
POST /api/auth/refresh  
Body: { refreshToken: string }

# Verify current token
GET /api/auth/verify
Headers: Authorization: Bearer <token>

# Logout
POST /api/auth/logout
Body: { refreshToken: string }
```

### Protected Endpoints

#### 🔒 **High Security** (Enhanced Auth Required)
- `DELETE /api/profile/delete-account` - Account deletion
- All financial operations via `/api/drift` and `/api/perps`

#### 🔐 **Medium Security** (Standard Auth Required)
- `GET /api/profile` - User profile access
- `POST /api/profile/updateUsername` - Profile modifications
- `POST /api/profile/updateDescription` - Profile modifications
- `/api/watchlist/*` - User watchlist operations
- `/api/notifications/*` - User notifications
- `/api/wallet/*` - Wallet customization

#### 🔓 **Public Access** (No Auth Required)
- `POST /api/profile/createUser` - User creation during onboarding
- `/api/tokens/*` - Public token data
- `/api/referrals/validate/:code` - Public referral validation
- `/api/invite/*` - Invitation system

## 🔧 Frontend Integration

### AuthApiService Usage
```typescript
import { AuthApiService } from '@/shared/services/authApiService';

// All requests automatically include auth headers
const response = await AuthApiService.get('/api/profile');
const result = await AuthApiService.post('/api/watchlist/add', data);

// Automatic token refresh on 401 responses
// Automatic error handling and re-authentication
```

### Redux Integration
```typescript
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { setAuthTokens, clearAuthTokens } from '@/shared/state/auth/reducer';

// Access auth state
const { isAuthenticated, accessToken } = useAppSelector(state => state.auth);

// Update tokens
dispatch(setAuthTokens({ accessToken, refreshToken, expiresIn }));
```

## 🧪 Testing

### Run Authentication Tests
```bash
# Test server authentication endpoints
cd server && node test-auth.js

# Expected output:
# 🧪 Test 1: Nonce Generation - ✅ PASS
# 🧪 Test 2: JWT Authentication - ❌ FAIL (expected with test signature)
# 🧪 Test 3: Protected Endpoint - ❌ FAIL (dependent on auth)
```

### Manual Testing
```bash
# Test nonce generation
curl -X POST http://localhost:8080/api/auth/generate-nonce \
  -H "Content-Type: application/json" \
  -d '{"walletAddress":"HYFjr2SfQSgCN1PGsJzDqxLB1fkPk7p3AXAS7VYyCG4F"}'

# Test protected endpoint (should return 401)
curl -X GET http://localhost:8080/api/profile?userId=test

# Test with auth header
curl -X GET http://localhost:8080/api/profile?userId=test \
  -H "Authorization: Bearer <your-jwt-token>"
```

## 🚨 Error Handling

### Common Error Codes
```typescript
// Authentication Errors
'AUTH_TOKEN_MISSING'     // No Authorization header
'AUTH_TOKEN_INVALID'     // Invalid/expired token
'INVALID_SIGNATURE'      // Wallet signature verification failed
'INVALID_PROVIDER'       // Unsupported wallet provider

// Authorization Errors  
'PERMISSION_DENIED'      // Insufficient permissions
'USER_OWNERSHIP_VIOLATION' // Accessing other user's data

// Rate Limiting
'AUTH_RATE_LIMIT'        // Too many auth attempts
'API_RATE_LIMIT'         // Too many API requests
'SENSITIVE_RATE_LIMIT'   // Too many sensitive operations
```

### Error Response Format
```typescript
{
  success: false,
  error: "Human-readable error message",
  code: "MACHINE_READABLE_CODE",
  retryAfter?: number // For rate limiting
}
```

## 🔄 Migration from Unauth System

### Phase 1: Infrastructure ✅
- JWT service and middleware implemented
- Authentication endpoints created
- Frontend auth services built

### Phase 2: Progressive Rollout ✅
- Optional auth middleware deployed  
- Critical endpoints protected first
- Gradual enforcement expansion

### Phase 3: Complete Migration ✅
- All user-specific endpoints protected
- Legacy fallbacks removed
- Full audit logging active

## 🛠️ Development Guidelines

### Adding New Protected Endpoints
```typescript
// 1. Apply appropriate middleware
import { requireAuth, requireUserOwnership } from '../middleware/auth';

// 2. Protect the route
router.get('/user-data/:userId', 
  requireAuth,                    // Require valid JWT
  requireUserOwnership('userId'), // Ensure user owns data
  controller.getUserData
);

// 3. Update frontend service
const response = await AuthApiService.get(`/api/user-data/${userId}`);
```

### Security Checklist
- [ ] Environment variables configured
- [ ] JWT secrets are 32+ characters
- [ ] CORS origins restricted in production
- [ ] Rate limiting enabled
- [ ] Audit logging active
- [ ] Error handling comprehensive
- [ ] No DEV_BYPASS_AUTH in production

## 📊 Monitoring

### Key Metrics to Track
- Authentication success/failure rates
- Token refresh frequency
- Rate limit violations
- Permission denied events
- API response times

### Audit Log Events
- User authentication attempts
- Sensitive operations (account deletion, profile changes)
- Permission violations
- Rate limit breaches
- Token refresh events

## 🔮 Future Enhancements

### Planned Features
1. **Multi-Factor Authentication** - Additional security layers
2. **Session Management** - Active session monitoring
3. **Device Fingerprinting** - Suspicious activity detection
4. **Role-Based Permissions** - Granular access control
5. **OAuth2 Integration** - External service authentication

### Performance Optimizations
1. **Token Caching** - Redis-based token storage
2. **Signature Verification** - Hardware security module integration
3. **Rate Limiting** - Distributed rate limiting with Redis
4. **Audit Logging** - Structured logging with ELK stack

---

## 📞 Support

For questions or issues with the authentication system:

1. **Development Issues**: Check logs in `server/logs/audit.log`
2. **Token Problems**: Use `node test-auth.js` for debugging
3. **Security Concerns**: Review security configuration in `server/src/config/security.ts`

Remember: This authentication system provides enterprise-grade security while maintaining the seamless user experience that makes Pluto Wallet special. 🚀