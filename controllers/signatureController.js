const crypto = require('crypto');
const storage = require('../services/storageService');
const SignedDocument = require('../models/SignedDocument');

exports.index = async (req, res) => {
  try {
    const documents = await SignedDocument.findByUserId(req.session.user.id);
    res.render('vault/index', {
      title: 'Digital Signature Vault',
      documents
    });
  } catch (err) {
    console.error('Vault index error:', err);
    res.status(500).render('vault/index', {
      title: 'Digital Signature Vault',
      documents: [],
      error: 'Could not load signed documents.'
    });
  }
};

exports.showSign = (req, res) => {
  res.render('vault/sign', {
    title: 'Sign Document',
    error: null
  });
};

exports.sign = async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).render('vault/sign', {
        title: 'Sign Document',
        error: 'Please select a file to sign.'
      });
    }

    const sha256 = crypto
      .createHash('sha256')
      .update(req.file.buffer)
      .digest('hex');

    const uploaded = await storage.uploadFile(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );

    await SignedDocument.create({
      userId: req.session.user.id,
      fileUrl: uploaded.url,
      sha256
    });

    res.redirect('/vault');
  } catch (err) {
    console.error('Vault sign error:', err);
    res.status(500).render('vault/sign', {
      title: 'Sign Document',
      error: err.message || 'Failed to sign and store document.'
    });
  }
};

exports.showVerify = (req, res) => {
  res.render('vault/verify', {
    title: 'Verify Document Hash',
    result: null,
    error: null
  });
};

exports.verify = async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).render('vault/verify', {
        title: 'Verify Document Hash',
        result: null,
        error: 'Please select a file to verify.'
      });
    }

    const sha256 = crypto
      .createHash('sha256')
      .update(req.file.buffer)
      .digest('hex');

    const match = await SignedDocument.findByHash(sha256);

    res.render('vault/verify', {
      title: 'Verify Document Hash',
      result: {
        verified: Boolean(match),
        sha256,
        document: match
      },
      error: null
    });
  } catch (err) {
    console.error('Vault verify error:', err);
    res.status(500).render('vault/verify', {
      title: 'Verify Document Hash',
      result: null,
      error: err.message || 'Failed to verify document.'
    });
  }
};
