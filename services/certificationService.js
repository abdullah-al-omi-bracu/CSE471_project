const crypto = require('crypto');
const Contract = require('../models/Contract');

function generateCode() {
  const year = new Date().getFullYear();
  const token = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `LG-${year}-${token}`;
}

async function certifyContract(contractId, consultantId) {
  const contract = await Contract.findById(contractId);
  if (!contract) {
    throw new Error('Contract not found.');
  }
  if (contract.verified_by_counsel) {
    return contract.verification_code;
  }

  let code = generateCode();
  while (await Contract.findByVerificationCode(code)) {
    code = generateCode();
  }

  await Contract.markVerified({ contractId, code, consultantId });
  return code;
}

module.exports = { generateCode, certifyContract };
