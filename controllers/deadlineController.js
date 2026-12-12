const Deadline = require('../models/Deadline');

const DEADLINE_TYPES = ['Tax', 'Annual Report', 'License', 'Compliance', 'Labor'];

const INDUSTRY_TEMPLATES = {
  'tech-dhaka': [
    { title: 'Monthly VAT Return (Mushak 9.1)', type: 'Tax', offsetDays: 15 },
    { title: 'BASIS / Trade License Renewal (Dhaka)', type: 'License', offsetDays: 3 },
    { title: 'Annual Corporate Tax Filing (NBR)', type: 'Tax', offsetDays: 30 },
    { title: 'RJSC Annual Return (Schedule X)', type: 'Annual Report', offsetDays: 42 }
  ],
  'retail-dhaka': [
    { title: 'City Corporation Trade License Renewal', type: 'License', offsetDays: 3 },
    { title: 'VAT & Supplementary Duty Return', type: 'Tax', offsetDays: 15 },
    { title: 'BSTI / Weights & Measures Inspection Renewal', type: 'Compliance', offsetDays: 30 },
    { title: 'Annual Audited Financial Return', type: 'Annual Report', offsetDays: 50 }
  ],
  'manufacturing-chattogram': [
    { title: 'DIFE Factory License Renewal (Chattogram)', type: 'License', offsetDays: 3 },
    { title: 'Fire Service & Civil Defence Certificate', type: 'Compliance', offsetDays: 15 },
    { title: 'Environmental Clearance Renewal (DoE)', type: 'Compliance', offsetDays: 30 },
    { title: 'Worker Welfare & Labor Compliance Filing', type: 'Labor', offsetDays: 25 }
  ],
  'us-llc-delaware': [
    { title: 'Delaware Annual Franchise Tax Report', type: 'Tax', offsetDays: 3 },
    { title: 'IRS Form 1120 / Schedule K-1 Filing', type: 'Tax', offsetDays: 30 },
    { title: 'Registered Agent & Business License Renewal', type: 'License', offsetDays: 15 },
    { title: 'Annual Corporate Minutes & Statement of Info', type: 'Annual Report', offsetDays: 45 }
  ]
};

function addDaysISO(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

exports.index = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const type = (req.query.type || '').trim();
    const month = (req.query.month || '').trim();
    const status = (req.query.status || '').trim();
    const viewMonth = month || new Date().toISOString().slice(0, 7);

    const [deadlines, summary] = await Promise.all([
      Deadline.findByUser(userId, { type, month, status }),
      Deadline.getSummaryForUser(userId)
    ]);

    res.render('deadlines/index', {
      deadlines,
      summary,
      types: DEADLINE_TYPES,
      filters: { type, month, status },
      viewMonth,
      flash: req.query.msg || null,
      error: req.query.err || null
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Unable to load deadlines.');
  }
};

exports.create = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const title = (req.body.title || '').trim();
    const type = (req.body.type || '').trim();
    const dueDate = (req.body.due_date || '').trim();

    if (!title || title.length < 2 || !type || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      return res.redirect('/deadlines?err=Please+provide+a+valid+title,+type,+and+due+date');
    }

    await Deadline.create({ userId, title, type, dueDate, status: 'Pending' });
    res.redirect('/deadlines?msg=Deadline+added+successfully');
  } catch (err) {
    console.error(err);
    res.redirect('/deadlines?err=Failed+to+save+deadline');
  }
};

exports.update = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const id = Number(req.params.id);
    const title = (req.body.title || '').trim();
    const type = (req.body.type || '').trim();
    const dueDate = (req.body.due_date || '').trim();
    const status = req.body.status === 'Completed' ? 'Completed' : 'Pending';

    if (!id || !title || !type || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      return res.redirect('/deadlines?err=Invalid+deadline+details');
    }

    await Deadline.update(id, userId, { title, type, dueDate, status });
    res.redirect('/deadlines?msg=Deadline+updated');
  } catch (err) {
    console.error(err);
    res.redirect('/deadlines?err=Failed+to+update+deadline');
  }
};

exports.toggleStatus = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const id = Number(req.params.id);
    const nextStatus = await Deadline.toggleStatus(id, userId);
    if (!nextStatus) {
      return res.redirect('/deadlines?err=Deadline+not+found');
    }
    res.redirect(`/deadlines?msg=Marked+as+${encodeURIComponent(nextStatus)}`);
  } catch (err) {
    console.error(err);
    res.redirect('/deadlines?err=Failed+to+update+status');
  }
};

exports.remove = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const id = Number(req.params.id);
    await Deadline.remove(id, userId);
    res.redirect('/deadlines?msg=Deadline+deleted');
  } catch (err) {
    console.error(err);
    res.redirect('/deadlines?err=Failed+to+delete+deadline');
  }
};

exports.seedPreset = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const presetKey = req.body.preset || 'tech-dhaka';
    const items = INDUSTRY_TEMPLATES[presetKey] || INDUSTRY_TEMPLATES['tech-dhaka'];
    const templates = items.map((item) => ({
      title: item.title,
      type: item.type,
      dueDate: addDaysISO(item.offsetDays)
    }));

    const count = await Deadline.seedTemplatesForUser(userId, templates);
    res.redirect(`/deadlines?msg=Loaded+${count}+regulatory+deadlines+for+your+profile`);
  } catch (err) {
    console.error(err);
    res.redirect('/deadlines?err=Failed+to+load+sample+deadlines');
  }
};
