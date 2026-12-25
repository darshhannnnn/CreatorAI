import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { callSaySoPublishing } from '@/lib/sayso-publishing';

const MAX_IMAGE_BYTES = 7 * 1024 * 1024; // Base64 must fit the 10MB signed JSON body.

export async function POST(request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !session.user?.email) {
    return NextResponse.json({ error: 'Sign in to upload media' }, { status: 401 });
  }

  try {
    const form = await request.formData();
    const clientId = form.get('saySoClientId');
    const file = form.get('file');
    if (typeof clientId !== 'string' || !(file instanceof File)) {
      return NextResponse.json({ error: 'Choose a client and one image file' }, { status: 400 });
    }
    if (!file.type.startsWith('image/') || file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Choose an image smaller than 7MB' }, { status: 400 });
    }

    const data = Buffer.from(await file.arrayBuffer()).toString('base64');
    const result = await callSaySoPublishing('/media', {
      method: 'POST',
      body: {
        source: { creatorAiUserId: String(session.user.id), creatorAiEmail: session.user.email },
        saySoClientId: clientId,
        file: { name: file.name, mimeType: file.type, data }
      }
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: (error.message || 'Could not upload image').replaceAll('SaySo', 'publishing') },
      { status: error.status || 500 }
    );
  }
}
