const FilingRequest = require('../models/FilingRequest');
const storage = require('../services/storageService');

const ALLOWED_STATUSES = ['Submitted', 'Filed', 'Rejected', 'Confirmed'];

exports.index = async (req, res) => {
  try {
    const signedDocs = await FilingRequest.findSignedDocumentsByUserId(req.session.user.id);
    const filings = await FilingRequest.findAllWithDetails(req.session.user);

    res.render('filings/index', {
      title: 'Manual Filing Dispatch',
      signedDocs,
      filings,
      allowedStatuses: ALLOWED_STATUSES,
      error: null
    });
  } catch (err) {
    console.error('Filings index error:', err);
    res.status(500).render('filings/index', {
      title: 'Manual Filing Dispatch',
      signedDocs: [],
      filings: [],
      allowedStatuses: ALLOWED_STATUSES,
      error: 'Could not load filing dispatches.'
    });
  }
};

exports.create = async (req, res) => {
  try {
    const documentId = Number(req.body.document_id);
    const reason = (req.body.reason || '').trim();

    if (!documentId) {
      const signedDocs = await FilingRequest.findSignedDocumentsByUserId(req.session.user.id);
      const filings = await FilingRequest.findAllWithDetails(req.session.user);
      return res.status(400).render('filings/index', {
        title: 'Manual Filing Dispatch',
        signedDocs,
        filings,
        allowedStatuses: ALLOWED_STATUSES,
        error: 'Please select a signed document from your vault to dispatch.'
      });
    }

    await FilingRequest.create({
      userId: req.session.user.id,
      documentId,
      reason
    });

    res.redirect('/filings');
  } catch (err) {
    console.error('Create filing error:', err);
    res.status(500).redirect('/filings');
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const role = req.session.user && req.session.user.role;
    if (role !== 'consultant' && role !== 'admin') {
      return res.status(403).redirect('/filings');
    }

    const status = ALLOWED_STATUSES.includes(req.body.status) ? req.body.status : 'Submitted';
    const reason = (req.body.reason || '').trim() || null;
    let receiptUrl = null;

    if (req.file && req.file.buffer) {
      const uploaded = await storage.uploadFile(req.file.buffer, req.file.originalname);
      receiptUrl = uploaded.url;
    }

    await FilingRequest.updateStatus({
      id: Number(req.params.id),
      consultantId: req.session.user.id,
      status,
      reason,
      receiptUrl
    });

    res.redirect('/filings');
  } catch (err) {
    console.error('Update filing status error:', err);
    res.status(500).redirect('/filings');
  }
};
