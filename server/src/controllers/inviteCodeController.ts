import { Request, Response } from 'express';
import supabase from '../db/supabase';

/**
 * Validate an invite code and mark it as used
 * POST /api/invite/validate
 * Body: { code: string, walletAddress: string }
 */
export async function validateInviteCode(req: Request, res: Response) {
  try {
    const { code, walletAddress } = req.body;

    // Input validation
    if (!code) {
      return res.status(400).json({
        success: false,
        error: 'Missing required field: code'
      });
    }

    if (!walletAddress) {
      return res.status(400).json({
        success: false,
        error: 'Missing required field: walletAddress'
      });
    }

    // Sanitize and validate invite code format (8 characters, alphanumeric)
    const sanitizedCode = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(sanitizedCode)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid invite code format. Code must be 8 alphanumeric characters.'
      });
    }

    // Validate wallet address format (basic Solana address validation)
    if (!/^[A-Za-z0-9]{32,44}$/.test(walletAddress.trim())) {
      return res.status(400).json({
        success: false,
        error: 'Invalid wallet address format.'
      });
    }

    console.log(`[InviteCodeController] Validating invite code: ${sanitizedCode} for wallet: ${walletAddress.substring(0, 8)}...`);

    // Check if the invite code exists and get its current status
    const { data: inviteCode, error: fetchError } = await supabase
      .from('invite_codes')
      .select('*')
      .eq('code', sanitizedCode)
      .single();

    if (fetchError) {
      if (fetchError.code === 'PGRST116') {
        // Code not found
        console.log(`[InviteCodeController] Invite code not found: ${sanitizedCode}`);
        return res.status(400).json({
          success: false,
          error: 'Invalid invite code. Please check and try again.'
        });
      } else {
        // Database error
        console.error('Error fetching invite code:', fetchError);
        return res.status(500).json({
          success: false,
          error: 'Database error occurred while validating invite code.'
        });
      }
    }

    // Check if code is already used
    if (inviteCode.is_used) {
      console.log(`[InviteCodeController] Invite code already used: ${sanitizedCode}, used by: ${inviteCode.used_by}`);
      return res.status(400).json({
        success: false,
        error: 'This invite code has already been used. Please get a new code.'
      });
    }

    // Check if this wallet has already used any invite code
    const { data: existingUsage, error: usageError } = await supabase
      .from('invite_codes')
      .select('code, used_at')
      .eq('used_by', walletAddress)
      .eq('is_used', true)
      .limit(1);

    if (usageError) {
      console.error('Error checking existing invite code usage:', usageError);
      return res.status(500).json({
        success: false,
        error: 'Database error occurred while checking invite code usage.'
      });
    }

    if (existingUsage && existingUsage.length > 0) {
      console.log(`[InviteCodeController] Wallet ${walletAddress.substring(0, 8)}... has already used an invite code: ${existingUsage[0].code}`);
      return res.status(400).json({
        success: false,
        error: 'This wallet has already used an invite code. Each wallet can only use one invite code.'
      });
    }

    // Mark the invite code as used
    const { data: updatedCode, error: updateError } = await supabase
      .from('invite_codes')
      .update({
        is_used: true,
        used_by: walletAddress,
        used_at: new Date().toISOString()
      })
      .eq('code', sanitizedCode)
      .select()
      .single();

    if (updateError) {
      console.error('Error updating invite code:', updateError);
      return res.status(500).json({
        success: false,
        error: 'Failed to process invite code. Please try again.'
      });
    }

    console.log(`[InviteCodeController] Successfully validated invite code: ${sanitizedCode} for wallet: ${walletAddress.substring(0, 8)}...`);

    // Return success response
    res.status(200).json({
      success: true,
      message: 'Invite code validated successfully',
      data: {
        code: sanitizedCode,
        validatedAt: updatedCode.used_at
      }
    });

  } catch (error: any) {
    console.error('Error in validateInviteCode:', error);
    
    // Handle specific database errors
    if (error?.message?.includes('relation "invite_codes" does not exist')) {
      return res.status(500).json({
        success: false,
        error: 'Database table not found. Please contact support.',
        details: 'The invite_codes table does not exist.'
      });
    }

    res.status(500).json({
      success: false,
      error: 'Internal server error while validating invite code',
      message: error.message
    });
  }
}

/**
 * Get invite code statistics (for admin use)
 * GET /api/invite/stats
 */
