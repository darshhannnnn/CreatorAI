import crypto from 'node:crypto';

const baseUrl = () => (process.env.SAYSO_API_URL || '').replace(/\/+$/, '');

const integrationSecret = () => process.env.SAYSO_INTEGRATION_SECRET || '';

export const saySoPublishingConfigured = () => Boolean(baseUrl() && integrationSecret());

export async function callSaySoPublishing(path, { method = 'GET', body } = {}) {
  const apiUrl = baseUrl();
  const secret = integrationSecret();
  if (!apiUrl || !secret) {
    const error = new Error('CreatorAI publishing is not configured yet');
    error.status = 503;
    throw error;
  }

  const serialized = body === undefined ? '' : JSON.stringify(body);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}\n${method.toUpperCase()}\n/api/integrations/creatorai${path}\n${serialized}`)
    .digest('hex');

  const response = await fetch(`${apiUrl}/integrations/creatorai${path}`, {
    method,
    headers: {
      'x-creatorai-timestamp': String(timestamp),
      'x-creatorai-signature': signature,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
    },
    ...(body === undefined ? {} : { body: serialized }),
    cache: 'no-store'
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || 'SaySo publishing request failed');
    error.status = response.status;
    throw error;
  }

  return payload;
}
