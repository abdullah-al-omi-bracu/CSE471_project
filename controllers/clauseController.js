const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { PDFParse } = require('pdf-parse');
const mammoth = require('mammoth');
const geminiService = require('../services/geminiService');
const Contract = require('../models/Contract');
const Clause = require('../models/Clause');

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const CONTRACT_DIRECTORY = path.join(__dirname, '..', 'uploads', 'contracts');
const RISK_LEVELS = new Set(['Low', 'Medium', 'High']);
const translationsInFlight = new Map();

function getGeminiErrorResponse(error) {
  const status = error.code === 'RATE_LIMIT'
    ? 429
    : error.code === 'TIMEOUT' || error.code === 'UNAVAILABLE' ||
      error.code === 'CONFIG' || error.code === 'AUTH' || error.code === 'NOT_FOUND'
      ? 503
      : 502;
  const messages = {
    CONFIG: 'AI analysis is not configured yet. Please contact support.',
    AUTH: 'AI analysis is not configured correctly. Please contact support.',
    NOT_FOUND: 'The AI service is temporarily unavailable. Please try again later.',
    RATE_LIMIT: 'The AI service is busy right now. Please wait a moment and try again.',
    TIMEOUT: 'The AI request took too long. Please try again.',
    UNAVAILABLE: 'The AI service is temporarily unavailable. Please try again later.',
    BAD_RESPONSE: 'The AI returned an unreadable answer. Please try again.'
  };
  return {
    status,
    message: messages[error.code] || messages.UNAVAILABLE
  };
}

async function renderIndex(req, res, error = null, status = 200) {
  let contracts;
  try {
    contracts = await Contract.findByUserId(req.session.user.id);
  } catch (loadError) {
    console.error(loadError);
    return res.status(500).render('contracts/index', {
      contracts: [],
      error: 'Your contracts could not be loaded. Please try again.'
    });
  }
  return res.status(status).render('contracts/index', { contracts, error });
}

function validateFile(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    return { error: 'Choose a PDF or DOCX file to upload.' };
  }
  if (file.size > MAX_FILE_SIZE) {
    return { error: 'The file is too large. Choose a file no larger than 10 MB.' };
  }

  const extension = path.extname(file.originalname || '').toLowerCase();
  if (extension !== '.pdf' && extension !== '.docx') {
    return { error: 'Only PDF and DOCX files are accepted.' };
  }
  if (extension === '.pdf' && file.buffer.subarray(0, 4).toString('ascii') !== '%PDF') {
    return { error: 'This file does not have a valid PDF signature.' };
  }
  if (extension === '.docx' && file.buffer.subarray(0, 2).toString('ascii') !== 'PK') {
    return { error: 'This file does not have a valid DOCX signature.' };
  }
  return { extension };
}

async function extractText(file, extension) {
  if (extension === '.docx') {
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    return result.value;
  }

  const parser = new PDFParse({ data: file.buffer });
  try {
    const result = await parser.getText();
    return result.text;
  } finally {
    await parser.destroy();
  }
}

async function saveLocalFile(file, filename) {
  // TODO: Switch to storageService.uploadFile(file.buffer, filename, file.mimetype) when it exists.
  await fs.mkdir(CONTRACT_DIRECTORY, { recursive: true });
  const absolutePath = path.join(CONTRACT_DIRECTORY, filename);
  await fs.writeFile(absolutePath, file.buffer, { flag: 'wx' });
  return {
    absolutePath,
    url: path.posix.join('uploads', 'contracts', filename)
  };
}

function getTitle(originalName) {
  const fileName = path.basename(originalName);
  return path.basename(fileName, path.extname(fileName))
    .replace(/[\x00-\x1f\x7f]/g, '')
    .trim()
    .slice(0, 200) || 'Uploaded contract';
}

function getValidatedRisks(riskResults, clauses) {
  if (!Array.isArray(riskResults)) return [];

  const risksByIndex = new Map();
  for (const result of riskResults) {
    if (
      !result ||
      !Number.isInteger(result.index) ||
      result.index < 0 ||
      result.index >= clauses.length ||
      !RISK_LEVELS.has(result.risk_level) ||
      typeof result.risk_reason !== 'string'
    ) {
      continue;
    }

    const reason = result.risk_reason.trim();
    if (!reason || reason.length > 500 || risksByIndex.has(result.index)) continue;
    risksByIndex.set(result.index, {
      risk_level: result.risk_level,
      risk_reason: reason
    });
  }
  return risksByIndex;
}

