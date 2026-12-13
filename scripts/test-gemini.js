require('dotenv').config();

const {
  extractClauses,
  flagRisks,
  toPlainEnglish
} = require('../services/geminiService');

const SAMPLE_CONTRACT = `Payment is due within 90 days of receiving an invoice.
Either party may terminate this agreement with 30 days' written notice.
The supplier's total liability is unlimited, while the customer's liability
is capped at the fees paid in the previous month.`;

async function main() {
  const clauses = await extractClauses(SAMPLE_CONTRACT);
  console.log('\n=== extractClauses ===');
  console.log(JSON.stringify(clauses, null, 2));

  const risks = await flagRisks(clauses);
  console.log('\n=== flagRisks ===');
  console.log(JSON.stringify(risks, null, 2));

  const explanation = clauses.length
    ? await toPlainEnglish(clauses[0].original_text)
    : 'No clauses were returned to explain.';
  console.log('\n=== toPlainEnglish ===');
  console.log(explanation);

}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
