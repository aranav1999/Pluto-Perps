# Routes Directory

This directory contains all the Express.js route definitions for the Solana App Kit server. Routes define the API endpoints that clients can interact with and connect them to the appropriate controller functions.

## Directory Structure

The routes are organized by feature in subdirectories and individual files:

```
routes/
├── aura/          # Aura-related endpoints
├── auth/          # Authentication and authorization endpoints
├── feed/          # Social feed endpoints
├── pumpfun/       # PumpFun launch endpoints
├── swap/          # Swap-related endpoints (Jupiter, PumpSwap)
├── tokenmill/     # TokenMill functionality endpoints
└── user/          # User profile endpoints
```

## Route Categories

### TokenMill Routes (`tokenmill/`)

TokenMill-related endpoints for token creation and management:

- Token creation and badge minting
- Market creation and configuration
- Token swapping
- Staking and vesting
- Market graduation and asset retrieval

### Authentication Routes (`auth/`)

Endpoints handling user authentication and authorization:

- User signup and login
- Token validation
- Session management
- Wallet authentication

### User Routes (`user/`)

Endpoints for user profile management:

- Profile creation and retrieval
- Profile updates
- User settings
- Wallet connection

### Feed Routes (`feed/`)

Social feed related endpoints:

- Thread creation and retrieval
- Thread interactions
- Thread listing and filtering
- Thread image operations

### Swap Routes (`swap/`)

Endpoints for token swap operations:

- Jupiter DEX integration
- PumpSwap integration
- Quote retrieval
- Swap execution

### PumpFun Routes (`pumpfun/`)

PumpFun token launch endpoints:

- Launch configuration
- Participation
- Status retrieval
- Launch statistics

### Aura Routes (`aura/`)

Aura-specific endpoints:

- Aura data retrieval
- Aura interactions
- Configuration endpoints

## Route Implementation Pattern

Routes follow a consistent implementation pattern:

```typescript
import express, { Request, Response } from 'express';
import { controllerFunction } from '../controllers/featureController';

const router = express.Router();

/**
 * @route   POST /feature/endpoint
 * @desc    Description of what this endpoint does
 * @access  Public/Private
 */
router.post('/endpoint', async (req: Request, res: Response) => {
  try {
    // Call controller function
    const result = await controllerFunction(req.body);
    
    // Return successful response
    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    // Handle error
    console.error('Error in endpoint:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

export default router;
```

## Route Registration

All routes are registered in the main application in `index.ts`:

```typescript
// Import routes
import authRoutes from './routes/auth';
import userRoutes from './routes/user';
import tokenmillRoutes from './routes/tokenmill';
// ... other imports

// Register routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/tokenmill', tokenmillRoutes);
// ... other route registrations
```

## Adding New Routes

To add new routes:

1. Determine if the route belongs in an existing subdirectory or needs a new one
2. Create a new file following the naming convention `featureRoutes.ts`
3. Import necessary controllers and middleware
4. Create an Express Router instance
5. Define your route handlers with proper error handling
6. Document each endpoint with comments explaining its purpose
7. Export the router
8. Import and mount the router in `index.ts`

## Best Practices

- Group related endpoints in the same router file or subdirectory
- Use descriptive route paths that follow RESTful conventions
- Implement consistent error handling
- Validate request data before processing
- Use appropriate HTTP methods (GET, POST, PUT, DELETE)
- Document all endpoints with comments
- Add appropriate middleware for authentication where needed
- Return consistent response formats
- Use proper HTTP status codes

## User Orders Endpoint

### GET `/api/users/{accountId}/order/{marketFilter}`

Fetches user orders from the Drift Data API for any account. This endpoint follows the same pattern as the `getUserOrdersFromApi` method in the driftService but allows querying orders for any user account.

#### Path Parameters:
- `accountId` (required): The user's account ID (public key in base58 format)
- `marketFilter` (required): Market type to filter by. Must be one of:
  - `spot` - Spot market orders
  - `perp` - Perpetual market orders
  - `prediction` - Prediction market orders

#### Query Parameters:
- `symbol` (optional): Market symbol to filter by (e.g., `SOL-PERP`, `BTC-PERP`)

#### Example Requests:

```bash
# Get perpetual market orders for a user
GET /api/users/7BqgNYX5o7ztMZqE4wYZmj3E6GfH3m4s5j4mL9k3A1b2/order/perp

# Get spot market orders for SOL market
GET /api/users/7BqgNYX5o7ztMZqE4wYZmj3E6GfH3m4s5j4mL9k3A1b2/order/spot?symbol=SOL-PERP

# Get prediction market orders
GET /api/users/7BqgNYX5o7ztMZqE4wYZmj3E6GfH3m4s5j4mL9k3A1b2/order/prediction
```

#### Success Response:

```json
{
  "success": true,
  "data": {
    // Raw response from Drift Data API
    "records": [
      {
        "orderId": "123456",
        "marketIndex": 0,
        "orderType": "limit",
        "direction": "long",
        "baseAssetAmount": "1000000",
        "price": "150000000",
        "status": "open",
        // ... other order fields
      }
    ]
  },
  "accountId": "7BqgNYX5o7ztMZqE4wYZmj3E6GfH3m4s5j4mL9k3A1b2",
  "marketFilter": "perp", 
  "symbol": "SOL-PERP"
}
```

#### Error Responses:

```json
{
  "success": false,
  "error": "Invalid marketFilter. Must be one of: spot, perp, prediction"
}
```

```json
{
  "success": false,
  "error": "Failed to fetch orders from Drift API",
  "details": {
    // Drift API error details
  }
}
```

This endpoint acts as a proxy to the Drift Data API following the same patterns used in the driftService, providing consistent error handling and response formatting.
