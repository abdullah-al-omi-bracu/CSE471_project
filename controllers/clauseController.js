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
    console.error(error);
    return renderIndex(
      req,
      res,
      "We couldn't analyze the contract right now. Please try uploading it again.",
      502
    );
  }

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
    return res.redirect(`/contracts/${contractId}`);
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
    return res.render('contracts/clauses', { contract, clauses });
  } catch (error) {
    console.error(error);
    return res.status(500).send('The contract could not be loaded. Please try again.');
  }
};
