/**
 * Safe Application Logger (Redacts passwords, tokens, and keys)
 */

function redactSensitiveData(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const cloned = Array.isArray(obj) ? [...obj] : { ...obj };

  for (const key of Object.keys(cloned)) {
    const lowerKey = key.toLowerCase();
    if (
      lowerKey.includes('password') ||
      lowerKey.includes('token') ||
      lowerKey.includes('secret') ||
      lowerKey.includes('authorization') ||
      lowerKey.includes('private_key')
    ) {
      cloned[key] = '***REDACTED***';
    } else if (typeof cloned[key] === 'object') {
      cloned[key] = redactSensitiveData(cloned[key]);
    }
  }
  return cloned;
}

const logger = {
  info: (message, meta) => {
    if (meta) {
      console.log(`[INFO] ${new Date().toISOString()} - ${message}`, redactSensitiveData(meta));
    } else {
      console.log(`[INFO] ${new Date().toISOString()} - ${message}`);
    }
  },
  warn: (message, meta) => {
    if (meta) {
      console.warn(`[WARN] ${new Date().toISOString()} - ${message}`, redactSensitiveData(meta));
    } else {
      console.warn(`[WARN] ${new Date().toISOString()} - ${message}`);
    }
  },
  error: (message, error) => {
    console.error(`[ERROR] ${new Date().toISOString()} - ${message}`, error?.message || error);
  },
};

module.exports = logger;