export async function getInviteCodeStats(req: Request, res: Response) {
  try {
    console.log('[InviteCodeController] Fetching invite code statistics');

    // Get total, used, and unused counts
    const { data: stats, error: statsError } = await supabase
      .from('invite_codes')
      .select('is_used')
      .then(result => {
        if (result.error) throw result.error;
        
        const totalCodes = result.data.length;
        const usedCodes = result.data.filter(code => code.is_used).length;
        const availableCodes = totalCodes - usedCodes;
        
        return {
          data: {
            total: totalCodes,
            used: usedCodes,
            available: availableCodes,
            usagePercentage: totalCodes > 0 ? Math.round((usedCodes / totalCodes) * 100) : 0
          },
          error: null
        };
      });

    if (statsError) {
      console.error('Error fetching invite code stats:', statsError);
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch invite code statistics'
      });
    }

    res.status(200).json({
      success: true,
      data: stats
    });

  } catch (error: any) {
    console.error('Error in getInviteCodeStats:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while fetching statistics'
    });
  }
}

/**
 * Generate and insert new invite codes (admin endpoint)
 * POST /api/invite/generate
 * Body: { count?: number } (defaults to 100)
 */
export async function generateInviteCodes(req: Request, res: Response) {
  try {
    const { count = 100 } = req.body;

    // Validate count
    if (!Number.isInteger(count) || count < 1 || count > 1000) {
      return res.status(400).json({
        success: false,
        error: 'Count must be an integer between 1 and 1000'
      });
    }

    console.log(`[InviteCodeController] Generating ${count} invite codes`);

    // Generate unique codes
    function generateRandomCode(length = 8) {
      const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
      let result = '';
      for (let i = 0; i < length; i++) {
        result += characters.charAt(Math.floor(Math.random() * characters.length));
      }
      return result;
    }

    const codes = new Set<string>();
    let attempts = 0;
    const maxAttempts = count * 10; // Prevent infinite loops

    while (codes.size < count && attempts < maxAttempts) {
      const code = generateRandomCode(8);
      
      // Check if code already exists in database
      const { data: existingCode, error: checkError } = await supabase
        .from('invite_codes')
        .select('id')
        .eq('code', code)
        .limit(1);

      if (checkError) {
        console.error('Error checking existing code:', checkError);
        continue;
      }

      if (!existingCode || existingCode.length === 0) {
        codes.add(code);
      }
      attempts++;
    }

    if (codes.size < count) {
      return res.status(500).json({
        success: false,
        error: `Could only generate ${codes.size} unique codes out of ${count} requested`
      });
    }

    // Insert codes in batches
    const codeArray = Array.from(codes);
    const batchSize = 100;
    let insertedCount = 0;

    for (let i = 0; i < codeArray.length; i += batchSize) {
      const batch = codeArray.slice(i, i + batchSize);
      const insertData = batch.map(code => ({ code }));

      const { data: insertedBatch, error: insertError } = await supabase
        .from('invite_codes')
        .insert(insertData)
        .select('id');

      if (insertError) {
        console.error(`Error inserting batch ${Math.floor(i / batchSize) + 1}:`, insertError);
        return res.status(500).json({
          success: false,
          error: `Failed to insert codes at batch ${Math.floor(i / batchSize) + 1}`,
          insertedCount
        });
      }

      insertedCount += insertedBatch.length;
      console.log(`[InviteCodeController] Inserted batch ${Math.floor(i / batchSize) + 1}: ${insertedBatch.length} codes`);
    }

    console.log(`[InviteCodeController] Successfully generated and inserted ${insertedCount} invite codes`);

    res.status(200).json({
      success: true,
      message: `Successfully generated ${insertedCount} invite codes`,
      data: {
        generated: insertedCount,
        requested: count,
        codes: codeArray.slice(0, 10) // Return first 10 codes as sample
      }
    });

  } catch (error: any) {
    console.error('Error in generateInviteCodes:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while generating invite codes'
    });
  }
}

/**
 * Get all invite codes with their status (admin endpoint)
 * GET /api/invite/codes?page=1&limit=50&status=all|used|unused
 */
