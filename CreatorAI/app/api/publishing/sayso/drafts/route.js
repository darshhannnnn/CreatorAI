import crypto from 'node:crypto';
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

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !session.user.email) {
    return NextResponse.json({ error: 'Sign in to view publishing status' }, { status: 401 });
  }

  try {
    await connectDB();
    const records = await SaySoPublication.find({ userId: session.user.id })
      .sort({ createdAt: -1 })
      .limit(20);

    const refreshed = await Promise.all(records.map(async (record) => {
      try {
        const response = await callSaySoPublishing(
          `/publications/${encodeURIComponent(record.publicationId)}?email=${encodeURIComponent(session.user.email)}`
        );
        const current = response.data;
        record.status = current.status;
        record.platformUrl = current.platformUrl || null;
        record.publishedAt = current.publishedAt || null;
        record.lastCheckedAt = new Date();
        await record.save();
      } catch {
        // Keep the last safe status on screen. A temporary SaySo outage must
        // not erase the creator's existing publishing history.
      }
      return serialise(record);
    }));

    return NextResponse.json({ success: true, data: refreshed });
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Could not load publishing status' }, { status: 500 });
  }
}

export async function POST(request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !session.user.email) {
    return NextResponse.json({ error: 'Sign in to publish' }, { status: 401 });
  }

  try {
    const input = await request.json();
    const { saySoClientId, socialAccountId, title, caption, scheduledFor, timezone, platform = 'facebook', media = [] } = input;

    if (!objectId(saySoClientId) || !objectId(socialAccountId)) {
      return NextResponse.json({ error: 'Client and publishing account are required' }, { status: 400 });
    }
    if (typeof caption !== 'string' || !caption.trim()) {
      return NextResponse.json({ error: 'Enter the final caption before publishing' }, { status: 400 });
    }
    if (!['facebook', 'instagram'].includes(platform) || !Array.isArray(media) || media.length > 10) {
      return NextResponse.json({ error: 'Publishing platform is invalid' }, { status: 400 });
    }
    if (platform === 'instagram' && media.length !== 1) {
      return NextResponse.json({ error: 'Instagram needs exactly one uploaded image' }, { status: 400 });
    }
    if (typeof scheduledFor !== 'string' || Number.isNaN(new Date(scheduledFor).getTime())) {
      return NextResponse.json({ error: 'Choose a future publish time' }, { status: 400 });
    }

    const publishAt = new Date(scheduledFor);
    if (publishAt.getTime() <= Date.now()) {
      return NextResponse.json({ error: 'Choose a publish time in the future' }, { status: 400 });
    }

    const cleanTitle = typeof title === 'string' && title.trim()
      ? title.trim()
      : `CreatorAI ${platform === 'instagram' ? 'Instagram' : 'Facebook'} post`;
    const revision = publishAt.toISOString();
    const idempotencyKey = `creatorai:${crypto
      .createHash('sha256')
      .update([
        session.user.id,
        saySoClientId,
        socialAccountId,
        platform,
        cleanTitle,
        caption.trim(),
        media.map((item) => item?.publicId || '').join(','),
        revision
      ].join(':'))
      .digest('hex')}`;

    const data = await callSaySoPublishing('/publish-drafts', {
      method: 'POST',
      body: {
        idempotencyKey,
        source: {
          sourceType: 'meta-publish-test',
          workflowRevision: revision,
          creatorAiUserId: String(session.user.id),
          creatorAiEmail: session.user.email
        },
        saySoClientId,
        title: cleanTitle,
        body: caption.trim(),
        media,
        publication: {
          socialAccountId,
          platform,
          postType: 'feed',
          scheduledFor,
          timezone
        }
      }
    });

    await connectDB();
    const publication = data.data;
    const saved = await SaySoPublication.findOneAndUpdate(
      { publicationId: publication.publicationId },
      {
        userId: session.user.id,
        publicationId: publication.publicationId,
        contentId: publication.contentId,
        saySoClientId,
        title: cleanTitle,
        caption: caption.trim(),
        scheduledFor: publishAt,
        timezone,
        status: publication.status,
        platform: publication.platform,
        platformUrl: publication.platformUrl || null,
        publishedAt: publication.publishedAt || null,
        lastCheckedAt: new Date()
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    return NextResponse.json({ ...data, record: serialise(saved) }, { status: data.duplicate ? 200 : 201 });
  } catch (error) {
    return NextResponse.json(
      { error: (error.message || 'Could not create the publishing draft').replaceAll('SaySo', 'publishing') },
      { status: error.status || 500 }
    );
  }
}
