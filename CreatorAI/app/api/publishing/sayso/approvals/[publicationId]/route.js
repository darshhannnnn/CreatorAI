import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { callSaySoPublishing } from '@/lib/sayso-publishing';

const objectId = (value) => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);

export async function POST(request, { params }) {
  const session = await getServerSession(authOptions);
  const { publicationId } = await params;
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Sign in to approve a post' }, { status: 401 });
  }
  if (!objectId(publicationId)) {
    return NextResponse.json({ error: 'Publication is invalid' }, { status: 400 });
  }

  try {
    const data = await callSaySoPublishing(
      `/publications/${publicationId}/approve?email=${encodeURIComponent(session.user.email)}`,
      { method: 'POST', body: {} }
    );
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      { error: (error.message || 'Could not approve post').replaceAll('SaySo', 'publishing') },
      { status: error.status || 502 }
    );
  }
}
