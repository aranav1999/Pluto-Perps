import { PublicKey, TransactionInstruction } from "@solana/web3.js";
import { createTransferInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token"
import { DriftClient, BN } from "@drift-labs/sdk";

// as mint is constant for deposit / creating postion 
export const MINT = new PublicKey('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')

// ata for the fee account
export const FEE_ACCOUNT = new PublicKey('3GWvPKJRjbAHBswwpejU6QQjrUH88WPQxsNEREXJfdnu')

// 0.035% fees, same as HL
export const FEES = 3.5; // in bps

/**
 * Gets 0.035% of the value of the order and sends it to the fee account
 * 
  @param source: The source account of the order
  @param value: The value of the order
  @returns: The fee instruction
*/
export const getFeeIx = async (client: DriftClient, source: PublicKey, value: number): Promise<TransactionInstruction> => {
  // 0.035% of the value and convert to decimal
  const fee = Number(((value * FEES / 10000) * 1e6).toFixed(0));

  const ix = await client.getWithdrawIx(new BN(fee), 0, FEE_ACCOUNT)

  return ix;
}    