function renderClauses(res, req, contract, clauses) {
  const counts = { High: 0, Medium: 0, Low: 0, unflagged: 0 };
  for (const clause of clauses) {
    if (RISK_LEVELS.has(clause.risk_level)) counts[clause.risk_level]++;
    else counts.unflagged++;
  }

  const riskyOnly = req.query.filter === 'risky';
  const visibleClauses = riskyOnly
    ? clauses.filter((clause) => clause.risk_level === 'High' || clause.risk_level === 'Medium')
    : clauses;
  return res.render('contracts/clauses', {
    contract,
    clauses: visibleClauses,
    counts,
    riskyOnly,
    scanNotice: req.query.riskScan === 'failed'
      ? 'Risk scanning did not finish during upload. Your clauses were saved; use Re-scan to try again.'
      : req.query.riskScan === 'save-failed'
        ? 'The scan completed, but its results could not be saved. Existing risk flags were kept; please try Re-scan again.'
        : req.query.rescanned === '1'
          ? 'Risk scan completed and results were updated.'
          : null
  });
}

exports.index = (req, res) => renderIndex(req, res);

exports.handleUploadError = (req, res, error) => {
  const tooLarge = error.code === 'LIMIT_FILE_SIZE';
  const message = tooLarge
    ? 'The file is too large. Choose a file no larger than 10 MB.'
    : 'Upload one PDF or DOCX file and try again.';
  return renderIndex(req, res, message, tooLarge ? 413 : 400);
};

exports.upload = async (req, res) => {
  const file = req.file;
  const validation = validateFile(file);
  if (validation.error) return renderIndex(req, res, validation.error, 400);

  let contractText;
  try {
    contractText = await extractText(file, validation.extension);
  } catch (error) {
    console.error(error);
    return renderIndex(
      req,
      res,
      "We couldn't read text from that file. Make sure it's a valid, readable PDF or DOCX.",
      422
    );
  }
  if (typeof contractText !== 'string' || !contractText.trim()) {
    return renderIndex(
      req,
      res,
      'No readable text was found. The document may be scanned; try a text-based PDF or DOCX.',
      422
    );
  }

  let clauses;
  try {
    clauses = await geminiService.extractClauses(contractText);
  } catch (error) {
    if (error instanceof geminiService.GeminiError) {
      return res.status(getGeminiErrorResponse(error).status).render('errors/ai-error', {
        errorCode: error.code
      });
    }
    console.error(error);
    return renderIndex(
      req,
      res,
      "We couldn't analyze the contract right now. Please try uploading it again.",
      502
    );
  }

  let riskScanFailed = false;
  let riskResults = new Map();
  try {
    const aiRisks = await geminiService.flagRisks(
      clauses.map(({ title, type, original_text }) => ({ title, type, original_text }))
    );
    riskResults = getValidatedRisks(aiRisks, clauses);
  } catch (error) {
    if (!(error instanceof geminiService.GeminiError)) console.error(error);
    riskScanFailed = true;
  }

  clauses = clauses.map((clause, index) => {
    const risk = riskResults.get(index);
    return {
      ...clause,
      risk_level: risk ? risk.risk_level : null,
      risk_reason: risk ? risk.risk_reason : null
    };
  });

  const filename = `${crypto.randomBytes(16).toString('hex')}${validation.extension}`;
  let storedPath;
  try {
    const storedFile = await saveLocalFile(file, filename);
    storedPath = storedFile.absolutePath;
    const contractId = await Contract.createWithClauses({
      userId: req.session.user.id,
      fileUrl: storedFile.url,
      title: getTitle(file.originalname),
      clauses
    });
    return res.redirect(`/contracts/${contractId}${riskScanFailed ? '?riskScan=failed' : ''}`);
  } catch (error) {
    if (storedPath) {
      try {
        await fs.unlink(storedPath);
      } catch (cleanupError) {
        console.error(cleanupError);
      }
    }
    console.error(error);
    return renderIndex(
      req,
      res,
      "We couldn't save the contract. Please try again.",
      500
    );
  }
};

