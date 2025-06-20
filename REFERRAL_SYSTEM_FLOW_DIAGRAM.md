# Pluto Wallet Referral System - Complete Data Flow Diagram

## 🗂️ Database Tables Overview

### Core Tables & Their Purpose

| Table                        | Purpose                                      | Key Data                                                         |
| ---------------------------- | -------------------------------------------- | ---------------------------------------------------------------- |
| **referral_links**           | Stores unique referral links with expiration | `referral_code`, `referrer_id`, `expires_at`                     |
| **referrals**                | Tracks referral relationships & status       | `referrer_id`, `referred_user_id`, `status`, `first_swap_volume` |
| **referral_tiers**           | Defines reward percentage tiers              | `tier_name`, `min_referrals`, `reward_percentage`                |
| **referral_stats**           | Cached user referral statistics              | `total_referrals`, `total_rewards_earned`, `current_tier`        |
| **referral_rewards**         | Individual reward transactions               | `referral_id`, `amount`, `transaction_hash`                      |
| **mystery_boxes**            | Friend rewards & social bonuses              | `user_id`, `box_type`, `amount`, `unlocked_at`, `claimed_at`     |
| **social_shares**            | Twitter sharing verification                 | `user_id`, `post_url`, `verification_status`, `reward_box_id`    |
| **notifications**            | In-app notification system                   | `user_id`, `type_id`, `title`, `message`, `read`                 |
| **notification_types**       | Notification categories                      | `name`, `category`, `display_name`                               |
| **notification_preferences** | User notification settings                   | `user_id`, `type_id`, `in_app_enabled`                           |

---

## 🔄 Complete Referral System Flow

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                           PLUTO WALLET REFERRAL SYSTEM                         │
└─────────────────────────────────────────────────────────────────────────────────┘

┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐
│   USER A         │    │   USER B         │    │   SYSTEM         │
│  (Referrer)      │    │  (Friend)        │    │  (Backend)       │
└──────────────────┘    └──────────────────┘    └──────────────────┘

1️⃣ REFERRAL LINK GENERATION
   ┌─────────────────────────────────────────────────────────────────────┐
   │ User A taps "Invite Friends"                                        │
   │                                                                     │
   │ ┌─────────────┐    Generate 6-digit code    ┌─────────────────────┐ │
   │ │ User A      │───────from public key────────▶│ referral_links      │ │
   │ │ PublicKey   │                               │ • referral_code     │ │
   │ │             │                               │ • referrer_id       │ │
   │ │             │                               │ • expires_at (30d)  │ │
   │ │             │                               │ • is_active: true   │ │
   │ └─────────────┘                               │ • is_active: true   │ │
   │                                               │ • is_active: true   │ │
   │                                               └─────────────────────┘ │
   │                                                                     │
   │ Returns: https://pluto-wallet.com/invite/A1B2C3                     │
   └─────────────────────────────────────────────────────────────────────┘

2️⃣ FRIEND SIGNUP WITH REFERRAL
   ┌─────────────────────────────────────────────────────────────────────┐
   │ User B clicks referral link & signs up                             │
   │                                                                     │
   │ ┌─────────────┐    Validate & Create     ┌─────────────────────────┐ │
   │ │ User B      │────────Referral──────────▶│ referrals               │ │
   │ │ Signup      │                           │ • referrer_id (User A)  │ │
   │ │ Code: A1B2C3│                           │ • referred_user_id (B)  │ │
   │ └─────────────┘                           │ • status: "pending"     │ │
   │                                           │ • signup_date           │ │
   │       │                                   └─────────────────────────┘ │
   │       │                                                             │
   │       │     Auto-create welcome box      ┌─────────────────────────┐ │
   │       └───────────────────────────────────▶│ mystery_boxes           │ │
   │                                           │ • user_id (User B)      │ │
   │                                           │ • box_type: first_swap  │ │
   │                                           │ • unlock_condition      │ │
   │                                           │ • amount: (random)      │ │
   │                                           │ • unlocked_at: null     │ │
   │                                           └─────────────────────────┘ │
   │                                                                     │
   │ ┌─────────────────────────────────────────────────────────────────┐ │
   │ │ 📱 NOTIFICATION TO USER A                                       │ │
   │ │ "Friend Signed Up! They'll unlock rewards after first swap."   │ │
   │ └─────────────────────────────────────────────────────────────────┘ │
   └─────────────────────────────────────────────────────────────────────┘

