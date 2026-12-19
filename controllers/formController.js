const fs = require('fs');
const path = require('path');
const Form = require('../models/Form');

const ENTITY_FIELDS = {
  LLC: [
    { key: 'business_name', label: 'Proposed LLC Name', placeholder: 'e.g. Apex Ventures LLC' },
    { key: 'registered_agent', label: 'Registered Agent & Address', placeholder: 'Agent name and street address' },
    { key: 'members', label: 'Managing Members', placeholder: 'Names and ownership percentages' },
    { key: 'purpose', label: 'Business Purpose', placeholder: 'Primary commercial activities' }
  ],
  'C-Corp': [
    { key: 'business_name', label: 'Corporate Name', placeholder: 'e.g. Apex Holdings Inc.' },
    { key: 'authorized_shares', label: 'Authorized Shares & Par Value', placeholder: 'e.g. 100,000 shares at $0.01' },
    { key: 'directors', label: 'Board of Directors', placeholder: 'Initial director names' },
    { key: 'purpose', label: 'Corporate Purpose', placeholder: 'Primary business operations' }
  ],
  'Sole Proprietorship': [
    { key: 'business_name', label: 'Trade / DBA Name', placeholder: 'e.g. Khan Advisory' },
    { key: 'owner_name', label: 'Sole Proprietor Full Name', placeholder: 'Legal full name' },
    { key: 'business_address', label: 'Principal Business Address', placeholder: 'Street, city, postal code' },
    { key: 'purpose', label: 'Nature of Business', placeholder: 'Services or products offered' }
  ]
};

function parseAnswers(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return {};
  }
}

function writeFormationDoc(formId, userId, entityType, answers, status) {
  const dir = path.join(__dirname, '..', 'uploads', 'forms');
  fs.mkdirSync(dir, { recursive: true });
  const filename = `form-${userId}-${formId}.txt`;
  const fullPath = path.join(dir, filename);

  const fields = ENTITY_FIELDS[entityType] || ENTITY_FIELDS.LLC;
  const lines = [
    'LEXGUARD DYNAMIC FORMATION DOCUMENT',
    `Form ID: #${formId}`,
    `Entity Type: ${entityType}`,
    `Status: ${status.toUpperCase()}`,
    `Generated At: ${new Date().toISOString()}`,
    '----------------------------------------',
    ...fields.map((f) => `${f.label}: ${answers[f.key] || ''}`)
  ];

  fs.writeFileSync(fullPath, lines.join('\n'), 'utf8');
  return `/uploads/forms/${filename}`;
}

exports.index = async (req, res) => {
  try {
    const selectedEntity = ENTITY_FIELDS[req.query.entity_type] ? req.query.entity_type : 'LLC';
    const forms = await Form.findAllByUserId(req.session.user.id);
    const formattedForms = forms.map((f) => ({
      ...f,
      parsedAnswers: parseAnswers(f.answers)
    }));

    res.render('forms/index', {
      title: 'Dynamic Form Builder',
      forms: formattedForms,
      selectedEntity,
      entityFieldsMap: ENTITY_FIELDS,
      fields: ENTITY_FIELDS[selectedEntity],
      answers: {},
      error: null
    });
  } catch (err) {
    console.error('Forms index error:', err);
    res.status(500).render('forms/index', {
      title: 'Dynamic Form Builder',
      forms: [],
      selectedEntity: 'LLC',
      entityFieldsMap: ENTITY_FIELDS,
      fields: ENTITY_FIELDS.LLC,
      answers: {},
      error: 'Could not load dynamic forms.'
    });
  }
};

exports.createDraft = async (req, res) => {
  try {
    const entityType = ENTITY_FIELDS[req.body.entity_type] ? req.body.entity_type : 'LLC';
    const fields = ENTITY_FIELDS[entityType];
    const answers = {};
    for (const f of fields) {
      answers[f.key] = (req.body[f.key] || '').trim();
    }

    const missing = fields.filter((f) => !answers[f.key]);
    if (missing.length > 0) {
      const forms = await Form.findAllByUserId(req.session.user.id);
      return res.status(400).render('forms/index', {
        title: 'Dynamic Form Builder',
        forms: forms.map((f) => ({ ...f, parsedAnswers: parseAnswers(f.answers) })),
        selectedEntity: entityType,
        entityFieldsMap: ENTITY_FIELDS,
        fields,
        answers,
        error: `Please complete all fields for ${entityType}: ${missing.map((m) => m.label).join(', ')}.`
      });
    }

    const formId = await Form.createDraft({
      userId: req.session.user.id,
      entityType,
      answers
    });

    const fileUrl = writeFormationDoc(formId, req.session.user.id, entityType, answers, 'draft');
    await Form.updateDraft({
      id: formId,
      userId: req.session.user.id,
      entityType,
      answers,
      fileUrl
    });

    res.redirect(`/forms/${formId}`);
  } catch (err) {
    console.error('Create form error:', err);
    res.status(500).redirect('/forms');
  }
};

exports.show = async (req, res) => {
  try {
    const form = await Form.findById(Number(req.params.id), req.session.user.id);
    if (!form) {
      return res.status(404).redirect('/forms');
    }

    const entityType = ENTITY_FIELDS[form.entity_type] ? form.entity_type : 'LLC';
    const answers = parseAnswers(form.answers);

    res.render('forms/show', {
      title: `Form #${form.id} (${entityType})`,
      form,
      entityType,
      fields: ENTITY_FIELDS[entityType],
      answers,
      error: null
    });
  } catch (err) {
    console.error('Show form error:', err);
    res.status(500).redirect('/forms');
  }
};

exports.update = async (req, res) => {
  try {
    const formId = Number(req.params.id);
    const form = await Form.findById(formId, req.session.user.id);
    if (!form) {
      return res.status(404).redirect('/forms');
    }

    const entityType = ENTITY_FIELDS[form.entity_type] ? form.entity_type : 'LLC';
    const fields = ENTITY_FIELDS[entityType];
    const answers = {};
    for (const f of fields) {
      answers[f.key] = (req.body[f.key] || '').trim();
    }

    const fileUrl = writeFormationDoc(formId, req.session.user.id, entityType, answers, form.status);
    await Form.updateDraft({
      id: formId,
      userId: req.session.user.id,
      entityType,
      answers,
      fileUrl
    });

    res.redirect(`/forms/${formId}`);
  } catch (err) {
    console.error('Update form error:', err);
    res.status(500).redirect('/forms');
  }
};

exports.sign = async (req, res) => {
  try {
    const formId = Number(req.params.id);
    const form = await Form.findById(formId, req.session.user.id);
    if (!form) {
      return res.status(404).redirect('/forms');
    }

    const entityType = ENTITY_FIELDS[form.entity_type] ? form.entity_type : 'LLC';
    const answers = parseAnswers(form.answers);
    const fileUrl = writeFormationDoc(formId, req.session.user.id, entityType, answers, 'signed');

    await Form.markSigned({
      id: formId,
      userId: req.session.user.id,
      fileUrl
    });

    res.redirect(`/forms/${formId}`);
  } catch (err) {
    console.error('Sign form error:', err);
    res.status(500).redirect('/forms');
  }
};
