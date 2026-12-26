const Clause = require('../models/Clause');
const Payment = require('../models/Payment');
const AuditRequest = require('../models/AuditRequest');
const ConsultantProfile = require('../models/ConsultantProfile');
const User = require('../models/User');
const paymentService = require('../services/paymentService');
const notificationService = require('../services/notificationService');
const certificationService = require('../services/certificationService');

const AUDIT_STATUSES = ['Pending', 'Under Review', 'Requires Clarification', 'Approved'];

function getUserChannels(user) {
  const channels = [];
  if (user.alert_email !== 0 && user.owner_alert_email !== 0) channels.push('email');
  if ((user.alert_sms || user.owner_alert_sms) && (user.phone || user.owner_phone)) {
    channels.push('sms');
  }
  return channels.length ? channels : ['email'];
}

async function isApprovedStaff(user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'consultant') {
    const profile = await ConsultantProfile.findByUserId(user.id);
    return Boolean(profile && profile.status === 'approved');
  }
  return false;
}

// ---------- Audit Status Tracker (Kanban Board) ----------
exports.showBoard = async (req, res) => {
  try {
    const user = req.session.user;
    const isStaff = await isApprovedStaff(user);

    // Pending or rejected consultants cannot view the audit board
    if (user.role === 'consultant' && !isStaff) {
      return res.status(403).send('Your consultant account is waiting for admin approval');
    }

    const requests = await AuditRequest.findAllForUser(user, isStaff);
    const columns = {};
    for (const status of AUDIT_STATUSES) {
      columns[status] = [];
    }
    for (const item of requests) {
      if (columns[item.status]) {
        columns[item.status].push(item);
      } else {
        columns.Pending.push(item);
      }
    }

    res.render('audits/board', {
      statuses: AUDIT_STATUSES,
      columns,
      totalCount: requests.length,
      canMoveCards: isStaff,
      flash: req.query.msg || null,
      error: req.query.err || null
    });
  } catch (err) {
    console.error('Audit board error:', err);
    res.status(500).send('Unable to load Audit Status Tracker.');
  }
};

// ---------- One-Tap Expert Escalation ----------
exports.showEscalate = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const clauseId = req.params.clauseId ? Number(req.params.clauseId) : null;

    let selectedClause = null;
    if (clauseId) {
      selectedClause = await Clause.findByIdWithContract(clauseId);
      if (!selectedClause || (selectedClause.owner_id !== userId && req.session.user.role !== 'admin')) {
        return res.redirect('/audits/escalate?err=Clause+not+found+for+your+account');
      }
    }

    const clauses = selectedClause ? [] : await Clause.findByUserId(userId);

    res.render('audits/escalate', {
      selectedClause,
      clauses,
      flatFee: paymentService.FLAT_AUDIT_FEE,
      flash: req.query.msg || null,
      error: req.query.err || null
    });
  } catch (err) {
    console.error('Show escalate error:', err);
    res.status(500).send('Unable to load escalation page.');
  }
};

exports.seedDemoClause = async (req, res) => {
  try {
    await Clause.seedSampleContractWithClauses(req.session.user.id);
    res.redirect('/audits/escalate?msg=Loaded+sample+contract+with+High-risk+clauses');
  } catch (err) {
    console.error('Seed demo clause error:', err);
    res.redirect('/audits/escalate?err=Failed+to+load+sample+clauses');
  }
};

exports.escalate = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const clauseId = Number(req.params.clauseId);
    const provider = req.body.provider === 'bKash' ? 'bKash' : 'SSLCommerz';

    const clause = await Clause.findByIdWithContract(clauseId);
    if (!clause || (clause.owner_id !== userId && req.session.user.role !== 'admin')) {
      return res.redirect('/audits/escalate?err=Selected+clause+was+not+found');
    }

    const user = await User.findById(userId);
    const transactionId = paymentService.generateTransactionId(provider);
    const amount = paymentService.FLAT_AUDIT_FEE;

    const paymentId = await Payment.create({
      userId,
      provider,
      amount,
      transactionId
    });

    if (!req.session.pendingAudits) req.session.pendingAudits = {};
    req.session.pendingAudits[transactionId] = { paymentId, clauseId, userId };

    const sessionResult = await paymentService.createSession({
      provider,
      transactionId,
      amount,
      user: user || req.session.user,
      clause
    });

    res.redirect(sessionResult.gatewayUrl);
  } catch (err) {
    console.error('Escalate error:', err);
    res.redirect('/audits/escalate?err=Unable+to+start+payment+session.+Please+try+again.');
  }
};

