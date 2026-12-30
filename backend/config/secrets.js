// config/secrets.js — the only place that reads JWT_SECRET and ENCRYPTION_KEY.
// The old built-in values are public knowledge (they were in the source code), so anyone could forge
// a login with them. They are only used when NODE_ENV is exactly "development".
const DEV_JWT = 'socialhub_super_secret_jwt_key_2024';
const DEV_ENC = 'socialhub_32_char_encryption_key';
const isDev = () => process.env.NODE_ENV === 'development';

const read = (name, devValue) => {
  const value = String(process.env[name] || '');
  if (value) return value;
  if (isDev()) return devValue;
  throw new Error(`${name} is not set. Add it to backend/.env (see backend/.env.example), then start again.`);
};

const jwtSecret = () => read('JWT_SECRET', DEV_JWT);
const encryptionKey = () => read('ENCRYPTION_KEY', DEV_ENC);

/** Called once by server.js: stops the server instead of running with a known secret */
const assertSecrets = () => {
  const problems = [];
  for (const get of [jwtSecret, encryptionKey]) { try { get(); } catch (e) { problems.push(e.message); } }
  if (problems.length) {
    problems.push('If this server was already running without ENCRYPTION_KEY, first run: node scripts/check-encryption.js');
    throw new Error(problems.join('\n'));
  }
  const warnings = [];
  if (!isDev() && process.env.JWT_SECRET === DEV_JWT) warnings.push('JWT_SECRET is the old public default. Change it (everyone will have to sign in again).');
  if (!isDev() && process.env.ENCRYPTION_KEY === DEV_ENC) warnings.push('ENCRYPTION_KEY is the old public default. Change it with: node scripts/rotate-encryption-key.js');
  return warnings;
};

module.exports = { jwtSecret, encryptionKey, assertSecrets, DEV_ENC };
