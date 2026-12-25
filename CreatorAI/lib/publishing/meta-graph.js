import crypto from 'node:crypto';

const timeoutMs = 30_000;

export class MetaError extends Error {
  constructor(message, { code = null, subcode = null, status = null, category = 'PERMANENT', transient = false } = {}) {
    super(message);
    this.name = 'MetaError';
    this.code = code;
    this.subcode = subcode;
    this.status = status;
    this.category = category;
    this.transient = transient;
  }
}

const categorise = ({ code, subcode, status, transient }) => {
  if (code === 190 || code === 102 || [458, 459, 460, 463, 464, 467].includes(subcode)) return 'AUTH_EXPIRED';
  if (code === 10 || (code >= 200 && code <= 299)) return 'AUTH_EXPIRED';
  if ([4, 17, 32, 613].includes(code) || (code >= 80001 && code <= 80014)) return 'RETRYABLE_RATE_LIMIT';
  if (code === 506) return 'DUPLICATE';
  if (transient || code === 1 || code === 2 || (status && status >= 500)) return 'RETRYABLE_TRANSIENT';
  if (code === 100 || code === 368 || code === 36003 || code === 9004 || code === 9007 || subcode >= 2207000) return 'CONTENT_REJECTED';
  return 'PERMANENT';
};

const configuration = () => ({
  appSecret: process.env.META_APP_SECRET || '',
  graphBase: (process.env.META_GRAPH_BASE || 'https://graph.facebook.com').replace(/\/+$/, ''),
  graphVersion: process.env.META_GRAPH_VERSION || 'v26.0'
});

const graphUrl = (path, params = {}) => {
  if (/^[a-z]+:\/\//i.test(path)) throw new Error('Meta Graph paths must not be absolute URLs');
  const { graphBase, graphVersion } = configuration();
  const url = new URL(`${graphBase}/${graphVersion}/${path.replace(/^\/+/, '')}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined) url.searchParams.set(key, String(value));
  }
  return url;
};

export const graph = async (path, { method = 'GET', token = null, params = {} } = {}) => {
  const { appSecret } = configuration();
  const proof = appSecret && token ? crypto.createHmac('sha256', appSecret).update(token).digest('hex') : null;
  const values = { ...params, ...(proof ? { appsecret_proof: proof } : {}) };
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const isWrite = method === 'POST';
  if (isWrite) headers['Content-Type'] = 'application/x-www-form-urlencoded';

  let response;
  try {
    response = await fetch(isWrite ? graphUrl(path) : graphUrl(path, values), {
      method,
      headers,
      body: isWrite ? new URLSearchParams(Object.entries(values).filter(([, value]) => value !== null && value !== undefined).map(([key, value]) => [key, typeof value === 'object' ? JSON.stringify(value) : String(value)])).toString() : undefined,
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch {
    throw new MetaError('Could not reach Meta', { category: 'RETRYABLE_TRANSIENT', transient: true });
  }

  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = null; }
  if (!response.ok || !data || data.error) {
    const error = data?.error || {};
    const details = { code: error.code ?? null, subcode: error.error_subcode ?? null, status: response.status, transient: Boolean(error.is_transient) };
    throw new MetaError(error.error_user_msg || error.message || `Meta returned HTTP ${response.status}`, { ...details, category: categorise(details) });
  }
  return data;
};

export const graphWrite = (path, options) => graph(path, { ...options, method: 'POST' });
