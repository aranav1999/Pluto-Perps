# Pluto Wallet Referral System - Database Relationship Diagram

## 🗃️ Complete Database Schema with Relationships

```sql
┌─────────────────────────────────────────────────────────────────────────────────┐
│                     PLUTO WALLET REFERRAL SYSTEM DATABASE                      │
└─────────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────┐     ┌─────────────────────────┐
│       users             │     │    referral_links       │
│ (existing table)        │     │                         │
├─────────────────────────┤     ├─────────────────────────┤
│ 🔑 id (PK)              │────▶│ 🔗 referrer_id (FK)     │
│    username             │     │ 🔑 id (PK)              │
│    public_key           │     │    referral_code        │
│    wallet_address       │     │    public_key_hash      │
│    ...                  │     │    created_at           │
└─────────────────────────┘     │    expires_at           │
                                │    is_active            │
                                │    clicks_count         │
                                │    device_fingerprint   │
                                └─────────────────────────┘
                                           │
                                           │ (1:M)
                                           ▼
┌─────────────────────────┐     ┌─────────────────────────┐
│    referral_tiers       │     │       referrals         │
│                         │     │                         │
├─────────────────────────┤     ├─────────────────────────┤
│ 🔑 id (PK)              │     │ 🔑 id (PK)              │
│    tier_name            │     │ 🔗 referrer_id (FK) ────┼──┐
│    min_referrals        │     │ 🔗 referred_user_id(FK)─┼──┼──┐
│    max_referrals        │     │    referral_code        │  │  │
│    reward_percentage    │     │    signup_date          │  │  │
│    is_active            │     │    first_swap_date      │  │  │
│    created_at           │     │    first_swap_volume    │  │  │
└─────────────────────────┘     │    referrer_reward_amt  │  │  │
           │                    │    referrer_reward_paid │  │  │
           │                    │    device_fingerprint   │  │  │
           │ (M:1)              │    status               │  │  │
           │                    │    created_at           │  │  │
           ▼                    └─────────────────────────┘  │  │
┌─────────────────────────┐                 │               │  │
│    referral_stats       │                 │ (1:M)         │  │
│ (cached calculations)   │                 ▼               │  │
├─────────────────────────┤     ┌─────────────────────────┐  │  │
│ 🔑 id (PK)              │     │   referral_rewards      │  │  │
│ 🔗 user_id (FK) ────────┼──┐  │                         │  │  │
│    total_referrals      │  │  ├─────────────────────────┤  │  │
│    active_referrals     │  │  │ 🔑 id (PK)              │  │  │
│    completed_referrals  │  │  │ 🔗 referral_id (FK) ────┼──┘  │
│    total_rewards_earned │  │  │    amount               │     │
│    current_tier         │  │  │    currency             │     │
│    next_tier            │  │  │    transaction_hash     │     │
│    referrals_to_next    │  │  │    paid_at              │     │
│    last_updated         │  │  │    created_at           │     │
└─────────────────────────┘  │  └─────────────────────────┘     │
                             │                                  │
                             │  ┌─────────────────────────┐     │
                             │  │     mystery_boxes       │     │
                             │  │                         │     │
                             │  ├─────────────────────────┤     │
                             └─▶│ 🔗 user_id (FK)         │◀────┘
                                │ 🔑 id (PK)              │
                                │ 🔗 referral_id (FK)     │◀──┐
                                │    box_type             │   │
                                │    amount               │   │
                                │    currency             │   │
                                │    unlock_condition     │   │
                                │    unlocked_at          │   │
                                │    claimed_at           │   │
                                │    transaction_hash     │   │
                                │    rarity_tier          │   │
                                │    created_at           │   │
                                └─────────────────────────┘   │
                                           │                  │
                                           │ (1:M)            │
                                           ▼                  │
                                ┌─────────────────────────┐   │
                                │     social_shares       │   │
                                │                         │   │
                                ├─────────────────────────┤   │
                                │ 🔑 id (PK)              │   │
                                │ 🔗 user_id (FK)         │───┘
                                │ 🔗 mystery_box_id (FK)  │───┘
                                │    platform             │
                                │    post_url             │
                                │    screenshot_hash      │
                                │    verification_status  │
                                │    verified_at          │
                                │ 🔗 reward_box_id (FK)   │───┐
                                │    created_at           │   │
                                └─────────────────────────┘   │
                                                              │
                                ┌─────────────────────────┐   │
                                │   notification_types    │   │
                                │                         │   │
                                ├─────────────────────────┤   │
                                │ 🔑 id (PK)              │   │
                                │    name                 │   │
                                │    category             │   │
                                │    display_name         │   │
                                │    description          │   │
                                │    is_active            │   │
                                │    created_at           │   │
                                └─────────────────────────┘   │
                                           │                  │
                                           │ (1:M)            │
                                           ▼                  │
                                ┌─────────────────────────┐   │
                                │     notifications       │   │
                                │                         │   │
                                ├─────────────────────────┤   │
                                │ 🔑 id (PK)              │   │
                                │ 🔗 user_id (FK)         │───┘
                                │ 🔗 type_id (FK)         │───┘
                                │    title                │
                                │    message              │
                                │    data (JSON)          │
                                │    priority             │
                                │    channel              │
                                │    read                 │
                                │    clicked              │
                                │    action_url           │
                                │    expires_at           │
                                │    created_at           │
                                │    read_at              │
                                │    clicked_at           │
                                └─────────────────────────┘
                                           │
                                           │ (M:1)
                                           ▼
                                ┌─────────────────────────┐
                                │ notification_preferences│
                                │                         │
                                ├─────────────────────────┤
                                │ 🔑 id (PK)              │
                                │ 🔗 user_id (FK)         │───┐
                                │ 🔗 type_id (FK)         │───┼──┐
                                │    in_app_enabled       │   │  │
                                │    push_enabled         │   │  │
                                │    email_enabled        │   │  │
                                │    sms_enabled          │   │  │
                                │    created_at           │   │  │
                                │    updated_at           │   │  │
                                └─────────────────────────┘   │  │
                                                              │  │
                                                              │  │
                                                              │  │
                         ┌────────────────────────────────────┘  │
                         │                                       │
                         ▼                                       │
                 ┌─────────────────┐                             │
                 │      users      │◀────────────────────────────┘
                 │  (back to top)  │
                 └─────────────────┘
```