exports.showContract = async (req, res) => {
  const contractId = Number(req.params.id);
  if (!Number.isSafeInteger(contractId) || contractId < 1) return res.sendStatus(404);

  try {
    const contract = await Contract.findByIdForUser(contractId, req.session.user.id);
    if (!contract) return res.sendStatus(404);
    const clauses = await Clause.findByContractId(contractId);
    const auditStatuses = await Clause.findAuditStatusesByContractId(contractId);
    const statusesByClauseId = new Map(
      auditStatuses.map(({ clause_id, status }) => [clause_id, status])
    );
    for (const clause of clauses) {
      clause.audit_status = statusesByClauseId.get(clause.id) || null;
    }
    return renderClauses(res, req, contract, clauses);
  } catch (error) {
    console.error(error);
    return res.status(500).send('The contract could not be loaded. Please try again.');
  }
};

exports.rescan = async (req, res) => {
  const contractId = Number(req.params.id);
  if (!Number.isSafeInteger(contractId) || contractId < 1) return res.sendStatus(404);

  try {
    const contract = await Contract.findByIdForUser(contractId, req.session.user.id);
    if (!contract) return res.sendStatus(404);

    const clauses = await Clause.findByContractId(contractId);
    const aiRisks = await geminiService.flagRisks(
      clauses.map(({ title, type, original_text }) => ({ title, type, original_text }))
    );
    const risksByIndex = getValidatedRisks(aiRisks, clauses);
    const risks = Array.from(risksByIndex, ([index, risk]) => ({
      id: clauses[index].id,
      level: risk.risk_level,
      reason: risk.risk_reason
    }));

    try {
      await Clause.replaceRisksForContract(contractId, risks);
    } catch (error) {
      console.error(error);
      return res.redirect(`/contracts/${contractId}?riskScan=save-failed`);
    }
    return res.redirect(`/contracts/${contractId}?rescanned=1`);
  } catch (error) {
    if (!(error instanceof geminiService.GeminiError)) console.error(error);
    return res.redirect(`/contracts/${contractId}?riskScan=failed`);
  }
};

function createPlainTextError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function generateAndSavePlainText(clauseId, userId, originalText) {
  return (async () => {
    let generatedText;
    try {
      generatedText = await geminiService.toPlainEnglish(originalText);
    } catch (error) {
      if (error instanceof geminiService.GeminiError) throw error;
      throw createPlainTextError(
        'We could not translate this clause right now. Please try again.',
        502
      );
    }

    const plainText = typeof generatedText === 'string'
      ? generatedText.trim().slice(0, 1000)
      : '';
    if (!plainText) {
      throw createPlainTextError(
        'We could not translate this clause right now. Please try again.',
        502
      );
    }

    if (await Clause.savePlainText(clauseId, plainText)) return plainText;

    const savedClause = await Clause.findByIdForUser(clauseId, userId);
    if (savedClause && typeof savedClause.plain_text === 'string' && savedClause.plain_text.trim()) {
      return savedClause.plain_text.trim().slice(0, 1000);
    }
    throw createPlainTextError(
      'The translation could not be saved. Please try again.',
      500
    );
  })();
}

exports.translate = async (req, res) => {
  const clauseId = Number(req.params.id);
  if (!Number.isSafeInteger(clauseId) || clauseId < 1) {
    return res.status(404).json({ error: 'Clause not found.' });
  }

  const userId = req.session.user.id;
  let clause;
  try {
    clause = await Clause.findByIdForUser(clauseId, userId);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'The clause could not be loaded. Please try again.' });
  }
  if (!clause) return res.status(404).json({ error: 'Clause not found.' });
  if (typeof clause.plain_text === 'string' && clause.plain_text.trim()) {
    return res.json({ plainText: clause.plain_text.trim().slice(0, 1000) });
  }

  let translationPromise = translationsInFlight.get(clauseId);
  if (!translationPromise) {
    translationPromise = generateAndSavePlainText(clauseId, userId, clause.original_text);
    translationsInFlight.set(clauseId, translationPromise);
  }

  try {
    const plainText = await translationPromise;
    return res.json({ plainText });
  } catch (error) {
    if (error instanceof geminiService.GeminiError) {
      const response = getGeminiErrorResponse(error);
      return res.status(response.status).json({ error: response.message });
    }
    if (error.statusCode !== 502) console.error(error);
    return res.status(error.statusCode || 500).json({
      error: error.statusCode === 502
        ? error.message
        : 'The translation could not be saved. Please try again.'
    });
  } finally {
    if (translationsInFlight.get(clauseId) === translationPromise) {
      translationsInFlight.delete(clauseId);
    }
  }
};