exports.showSandboxCheckout = async (req, res) => {
  try {
    const tranId = req.params.tranId;
    const payment = await Payment.findByTransactionId(tranId);
    if (!payment || payment.user_id !== req.session.user.id) {
      return res.redirect('/audits/escalate?err=Payment+session+not+found');
    }

    const pending = req.session.pendingAudits && req.session.pendingAudits[tranId];
    const clause = pending ? await Clause.findByIdWithContract(pending.clauseId) : null;
    const sandboxToken = paymentService.createSandboxToken(payment.transaction_id);

    res.render('audits/sandbox-checkout', { payment, clause, sandboxToken });
  } catch (err) {
    console.error('Sandbox checkout error:', err);
    res.redirect('/audits/escalate?err=Failed+to+load+checkout');
  }
};

exports.paymentSuccess = async (req, res) => {
  try {
    const body = req.body || {};
    const query = req.query || {};
    const tranId = String(body.tran_id || query.tran_id || '').trim();
    const valId = String(body.val_id || query.val_id || '').trim();
    const paymentID = String(body.paymentID || query.paymentID || '').trim();
    const sandboxToken = String(body.sandbox_token || '').trim();
    const bkashStatus = String(query.status || body.status || '').trim().toLowerCase();
    const valueA = body.value_a || query.value_a || query.clause_id;

    if (!tranId) {
      return res.redirect('/audits/escalate?err=Missing+transaction+reference');
    }

    const payment = await Payment.findByTransactionId(tranId);
    if (!payment) {
      return res.redirect('/audits/escalate?err=Payment+record+not+found');
    }

    if (bkashStatus === 'cancel') {
      if (payment.status === 'pending') await Payment.markStatus(payment.id, 'cancelled');
      return res.render('audits/payment-status', {
        status: 'cancelled',
        heading: 'Payment Cancelled',
        message: 'You cancelled the bKash checkout. You can retry whenever you are ready.',
        transactionId: tranId,
        clauseId: Number(valueA) || null
      });
    }

    if (bkashStatus === 'failure') {
      if (payment.status === 'pending') await Payment.markStatus(payment.id, 'failed');
      return res.status(400).render('audits/payment-status', {
        status: 'failed',
        heading: 'Payment Failed',
        message: 'Your bKash payment did not succeed. No audit request was submitted.',
        transactionId: tranId,
        clauseId: Number(valueA) || null
      });
    }

    // Duplicate payment guard
    const existingAudit = await AuditRequest.findByPaymentId(payment.id);
    if (existingAudit) {
      if (req.session && req.session.user) {
        return res.redirect(`/audits/receipt/${existingAudit.id}`);
      }
      const auditDetails = await AuditRequest.findByIdWithDetails(existingAudit.id);
      return res.render('audits/receipt', { audit: auditDetails });
    }

    const verification = await paymentService.verifyPayment({
      provider: payment.provider,
      transactionId: tranId,
      valId,
      paymentID,
      sandboxToken,
      expectedAmount: payment.amount
    });

    if (!verification.verified) {
      await Payment.markStatus(payment.id, 'failed');
      return res.status(400).render('audits/payment-status', {
        status: 'failed',
        heading: 'Payment Verification Failed',
        message: 'We could not verify this payment with the gateway.',
        transactionId: tranId,
        clauseId: Number(valueA) || null
      });
    }

    await Payment.markStatus(payment.id, 'paid');

    const pending = req.session && req.session.pendingAudits && req.session.pendingAudits[tranId];
    let clauseId = (pending && pending.clauseId) || (Number(valueA) > 0 ? Number(valueA) : null);
    if (!clauseId) {
      const userClauses = await Clause.findByUserId(payment.user_id);
      clauseId = userClauses[0] ? userClauses[0].id : null;
    }
    if (!clauseId) {
      return res.redirect('/audits/escalate?err=No+clause+linked+to+this+payment');
    }

    const approvedConsultants = await ConsultantProfile.findApprovedConsultants();
    const assignedConsultantId = approvedConsultants.length ? approvedConsultants[0].id : null;

    const auditId = await AuditRequest.create({
      clauseId,
      userId: payment.user_id,
      consultantId: assignedConsultantId,
      paymentId: payment.id
    });

    if (req.session && req.session.pendingAudits) {
      delete req.session.pendingAudits[tranId];
    }

    const user = await User.findById(payment.user_id);
    if (user) {
      await notificationService.notify(user, {
        subject: `LexGuard Audit Escalation Confirmed (#${auditId})`,
        message: `Payment of BDT ${Number(payment.amount).toFixed(2)} via ${payment.provider} (${tranId}) succeeded. Your clause is now in the Expert Audit queue.`,
        channels: getUserChannels(user)
      });
    }

    if (req.session && req.session.user && req.session.user.id === payment.user_id) {
      return res.redirect(`/audits/receipt/${auditId}`);
    }

    const auditDetails = await AuditRequest.findByIdWithDetails(auditId);
    return res.render('audits/receipt', { audit: auditDetails });
  } catch (err) {
    console.error('Payment success error:', err);
    res.redirect('/audits/escalate?err=Payment+confirmation+encountered+an+error');
  }
};

