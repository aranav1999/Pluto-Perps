import { Request, Response } from 'express';
import supabase from '../db/supabase';

/**
 * Store a closed position with final PnL
 * POST /api/perps/position-closed
 */
export async function storeClosedPosition(req: Request, res: Response) {
  try {
    const {
      userId,
      walletAddress,
      marketIndex,
      marketSymbol,
      direction,
      entryPrice,
      closePrice,
      size,
      leverage,
      realizedPnl,
      openedAt,
      closedAt,
      closeTransactionSignature
    } = req.body;

    // Debug: Log received body
    console.log('📥 Position close request body:', req.body);

    // Validate required parameters (fix: marketIndex can be 0)
    if (!walletAddress || typeof marketIndex !== 'number' || !marketSymbol || !direction) {
      console.log('❌ Validation failed:', { walletAddress, marketIndex, marketSymbol, direction });
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: walletAddress, marketIndex, marketSymbol, direction'
      });
    }

    if (!['LONG', 'SHORT'].includes(direction)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid direction. Must be LONG or SHORT'
      });
    }

    if (typeof entryPrice !== 'number' || typeof closePrice !== 'number' || 
        typeof size !== 'number' || typeof leverage !== 'number' || 
        typeof realizedPnl !== 'number') {
      return res.status(400).json({
        success: false,
        error: 'Invalid numeric values for entryPrice, closePrice, size, leverage, or realizedPnl'
      });
    }

    console.log(`Storing closed position for wallet ${walletAddress}: ${direction} ${size} ${marketSymbol} @ ${closePrice} | PnL: ${realizedPnl}`);

    // Insert position history record
    const { data, error } = await supabase
      .from('position_history')
      .insert({
        user_id: walletAddress, // Use wallet address as user identifier
        wallet_address: walletAddress,
        market_index: marketIndex,
        market_symbol: marketSymbol,
        direction,
        entry_price: entryPrice,
        close_price: closePrice,
        size: Math.abs(size), // Ensure size is positive
        leverage,
        realized_pnl: realizedPnl,
        opened_at: openedAt || new Date().toISOString(),
        closed_at: closedAt || new Date().toISOString(),
        close_transaction_signature: closeTransactionSignature || null
      })
      .select()
      .single();

    if (error) {
      console.error('Error storing closed position:', error);
      return res.status(500).json({
        success: false,
        error: 'Failed to store closed position',
        details: error.message
      });
    }

    console.log(`✅ Successfully stored closed position for ${walletAddress} | ID: ${data.id}`);

    res.status(201).json({
      success: true,
      data,
      message: 'Position history recorded successfully'
    });

  } catch (error: any) {
    console.error('Error in storeClosedPosition:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while storing closed position',
      message: error.message
    });
  }
}

/**
 * Get position history for a wallet
 * GET /api/perps/history/:walletAddress
 */
export async function getPositionHistory(req: Request, res: Response) {
  try {
    const { walletAddress } = req.params;
    const { 
      driftAccountAddress, 
      marketIndex, 
      direction, 
      limit = '50', 
      offset = '0',
      sortBy = 'closed_at',
      sortOrder = 'desc'
    } = req.query;

    if (!walletAddress) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameter: walletAddress'
      });
    }

    console.log(`Fetching position history for wallet ${walletAddress}`);

    let query = supabase
      .from('position_history')
      .select('*')
      .eq('user_id', walletAddress);

    // Apply filters if provided
    if (driftAccountAddress && typeof driftAccountAddress === 'string') {
      query = query.eq('wallet_address', driftAccountAddress);
    }

    if (marketIndex && typeof marketIndex === 'string') {
      query = query.eq('market_index', parseInt(marketIndex));
    }

    if (direction && typeof direction === 'string' && ['LONG', 'SHORT'].includes(direction)) {
      query = query.eq('direction', direction);
    }

    // Apply sorting
    const validSortColumns = ['closed_at', 'opened_at', 'realized_pnl', 'created_at'];
    const sortColumn = validSortColumns.includes(sortBy as string) ? sortBy as string : 'closed_at';
    const order = sortOrder === 'asc' ? false : true; // true = descending
    
    query = query.order(sortColumn, { ascending: !order });

    // Apply pagination
    const limitNum = Math.min(parseInt(limit as string) || 50, 100); // Max 100 records
    const offsetNum = parseInt(offset as string) || 0;
    
    query = query.range(offsetNum, offsetNum + limitNum - 1);

    const { data, error, count } = await query;

    if (error) {
      console.error('Error fetching position history:', error);
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch position history',
        details: error.message
      });
    }

    // Calculate summary statistics
    const summary = {
      totalPositions: data?.length || 0,
      totalPnl: data?.reduce((sum, pos) => sum + parseFloat(pos.realized_pnl), 0) || 0,
      winningTrades: data?.filter(pos => parseFloat(pos.realized_pnl) > 0).length || 0,
      losingTrades: data?.filter(pos => parseFloat(pos.realized_pnl) < 0).length || 0,
      winRate: 0
    };

    if (summary.totalPositions > 0) {
      summary.winRate = (summary.winningTrades / summary.totalPositions) * 100;
    }

    res.status(200).json({
      success: true,
      data: data || [],
      pagination: {
        limit: limitNum,
        offset: offsetNum,
        total: count
      },
      summary,
      filters: {
        walletAddress: driftAccountAddress || null,
        marketIndex: marketIndex ? parseInt(marketIndex as string) : null,
        direction: direction || null
      }
    });

  } catch (error: any) {
    console.error('Error in getPositionHistory:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while fetching position history',
      message: error.message
    });
  }
}

