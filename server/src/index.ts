// File: src/index.ts
import dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

import express, { Request, Response, RequestHandler } from 'express';
import { launchRouter } from './routes/pumpfun/pumpfunLaunch';
import { sendshotRouter } from './routes/sendshot/sendshotRoutes';
// import { buildCompressedNftListingTx } from './utils/compressedNftListing';
import http from 'http';
import cors from 'cors';
import compression from 'compression';
import meteoraDBCRouter from './routes/meteora/meteoraDBCRoutes';
import { createSecurityMiddleware, securityConfig } from './config/security';
import { setupConnection } from './utils/connection';
import raydiumLaunchpadRoutes from './routes/raydium/launchpad.routes';
import tokenRoutes from './routes/tokenRoutes';
import userRoutes from './routes/userRoutes';
import * as UserController from './controllers/userController';
import { runMigrations, generateMigrationInstructions } from './db/migration';
import supabase from './db/supabase';
import jupiterSwapRouter from './routes/swap/jupiterSwapRoutes';
// New referral system routes
import referralRoutes from './routes/referralRoutes';
import socialShareRoutes from './routes/socialShareRoutes';
import notificationRoutes from './routes/notificationRoutes';
import walletCustomizationRoutes from './routes/walletCustomizationRoutes';
import inviteCodeRoutes from './routes/inviteCodeRoutes';
import watchlistRoutes from './routes/watchlistRoutes';
// Drift and Perps routes
import driftAccountRoutes from './routes/driftAccountRoutes';
import positionHistoryRoutes from './routes/positionHistoryRoutes';
// Authentication routes and middleware
import authRoutes from './routes/authRoutes';
import { optionalAuth, requireAuth, requireUserOwnership, requireEnhancedSecurity } from './middleware/auth';
import { getApiLimiter, strictLimiter } from './middleware/rateLimiting';
import { auditSensitive } from './middleware/auditLogger';

const app = express();

// Set trust proxy for App Engine environment
// This is critical to make WebSockets work behind App Engine's proxy
app.set('trust proxy', true);

// Apply security middleware first
const securityMiddleware = createSecurityMiddleware();
securityMiddleware.forEach(middleware => app.use(middleware));

// Add compression middleware
app.use(compression());

// JSON parsing with size limit
app.use(express.json({ limit: '10mb' }));

// CORS middleware with security configuration
app.use(cors(securityConfig.cors));

// Add global rate limiting and optional authentication
app.use('/api', getApiLimiter());
app.use('/api', optionalAuth);

// Create HTTP server for Socket.IO
const server = http.createServer(app);

// Authentication routes (must be first)
app.use('/api/auth', authRoutes);

// Use the routes
app.use('/api/pumpfun', launchRouter);
app.use('/api/sendshot', sendshotRouter);
app.use('/api/raydium/launchpad', raydiumLaunchpadRoutes);
app.use('/api/jupiter', jupiterSwapRouter);
// Specific routes should come before general routes
app.use('/api/meteora', meteoraDBCRouter);
app.use('/api/tokens', tokenRoutes);
app.use('/api/users', userRoutes);
// Referral system routes - Mixed protection (some public, some protected)
app.use('/api/referrals', referralRoutes);
app.use('/api/social-share', socialShareRoutes);

// Protected user-specific routes
app.use('/api/notifications', requireAuth, notificationRoutes);
app.use('/api/wallet', requireAuth, walletCustomizationRoutes);
app.use('/api/watchlist', requireAuth, watchlistRoutes);

// Public invite routes
app.use('/api/invite', inviteCodeRoutes);

// Financial data routes - Enhanced protection
app.use('/api/drift', requireAuth, driftAccountRoutes);
app.use('/api/perps', requireAuth, positionHistoryRoutes);
// General catch-all route should be last

// Add profile routes with progressive authentication
// Public user creation during onboarding
app.post('/api/profile/createUser', UserController.createOrUpdateUser as unknown as RequestHandler);

// Protected profile routes
app.get('/api/profile', requireAuth, UserController.getUserProfile as unknown as RequestHandler);
app.post('/api/profile/updateUsername', 
  requireAuth, 
  requireUserOwnership(), 
  auditSensitive('UPDATE_USERNAME'),
  UserController.updateUsername as unknown as RequestHandler
);
app.post('/api/profile/updateDescription', 
  requireAuth, 
  requireUserOwnership(), 
  auditSensitive('UPDATE_DESCRIPTION'),
  UserController.updateDescription as unknown as RequestHandler
);

// Critical account operations with enhanced security
app.delete('/api/profile/delete-account', 
  strictLimiter,
  requireEnhancedSecurity(5, ['user:write']), 
  requireUserOwnership(),
  auditSensitive('DELETE_ACCOUNT'),
  UserController.deleteAccount as unknown as RequestHandler
);

// Add debug endpoint for testing user operations
app.post('/api/debug/user-operations', UserController.debugUserOperations as unknown as RequestHandler);

// Add web redirect route for referral links (at root level to match plutomobile.app/invite/:code)
import { handleReferralWebRedirect } from './controllers/referralController';
app.get('/invite/:code', handleReferralWebRedirect as unknown as RequestHandler);

// Add route to manually trigger migrations (useful for deployment)
app.post('/api/admin/run-migrations', async (req, res) => {
  try {
    await runMigrations();
    res.status(200).json({ success: true, message: 'Migrations completed successfully' });
  } catch (error) {
    console.error('Migration error:', error);
    res.status(500).json({ success: false, error: 'Failed to run migrations' });
  }
});

// Add a route to get migration SQL instructions
app.get('/api/admin/migration-instructions', async (req, res) => {
  try {
    const instructionsPath = generateMigrationInstructions();
    // Return the SQL for each migration
    const fs = require('fs');
    const instructions = fs.readFileSync(instructionsPath, 'utf8');
    res.status(200).json({ success: true, instructions });
  } catch (error) {
    console.error('Error generating migration instructions:', error);
    res.status(500).json({ success: false, error: 'Failed to generate migration instructions' });
  }
});

// Setup connection to Solana
setupConnection();

// Start the Express server.
const PORT = process.env.PORT || 8080;

// Helper function to check if database tables exist
async function checkTablesExist() {
  try {
    // Try to query the users table
    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('id')
      .limit(1);
      
    if (usersError) throw usersError;
    
    // Try to query the tokens table
    const { data: tokens, error: tokensError } = await supabase
      .from('tokens')
      .select('id')
      .limit(1);
      
    if (tokensError) throw tokensError;
    
    // If we get here, both tables exist and are accessible
    return true;
  } catch (error) {
    console.warn('Database tables check failed:', error);
    return false;
  }
}

(async function startServer() {
  // Check database connection and table existence
  try {
    console.log('Checking database connection...');
    const tablesExist = await checkTablesExist();
    
    if (tablesExist) {
      console.log('✅ Database connection successful! Tables already exist.');
    } else {
      console.log('⚠️ Database connected but tables may not exist.');
      console.log('Attempting to run database migrations...');
      const instructionsPath = await runMigrations();
      console.log(`Database migration instructions generated at: ${instructionsPath}`);
      console.log('⚠️ IMPORTANT: You need to manually execute the migrations in your Supabase dashboard!');
    }
  } catch (error) {
    console.error('❌ Database connection error:', error);
    console.log('Continuing server startup despite database connection issues...');
  }
  
  // Use the HTTP server instead of app.listen
  server.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
    console.log(`Server started at: ${new Date().toISOString()}`);
  });
})();
