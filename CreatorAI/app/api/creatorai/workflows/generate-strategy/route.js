import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { safeGenerateText } from '@/lib/ai-provider';
import { getUserGeminiKey } from '@/lib/api-key-utils';
import dbConnect from '@/lib/mongodb';
import ScriptWorkflow from '@/lib/models/ScriptWorkflow';

export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    // Strategy runs on the reasoning model (billed), so it requires a signed-in user
    if (!session?.user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { workflowId, brief, nodes } = await request.json();

    if (!brief || !nodes) {
      return NextResponse.json(
        { success: false, error: 'Missing required parameters' },
        { status: 400 }
      );
    }

    // Build prompt for the reasoning model - focus on the creator content workflow
    const agentsList = nodes.map(node => `- ${node.data.label}: ${node.data.description}`).join('\n');

    const prompt = `You are an AI content strategist analyzing a workflow for CreatorAI, an AI-powered creator operating platform that takes creators from idea and script to recording, editing, repurposing and publishing.

CONTENT BRIEF / SCRIPT:
${brief}

WORKFLOW AGENTS:
${agentsList}

Generate a detailed strategic approach that:
1. Identifies how the agents work together from idea to published content
2. Explains how the asset graph organizes people, assets, segments and content pillars
3. Outlines how script-to-footage alignment finds the best sections and clip-worthy moments
4. Describes the quality checks that make the content publish-ready
5. Explains how hooks, short-form clips and platform adaptations will be produced, while every AI edit stays editable

Format your response as well-structured text (2-3 paragraphs) that explains the strategic thinking behind this content workflow. Focus on being insightful about production efficiency, repurposing and platform fit.

Return ONLY the strategy text, no JSON formatting needed.`;

    // Strategy is a planning task: reasoning tier with high thinking
    const { text: strategyText, success, error: generationError } = await safeGenerateText(prompt, {
      model: 'reasoning',
      apiKey: await getUserGeminiKey(session),
      temperature: 1.0,
    });
    if (!success) {
      throw new Error(generationError || 'Failed to generate strategy');
    }

    // Save strategy to workflow if workflowId provided
    if (workflowId) {
      try {
        await dbConnect();
        // Only the workflow owner's document is updated
        await ScriptWorkflow.updateOne(
          { _id: workflowId, userId: session.user.id },
          { $set: { strategy: strategyText.trim() } }
        );
      } catch (dbError) {
        console.error('Failed to save strategy to workflow:', dbError);
      }
    }

    return NextResponse.json({
      success: true,
      strategy: strategyText.trim()
    });

  } catch (error) {
    console.error('Error generating strategy:', error);

    const message = error?.message || 'Failed to generate strategy';
    const isGeminiAuthError =
      message.toLowerCase().includes('api key') ||
      message.toLowerCase().includes('expired') ||
      message.toLowerCase().includes('invalid');

    return NextResponse.json(
      {
        success: false,
        error: message,
        strategy: 'This workflow orchestrates multiple AI agents to understand your content, organize your assets, generate hooks and short-form clips, and adapt everything for each platform.'
      },
      { status: isGeminiAuthError ? 422 : 500 }
    );
  }
}
