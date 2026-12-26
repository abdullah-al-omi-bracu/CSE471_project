const { GoogleGenAI } = require('@google/genai');

const DEFAULT_MODEL = 'gemini-2.5-flash';
const DEFAULT_TIMEOUT_MS = 30000;
const EXTRACT_TIMEOUT_MS = 60000;
const MAX_RETRIES = 3;
const MAX_RETRY_WAIT_MS = 20000;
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

class GeminiError extends Error {
  constructor(code, status = null) {
    super(code);
    this.name = 'GeminiError';
    this.code = code;
    this.status = status;
  }
}

function getTimeoutMs() {
  const configured = Number(process.env.GEMINI_TIMEOUT_MS);
  return Number.isFinite(configured) && configured > 0
    ? configured
    : DEFAULT_TIMEOUT_MS;
}

function getStatus(error) {
  const status = Number(
    error && (error.status || error.statusCode || (error.response && error.response.status))
  );
  return Number.isInteger(status) && status >= 100 && status <= 599 ? status : null;
}

function getErrorCode(error, status) {
  if (status === 401 || status === 403) return 'AUTH';
  if (status === 404) return 'NOT_FOUND';
  if (status === 429) return 'RATE_LIMIT';
  if (status >= 500) return 'UNAVAILABLE';
  if (status) return 'BAD_RESPONSE';

  const name = String(error && error.name || '').toLowerCase();
  const code = String(error && error.code || '').toLowerCase();
  if (
    name.includes('timeout') ||
    name === 'aborterror' ||
    code.includes('timeout') ||
    code === 'etimedout' ||
    code === 'und_err_connect_timeout' ||
    code === 'und_err_headers_timeout'
  ) {
    return 'TIMEOUT';
  }
  if (name.includes('connection') || isTransientNetworkError(error)) return 'UNAVAILABLE';
  return 'UNAVAILABLE';
}

function getCause(error) {
  let current = error;
  while (current && current.cause) current = current.cause;
  return current || error;
}

function isTimeoutError(error) {
  return getErrorCode(error, getStatus(error)) === 'TIMEOUT';
}

function isTransientNetworkError(error) {
  const name = String(error && error.name || '').toLowerCase();
  if (name.includes('connection') && !name.includes('timeout')) return true;
  const cause = getCause(error);
  const code = String(cause && cause.code || '').toUpperCase();
  return [
    'ECONNRESET',
    'ETIMEDOUT',
    'ECONNREFUSED',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'EAI_AGAIN',
    'UND_ERR_CONNECT_TIMEOUT',
    'UND_ERR_SOCKET',
    'UND_ERR_HEADERS_TIMEOUT'
  ].includes(code) || (cause && cause.name === 'TypeError' && /fetch failed/i.test(cause.message || ''));
}

function canRetry(error, retryCount, timeoutRetries) {
  if (retryCount >= MAX_RETRIES) return false;
  if (isTimeoutError(error)) return timeoutRetries < 1;
  const status = getStatus(error);
  return status === 429 || status >= 500 || (!status && isTransientNetworkError(error));
}

function getRetryAfterMs(error) {
  const headers = error && (
    error.headers || (error.response && error.response.headers)
  );
  let value;
  if (headers && typeof headers.get === 'function') {
    value = headers.get('retry-after');
  } else if (headers && typeof headers === 'object') {
    const key = Object.keys(headers).find((header) => header.toLowerCase() === 'retry-after');
    value = key ? headers[key] : null;
  }
  if (value === null || typeof value === 'undefined') return null;

  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const dateMs = Date.parse(value);
  return Number.isNaN(dateMs) ? null : Math.max(0, dateMs - Date.now());
}

function getRetryDelay(error, retryCount, totalWaitMs) {
  const remainingMs = MAX_RETRY_WAIT_MS - totalWaitMs;
  if (remainingMs <= 0) return 0;
  const retryAfterMs = getRetryAfterMs(error);
  const backoffMs = 1000 * (2 ** retryCount) + Math.floor(Math.random() * 251);
  return Math.min(retryAfterMs === null ? backoffMs : retryAfterMs, remainingMs);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateContent(prompt, config, timeoutMs = getTimeoutMs()) {
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
    throw new GeminiError('CONFIG');
  }

  const model = process.env.GEMINI_MODEL && process.env.GEMINI_MODEL.trim()
    ? process.env.GEMINI_MODEL.trim()
    : DEFAULT_MODEL;
  let ai;
  let retryCount = 0;
  let timeoutRetries = 0;
  let totalWaitMs = 0;

  while (true) {
    try {
      if (!ai) ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          ...config,
          httpOptions: {
            ...(config && config.httpOptions),
            timeout: timeoutMs,
            retryOptions: { attempts: 1 }
          }
        }
      });
      return response.text;
    } catch (error) {
      const status = getStatus(error);
      const code = getErrorCode(error, status);
      console.warn(JSON.stringify({ code, status, attempt: retryCount + 1 }));

      if (!canRetry(error, retryCount, timeoutRetries)) {
        throw new GeminiError(code, status);
      }

      const delayMs = getRetryDelay(error, retryCount, totalWaitMs);
      if (delayMs <= 0) throw new GeminiError(code, status);
      if (isTimeoutError(error)) timeoutRetries++;
      retryCount++;
      totalWaitMs += delayMs;
      await sleep(delayMs);
    }
  }
}