3️⃣ FRIEND'S FIRST SWAP (UNLOCKS MYSTERY BOX + REFERRER REWARD)
   ┌─────────────────────────────────────────────────────────────────────┐
   │ User B performs first swap (volume: 100 SEND)                      │
   │                                                                     │
   │ ┌─────────────┐                           ┌─────────────────────────┐ │
   │ │ User B      │────Swap Confirmed─────────▶│ referrals               │ │
   │ │ First Swap  │                           │ • first_swap_date ✓     │ │
   │ │ Volume:100  │                           │ • first_swap_volume:100 │ │
   │ └─────────────┘                           │ • status: "active"      │ │
   │                                           └─────────────────────────┘ │
   │                                                                     │
   │ ┌──────────────────────── UNLOCK MYSTERY BOX ──────────────────────┐ │
   │ │                                                                  │ │
   │ │ ┌─────────────────────────┐            ┌────────────────────────┐ │ │
   │ │ │ mystery_boxes           │────────────▶│ User B sees animation  │ │ │
   │ │ │ • unlocked_at: NOW ✓    │            │ "You got 25 SEND!"     │ │ │
   │ │ │ • amount: 25 SEND       │            └────────────────────────┘ │ │
   │ │ │ • claimed_at: null      │                                       │ │
   │ │ └─────────────────────────┘                                       │ │
   │ └──────────────────────────────────────────────────────────────────┘ │
   │                                                                     │
   │ ┌─────────────── CALCULATE REFERRER REWARD ──────────────────────┐  │
   │ │                                                                │  │
   │ │ 1. Check User A's tier:  ┌─────────────────────────────────────┐ │  │
   │ │                          │ referral_stats                      │ │  │
   │ │                          │ • total_referrals: 5               │ │  │
   │ │                          │ • current_tier: "Bronze"           │ │  │
   │ │                          └─────────────────────────────────────┘ │  │
   │ │                                    │                           │  │
   │ │ 2. Get tier percentage:            ▼                           │  │
   │ │                          ┌─────────────────────────────────────┐ │  │
   │ │                          │ referral_tiers                      │ │  │
   │ │                          │ • tier_name: "Bronze"              │ │  │
   │ │                          │ • reward_percentage: 30%           │ │  │
   │ │                          └─────────────────────────────────────┘ │  │
   │ │                                    │                           │  │
   │ │ 3. Calculate: 100 SEND × 30% = 30 SEND reward                 │  │
   │ │                                    ▼                           │  │
   │ │                          ┌─────────────────────────────────────┐ │  │
   │ │                          │ referral_rewards                    │ │  │
   │ │                          │ • referral_id                      │ │  │
   │ │                          │ • amount: 30 SEND                  │ │  │
   │ │                          │ • transaction_hash: pending        │ │  │
   │ │                          └─────────────────────────────────────┘ │  │
   │ └────────────────────────────────────────────────────────────────┘  │
   │                                                                     │
   │ ┌─────────────────────────────────────────────────────────────────┐ │
   │ │ 📱 NOTIFICATIONS                                                │ │
   │ │ User A: "You earned 30 SEND from friend's first swap!"         │ │
   │ │ User B: "Mystery Box unlocked! You got 25 SEND tokens."        │ │
   │ └─────────────────────────────────────────────────────────────────┘ │
   └─────────────────────────────────────────────────────────────────────┘

4️⃣ SOCIAL SHARE BONUS FLOW
   ┌─────────────────────────────────────────────────────────────────────┐
   │ User B shares mystery box screenshot on Twitter/X                   │
   │                                                                     │
   │ ┌─────────────┐    Share Screenshot      ┌─────────────────────────┐ │
   │ │ User B      │─────with hashtag─────────▶│ social_shares           │ │
   │ │ Posts on X  │                          │ • user_id (User B)      │ │
   │ │ Screenshot  │                          │ • mystery_box_id        │ │
   │ │ + hashtag   │                          │ • post_url              │ │
   │ └─────────────┘                          │ • screenshot_hash       │ │
   │                                          │ • status: "pending"     │ │
   │                                          └─────────────────────────┘ │
   │                                                    │                │
   │                                                    ▼                │
   │                              ┌─────────────────────────────────────┐ │
   │                              │ VERIFICATION PROCESS                │ │
   │                              │ 1. Check post exists at URL         │ │
   │                              │ 2. Verify hashtag present           │ │
   │                              │ 3. Check screenshot not duplicate   │ │
   │                              │ 4. Retry up to 3 times if fail     │ │
   │                              └─────────────────────────────────────┘ │
   │                                                    │                │
   │                                           ┌────────▼────────┐       │
   │                                           │   VERIFIED?     │       │
   │                                           └─────────────────┘       │
   │                                              │           │          │
   │                                            YES          NO          │
   │                                              ▼           ▼          │
   │ ┌───────────────────────────────────────────────┐   ┌────────────┐  │
   │ │ CREATE BONUS MYSTERY BOX                      │   │ Mark as    │  │
   │ │                                               │   │ "failed"   │  │
   │ │ ┌─────────────────────────────────────────────┐ │   └────────────┘  │
   │ │ │ mystery_boxes                               │ │                   │
   │ │ │ • user_id (User B)                          │ │                   │
   │ │ │ • box_type: "social_share"                  │ │                   │
   │ │ │ • amount: (smaller random amount)           │ │                   │
   │ │ │ • unlocked_at: NOW (auto-unlocked)          │ │                   │
   │ │ │ • claimed_at: null                          │ │                   │
   │ │ └─────────────────────────────────────────────┘ │                   │
   │ │                                               │                   │
   │ │ ┌─────────────────────────────────────────────┐ │                   │
   │ │ │ social_shares (update)                      │ │                   │
   │ │ │ • verification_status: "verified" ✓         │ │                   │
   │ │ │ • verified_at: NOW                          │ │                   │
   │ │ │ • reward_box_id: [new box id]               │ │                   │
   │ │ └─────────────────────────────────────────────┘ │                   │
   │ └───────────────────────────────────────────────┘                   │
   │                                                                     │
   │ ┌─────────────────────────────────────────────────────────────────┐ │
   │ │ 📱 NOTIFICATION TO USER B                                       │ │
   │ │ "Social share verified! You got a bonus mystery box!"          │ │
   │ └─────────────────────────────────────────────────────────────────┘ │
   └─────────────────────────────────────────────────────────────────────┘

