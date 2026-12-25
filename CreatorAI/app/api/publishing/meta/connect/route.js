import crypto from 'node:crypto';
import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth-options';
import dbConnect from '@/lib/mongodb';
import MetaConnectSession from '@/lib/models/MetaConnectSession';
import { metaConfigurationProblem, metaDialogUrl } from '@/lib/publishing/meta-oauth';

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  const configurationProblem = metaConfigurationProblem();
  if (configurationProblem) return NextResponse.json({ error: configurationProblem }, { status: 503 });

  await dbConnect();
  const nonce = crypto.randomBytes(24).toString('base64url');
  await MetaConnectSession.create({
    nonce,
    userId: session.user.id,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000)
  });

  const response = NextResponse.json({ data: { url: metaDialogUrl(nonce) } });
  response.cookies.set('creatorai_meta_nonce', nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/publishing/meta',
    maxAge: 15 * 60
  });
  return response;
}
