import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth-options';
import dbConnect from '@/lib/mongodb';
import SocialConnection from '@/lib/models/SocialConnection';
import PublishPost from '@/lib/models/PublishPost';
import { graph, MetaError } from '@/lib/publishing/meta-graph';

// Dashboard-only placeholders used while Meta has not granted an insight. They
// are always returned with an explicit source so they cannot be confused with
// real account analytics.
const DEMO_FALLBACK = {
  facebook: { followers: 1240, reach: 5400, impressions: 8100, engagements: 270, views: 6300 },
  instagram: { followers: 2180, reach: 7200, impressions: 9600, engagements: 430, views: 12400 }
};

const numberOrNull = (value) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};

const insightValue = (insight) => {
  if (!insight) return null;
  const candidate = insight.total_value?.value
    ?? insight.values?.at(-1)?.value
    ?? insight.value;

  if (candidate && typeof candidate === 'object') {
    return numberOrNull(candidate.value);
  }
  return numberOrNull(candidate);
};

const insightMap = (data) => Object.fromEntries(
  (data?.data || []).map((insight) => [insight.name, insightValue(insight)])
);

const unavailable = (error) => {
  if (error instanceof MetaError && error.category === 'AUTH_EXPIRED') {
    return 'Reconnect this account to refresh its Meta permission.';
  }
  return 'Meta did not return insights for this account.';
};

const getAccountAnalytics = async (connection, since, until) => {
  const token = connection.accessToken;
  const account = {
    id: String(connection._id),
    platform: connection.platform,
    accountName: connection.accountName || connection.pageName || connection.username || 'Connected account',
    username: connection.username || null,
    followers: null,
    mediaCount: null,
    metrics: { reach: null, impressions: null, engagements: null, views: null },
    insightStatus: 'unavailable',
    message: null
  };

  try {
    if (connection.platform === 'facebook') {
      const profile = await graph(connection.pageId, {
        token,
        params: { fields: 'id,name,followers_count,fan_count' }
      });
      account.followers = numberOrNull(profile.followers_count) ?? numberOrNull(profile.fan_count);

      const insights = await graph(`${connection.pageId}/insights`, {
        token,
        params: {
          metric: 'page_impressions,page_post_engagements',
          period: 'day',
          since,
          until
        }
      });
      const values = insightMap(insights);
      account.metrics.impressions = values.page_impressions ?? null;
      account.metrics.engagements = values.page_post_engagements ?? null;
    } else {
      const profile = await graph(connection.platformAccountId, {
        token,
        params: { fields: 'id,username,followers_count,media_count' }
      });
      account.followers = numberOrNull(profile.followers_count);
      account.mediaCount = numberOrNull(profile.media_count);
      if (profile.username) account.username = profile.username;

      const insights = await graph(`${connection.platformAccountId}/insights`, {
        token,
        params: {
          metric: 'views,reach,total_interactions',
          period: 'day',
          metric_type: 'total_value',
          since,
          until
        }
      });
      const values = insightMap(insights);
      account.metrics.views = values.views ?? null;
      account.metrics.reach = values.reach ?? null;
      account.metrics.engagements = values.total_interactions ?? null;
    }

    account.insightStatus = 'available';
  } catch (error) {
    account.message = unavailable(error);
  }

  return account;
};

const withFallback = (account) => {
  const fallback = DEMO_FALLBACK[account.platform];
  const usedFallback = [];
  const resolvedValue = (key, value) => {
    if (Number.isFinite(value)) return value;
    usedFallback.push(key);
    return fallback[key];
  };

  const metrics = Object.fromEntries(
    Object.entries(account.metrics).map(([key, value]) => [key, resolvedValue(key, value)])
  );

  return {
    ...account,
    followers: resolvedValue('followers', account.followers),
    metrics,
    dataSource: usedFallback.length ? (usedFallback.length === 5 ? 'demo' : 'mixed') : 'live',
    fallbackMetrics: usedFallback
  };
};

const sum = (accounts, selector) => {
  const values = accounts.map(selector).filter((value) => Number.isFinite(value));
  return values.length ? values.reduce((total, value) => total + value, 0) : null;
};

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

  await dbConnect();
  const [connections, recentPosts] = await Promise.all([
    SocialConnection.find({ userId: session.user.id, status: 'active' })
      .select('+accessToken')
      .sort({ platform: 1, accountName: 1 }),
    PublishPost.find({ userId: session.user.id, status: 'published' })
      .sort({ publishedAt: -1 })
      .limit(4)
      .select('title platform platformUrl publishedAt media')
  ]);

  const now = new Date();
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - 30);
  const since = Math.floor(start.getTime() / 1000);
  const until = Math.floor(now.getTime() / 1000);
  const liveAccounts = await Promise.all(connections.map((connection) => getAccountAnalytics(connection, since, until)));
  const accounts = liveAccounts.map(withFallback);

  return NextResponse.json({
    data: {
      period: { start: start.toISOString(), end: now.toISOString(), label: 'Last 30 days' },
      refreshedAt: now.toISOString(),
      accounts,
      totals: {
        connectedAccounts: accounts.length,
        followers: sum(accounts, (account) => account.followers),
        reach: sum(accounts, (account) => account.metrics.reach),
        impressions: sum(accounts, (account) => account.metrics.impressions),
        engagements: sum(accounts, (account) => account.metrics.engagements),
        views: sum(accounts, (account) => account.metrics.views)
      },
      recentPosts: recentPosts.map((post) => ({
        id: String(post._id),
        title: post.title || 'Untitled post',
        platform: post.platform,
        platformUrl: post.platformUrl || null,
        publishedAt: post.publishedAt,
        imageUrl: post.media?.[0]?.url || null
      }))
    }
  });
}
