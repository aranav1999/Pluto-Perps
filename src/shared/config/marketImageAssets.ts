/**
 * Static Market Image Assets
 * 
 * All require() statements must be at the top level for Metro bundler
 * to properly analyze and bundle them at build time.
 */

// Major Crypto Assets (Tier 1)
const SOL_IMAGE = require('../../assets/images/markets/sol.svg');
const BTC_IMAGE = require('../../assets/images/markets/btc.svg');
const ETH_IMAGE = require('../../assets/images/markets/eth-v1.svg');
const USDC_IMAGE = require('../../assets/images/markets/usdc.svg');
const USDT_IMAGE = require('../../assets/images/markets/usdt.svg');

// Layer 1s & Infrastructure 
const APT_IMAGE = require('../../assets/images/markets/apt.svg');
const SUI_IMAGE = require('../../assets/images/markets/sui.svg');
const AVAX_IMAGE = require('../../assets/images/markets/avax.svg');
const TON_IMAGE = require('../../assets/images/markets/ton.svg');
const ADA_IMAGE = require('../../assets/images/markets/ada.svg');
const BERA_IMAGE = require('../../assets/images/markets/bera.svg');
const IP_IMAGE = require('../../assets/images/markets/ip.svg');

// Layer 2s
const POL_IMAGE = require('../../assets/images/markets/pol.svg');
const ARB_IMAGE = require('../../assets/images/markets/arb.svg');
const OP_IMAGE = require('../../assets/images/markets/op.svg');

// Exchange Tokens
const BNB_IMAGE = require('../../assets/images/markets/bnb.svg');
const HYPE_IMAGE = require('../../assets/images/markets/hype.svg');
const ME_IMAGE = require('../../assets/images/markets/me.svg');

// Meme Coins & Social Tokens
const DOGE_IMAGE = require('../../assets/images/markets/doge.svg');
const WIF_IMAGE = require('../../assets/images/markets/wif.webp');
const BONK_IMAGE = require('../../assets/images/markets/bonk.webp');
const PEPE_IMAGE = require('../../assets/images/markets/pepe.webp');
const POPCAT_IMAGE = require('../../assets/images/markets/popcat.svg');
const WEN_IMAGE = require('../../assets/images/markets/wen.svg');
const MEW_IMAGE = require('../../assets/images/markets/mew.svg');
const MOTHER_IMAGE = require('../../assets/images/markets/mother.svg');
const MOODENG_IMAGE = require('../../assets/images/markets/moodeng.svg');
const MICHI_IMAGE = require('../../assets/images/markets/michi.svg');
const GOAT_IMAGE = require('../../assets/images/markets/goat.svg');
const FWOG_IMAGE = require('../../assets/images/markets/fwog.svg');
const PNUT_IMAGE = require('../../assets/images/markets/pnut.svg');
const TRUMP_IMAGE = require('../../assets/images/markets/trump.svg');
const MELANIA_IMAGE = require('../../assets/images/markets/melania.svg');
const FARTCOIN_IMAGE = require('../../assets/images/markets/fartcoin.svg');
const AI16Z_IMAGE = require('../../assets/images/markets/ai16z.svg');
const PENGU_IMAGE = require('../../assets/images/markets/pengu.svg');
const LAUNCHCOIN_IMAGE = require('../../assets/images/markets/launchcoin.svg');

// DeFi & Infrastructure
const RENDER_IMAGE = require('../../assets/images/markets/render.svg');
const XRP_IMAGE = require('../../assets/images/markets/xrp.svg');
const HNT_IMAGE = require('../../assets/images/markets/hnt.svg');
const INJ_IMAGE = require('../../assets/images/markets/inj.svg');
const LINK_IMAGE = require('../../assets/images/markets/link.svg');
const RLB_IMAGE = require('../../assets/images/markets/rlb.svg');
const PYTH_IMAGE = require('../../assets/images/markets/pyth.svg');
const TIA_IMAGE = require('../../assets/images/markets/tia.svg');
const JTO_IMAGE = require('../../assets/images/markets/jto.svg');
const SEI_IMAGE = require('../../assets/images/markets/sei.svg');
const W_IMAGE = require('../../assets/images/markets/w.svg');
const KMNO_IMAGE = require('../../assets/images/markets/kmno.svg');
const TNSR_IMAGE = require('../../assets/images/markets/tnsr.svg');
const DRIFT_IMAGE = require('../../assets/images/markets/drift.svg');
const CLOUD_IMAGE = require('../../assets/images/markets/cloud.svg');
const IO_IMAGE = require('../../assets/images/markets/io.svg');
const ZEX_IMAGE = require('../../assets/images/markets/zex.svg');
const JUP_IMAGE = require('../../assets/images/markets/jup.svg');
const DYM_IMAGE = require('../../assets/images/markets/dym.svg');
const TAO_IMAGE = require('../../assets/images/markets/tao.svg');
const DBR_IMAGE = require('../../assets/images/markets/dbr.svg');
const RAY_IMAGE = require('../../assets/images/markets/ray.svg');
const LTC_IMAGE = require('../../assets/images/markets/ltc.svg');
const KAITO_IMAGE = require('../../assets/images/markets/kaito.svg');
const PAXG_IMAGE = require('../../assets/images/markets/paxg.svg');
const PUMP_IMAGE = require('../../assets/images/markets/pump.svg');

