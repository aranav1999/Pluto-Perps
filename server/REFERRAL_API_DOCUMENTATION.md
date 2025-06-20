# Referral System API Documentation

## Overview

This document describes the complete referral system API endpoints for the Pluto Wallet backend. The system includes referral links, mystery boxes, social sharing, and notifications.

## Base URL

```
https://your-api-domain.com/api
```

## Authentication

All endpoints require user authentication. Include the user's credentials in request headers as per your existing authentication system.

---

## Referral Endpoints

### 1. Generate Referral Link

**POST** `/referrals/generate-link`

Generate a unique referral link for a user based on their public key.

**Request Body:**

```json
{
  "userId": "string",
  "publicKey": "string"
}
```

**Response:**

```json
{
  "success": true,
  "referralLink": "https://pluto-wallet.com/invite/A1B2C3",
  "referralCode": "A1B2C3"
}
```

### 2. Validate Referral Code

**GET** `/referrals/validate/:code`

Validate a referral code and check if it's still active.

**Response:**

```json
{
  "success": true,
  "valid": true,
  "expired": false,
  "referrerId": "user123",
  "message": "Valid referral code"
}
```

### 3. Process Referral Signup

**POST** `/referrals/signup`

Process a new user signup with a referral code.

**Request Body:**

```json
{
  "userId": "string",
  "referralCode": "string"
}
```

**Response:**

```json
{
  "success": true,
  "referral": {
    "id": "referral_uuid",
    "referrer_id": "referrer_user_id",
    "referred_user_id": "new_user_id",
    "status": "pending"
  },
  "message": "Referral processed successfully"
}
```

### 4. Process First Swap

**POST** `/referrals/first-swap`

Process a user's first swap to unlock mystery box and trigger referrer rewards.

**Request Body:**

```json
{
  "userId": "string",
  "swapVolume": 100.5,
  "transactionHash": "string"
}
```

**Response:**

```json
{
  "success": true,
  "mysteryBox": {
    "id": "box_uuid",
    "amount": 15.5,
    "rarity_tier": "medium",
    "unlocked_at": "2024-01-01T12:00:00Z"
  },
  "referrerReward": 30.15,
  "message": "First swap processed successfully"
}
```

### 5. Get User Referral Stats

**GET** `/referrals/stats/:userId`

Get comprehensive referral statistics for a user.

**Response:**

```json
{
  "success": true,
  "stats": {
    "user_id": "string",
    "total_referrals": 5,
    "active_referrals": 3,
    "completed_referrals": 2,
    "total_rewards_earned": 125.75,
    "current_tier": "Silver",
    "next_tier": "Gold",
    "referrals_to_next_tier": 5,
    "referralLink": "https://pluto-wallet.com/invite/A1B2C3",
    "referralCode": "A1B2C3"
  }
}
```

### 6. Get Referral History

**GET** `/referrals/history/:userId?page=1&limit=20`

Get paginated referral history for a user.

**Response:**

```json
{
  "success": true,
  "history": [
    {
      "id": "referral_uuid",
      "referred_user_id": "user456",
      "signup_date": "2024-01-01T12:00:00Z",
      "first_swap_date": "2024-01-02T12:00:00Z",
      "first_swap_volume": 50.0,
      "referrer_reward_amount": 15.0,
      "status": "completed"
    }
  ],
  "pagination": {
    "currentPage": 1,
    "totalPages": 3,
    "totalItems": 45,
    "itemsPerPage": 20
  }
}
```

---

## Mystery Box Endpoints

### 7. Get User Mystery Boxes

**GET** `/referrals/mystery-boxes/:userId?includeUnlocked=true`

Get all mystery boxes for a user.

**Response:**

```json
{
  "success": true,
  "mysteryBoxes": [
    {
      "id": "box_uuid",
      "box_type": "first_swap",
      "amount": 25.5,
      "currency": "SEND",
      "rarity_tier": "large",
      "unlocked_at": "2024-01-01T12:00:00Z",
      "claimed_at": null,
      "created_at": "2024-01-01T10:00:00Z"
    }
  ],
  "totalUnclaimed": 45.75
}
```

This completes the comprehensive referral system API documentation.