exports.paymentFail = async (req, res) => {
  try {
    const body = req.body || {};
    const query = req.query || {};
    const tranId = String(body.tran_id || query.tran_id || '').trim();
    const pending = req.session && req.session.pendingAudits && req.session.pendingAudits[tranId];
    if (tranId) {
      const payment = await Payment.findByTransactionId(tranId);
      if (payment && payment.status === 'pending') {
        await Payment.markStatus(payment.id, 'failed');
      }
    }
    res.status(400).render('audits/payment-status', {
      status: 'failed',
      heading: 'Payment Failed',
      message: 'Your audit fee payment did not go through. No audit request was submitted.',
      transactionId: tranId || null,
      clauseId: pending ? pending.clauseId : null
    });
  } catch (err) {
    console.error('Payment fail handler error:', err);
    res.redirect('/audits/escalate?err=Payment+failed');
  }
};

exports.paymentCancel = async (req, res) => {
  try {
    const body = req.body || {};
    const query = req.query || {};
    const tranId = String(body.tran_id || query.tran_id || '').trim();
    const pending = req.session && req.session.pendingAudits && req.session.pendingAudits[tranId];
    if (tranId) {
      const payment = await Payment.findByTransactionId(tranId);
      if (payment && payment.status === 'pending') {
        await Payment.markStatus(payment.id, 'cancelled');
      }
    }
    res.render('audits/payment-status', {
      status: 'cancelled',
      heading: 'Payment Cancelled',
      message: 'You cancelled the checkout. You can retry whenever you are ready.',
      transactionId: tranId || null,
      clauseId: pending ? pending.clauseId : null
    });
  } catch (err) {
    console.error('Payment cancel handler error:', err);
    res.redirect('/audits/escalate?err=Payment+cancelled');
  }
};

exports.showReceipt = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const audit = await AuditRequest.findByIdWithDetails(id);
    if (!audit) return res.status(404).send('Audit receipt not found.');

    const user = req.session.user;
    const isStaff = await isApprovedStaff(user);
    if (audit.user_id !== user.id && !isStaff) {
      return res.status(403).send('Not allowed');
    }

    res.render('audits/receipt', { audit });
  } catch (err) {
    console.error('Show receipt error:', err);
    res.status(500).send('Unable to load audit receipt.');
  }
};

