import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import SaySoPublication from '@/lib/models/SaySoPublication';
import { callSaySoPublishing } from '@/lib/sayso-publishing';

const objectId = (value) => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);

const serialise = (record) => ({
  id: String(record._id),
  publicationId: record.publicationId,
  contentId: record.contentId,
  title: record.title,
  caption: record.caption,
  scheduledFor: record.scheduledFor,
  timezone: record.timezone,
  status: record.status,
  platform: record.platform,
  platformUrl: record.platformUrl || null,
  publishedAt: record.publishedAt || null,
  lastCheckedAt: record.lastCheckedAt || null
});

export async function PATCH(request, { params }) {
  const session = await getServerSession(authOptions);
  const { publicationId } = await params;
  if (!session?.user?.id || !session.user?.email) {
    return NextResponse.json({ error: 'Sign in to edit a post' }, { status: 401 });
  }
  if (!objectId(publicationId)) {
    return NextResponse.json({ error: 'Publication is invalid' }, { status: 400 });
  }

  try {
    const { caption } = await request.json();
    const data = await callSaySoPublishing(`/publications/${publicationId}/caption`, {
      method: 'PATCH',
      body: {
        source: {
          creatorAiUserId: String(session.user.id),
          creatorAiEmail: session.user.email
        },
        caption
      }
    });

    await connectDB();
    const record = await SaySoPublication.findOneAndUpdate(
      { userId: session.user.id, publicationId },
      {
        caption: typeof caption === 'string' ? caption.trim() : undefined,
        status: data.data.status,
        scheduledFor: data.data.scheduledFor ? new Date(data.data.scheduledFor) : undefined,
        platformUrl: data.data.platformUrl || null,
        publishedAt: data.data.publishedAt || null,
        lastCheckedAt: new Date()
      },
      { new: true }
    );

    return NextResponse.json({ ...data, record: record ? serialise(record) : null });
  } catch (error) {
    return NextResponse.json(
      { error: (error.message || 'Could not update the caption').replaceAll('SaySo', 'publishing') },
      { status: error.status || 500 }
    );
  }
}