/**
 * Static mapping of all market images for Metro bundler compatibility
 * Each require() statement is at the top level for proper static analysis
 */
export const STATIC_MARKET_IMAGES: Record<string, any> = {
  // Major Crypto Assets (Tier 1)
  'SOL': SOL_IMAGE,
  'BTC': BTC_IMAGE,
  'ETH': ETH_IMAGE,
  'USDC': USDC_IMAGE,
  'USDT': USDT_IMAGE,

  // Layer 1s & Infrastructure 
  'APT': APT_IMAGE,
  'SUI': SUI_IMAGE,
  'AVAX': AVAX_IMAGE,
  'TON': TON_IMAGE,
  'ADA': ADA_IMAGE,
  'BERA': BERA_IMAGE,
  'IP': IP_IMAGE,

  // Layer 2s
  'POL': POL_IMAGE,
  'ARB': ARB_IMAGE,
  'OP': OP_IMAGE,

  // Exchange Tokens
  'BNB': BNB_IMAGE,
  'HYPE': HYPE_IMAGE,
  'ME': ME_IMAGE,

  // Meme Coins & Social Tokens
  'DOGE': DOGE_IMAGE,
  'WIF': WIF_IMAGE,
  'BONK': BONK_IMAGE,
  '1MBONK': BONK_IMAGE, // Normalized: 1MBONK → bonk
  'PEPE': PEPE_IMAGE,
  '1MPEPE': PEPE_IMAGE, // Normalized: 1MPEPE → pepe
  'POPCAT': POPCAT_IMAGE,
  'WEN': WEN_IMAGE,
  '1KWEN': WEN_IMAGE, // Normalized: 1KWEN → wen
  'MEW': MEW_IMAGE,
  '1KMEW': MEW_IMAGE, // Normalized: 1KMEW → mew
  'MOTHER': MOTHER_IMAGE,
  'MOODENG': MOODENG_IMAGE,
  'MICHI': MICHI_IMAGE,
  'GOAT': GOAT_IMAGE,
  'FWOG': FWOG_IMAGE,
  'PNUT': PNUT_IMAGE,
  'TRUMP': TRUMP_IMAGE,
  'MELANIA': MELANIA_IMAGE,
  'FARTCOIN': FARTCOIN_IMAGE,
  'AI16Z': AI16Z_IMAGE,
  'PENGU': PENGU_IMAGE,
  'LAUNCHCOIN': LAUNCHCOIN_IMAGE,

  // DeFi & Infrastructure
  'RENDER': RENDER_IMAGE,
  'XRP': XRP_IMAGE,
  'HNT': HNT_IMAGE,
  'INJ': INJ_IMAGE,
  'LINK': LINK_IMAGE,
  'RLB': RLB_IMAGE,
  'PYTH': PYTH_IMAGE,
  'TIA': TIA_IMAGE,
  'JTO': JTO_IMAGE,
  'SEI': SEI_IMAGE,
  'W': W_IMAGE,
  'KMNO': KMNO_IMAGE,
  'TNSR': TNSR_IMAGE,
  'DRIFT': DRIFT_IMAGE,
  'CLOUD': CLOUD_IMAGE,
  'IO': IO_IMAGE,
  'ZEX': ZEX_IMAGE,
  'JUP': JUP_IMAGE,
  'DYM': DYM_IMAGE,
  'TAO': TAO_IMAGE,
  'DBR': DBR_IMAGE,
  'RAY': RAY_IMAGE,
  
  'LTC': LTC_IMAGE,
  'KAITO': KAITO_IMAGE,
  'PAXG': PAXG_IMAGE,
  'PUMP': PUMP_IMAGE,
};
