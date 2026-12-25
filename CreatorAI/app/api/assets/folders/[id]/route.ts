import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import Asset from '@/lib/models/Asset';
import AssetFolder from '@/lib/models/AssetFolder';

const objectId = /^[a-f\d]{24}$/i;

async function currentUser() {
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id;
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await currentUser();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!objectId.test(id) || !name || name.length > 120) return NextResponse.json({ error: 'Folder names must be between 1 and 120 characters' }, { status: 400 });
  await connectDB();
  try {
    const folder = await AssetFolder.findOneAndUpdate({ _id: id, userId }, { name }, { new: true }).lean();
    if (!folder) return NextResponse.json({ error: 'Folder not found' }, { status: 404 });
    return NextResponse.json({ success: true, folder: { id: String(folder._id), name: folder.name, parentId: folder.parentId ? String(folder.parentId) : null } });
  } catch (error: unknown) {
    if ((error as { code?: number }).code === 11000) return NextResponse.json({ error: 'A folder with this name already exists here' }, { status: 409 });
    throw error;
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await currentUser();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!objectId.test(id)) return NextResponse.json({ error: 'Folder not found' }, { status: 404 });
  await connectDB();
  const folder = await AssetFolder.findOne({ _id: id, userId }).lean();
  if (!folder) return NextResponse.json({ error: 'Folder not found' }, { status: 404 });
  const [hasAssets, hasFolders] = await Promise.all([
    Asset.exists({ userId, folderId: id }),
    AssetFolder.exists({ userId, parentId: id }),
  ]);
  if (hasAssets || hasFolders) return NextResponse.json({ error: 'Move its files and subfolders before deleting this folder' }, { status: 409 });
  await AssetFolder.deleteOne({ _id: id, userId });
  return NextResponse.json({ success: true });
}
