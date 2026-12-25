import { graph } from './meta-graph';

export const META_SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_posts',
  'pages_read_user_content',
  'read_insights',
  'business_management',
  'instagram_basic',
  'instagram_content_publish',
  'instagram_manage_insights'
];

const config = () => ({
  appId: process.env.META_APP_ID || '',
  appSecret: process.env.META_APP_SECRET || '',
  loginConfigId: process.env.META_LOGIN_CONFIG_ID || '',
  redirectUri: process.env.META_REDIRECT_URI || '',
  graphVersion: process.env.META_GRAPH_VERSION || 'v26.0',
  dialogBase: (process.env.META_DIALOG_BASE || 'https://www.facebook.com').replace(/\/+$/, '')
});

export const metaConfigurationProblem = () => {
  const values = config();
  if (!values.appId || !values.appSecret || !values.redirectUri) {
    return 'Set META_APP_ID, META_APP_SECRET, and META_REDIRECT_URI on the CreatorAI server';
  }
  if (!process.env.META_TOKEN_ENCRYPTION_SECRET || process.env.META_TOKEN_ENCRYPTION_SECRET.length < 32) {
    return 'Set a separate META_TOKEN_ENCRYPTION_SECRET with at least 32 characters before connecting Meta accounts';
  }
  return null;
};

export const metaConfigured = () => !metaConfigurationProblem();

export const metaDialogUrl = (state) => {
  const values = config();
  const url = new URL(`${values.dialogBase}/${values.graphVersion}/dialog/oauth`);
  url.searchParams.set('client_id', values.appId);
  url.searchParams.set('redirect_uri', values.redirectUri);
  url.searchParams.set('state', state);
  url.searchParams.set('response_type', 'code');
  if (values.loginConfigId) {
    url.searchParams.set('config_id', values.loginConfigId);
    url.searchParams.set('override_default_response_type', 'true');
  } else {
    url.searchParams.set('scope', META_SCOPES.join(','));
  }
  return url.toString();
};

export const exchangeMetaCode = async (code) => {
  const values = config();
  const short = await graph('oauth/access_token', {
    params: { client_id: values.appId, client_secret: values.appSecret, redirect_uri: values.redirectUri, code }
  });
  const long = await graph('oauth/access_token', {
    params: { grant_type: 'fb_exchange_token', client_id: values.appId, client_secret: values.appSecret, fb_exchange_token: short.access_token }
  });
  return long.access_token;
};

const listAll = async (path, { token, params = {} } = {}) => {
  const rows = [];
  let after;
  do {
    const page = await graph(path, { token, params: { limit: 100, ...params, ...(after ? { after } : {}) } });
    rows.push(...(page.data || []));
    after = page.paging?.next ? page.paging?.cursors?.after : null;
  } while (after && rows.length < 500);
  return rows;
};

export const listMetaAssets = async (userToken) => {
  const fields = [
    'id', 'name', 'access_token', 'tasks', 'picture{url}', 'followers_count',
    'instagram_business_account{id,username,name,profile_picture_url,followers_count,media_count}'
  ].join(',');
  const [me, permissions, pages] = await Promise.all([
    graph('me', { token: userToken, params: { fields: 'id,name' } }),
    listAll('me/permissions', { token: userToken }),
    listAll('me/accounts', { token: userToken, params: { fields } })
  ]);
  const grantedScopes = permissions.filter((row) => row.status === 'granted').map((row) => row.permission);
  const candidates = [];
  for (const page of pages) {
    const canPost = !Array.isArray(page.tasks) || page.tasks.includes('CREATE_CONTENT');
    candidates.push({
      platform: 'facebook', id: page.id, name: page.name, username: null,
      avatarUrl: page.picture?.data?.url || null, pageId: page.id, pageName: page.name,
      canPost, token: page.access_token
    });
    const instagram = page.instagram_business_account;
    if (instagram) {
      candidates.push({
        platform: 'instagram', id: instagram.id, name: instagram.name || instagram.username,
        username: instagram.username || null, avatarUrl: instagram.profile_picture_url || null,
        pageId: page.id, pageName: page.name, canPost, token: page.access_token
      });
    }
  }
  return { user: { id: me.id, name: me.name }, grantedScopes, candidates };
};