function findFirstJsonValue(responseText) {
  if (typeof responseText !== 'string') throw new GeminiError('BAD_RESPONSE');
  const text = responseText
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();

  for (let start = 0; start < text.length; start++) {
    if (text[start] !== '[' && text[start] !== '{') continue;

    const stack = [];
    let inString = false;
    let escaped = false;
    for (let index = start; index < text.length; index++) {
      const character = text[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (character === '\\') escaped = true;
        else if (character === '"') inString = false;
        continue;
      }
      if (character === '"') {
        inString = true;
      } else if (character === '[' || character === '{') {
        stack.push(character);
      } else if (character === ']' || character === '}') {
        const opening = stack.pop();
        if ((character === ']' && opening !== '[') || (character === '}' && opening !== '{')) {
          break;
        }
        if (!stack.length) {
          return repairTrailingCommas(text.slice(start, index + 1));
        }
      }
    }
    throw new GeminiError('BAD_RESPONSE');
  }
  throw new GeminiError('BAD_RESPONSE');
}

function repairTrailingCommas(jsonText) {
  let repaired = '';
  let inString = false;
  let escaped = false;
  for (let index = 0; index < jsonText.length; index++) {
    const character = jsonText[index];
    if (inString) {
      repaired += character;
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') {
      inString = true;
      repaired += character;
    } else if (character === ',') {
      let nextIndex = index + 1;
      while (/\s/.test(jsonText[nextIndex] || '') && nextIndex < jsonText.length) nextIndex++;
      if (jsonText[nextIndex] !== ']' && jsonText[nextIndex] !== '}') repaired += character;
    } else {
      repaired += character;
    }
  }
  return repaired;
}

function parseJsonResponse(responseText) {
  try {
    return JSON.parse(findFirstJsonValue(responseText));
  } catch {
    throw new GeminiError('BAD_RESPONSE');
  }
}

async function extractClauses(contractText) {
  if (typeof contractText !== 'string' || !contractText.trim()) {
    throw new GeminiError('BAD_RESPONSE');
  }

  const contractExcerpt = contractText.slice(0, MAX_CONTRACT_LENGTH);
  const responseText = await generateContent(
    `${EXTRACT_CLAUSES_PROMPT}\n\nContract:\n${contractExcerpt}`,
    { responseMimeType: 'application/json' },
    EXTRACT_TIMEOUT_MS
  );
  const clauses = parseJsonResponse(responseText);

  if (!Array.isArray(clauses)) throw new GeminiError('BAD_RESPONSE');
  return clauses.map((clause) => {
    if (
      !clause ||
      typeof clause !== 'object' ||
      Array.isArray(clause) ||
      typeof clause.title !== 'string' ||
      !CLAUSE_TYPES.has(clause.type) ||
      typeof clause.original_text !== 'string'
    ) {
      throw new GeminiError('BAD_RESPONSE');
    }
    return {
      title: clause.title,
      type: clause.type,
      original_text: clause.original_text
    };
  });
}

async function flagRisks(clauses) {
  if (!Array.isArray(clauses)) throw new GeminiError('BAD_RESPONSE');

  let serializedClauses;
  try {
    serializedClauses = JSON.stringify(clauses);
  } catch {
    throw new GeminiError('BAD_RESPONSE');
  }
  const responseText = await generateContent(
    `${FLAG_RISKS_PROMPT}\n\nClauses:\n${serializedClauses}`,
    { responseMimeType: 'application/json' }
  );
  const risks = parseJsonResponse(responseText);

  if (!Array.isArray(risks)) throw new GeminiError('BAD_RESPONSE');
  return risks.map((risk) => {
    if (
      !risk ||
      typeof risk !== 'object' ||
      Array.isArray(risk) ||
      !Number.isInteger(risk.index) ||
      risk.index < 0 ||
      risk.index >= clauses.length ||
      !RISK_LEVELS.has(risk.risk_level) ||
      typeof risk.risk_reason !== 'string' ||
      !risk.risk_reason.trim()
    ) {
      throw new GeminiError('BAD_RESPONSE');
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
    throw new GeminiError('BAD_RESPONSE');
  }

  const responseText = await generateContent(
    `${PLAIN_ENGLISH_PROMPT}\n\nClause:\n${clauseText}`
  );
  if (typeof responseText !== 'string' || !responseText.trim()) {
    throw new GeminiError('BAD_RESPONSE');
  }
  return responseText.trim();
}

module.exports = {
  GeminiError,
  extractClauses,
  flagRisks,
  toPlainEnglish
};
