import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import AssetFolder from '@/lib/models/AssetFolder';

const objectId = /^[a-f\d]{24}$/i;

async function currentUser() {
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id;
}

const serialize = (folder: { _id: unknown; name: string; parentId?: unknown; createdAt: Date; updatedAt: Date }) => ({
  id: String(folder._id),
  name: folder.name,
  parentId: folder.parentId ? String(folder.parentId) : null,
  createdAt: folder.createdAt,
  updatedAt: folder.updatedAt,
});

export async function GET(request: NextRequest) {
  const userId = await currentUser();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const requestedParentId = searchParams.get('parentId');
  const all = searchParams.get('all') === '1';
  await connectDB();

  if (all) {
    const folders = await AssetFolder.find({ userId }).sort({ name: 1 }).lean();
    return NextResponse.json({ success: true, folders: folders.map(serialize) });
  }

  let parentId: string | null = null;
  if (requestedParentId && requestedParentId !== 'root') {
    if (!objectId.test(requestedParentId)) return NextResponse.json({ error: 'Invalid folder' }, { status: 400 });
    const parent = await AssetFolder.exists({ _id: requestedParentId, userId });
    if (!parent) return NextResponse.json({ error: 'Folder not found' }, { status: 404 });
    parentId = requestedParentId;
  }
  const folders = await AssetFolder.find({ userId, parentId: parentId ? parentId : { $in: [null] } }).sort({ name: 1 }).lean();
  return NextResponse.json({ success: true, folders: folders.map(serialize) });
}

export async function POST(request: NextRequest) {
  const userId = await currentUser();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const requestedParentId = typeof body.parentId === 'string' ? body.parentId : null;
  if (!name || name.length > 120) return NextResponse.json({ error: 'Folder names must be between 1 and 120 characters' }, { status: 400 });
  await connectDB();
  let parentId: string | null = null;
  if (requestedParentId && requestedParentId !== 'root') {
    if (!objectId.test(requestedParentId)) return NextResponse.json({ error: 'Invalid parent folder' }, { status: 400 });
    const parent = await AssetFolder.exists({ _id: requestedParentId, userId });
    if (!parent) return NextResponse.json({ error: 'Parent folder not found' }, { status: 404 });
    parentId = requestedParentId;
  }
  try {
    const folder = await AssetFolder.create({ userId, name, parentId });
    return NextResponse.json({ success: true, folder: serialize(folder) }, { status: 201 });
  } catch (error: unknown) {
    if ((error as { code?: number }).code === 11000) return NextResponse.json({ error: 'A folder with this name already exists here' }, { status: 409 });
    throw error;
  }
}