export async function getAllInviteCodes(req: Request, res: Response) {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100); // Max 100 per page
    const status = req.query.status as string || 'all';
    const search = req.query.search as string;

    console.log(`[InviteCodeController] Fetching invite codes - Page: ${page}, Limit: ${limit}, Status: ${status}`);

    // Build query conditions
    let query = supabase.from('invite_codes').select('*');

    // Filter by status
    if (status === 'used') {
      query = query.eq('is_used', true);
    } else if (status === 'unused') {
      query = query.eq('is_used', false);
    }

    // Search by code if provided
    if (search) {
      query = query.ilike('code', `%${search.toUpperCase()}%`);
    }

    // Add pagination
    const offset = (page - 1) * limit;
    query = query.order('created_at', { ascending: false }).range(offset, offset + limit - 1);

    const { data: codes, error: fetchError } = await query;

    if (fetchError) {
      console.error('Error fetching invite codes:', fetchError);
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch invite codes'
      });
    }

    // Get total count for pagination
    let countQuery = supabase.from('invite_codes').select('*', { count: 'exact', head: true });
    
    if (status === 'used') {
      countQuery = countQuery.eq('is_used', true);
    } else if (status === 'unused') {
      countQuery = countQuery.eq('is_used', false);
    }

    if (search) {
      countQuery = countQuery.ilike('code', `%${search.toUpperCase()}%`);
    }

    const { count, error: countError } = await countQuery;

    if (countError) {
      console.error('Error counting invite codes:', countError);
      return res.status(500).json({
        success: false,
        error: 'Failed to count invite codes'
      });
    }

    const totalPages = Math.ceil((count || 0) / limit);

    res.status(200).json({
      success: true,
      data: {
        codes,
        pagination: {
          page,
          limit,
          total: count || 0,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1
        },
        filters: {
          status,
          search: search || null
        }
      }
    });

  } catch (error: any) {
    console.error('Error in getAllInviteCodes:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while fetching invite codes'
    });
  }
}

/**
 * Get or generate all 5 invite codes for user
 * GET /api/invite/get-user-codes
 * Returns all 5 codes assigned to user (generates missing ones)
 */
export async function getUserCodes(req: Request, res: Response) {
  try {
    const walletAddress = (req as any).user?.walletAddress;

    if (!walletAddress) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    console.log(`[InviteCodeController] Getting all codes for user: ${walletAddress.substring(0, 8)}...`);

    // Get existing codes for this user
    const { data: existingCodes, error: fetchError } = await supabase
      .from('invite_codes')
      .select('code, is_used, used_by, used_at, created_at')
      .eq('referred_by', walletAddress)
      .order('created_at', { ascending: true });

    if (fetchError) {
      console.error('Error fetching existing codes:', fetchError);
      return res.status(500).json({
        success: false,
        error: 'Database error occurred while fetching codes.'
      });
    }

    const existingCount = existingCodes?.length || 0;
    const codesNeeded = 5 - existingCount;

    // If user needs more codes, assign them from the pool
    if (codesNeeded > 0) {
      console.log(`[InviteCodeController] User needs ${codesNeeded} more codes`);

      // Get available codes from pool
      const { data: availableCodes, error: availableError } = await supabase
        .from('invite_codes')
        .select('id, code, created_at')
        .is('referred_by', null)
        .eq('is_used', false)
        .limit(codesNeeded);

      if (availableError) {
        console.error('Error fetching available codes:', availableError);
        return res.status(500).json({
          success: false,
          error: 'Database error occurred while fetching available codes.'
        });
      }

      if (!availableCodes || availableCodes.length < codesNeeded) {
        return res.status(500).json({
          success: false,
          error: 'Not enough available invite codes. Please contact support.'
        });
      }

      // Assign the codes to this user
      const codeIds = availableCodes.map(code => code.id);
      const { data: updatedCodes, error: updateError } = await supabase
        .from('invite_codes')
        .update({ referred_by: walletAddress })
        .in('id', codeIds)
        .select('code, is_used, used_by, used_at, created_at');

      if (updateError) {
        console.error('Error assigning codes to user:', updateError);
        return res.status(500).json({
          success: false,
          error: 'Failed to assign invite codes. Please try again.'
        });
      }

      console.log(`[InviteCodeController] Successfully assigned ${updatedCodes?.length} new codes to user`);
    }

    // Get all user codes (existing + newly assigned)
    const { data: allUserCodes, error: finalFetchError } = await supabase
      .from('invite_codes')
      .select('code, is_used, used_by, used_at, created_at')
      .eq('referred_by', walletAddress)
      .order('created_at', { ascending: true });

    if (finalFetchError) {
      console.error('Error fetching final codes:', finalFetchError);
      return res.status(500).json({
        success: false,
        error: 'Database error occurred while fetching final codes.'
      });
    }

    res.status(200).json({
      success: true,
      data: {
        codes: allUserCodes || [],
        totalCodes: allUserCodes?.length || 0,
        usedCodes: allUserCodes?.filter(code => code.is_used).length || 0,
        availableCodes: allUserCodes?.filter(code => !code.is_used).length || 0
      }
    });

  } catch (error: any) {
    console.error('Error in getUserCodes:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while getting invite codes'
    });
  }
}

