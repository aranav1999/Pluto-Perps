import { PublicKey, TransactionInstruction } from "@solana/web3.js";
import { createTransferInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token"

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
export const getFeeIx = (source: PublicKey, value: number): TransactionInstruction => {
  // 0.035% of the value and convert to decimal
  const fee = Number(((value * FEES / 10000) * 1e6).toFixed(0));

  console.log("[getFeeIx fee]", fee);

  const fromTokenAccount = getAssociatedTokenAddressSync(
    MINT,
    source,
    true,
  );

  console.log("[getFeeIx fromTokenAccount]", fromTokenAccount);

  return createTransferInstruction(
    fromTokenAccount,
    new PublicKey(FEE_ACCOUNT),
    source,
    fee,
  );
}    