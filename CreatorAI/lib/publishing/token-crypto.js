import crypto from 'node:crypto';

const PREFIX = 'enc';
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;

const encryptionKey = () => {
  const secret = process.env.META_TOKEN_ENCRYPTION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('META_TOKEN_ENCRYPTION_SECRET must be set before Meta accounts can be connected');
  }
  return crypto.createHash('sha256').update(secret).digest();
};

const keyId = (key) => crypto.createHash('sha256').update(key).digest('hex').slice(0, 8);

export const isEncrypted = (value) => typeof value === 'string' && value.startsWith(`${PREFIX}:`);

export const encryptToken = (value) => {
  if (value === null || value === undefined || isEncrypted(value)) return value;
  const key = encryptionKey();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, keyId(key), iv.toString('base64url'), tag.toString('base64url'), ciphertext.toString('base64url')].join(':');
};

export const decryptToken = (value) => {
  if (value === null || value === undefined) return value;
  if (!isEncrypted(value)) throw new Error('Refusing to read an unencrypted Meta token');
  const [, storedKeyId, iv, tag, ciphertext] = value.split(':');
  const key = encryptionKey();
  if (storedKeyId !== keyId(key)) throw new Error('Meta token belongs to a different encryption key');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8');
};