## 🔗 **Relationship Types & Explanations**

### **Primary Relationships:**

| From Table           | To Table                   | Relationship | Description                                                             |
| -------------------- | -------------------------- | ------------ | ----------------------------------------------------------------------- |
| `users`              | `referral_links`           | 1:M          | One user can have multiple referral links (though typically one active) |
| `users`              | `referrals` (referrer)     | 1:M          | One user can refer multiple friends                                     |
| `users`              | `referrals` (referred)     | 1:1          | One user can only be referred once                                      |
| `referrals`          | `referral_rewards`         | 1:M          | One referral can have multiple reward payouts                           |
| `referrals`          | `mystery_boxes`            | 1:M          | One referral can generate multiple mystery boxes                        |
| `users`              | `mystery_boxes`            | 1:M          | One user can have multiple mystery boxes                                |
| `mystery_boxes`      | `social_shares`            | 1:1          | One mystery box can be shared once                                      |
| `social_shares`      | `mystery_boxes` (reward)   | 1:1          | One social share creates one reward box                                 |
| `users`              | `referral_stats`           | 1:1          | One user has one stats record (cached)                                  |
| `notification_types` | `notifications`            | 1:M          | One type can have many notifications                                    |
| `users`              | `notifications`            | 1:M          | One user can have many notifications                                    |
| `notification_types` | `notification_preferences` | 1:M          | One type can have many user preferences                                 |

## 📊 **Key Field Details**

### **Foreign Key Constraints:**

```sql
-- referral_links
referrer_id → users.id

-- referrals
referrer_id → users.id
referred_user_id → users.id

-- referral_rewards
referral_id → referrals.id

-- mystery_boxes
user_id → users.id
referral_id → referrals.id (optional, for first_swap boxes)

-- social_shares
user_id → users.id
mystery_box_id → mystery_boxes.id
reward_box_id → mystery_boxes.id (optional, created after verification)

-- referral_stats
user_id → users.id

-- notifications
user_id → users.id
type_id → notification_types.id

-- notification_preferences
user_id → users.id
type_id → notification_types.id
```

### **Unique Constraints:**

```sql
-- Ensure one active referral link per user
UNIQUE(referrer_id) WHERE is_active = true

-- Ensure user can only be referred once
UNIQUE(referred_user_id)

-- Ensure one social share per mystery box
UNIQUE(user_id, mystery_box_id)

-- Ensure one stats record per user
UNIQUE(user_id)

-- Ensure one preference per user per notification type
UNIQUE(user_id, type_id)
```

### **Indexes for Performance:**

```sql
-- Fast lookups
INDEX(referral_code)
INDEX(referrer_id)
INDEX(referred_user_id)
INDEX(user_id)
INDEX(verification_status)
INDEX(expires_at)
INDEX(is_active)
```

## 🎯 **Data Flow Summary**

1. **User A** creates `referral_link` with 6-digit code
2. **User B** signs up using code → creates `referral` record
3. **Auto-generate** `mystery_box` for User B (locked)
4. **User B** makes first swap → unlock `mystery_box`, create `referral_reward`
5. **User B** shares screenshot → create `social_share` record
6. **System** verifies share → create bonus `mystery_box`
7. **Throughout** → create `notifications` and update `referral_stats`

This relationship diagram shows how all tables connect and interact to create the complete referral system functionality!
