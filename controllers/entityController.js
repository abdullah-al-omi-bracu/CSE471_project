const ANSWER_OPTIONS = {
  revenue: ['small', 'medium', 'large'],
  owners: ['1', '2-3', '4+'],
  funding: ['self-funded', 'loans', 'investors'],
  liability_tolerance: ['low', 'medium', 'high']
};
const ENTITY_TYPES = ['LLC', 'C-Corp', 'Sole Proprietorship'];
const COMPARISON = [
  {
    type: 'LLC',
    liability: 'Personal assets are generally protected from business debts, with exceptions.',
    taxation: "Profits generally pass through to the owners' tax returns by default.",
    paperwork: 'Moderate: state filings and an operating agreement are common.'
  },
  {
    type: 'C-Corp',
    liability: 'The corporation is separate from its owners; shareholders generally have limited liability.',
    taxation: 'The corporation pays tax, and dividends may be taxed again to shareholders.',
    paperwork: 'Higher: corporate records, meetings, and filings are generally required.'
  },
  {
    type: 'Sole Proprietorship',
    liability: 'There is no separate liability shield; the owner is personally responsible for business debts.',
    taxation: "Business income is generally reported on the owner's personal tax return.",
    paperwork: 'Lowest: fewer formation steps, though local permits may still apply.'
  }
];

function validateAnswers(answers) {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    return 'Please answer all four questions.';
  }

  for (const [field, allowedValues] of Object.entries(ANSWER_OPTIONS)) {
    if (!allowedValues.includes(answers[field])) {
      return 'Please provide a valid answer to every question.';
    }
  }
  return null;
}

function getAnswers(formData) {
  return {
    revenue: formData.revenue,
    owners: formData.owners,
    funding: formData.funding,
    liability_tolerance: formData.liability_tolerance
  };
}

function recommend(answers) {
  const validationError = validateAnswers(answers);
  if (validationError) throw new Error(validationError);

  const scores = {
    LLC: 0,
    'C-Corp': 0,
    'Sole Proprietorship': 0
  };

  if (answers.revenue === 'large') {
    scores['C-Corp'] += 2;
    scores.LLC += 1;
  } else if (answers.revenue === 'medium') {
    scores.LLC += 1;
  } else {
    scores['Sole Proprietorship'] += 2;
  }

  if (answers.owners === '1') {
    scores['Sole Proprietorship'] += 2;
    scores.LLC += 1;
  } else if (answers.owners === '2-3') {
    scores.LLC += 2;
  } else {
    scores['C-Corp'] += 1;
    scores.LLC += 1;
  }
  if (answers.owners !== '1') scores['Sole Proprietorship'] = Number.NEGATIVE_INFINITY;

  if (answers.funding === 'investors') {
    scores['C-Corp'] += 3;
    scores.LLC += 1;
  } else if (answers.funding === 'loans') {
    scores.LLC += 1;
  } else {
    scores['Sole Proprietorship'] += 1;
  }

  if (answers.liability_tolerance === 'low') {
    scores.LLC += 2;
    scores['C-Corp'] += 2;
  } else if (answers.liability_tolerance === 'medium') {
    scores.LLC += 1;
  } else {
    scores['Sole Proprietorship'] += 2;
  }

  // Ties follow the listed order: LLC, then C-Corp, then Sole Proprietorship.
  const type = ENTITY_TYPES.reduce(
    (best, candidate) => scores[candidate] > scores[best] ? candidate : best,
    ENTITY_TYPES[0]
  );
  let reason;
  if (answers.funding === 'investors' && type === 'C-Corp') {
    reason = 'You plan to seek investors, and a C-Corp is a familiar structure for issuing shares.';
  } else if (type === 'Sole Proprietorship') {
    reason = 'Your answers point to a simple, single-owner business, and you indicated greater tolerance for personal liability.';
  } else if (type === 'C-Corp') {
    reason = 'Your plans suggest a larger business structure where corporate governance and liability separation may be useful.';
  } else if (answers.liability_tolerance === 'low') {
    reason = 'You prefer to limit personal exposure, and an LLC offers liability protection with less corporate formality.';
  } else if (answers.owners !== '1') {
    reason = 'You expect multiple owners, and an LLC can provide a flexible structure for shared ownership.';
  } else {
    reason = 'An LLC offers a balance of liability protection and manageable paperwork for your business plans.';
  }

  return { type, reason };
}

function renderResult(res, { answers, recommendation, selectedType, error = null, saved = false }, status = 200) {
  return res.status(status).render('entity/result', {
    answers,
    recommendation,
    selectedType,
    entityTypes: ENTITY_TYPES,
    comparison: COMPARISON,
    error,
    saved
  });
}

exports.recommend = recommend;

exports.showQuiz = (req, res) => {
  res.render('entity/quiz', { error: null, answers: {} });
};

exports.showRecommendation = (req, res) => {
  const answers = getAnswers(req.body || {});
  const error = validateAnswers(answers);
  if (error) return res.status(400).render('entity/quiz', { error, answers });

  const recommendation = recommend(answers);
  return renderResult(res, {
    answers,
    recommendation,
    selectedType: recommendation.type
  });
};

exports.saveChoice = async (req, res) => {
  const formData = req.body || {};
  const answers = getAnswers(formData);
  const validationError = validateAnswers(answers);
  if (validationError) {
    return res.status(400).render('entity/quiz', { error: validationError, answers });
  }

  const recommendation = recommend(answers);
  const selectedType = formData.entity_type;
  if (!ENTITY_TYPES.includes(selectedType)) {
    return renderResult(res, {
      answers,
      recommendation,
      selectedType: recommendation.type,
      error: 'Please choose a valid business type.'
    }, 400);
  }

  try {
    const Form = require('../models/Form');
    await Form.saveEntityType(req.session.user.id, selectedType, answers);
    return renderResult(res, {
      answers,
      recommendation,
      selectedType,
      saved: true
    });
  } catch (error) {
    console.error(error);
    return res.status(500).render('entity/result', {
      answers,
      recommendation,
      selectedType,
      entityTypes: ENTITY_TYPES,
      comparison: COMPARISON,
      error: 'Your choice could not be saved. Please try again.',
      saved: false
    });
  }
};
