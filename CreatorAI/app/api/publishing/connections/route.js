import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth-options';
import dbConnect from '@/lib/mongodb';
import SocialConnection from '@/lib/models/SocialConnection';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  await dbConnect();
  const connections = await SocialConnection.find({ userId: session.user.id, status: { $ne: 'disconnected' } }).sort({ platform: 1, accountName: 1 });
  return NextResponse.json({
    data: {
      connections: connections.map((connection) => ({
        id: String(connection._id), platform: connection.platform, accountName: connection.accountName,
        username: connection.username, avatarUrl: connection.avatarUrl, pageName: connection.pageName,
        status: connection.status, connectedAt: connection.connectedAt
      }))
    }
  });
}
