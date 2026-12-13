const { GoogleGenAI } = require('@google/genai');

const DEFAULT_MODEL = 'gemini-2.5-flash';
// Keep contracts within a practical token budget while retaining enough text to review.
const MAX_CONTRACT_LENGTH = 30000;
const CLAUSE_TYPES = new Set(['payment', 'termination', 'liability', 'confidentiality', 'other']);
const RISK_LEVELS = new Set(['Low', 'Medium', 'High']);

const EXTRACT_CLAUSES_PROMPT = `Identify the important clauses in the contract.
Return only a JSON array. Each item must have exactly these fields:
- "title": a short clause title
- "type": one of "payment", "termination", "liability", "confidentiality", or "other"
- "original_text": the exact relevant text from the contract
Do not invent clause text.`;

const FLAG_RISKS_PROMPT = `Review the supplied contract clauses for material risks.
Look specifically for Net-90 or longer payment terms, one-sided termination rights,
unbalanced liability, and predatory conditions. Return only a JSON array. Each item
must have exactly these fields:
- "index": the zero-based index of the clause in the supplied array
- "risk_level": exactly "Low", "Medium", or "High"
- "risk_reason": a concise explanation of the risk
Include only clauses that present a risk.`;

const PLAIN_ENGLISH_PROMPT = `Explain the clause in plain English in 2-4 short sentences.
Say what it means and what the user should do. Avoid legal jargon and do not give
formal legal advice.`;

async function generateContent(prompt, config) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is missing. Set it before using the Gemini service.');
  }

  const model = process.env.GEMINI_MODEL && process.env.GEMINI_MODEL.trim()
    ? process.env.GEMINI_MODEL.trim()
    : DEFAULT_MODEL;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config
    });
    return response.text;
  } catch {
    throw new Error('Gemini API request failed. Check GEMINI_API_KEY, GEMINI_MODEL, and network connectivity.');
  }
}

function parseJsonResponse(responseText, operation) {
  if (typeof responseText !== 'string') {
    throw new Error(`Gemini returned invalid JSON while ${operation}.`);
  }

  const withoutCodeFences = responseText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');

  try {
    return JSON.parse(withoutCodeFences);
  } catch (error) {
    throw new Error(`Gemini returned invalid JSON while ${operation}.`);
  }
}

async function extractClauses(contractText) {
  if (typeof contractText !== 'string' || !contractText.trim()) {
    throw new Error('contractText must be a non-empty string.');
  }

  const contractExcerpt = contractText.slice(0, MAX_CONTRACT_LENGTH);
  const responseText = await generateContent(
    `${EXTRACT_CLAUSES_PROMPT}\n\nContract:\n${contractExcerpt}`,
    { responseMimeType: 'application/json' }
  );
  const clauses = parseJsonResponse(responseText, 'extracting contract clauses');

  if (!Array.isArray(clauses)) {
    throw new Error('Gemini returned invalid clause data: expected a JSON array.');
  }
  return clauses.map((clause, index) => {
    if (
      !clause ||
      typeof clause !== 'object' ||
      typeof clause.title !== 'string' ||
      !CLAUSE_TYPES.has(clause.type) ||
      typeof clause.original_text !== 'string'
    ) {
      throw new Error(`Gemini returned invalid clause data at index ${index}.`);
    }
    return {
      title: clause.title,
      type: clause.type,
      original_text: clause.original_text
    };
  });
}

async function flagRisks(clauses) {
  if (!Array.isArray(clauses)) {
    throw new Error('clauses must be an array.');
  }

  const responseText = await generateContent(
    `${FLAG_RISKS_PROMPT}\n\nClauses:\n${JSON.stringify(clauses)}`,
    { responseMimeType: 'application/json' }
  );
  const risks = parseJsonResponse(responseText, 'flagging clause risks');

  if (!Array.isArray(risks)) {
    throw new Error('Gemini returned invalid risk data: expected a JSON array.');
  }
  return risks.map((risk, index) => {
    if (
      !risk ||
      typeof risk !== 'object' ||
      !Number.isInteger(risk.index) ||
      risk.index < 0 ||
      risk.index >= clauses.length ||
      !RISK_LEVELS.has(risk.risk_level) ||
      typeof risk.risk_reason !== 'string' ||
      !risk.risk_reason.trim()
    ) {
      throw new Error(`Gemini returned invalid risk data at index ${index}.`);
    }
    return {
      index: risk.index,
      risk_level: risk.risk_level,
      risk_reason: risk.risk_reason
    };
  });
}

async function toPlainEnglish(clauseText) {
  if (typeof clauseText !== 'string' || !clauseText.trim()) {
    throw new Error('clauseText must be a non-empty string.');
  }

  const responseText = await generateContent(
    `${PLAIN_ENGLISH_PROMPT}\n\nClause:\n${clauseText}`
  );
  if (typeof responseText !== 'string' || !responseText.trim()) {
    throw new Error('Gemini returned an empty plain-English explanation.');
  }
  return responseText.trim();
}

module.exports = {
  extractClauses,
  flagRisks,
  toPlainEnglish
};
