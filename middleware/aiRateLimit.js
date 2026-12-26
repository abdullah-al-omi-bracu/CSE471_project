const WINDOW_MS = 60 * 1000;
const MAX_JOBS_PER_WINDOW = 5;
const requestsByUser = new Map();

function removeExpiredEntries(now) {
  for (const [userId, timestamps] of requestsByUser) {
    const recent = timestamps.filter((timestamp) => now - timestamp < WINDOW_MS);
    if (recent.length) requestsByUser.set(userId, recent);
    else requestsByUser.delete(userId);
  }
}

const cleanupTimer = setInterval(() => removeExpiredEntries(Date.now()), WINDOW_MS);
cleanupTimer.unref();

module.exports = (req, res, next) => {
  const now = Date.now();
  removeExpiredEntries(now);

  const userId = req.session.user.id;
  const timestamps = requestsByUser.get(userId) || [];
  if (timestamps.length >= MAX_JOBS_PER_WINDOW) {
    const retryAfter = Math.max(1, Math.ceil((timestamps[0] + WINDOW_MS - now) / 1000));
    res.set('Retry-After', String(retryAfter));
    if (/^\/clauses\/[^/]+\/translate\/?$/.test(req.path)) {
      return res.status(429).json({
        error: 'You have reached the AI request limit. Please wait a minute and try again.'
      });
    }
    return res.status(429).render('errors/ai-error', { errorCode: 'RATE_LIMIT' });
  }

  timestamps.push(now);
  requestsByUser.set(userId, timestamps);
  return next();
};
