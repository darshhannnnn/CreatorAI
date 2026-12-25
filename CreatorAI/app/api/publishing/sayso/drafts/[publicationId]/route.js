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

const sourceFor = (session) => ({
  creatorAiUserId: String(session.user.id),
  creatorAiEmail: session.user.email
});

const publicError = (error, fallback) =>
  (error.message || fallback).replaceAll('SaySo', 'publishing');

const updateSavedPublication = async ({ userId, publicationId, remote }) => {
  const record = await SaySoPublication.findOneAndUpdate(
    { userId, publicationId },
    {
      status: remote.status,
      scheduledFor: remote.scheduledFor ? new Date(remote.scheduledFor) : undefined,
      platformUrl: remote.platformUrl || null,
      publishedAt: remote.publishedAt || null,
      lastCheckedAt: new Date()
    },
    { new: true }
  );
  return record ? serialise(record) : null;
};

export async function PATCH(request, { params }) {
  const session = await getServerSession(authOptions);
  const { publicationId } = await params;
  if (!session?.user?.id || !session.user?.email) {
    return NextResponse.json({ error: 'Sign in to reschedule a post' }, { status: 401 });
  }
  if (!objectId(publicationId)) {
    return NextResponse.json({ error: 'Publication is invalid' }, { status: 400 });
  }

  try {
    const { scheduledFor, timezone } = await request.json();
    const data = await callSaySoPublishing(`/publications/${publicationId}/schedule`, {
      method: 'PATCH',
      body: { source: sourceFor(session), scheduledFor, timezone }
    });
    await connectDB();
    const record = await updateSavedPublication({
      userId: session.user.id,
      publicationId,
      remote: data.data
    });
    return NextResponse.json({ ...data, record });
  } catch (error) {
    return NextResponse.json(
      { error: publicError(error, 'Could not reschedule the post') },
      { status: error.status || 500 }
    );
  }
}

export async function DELETE(request, { params }) {
  const session = await getServerSession(authOptions);
  const { publicationId } = await params;
  if (!session?.user?.id || !session.user?.email) {
    return NextResponse.json({ error: 'Sign in to cancel a post' }, { status: 401 });
  }
  if (!objectId(publicationId)) {
    return NextResponse.json({ error: 'Publication is invalid' }, { status: 400 });
  }

  try {
    const data = await callSaySoPublishing(`/publications/${publicationId}`, {
      method: 'DELETE',
      body: { source: sourceFor(session) }
    });
    await connectDB();
    const record = await updateSavedPublication({
      userId: session.user.id,
      publicationId,
      remote: data.data
    });
    return NextResponse.json({ ...data, record });
  } catch (error) {
    return NextResponse.json(
      { error: publicError(error, 'Could not cancel the post') },
      { status: error.status || 500 }
    );
  }
}
