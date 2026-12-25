import { graph, graphWrite, MetaError } from './meta-graph';

const reject = (message) => new MetaError(message, { category: 'CONTENT_REJECTED' });

const ordered = (media) => [...media].sort((left, right) => (left.order ?? 0) - (right.order ?? 0));

const facebook = async ({ connection, caption, media }) => {
  const items = ordered(media);
  if (items.length === 0) {
    const published = await graphWrite(`${connection.pageId}/feed`, { token: connection.accessToken, params: { message: caption } });
    return { platformPostId: published.id, platformUrl: null };
  }
  if (items.length === 1) {
    const published = await graphWrite(`${connection.pageId}/photos`, { token: connection.accessToken, params: { url: items[0].url, caption } });
    const permalink = await graph(published.id, { token: connection.accessToken, params: { fields: 'permalink_url' } }).catch(() => null);
    return { platformPostId: published.id, platformUrl: permalink?.permalink_url || null };
  }
  const uploaded = [];
  for (const item of items) {
    const photo = await graphWrite(`${connection.pageId}/photos`, { token: connection.accessToken, params: { url: item.url, published: 'false' } });
    uploaded.push(photo.id);
  }
  const params = { message: caption };
  uploaded.forEach((id, index) => { params[`attached_media[${index}]`] = { media_fbid: id }; });
  const published = await graphWrite(`${connection.pageId}/feed`, { token: connection.accessToken, params });
  const permalink = await graph(published.id, { token: connection.accessToken, params: { fields: 'permalink_url' } }).catch(() => null);
  return { platformPostId: published.id, platformUrl: permalink?.permalink_url || null };
};

const waitForInstagram = async (containerId, token) => {
  const deadline = Date.now() + 5 * 60 * 1000;
  while (Date.now() < deadline) {
    const state = await graph(containerId, { token, params: { fields: 'status_code,status' } });
    if (state.status_code === 'FINISHED') return;
    if (state.status_code === 'ERROR' || state.status_code === 'EXPIRED') throw reject(`Instagram could not process this image: ${state.status || state.status_code}`);
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new MetaError('Instagram is still processing this image', { category: 'RETRYABLE_TRANSIENT', transient: true });
};

const instagram = async ({ connection, caption, media }) => {
  if (media.length !== 1) throw reject('An Instagram image post needs exactly one image');
  const container = await graphWrite(`${connection.platformAccountId}/media`, {
    token: connection.accessToken,
    params: { image_url: media[0].url, caption }
  });
  await waitForInstagram(container.id, connection.accessToken);
  const published = await graphWrite(`${connection.platformAccountId}/media_publish`, {
    token: connection.accessToken,
    params: { creation_id: container.id }
  });
  const permalink = await graph(published.id, { token: connection.accessToken, params: { fields: 'permalink' } }).catch(() => null);
  return { platformPostId: published.id, platformUrl: permalink?.permalink || null };
};

export const publishToMeta = (payload) => {
  if (payload.connection.platform === 'facebook') return facebook(payload);
  if (payload.connection.platform === 'instagram') return instagram(payload);
  throw reject('This Meta platform is not supported');
};
