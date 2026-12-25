import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { callSaySoPublishing } from '@/lib/sayso-publishing';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Sign in to view approvals' }, { status: 401 });
  }

  try {
    const data = await callSaySoPublishing(`/approvals?email=${encodeURIComponent(session.user.email)}`);
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      { error: (error.message || 'Could not load approvals').replaceAll('SaySo', 'publishing') },
      { status: error.status || 502 }
    );
  }
}
