// Script to generate 1000 unique invite codes and output SQL INSERT statement
// Run with: node generate-invite-codes.js

function generateRandomCode(length = 8) {
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return result;
}

function generateUniqueCodes(count = 1000) {
  const codes = new Set();
  
  console.log(`Generating ${count} unique invite codes...`);
  
  while (codes.size < count) {
    const code = generateRandomCode(8);
    codes.add(code);
  }
  
  return Array.from(codes);
}

function generateSQL(codes) {
  console.log(`-- SQL script to insert ${codes.length} invite codes into the invite_codes table`);
  console.log(`-- Generated on: ${new Date().toISOString()}`);
  console.log('-- Run this script in your Supabase SQL editor\n');
  
  console.log('BEGIN;');
  console.log('');
  
  // Split into batches of 100 for better performance
  const batchSize = 100;
  for (let i = 0; i < codes.length; i += batchSize) {
    const batch = codes.slice(i, i + batchSize);
    const values = batch.map(code => `('${code}')`).join(',\n  ');
    
    console.log(`-- Batch ${Math.floor(i / batchSize) + 1} (${batch.length} codes)`);
    console.log(`INSERT INTO invite_codes (code) VALUES`);
    console.log(`  ${values};`);
    console.log('');
  }
  
  console.log('COMMIT;');
  console.log('');
  console.log(`-- Verification query to check the inserted codes:`);
  console.log(`SELECT COUNT(*) as total_codes FROM invite_codes WHERE is_used = FALSE;`);
  console.log(`-- Should return: ${codes.length}`);
}

// Generate codes and output SQL
const codes = generateUniqueCodes(1000);
generateSQL(codes);

console.error(`✅ Generated ${codes.length} unique invite codes!`);
console.error('💡 Copy the SQL output above and run it in your Supabase SQL editor.');
console.error('⚠️  Make sure to scroll up to see all the SQL statements.');

// Optional: Save codes to a file for backup
const fs = require('fs');
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const filename = `invite-codes-${timestamp}.json`;

try {
  fs.writeFileSync(filename, JSON.stringify({
    generated_at: new Date().toISOString(),
    total_codes: codes.length,
    codes: codes
  }, null, 2));
  console.error(`📄 Codes also saved to: ${filename}`);
} catch (error) {
  console.error('⚠️  Could not save codes to file:', error.message);
}