5️⃣ TIER PROGRESSION & STAT UPDATES
   ┌─────────────────────────────────────────────────────────────────────┐
   │ Automatic updates when referrals complete                          │
   │                                                                     │
   │ ┌─────────────────────────────────────────────────────────────────┐ │
   │ │ referral_stats (User A)                                         │ │
   │ │ • total_referrals: 6 → 7                                       │ │
   │ │ • active_referrals: 3 → 4                                      │ │
   │ │ │ completed_referrals: 2 → 3                                   │ │
   │ │ • total_rewards_earned: 125.75 → 155.75                        │ │
   │ │ • current_tier: "Bronze" → check for upgrade                   │ │
   │ │ • referrals_to_next_tier: 3 → 2                                │ │
   │ └─────────────────────────────────────────────────────────────────┘ │
   │                                                                     │
   │ ┌─────────────────────── TIER CHECK ────────────────────────────┐  │
   │ │                                                               │  │
   │ │ ┌─────────────────────────────────────────────────────────────┐ │  │
   │ │ │ referral_tiers                                              │ │  │
   │ │ │ Bronze:    0-9   referrals → 30% reward                    │ │  │
   │ │ │ Silver:   10-29  referrals → 40% reward                    │ │  │
   │ │ │ Gold:     30-59  referrals → 50% reward                    │ │  │
   │ │ │ Platinum: 60+    referrals → 80% reward                    │ │  │
   │ │ └─────────────────────────────────────────────────────────────┘ │  │
   │ │                                                               │  │
   │ │ If User A reaches 10 referrals → Upgrade to Silver!          │  │
   │ │ Next friend's swap will earn 40% instead of 30%              │  │
   │ └───────────────────────────────────────────────────────────────┘  │
   └─────────────────────────────────────────────────────────────────────┘
```

---

## 🔍 Detailed Table Relationships

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│ referral_links  │────▶│ referrals       │────▶│ referral_rewards│
│ • referral_code │     │ • referrer_id   │     │ • amount        │
│ • referrer_id   │     │ • referred_id   │     │ • tx_hash       │
│ • expires_at    │     │ • swap_volume   │     └─────────────────┘
└─────────────────┘     │ • status        │              │
                        └─────────────────┘              │
                                 │                       │
                                 ▼                       ▼
                        ┌─────────────────┐     ┌─────────────────┐
                        │ mystery_boxes   │     │ referral_stats  │
                        │ • user_id       │     │ • total_rewards │
                        │ • box_type      │     │ • current_tier  │
                        │ • amount        │     │ • total_refs    │
                        │ • unlocked_at   │     └─────────────────┘
                        └─────────────────┘              │
                                 │                       │
                                 ▼                       ▼
                        ┌─────────────────┐     ┌─────────────────┐
                        │ social_shares   │     │ referral_tiers  │
                        │ • mystery_box_id│     │ • tier_name     │
                        │ • post_url      │     │ • min_referrals │
                        │ • verified_at   │     │ • reward_pct    │
                        └─────────────────┘     └─────────────────┘
```

---

## 🎯 Key Business Logic

### **Reward Calculation Flow:**

1. Friend completes first swap with volume X
2. Look up referrer's current tier from `referral_stats`
3. Get percentage from `referral_tiers`
4. Calculate: X × percentage = reward amount
5. Store in `referral_rewards` table
6. Update `referral_stats` totals
7. Send notification

### **Mystery Box Distribution:**

- **First Swap Box**: 95% small (1-10), 4% medium (11-50), 1% large (51-200) SEND
- **Social Share Box**: 90% small (0.5-5), 8% medium (5-25), 2% large (25-100) SEND

### **Anti-Fraud Measures:**

- Device fingerprinting prevents self-referrals
- Screenshot hash prevents duplicate social shares
- Link expiration after 30 days
- One social share bonus per mystery box

### **Notification Triggers:**

- Friend signs up → notify referrer
- Mystery box unlocked → notify friend
- Reward earned → notify referrer
- Social share verified → notify friend
- Tier upgrade → notify referrer