// ---------- Kanban Status Moves & Clarification Notes ----------
exports.move = async (req, res) => {
  const wantsJson = req.headers.accept && req.headers.accept.includes('application/json');
  try {
    const id = Number(req.params.id);
    const status = (req.body.status || '').trim();
    const note = typeof req.body.note === 'string' ? req.body.note : undefined;

    if (!AUDIT_STATUSES.includes(status)) {
      if (wantsJson) return res.status(400).json({ error: 'Invalid audit status' });
      return res.redirect('/audits?err=Invalid+audit+status');
    }

    const existing = await AuditRequest.findByIdWithDetails(id);
    if (!existing) {
      if (wantsJson) return res.status(404).json({ error: 'Audit request not found' });
      return res.redirect('/audits?err=Audit+request+not+found');
    }

    await AuditRequest.updateStatus({
      id,
      consultantId: req.session.user.id,
      status,
      note
    });

    // Issue Final Certification Stamp automatically when moved to Approved (Member B integration)
    let certificationCode = existing.verification_code || null;
    if (status === 'Approved') {
      try {
        certificationCode = await certificationService.certifyContract(
          existing.contract_id,
          req.session.user.id
        );
      } catch (certErr) {
        console.error('Certification hook note:', certErr.message);
      }
    }

    await notificationService.notify(
      {
        name: existing.owner_name,
        email: existing.owner_email,
        phone: existing.owner_phone
      },
      {
        subject: `LexGuard Audit Update: ${existing.clause_title} -> ${status}`,
        message:
          status === 'Approved' && certificationCode
            ? `Your contract "${existing.contract_title}" passed counsel review! Verification code: ${certificationCode}.`
            : `Audit status for "${existing.clause_title}" is now "${status}".${note ? ` Note: ${note}` : ''}`,
        channels: getUserChannels(existing)
      }
    );

    if (wantsJson) {
      return res.json({ ok: true, id, status, certificationCode });
    }
    res.redirect(`/audits?msg=Moved+audit+%23${id}+to+${encodeURIComponent(status)}`);
  } catch (err) {
    console.error('Move audit error:', err);
    if (wantsJson) return res.status(500).json({ error: 'Failed to update audit status' });
    res.redirect('/audits?err=Failed+to+update+audit+status');
  }
};

exports.addNote = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const body = req.body || {};
    const newMessage = String(body.note || '').trim();
    const existing = await AuditRequest.findByIdWithDetails(id);
    if (!existing) return res.redirect('/audits?err=Audit+request+not+found');

    const user = req.session.user;
    const isStaff = await isApprovedStaff(user);
    const isOwner = existing.user_id === user.id;

    if (!isStaff && (!isOwner || existing.status !== 'Requires Clarification')) {
      return res.status(403).send('Not allowed');
    }

    if (!newMessage) {
      return res.redirect('/audits?err=Please+enter+a+note+before+saving');
    }

    // Append labeled entry so client replies never overwrite the lawyer's note
    const authorLabel = isStaff ? `Counsel (${user.name})` : `Client (${user.name})`;
    const entry = `[${authorLabel}]: ${newMessage}`;
    const combinedNote = existing.note ? `${existing.note}\n${entry}` : entry;

    await AuditRequest.updateNote(id, combinedNote);

    if (isStaff) {
      await notificationService.notify(
        {
          name: existing.owner_name,
          email: existing.owner_email,
          phone: existing.owner_phone
        },
        {
          subject: `Clarification Note on Audit #${id}`,
          message: `Counsel added a note on "${existing.clause_title}": ${newMessage}`,
          channels: getUserChannels(existing)
        }
      );
    }

    res.redirect(`/audits?msg=Note+added+on+audit+%23${id}`);
  } catch (err) {
    console.error('Add note error:', err);
    res.redirect('/audits?err=Failed+to+save+note');
  }
};
