import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import MetaConnectSession from '@/lib/models/MetaConnectSession';
import { exchangeMetaCode, listMetaAssets } from '@/lib/publishing/meta-oauth';

const redirect = (request, state) => NextResponse.redirect(new URL(`/publishing?meta=${state}`, request.url));

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const state = searchParams.get('state');
  const code = searchParams.get('code');
  const denied = searchParams.get('error');
  const cookieStore = await cookies();
  const cookieNonce = cookieStore.get('creatorai_meta_nonce')?.value;

  if (!state || !cookieNonce || state.length !== cookieNonce.length || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(cookieNonce))) {
    return redirect(request, 'invalid_state');
  }
  if (denied || !code) return redirect(request, 'cancelled');

  await dbConnect();
  const connect = await MetaConnectSession.findOne({ nonce: state, usedAt: null, expiresAt: { $gt: new Date() } });
  if (!connect) return redirect(request, 'expired');

  try {
    const userToken = await exchangeMetaCode(code);
    const assets = await listMetaAssets(userToken);
    connect.metaUserId = assets.user.id;
    connect.metaUserName = assets.user.name;
    connect.grantedScopes = assets.grantedScopes;
    connect.candidates = JSON.stringify(assets.candidates);
    await connect.save();
    const response = redirect(request, `select:${connect._id}`);
    response.cookies.set('creatorai_meta_nonce', '', { path: '/api/publishing/meta', maxAge: 0 });
    return response;
  } catch {
    return redirect(request, 'failed');
  }
}