/**
 * Get trading statistics for a wallet
 * GET /api/perps/stats/:walletAddress
 */
export async function getTradingStats(req: Request, res: Response) {
  try {
    const { walletAddress } = req.params;
    const { driftAccountAddress, days = '30' } = req.query;

    if (!walletAddress) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameter: walletAddress'
      });
    }

    console.log(`Fetching trading stats for wallet ${walletAddress} (last ${days} days)`);

    const daysNum = Math.min(parseInt(days as string) || 30, 365); // Max 1 year
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysNum);

    let query = supabase
      .from('position_history')
      .select('*')
      .eq('user_id', walletAddress)
      .gte('closed_at', startDate.toISOString());

    if (driftAccountAddress && typeof driftAccountAddress === 'string') {
      query = query.eq('wallet_address', driftAccountAddress);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching trading stats:', error);
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch trading stats',
        details: error.message
      });
    }

    const positions = data || [];

    // Calculate comprehensive stats
    const stats = {
      totalTrades: positions.length,
      totalPnl: positions.reduce((sum, pos) => sum + parseFloat(pos.realized_pnl), 0),
      winningTrades: positions.filter(pos => parseFloat(pos.realized_pnl) > 0).length,
      losingTrades: positions.filter(pos => parseFloat(pos.realized_pnl) < 0).length,
      winRate: 0,
      avgWin: 0,
      avgLoss: 0,
      largestWin: 0,
      largestLoss: 0,
      profitFactor: 0,
      totalVolume: positions.reduce((sum, pos) => sum + (parseFloat(pos.size) * parseFloat(pos.close_price)), 0),
      avgLeverage: 0,
      marketBreakdown: {} as Record<string, { trades: number; pnl: number }>,
      directionBreakdown: { LONG: { trades: 0, pnl: 0 }, SHORT: { trades: 0, pnl: 0 } }
    };

    if (stats.totalTrades > 0) {
      const winningPositions = positions.filter(pos => parseFloat(pos.realized_pnl) > 0);
      const losingPositions = positions.filter(pos => parseFloat(pos.realized_pnl) < 0);

      stats.winRate = (stats.winningTrades / stats.totalTrades) * 100;
      stats.avgWin = winningPositions.length > 0 ? 
        winningPositions.reduce((sum, pos) => sum + parseFloat(pos.realized_pnl), 0) / winningPositions.length : 0;
      stats.avgLoss = losingPositions.length > 0 ? 
        losingPositions.reduce((sum, pos) => sum + parseFloat(pos.realized_pnl), 0) / losingPositions.length : 0;
      stats.largestWin = Math.max(...positions.map(pos => parseFloat(pos.realized_pnl)));
      stats.largestLoss = Math.min(...positions.map(pos => parseFloat(pos.realized_pnl)));
      stats.avgLeverage = positions.reduce((sum, pos) => sum + parseFloat(pos.leverage), 0) / positions.length;

      const totalWins = winningPositions.reduce((sum, pos) => sum + parseFloat(pos.realized_pnl), 0);
      const totalLosses = Math.abs(losingPositions.reduce((sum, pos) => sum + parseFloat(pos.realized_pnl), 0));
      stats.profitFactor = totalLosses > 0 ? totalWins / totalLosses : totalWins > 0 ? Infinity : 0;

      // Market breakdown
      positions.forEach(pos => {
        const market = pos.market_symbol;
        if (!stats.marketBreakdown[market]) {
          stats.marketBreakdown[market] = { trades: 0, pnl: 0 };
        }
        stats.marketBreakdown[market].trades++;
        stats.marketBreakdown[market].pnl += parseFloat(pos.realized_pnl);
      });

      // Direction breakdown
      positions.forEach(pos => {
        const direction = pos.direction as 'LONG' | 'SHORT';
        stats.directionBreakdown[direction].trades++;
        stats.directionBreakdown[direction].pnl += parseFloat(pos.realized_pnl);
      });
    }

    res.status(200).json({
      success: true,
      data: stats,
      period: {
        days: daysNum,
        startDate: startDate.toISOString(),
        endDate: new Date().toISOString()
      },
      walletAddress: driftAccountAddress || null
    });

  } catch (error: any) {
    console.error('Error in getTradingStats:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while fetching trading stats',
      message: error.message
    });
  }
}