/**
 * Get user's invite code statistics
 * GET /api/invite/user-stats
 */
export async function getUserInviteStats(req: Request, res: Response) {
  try {
    const walletAddress = (req as any).user?.walletAddress;

    if (!walletAddress) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    console.log(`[InviteCodeController] Fetching stats for user: ${walletAddress.substring(0, 8)}...`);

    // Get all codes generated by this user
    const { data: userCodes, error: fetchError } = await supabase
      .from('invite_codes')
      .select('code, is_used, used_by, used_at, created_at')
      .eq('referred_by', walletAddress)
      .order('created_at', { ascending: false });

    if (fetchError) {
      console.error('Error fetching user codes:', fetchError);
      return res.status(500).json({
        success: false,
        error: 'Database error occurred while fetching stats.'
      });
    }

    const totalGenerated = userCodes?.length || 0;
    const usedCodes = userCodes?.filter(code => code.is_used) || [];
    const unusedCodes = userCodes?.filter(code => !code.is_used) || [];

    res.status(200).json({
      success: true,
      data: {
        totalGenerated,
        successfulReferrals: usedCodes.length,
        unusedCodes: unusedCodes.length,
        limit: 5,
        canGenerateMore: totalGenerated < 5,
        codes: userCodes
      }
    });

  } catch (error: any) {
    console.error('Error in getUserInviteStats:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while fetching user stats'
    });
  }
}

/**
 * Check if a wallet has used an invite code OR exists in users table (for client-side validation)
 * GET /api/invite/check-usage?walletAddress=xxx
 */
export async function checkInviteCodeUsage(req: Request, res: Response) {
  try {
    const { walletAddress } = req.query;

    if (!walletAddress || typeof walletAddress !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Missing required query parameter: walletAddress'
      });
    }

    // Validate wallet address format
    if (!/^[A-Za-z0-9]{32,44}$/.test(walletAddress.trim())) {
      return res.status(400).json({
        success: false,
        error: 'Invalid wallet address format.'
      });
    }

    console.log(`[InviteCodeController] Checking invite code usage and old_users table existence for wallet: ${walletAddress.substring(0, 8)}...`);

    // Check if this wallet has used any invite code
    const { data: existingUsage, error: usageError } = await supabase
      .from('invite_codes')
      .select('code, used_at')
      .eq('used_by', walletAddress)
      .eq('is_used', true)
      .limit(1);

    if (usageError) {
      console.error('Error checking invite code usage:', usageError);
      return res.status(500).json({
        success: false,
        error: 'Database error occurred while checking invite code usage.'
      });
    }

    const hasUsedCode = existingUsage && existingUsage.length > 0;

    // Check if user exists in old_users table (wallet address is stored in id field)
    const { data: existingUser, error: userError } = await supabase
      .from('old_users')
      .select('id, created_at')
      .eq('id', walletAddress)
      .limit(1);

    if (userError) {
      console.error('Error checking user existence:', userError);
      return res.status(500).json({
        success: false,
        error: 'Database error occurred while checking user existence.'
      });
    }

    const userExists = existingUser && existingUser.length > 0;

    // User should be allowed if they either used an invite code OR exist in old_users table
    const shouldAllowAccess = hasUsedCode || userExists;

    // Add debug logging
    console.log(`[InviteCodeController] Query result for ${walletAddress.substring(0, 8)}:`, {
      existingUsage,
      hasUsedCode,
      userExists,
      shouldAllowAccess,
      inviteResultLength: existingUsage?.length || 0,
      userResultLength: existingUser?.length || 0
    });

    res.status(200).json({
      success: true,
      data: {
        hasUsedInviteCode: shouldAllowAccess,
        inviteCode: hasUsedCode ? existingUsage[0].code : null,
        usedAt: hasUsedCode ? existingUsage[0].used_at : null,
        userExists: userExists,
        userCreatedAt: userExists ? existingUser[0].created_at : null,
        accessReason: hasUsedCode ? 'invite_code' : (userExists ? 'existing_user' : 'none')
      }
    });

  } catch (error: any) {
    console.error('Error in checkInviteCodeUsage:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while checking invite code usage'
    });
  }
}