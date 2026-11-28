/**
 * Lets the app run without API keys: AI-only endpoints answer with a clear
 * "key not set" message (503) instead of calling the provider and failing.
 */
const requireAiKey = (envName, feature) => (req, res, next) => {
  if (process.env[envName]) return next();
  return res.status(503).json({
    success: false,
    keyMissing: true,
    message: `${feature} needs an AI key that is not set (${envName}). Add it to the .env file to turn this feature on. Everything else keeps working.`
  });
};

module.exports = { requireAiKey };
