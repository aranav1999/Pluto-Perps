# Invite Code System Implementation

## Overview
This document describes the implementation of the invite code system that requires users to enter a valid invite code after successful login before accessing the main application.

## System Components

### 1. Database Table
- **Table**: `invite_codes`
- **Columns**:
  - `id` (UUID, Primary Key)
  - `code` (Text, Unique, 8-character alphanumeric)
  - `is_used` (Boolean, default false)
  - `used_by` (Text, nullable - wallet address)
  - `used_at` (Timestamp, nullable)
  - `created_at` (Timestamp, default now())

### 2. Backend Components
- **Controller**: `server/src/controllers/inviteCodeController.ts`
- **Routes**: `server/src/routes/inviteCodeRoutes.ts`
- **Endpoints**:
  - `POST /api/invite/validate` - Validate and mark invite code as used
  - `GET /api/invite/stats` - Get invite code statistics (admin)
  - `GET /api/invite/check-usage` - Check if wallet has used an invite code

### 3. Frontend Components
- **Screen**: `src/screens/Common/invite-code-screen/InviteCodeScreen.tsx`
- **Styles**: `src/screens/Common/invite-code-screen/InviteCodeScreen.styles.ts`
- **Navigation**: Added to `RootNavigator.tsx` with proper routing

## User Flow

1. User logs in successfully via `LoginScreen`
2. System checks if user's wallet has already used an invite code
3. If **already used**: Navigate directly to `MainTabs` (HomeScreen)
4. If **not used**: Navigate to `InviteCodeScreen`
5. User enters 8-character invite code
6. System validates code and marks as used
7. User is navigated to `MainTabs` (HomeScreen)

## Edge Cases Handled

### Backend Validation
1. **Missing Fields**: Both `code` and `walletAddress` are required
2. **Invalid Code Format**: Must be exactly 8 alphanumeric characters
3. **Invalid Wallet Format**: Basic Solana address validation
4. **Code Not Found**: Returns user-friendly error message
5. **Code Already Used**: Prevents reuse of expired codes
6. **Wallet Already Used Code**: Each wallet can only use one invite code
7. **Database Errors**: Proper error handling for connection issues
8. **Race Conditions**: Atomic operations prevent double-usage
9. **Input Sanitization**: Uppercase conversion and character filtering

### Frontend Validation
1. **Input Formatting**: Auto-uppercase, max 8 characters, alphanumeric only
2. **Real-time Validation**: Clear errors when user types
3. **Network Errors**: Handle connection failures gracefully
4. **Loading States**: Show loading indicators during API calls
5. **Success Animation**: Smooth transition after successful validation
6. **Auto-focus**: Input field focuses automatically
7. **Keyboard Handling**: Submit on enter key
8. **Error Messages**: User-friendly error messages
9. **Navigation Blocking**: Disable back navigation during validation

### Navigation Edge Cases
1. **Already Logged In**: Check invite status before navigation
2. **Network Failure**: Default to invite screen if check fails
3. **Missing Wallet Address**: Proper error handling
4. **Navigation Stack**: Reset navigation stack properly
5. **Screen Focus**: Handle app backgrounding/foregrounding

## Security Features

### Backend Security
1. **Input Validation**: Strict format validation
2. **SQL Injection Prevention**: Parameterized queries
3. **Rate Limiting**: Can be added to validation endpoint
4. **Error Information Disclosure**: Generic error messages
5. **Database Constraints**: Unique constraints prevent duplicates

### Frontend Security
1. **Input Sanitization**: Remove invalid characters
2. **Secure Storage**: No sensitive data stored locally
3. **HTTPS Only**: All API calls over secure connection
4. **Error Handling**: No sensitive information exposed

## Code Generation

### Invite Code Script
- **File**: `server/generate-invite-codes.js`
- **Function**: Generates 1000 unique 8-character codes
- **Output**: SQL INSERT statements in batches
- **Verification**: Includes count verification query

### Running Code Generation
```bash
cd server
node generate-invite-codes.js > invite_codes.sql
```

## API Documentation

### POST /api/invite/validate
**Purpose**: Validate an invite code and mark it as used

**Request Body**:
```json
{
  "code": "ABC12345",
  "walletAddress": "user_wallet_address"
}
```

**Success Response** (200):
```json
{
  "success": true,
  "message": "Invite code validated successfully",
  "data": {
    "code": "ABC12345",
    "validatedAt": "2025-07-21T12:59:50.878Z"
  }
}
```

**Error Responses**:
- **400**: Invalid input, code format, or already used
- **500**: Database or server error

### GET /api/invite/check-usage?walletAddress=xxx
**Purpose**: Check if a wallet has already used an invite code

**Success Response** (200):
```json
{
  "success": true,
  "data": {
    "hasUsedInviteCode": true,
    "inviteCode": "ABC12345",
    "usedAt": "2025-07-21T12:59:50.878Z"
  }
}
```

### GET /api/invite/stats
**Purpose**: Get invite code statistics (admin endpoint)

**Success Response** (200):
```json
{
  "success": true,
  "data": {
    "total": 1000,
    "used": 150,
    "available": 850,
    "usagePercentage": 15
  }
}
```

## Testing

### Manual Testing Checklist
- [ ] Valid code validation works
- [ ] Invalid code format rejected
- [ ] Already used code rejected
- [ ] Wallet already used code rejected
- [ ] Network error handling
- [ ] Navigation flow (new user)
- [ ] Navigation flow (existing user)
- [ ] UI input validation
- [ ] Loading states
- [ ] Success animation

### Database Verification
```sql
-- Check total codes
SELECT COUNT(*) FROM invite_codes;

-- Check used codes
SELECT COUNT(*) FROM invite_codes WHERE is_used = true;

-- Check available codes
SELECT COUNT(*) FROM invite_codes WHERE is_used = false;

-- Check codes by wallet
SELECT code, used_by, used_at FROM invite_codes WHERE used_by = 'wallet_address';
```

## Deployment Checklist

### Backend Deployment
- [ ] Database table created
- [ ] Invite codes inserted (1000 codes)
- [ ] Server routes registered
- [ ] Environment variables set

### Frontend Deployment
- [ ] Screen added to navigation
- [ ] Imports properly configured
- [ ] Build process successful
- [ ] Navigation flow tested

## Future Enhancements

1. **Admin Panel**: Web interface for managing invite codes
2. **Bulk Code Generation**: Dynamic code generation
3. **Usage Analytics**: Track invitation patterns
4. **Code Expiration**: Time-based code expiration
5. **Rate Limiting**: API rate limiting implementation
6. **Code Categories**: Different types of invite codes
7. **Referral Integration**: Link with existing referral system

## Troubleshooting

### Common Issues
1. **"Invalid invite code"**: Check code format and database
2. **"Already used"**: Verify code hasn't been used
3. **"Wallet already used"**: Check if wallet used different code
4. **Navigation issues**: Clear app cache and restart
5. **Database connection**: Verify Supabase connection

### Debug Endpoints
- Use `GET /api/invite/stats` to check system status
- Check server logs for detailed error information
- Verify database table structure and data