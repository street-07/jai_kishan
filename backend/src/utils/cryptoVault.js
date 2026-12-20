import crypto from 'node:crypto';

const PREFIX = 'enc:v1:';

function getKey() {
  const raw = process.env.ENCRYPTION_KEY || process.env.JWT_SECRET;
  if (!raw) {
    throw new Error('ENCRYPTION_KEY or JWT_SECRET must be set in backend/.env');
  }
  // Normalize arbitrary secret into a 32-byte AES-256 key
  return crypto.createHash('sha256').update(String(raw)).digest();
}

export function encryptText(plain) {
  if (plain === null || plain === undefined) return plain;
  const str = String(plain);
  if (!str || str.startsWith(PREFIX)) return str;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptText(value) {
  if (value === null || value === undefined) return value;
  const str = String(value);
  if (!str.startsWith(PREFIX)) return value;

  try {
    const parts = str.slice(PREFIX.length).split(':');
    if (parts.length !== 3) return value;
    const [ivB64, tagB64, dataB64] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getKey(),
      Buffer.from(ivB64, 'base64')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return value;
  }
}

function getByPath(obj, path) {
  const keys = path.split('.');
  let cur = obj;
  for (const k of keys) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[k];
  }
  return cur;
}

function setByPath(obj, path, val) {
  const keys = path.split('.');
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (cur == null || typeof cur !== 'object') return;
    cur = cur[keys[i]];
  }
  if (cur != null && typeof cur === 'object') {
    cur[keys[keys.length - 1]] = val;
  }
}

function transformFields(target, fields, fn) {
  if (!target) return;
  for (const path of fields) {
    const current = getByPath(target, path);
    if (typeof current === 'string' && current.length > 0) {
      setByPath(target, path, fn(current));
    }
  }
}

// Mongoose plugin: encrypts sensitive fields before writing to MongoDB and decrypts on read
export function encryptFieldsPlugin(schema, fields = []) {
  schema.pre('save', function encryptBeforeSave(next) {
    transformFields(this, fields, encryptText);
    next();
  });

  schema.post('save', function decryptAfterSave(doc) {
    transformFields(doc, fields, decryptText);
  });

  schema.pre('insertMany', function encryptBeforeInsertMany(next, docs) {
    if (Array.isArray(docs)) {
      for (const doc of docs) {
        transformFields(doc, fields, encryptText);
      }
    }
    next();
  });

  schema.post('init', function decryptOnInit(doc) {
    transformFields(doc, fields, decryptText);
  });
}
