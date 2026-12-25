import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth-options';
import dbConnect from '@/lib/mongodb';
import MetaConnectSession from '@/lib/models/MetaConnectSession';
import SocialConnection from '@/lib/models/SocialConnection';

const publicConnection = (connection) => ({
  id: String(connection._id), platform: connection.platform, accountName: connection.accountName,
  username: connection.username, avatarUrl: connection.avatarUrl, pageName: connection.pageName,
  status: connection.status, connectedAt: connection.connectedAt
});

const openSession = (sessionId, userId) =>
  MetaConnectSession.findOne({ _id: sessionId, userId, usedAt: null, expiresAt: { $gt: new Date() } }).select('+candidates');

const candidatesOf = (session) => {
  try { return JSON.parse(session.candidates || '[]'); } catch { return []; }
};

export async function GET(_request, { params }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  await dbConnect();
  const connect = await openSession((await params).sessionId, session.user.id);
  if (!connect) return NextResponse.json({ error: 'This connection session has expired' }, { status: 404 });
  return NextResponse.json({
    data: {
      metaUser: connect.metaUserName,
      grantedScopes: connect.grantedScopes,
      candidates: candidatesOf(connect).map(({ token, ...candidate }) => candidate)
    }
  });
}

export async function POST(request, { params }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!Array.isArray(body?.accounts) || body.accounts.length === 0) return NextResponse.json({ error: 'Choose at least one account' }, { status: 400 });

  await dbConnect();
  const sessionId = (await params).sessionId;
  const preview = await openSession(sessionId, session.user.id);
  if (!preview) return NextResponse.json({ error: 'This connection session has expired' }, { status: 409 });
  const candidates = candidatesOf(preview);
  const selected = [];
  for (const pick of body.accounts) {
    const candidate = candidates.find((item) => item.platform === pick.platform && item.id === pick.id);
    if (!candidate || !candidate.canPost) return NextResponse.json({ error: 'One selected account cannot publish through Meta' }, { status: 400 });
    if (!selected.some((item) => item.platform === candidate.platform && item.id === candidate.id)) selected.push(candidate);
  }

  const spent = await MetaConnectSession.findOneAndUpdate(
    { _id: preview._id, usedAt: null },
    { $set: { usedAt: new Date() } },
    { new: true }
  );
  if (!spent) return NextResponse.json({ error: 'This connection session was already used' }, { status: 409 });

  const saved = [];
  for (const candidate of selected) {
    let connection = await SocialConnection.findOne({ userId: session.user.id, platform: candidate.platform, platformAccountId: candidate.id }).select('+accessToken');
    if (!connection) connection = new SocialConnection({ userId: session.user.id, platform: candidate.platform, platformAccountId: candidate.id, pageId: candidate.pageId });
    connection.set({
      accountName: candidate.name, username: candidate.username, avatarUrl: candidate.avatarUrl,
      pageId: candidate.platform === 'facebook' ? candidate.id : candidate.pageId,
      pageName: candidate.pageName, grantedScopes: preview.grantedScopes, accessToken: candidate.token,
      status: 'active', lastError: null, connectedAt: new Date()
    });
    await connection.save();
    saved.push(publicConnection(connection));
  }
  return NextResponse.json({ data: { connections: saved } }, { status: 201 });
}
