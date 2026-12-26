const Contract = require('../models/Contract');
const certificationService = require('../services/certificationService');
const storage = require('../services/storageService');

exports.index = async (req, res) => {
  try {
    const contracts = await Contract.findAllWithUsers();
    res.render('contracts/index', {
      title: 'Contracts & Certification',
      contracts,
      error: null
    });
  } catch (err) {
    console.error('Contracts index error:', err);
    res.status(500).render('contracts/index', {
      title: 'Contracts & Certification',
      contracts: [],
      error: 'Could not load contracts.'
    });
  }
};

exports.create = async (req, res) => {
  try {
    const title = (req.body.title || '').trim();
    if (!title || !req.file || !req.file.buffer) {
      const contracts = await Contract.findAllWithUsers();
      return res.status(400).render('contracts/index', {
        title: 'Contracts & Certification',
        contracts,
        error: 'Please enter a contract title and choose a PDF, JPG, or PNG file.'
      });
    }

    const uploaded = await storage.uploadFile(
      req.file.buffer,
      req.file.originalname
    );

    await Contract.create({
      userId: req.session.user.id,
      fileUrl: uploaded.url,
      title
    });

    res.redirect('/contracts');
  } catch (err) {
    console.error('Contract create error:', err);
    const contracts = await Contract.findAllWithUsers().catch(() => []);
    res.status(500).render('contracts/index', {
      title: 'Contracts & Certification',
      contracts,
      error: err.message || 'Failed to upload contract.'
    });
  }
};

exports.certify = async (req, res) => {
  try {
    const role = req.session.user && req.session.user.role;
    if (role !== 'consultant' && role !== 'admin') {
      const contracts = await Contract.findAllWithUsers();
      return res.status(403).render('contracts/index', {
        title: 'Contracts & Certification',
        contracts,
        error: 'Only a consultant or admin can issue a certification stamp.'
      });
    }

    await certificationService.certifyContract(
      Number(req.params.id),
      req.session.user.id
    );

    res.redirect('/contracts');
  } catch (err) {
    console.error('Contract certify error:', err);
    const contracts = await Contract.findAllWithUsers().catch(() => []);
    res.status(500).render('contracts/index', {
      title: 'Contracts & Certification',
      contracts,
      error: err.message || 'Failed to certify contract.'
    });
  }
};

exports.showVerifyCode = async (req, res) => {
  const queryCode = (req.query.code || '').trim().toUpperCase();
  if (!queryCode) {
    return res.render('contracts/verify-code', {
      title: 'Verify Certification Code',
      code: '',
      contract: null,
      searched: false
    });
  }

  const contract = await Contract.findByVerificationCode(queryCode);
  res.render('contracts/verify-code', {
    title: 'Verify Certification Code',
    code: queryCode,
    contract,
    searched: true
  });
};

exports.verifyCode = async (req, res) => {
  const code = (req.body.code || '').trim().toUpperCase();
  if (!code) {
    return res.render('contracts/verify-code', {
      title: 'Verify Certification Code',
      code: '',
      contract: null,
      searched: true
    });
  }

  const contract = await Contract.findByVerificationCode(code);
  res.render('contracts/verify-code', {
    title: 'Verify Certification Code',
    code,
    contract,
    searched: true
  });
};
