import type { GeminiTextModel } from './gemini';
import {
  GenerateWorkflowRequest,
  GenerateWorkflowResponse,
  ScriptWorkflow,
  WorkflowInput,
  CreatorAINode,
  CreatorAIEdge
} from '@/types/workflow';
import { AGENT_DEFINITIONS } from './agents/definitions';
import { getFlashModel } from './gemini';
import { safeGenerateText } from './ai-provider';
import { CORE_AGENT_TYPES, ensureCoreWorkflowAgents } from './workflow-core';

export class CreatorAIService {
  private model: GeminiTextModel;
  private apiKey?: string;

  constructor(apiKey?: string) {
    // Use the shared model getter with 120-second timeout configured
    this.model = getFlashModel(undefined, apiKey);
    this.apiKey = apiKey;
  }

  async generateWorkflow(request: GenerateWorkflowRequest, userId: string): Promise<GenerateWorkflowResponse> {
    try {
      const { brief, inputs } = request;

      // Build context from inputs
      const inputContext = await this.buildInputContext(inputs || []);

      const prompt = `You are an expert AI workflow architect for creator content operations.
Your task is to design an intelligent workflow for creator content operations. The platform always supplies its seven
core agents; your role is to choose the workflow name, layout, and clear wording for their connections.

User Brief: ${brief}

IMPORTANT: Include the seven core agents in your response. Add Thumbnail Designer only when the brief explicitly needs
thumbnails, images, or visual social posts. CreatorAI will validate the final canvas before saving.

Available Agents:
${Object.values(AGENT_DEFINITIONS).map(agent => `
- ${agent.name} (${agent.id})
  Description: ${agent.description}
  Capabilities: ${agent.capabilities.join(', ')}
  Inputs: ${agent.inputs.join(', ')}
  Outputs: ${agent.outputs.join(', ')}
`).join('\n')}

Input Context:
${inputContext}

Design a workflow that:
1. Includes the seven core agents: ${CORE_AGENT_TYPES.join(', ')}
2. Creates a logical flow where outputs from one agent feed into inputs of another
3. Covers the full creator workflow: understanding, asset organization, script-to-footage alignment, quality checks, hooks and clips
4. Provides semantic meaning for each connection (edge) between agents

The standard flow should be:
- story-intelligence (first - Content Intelligence Core understands the brief, script and transcript)
- knowledge-graph (Creator Asset Graph organizes people, assets, segments and pillars)
- temporal-reasoning (Script-to-Footage Aligner maps script beats to footage timestamps)
- continuity-validator (Quality & Brand Validator checks publish readiness using the graph and alignment)
- creative-coauthor (Hook & Script Co-Writer writes hooks, rewrites and platform adaptations)
- intelligent-recall (Creator Intelligence answers questions about the content library)
- cinematic-teaser (Short-Form Clip Generator produces short-form clips, edited in the Video Studio)
- thumbnail-designer only when the brief needs thumbnails, images, or visual post design (connect it after creative-coauthor and cinematic-teaser)

Return a JSON object with:
{
  "workflowName": "Descriptive workflow name",
  "reasoning": "Explanation of the workflow design",
  "agents": [
    {
      "agentId": "agent-type",
      "position": { "x": number, "y": number }
    }
  ],
  "connections": [
    {
      "from": "agentId",
      "to": "agentId",
      "semantic": "What data flows between them",
      "description": "Why this connection exists"
    }
  ]
}

CreatorAI applies its own stable multi-row production layout, so focus on the workflow name and meaningful connections rather than card placement.`;

      // Workflow design is a planning task: reasoning tier with high thinking
      const { text: responseText, success, error } = await safeGenerateText(prompt, {
        model: 'reasoning',
        apiKey: this.apiKey,
        temperature: 1.0,
      });
      if (!success) {
        throw new Error(error || 'Failed to generate workflow');
      }

      // Extract JSON from response
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('Failed to parse workflow response');
      }

      const workflowData = JSON.parse(jsonMatch[0]);

      const canvas = ensureCoreWorkflowAgents({
        brief,
        inputs,
        agents: workflowData.agents,
        connections: workflowData.connections,
      });
      const nodes: CreatorAINode[] = canvas.nodes.map((node) => {
        const agentDef = node.data.agentType ? AGENT_DEFINITIONS[node.data.agentType] : null;
        return {
          ...node,
          data: {
            ...node.data,
            prompt: agentDef ? this.generateAgentPrompt(agentDef, brief, inputContext) : node.data.prompt,
          },
        };
      });
      const edges: CreatorAIEdge[] = canvas.edges;

      // Truncate description to fit schema limit (2000 chars) - full content goes in brief
      const truncatedDescription = brief.length > 1990
        ? brief.substring(0, 1990) + '...'
        : brief;

      const workflow: ScriptWorkflow = {
        userId,
        name: typeof workflowData.workflowName === 'string' && workflowData.workflowName.trim()
          ? workflowData.workflowName.trim()
          : 'Creator workflow',
        description: truncatedDescription,
        brief,
        nodes,
        edges,
        status: 'draft',
        createdAt: new Date(),
        updatedAt: new Date(),
        inputs,
        progress: {
          completedNodes: [],
          totalNodes: nodes.length,
          errors: []
        }
      };

      return {
        workflow,
        reasoning: workflowData.reasoning
      };
    } catch (error) {
      console.error('Error generating workflow:', error);
      throw error;
    }
  }

  private async buildInputContext(inputs: WorkflowInput[]): Promise<string> {
    if (!inputs || inputs.length === 0) {
      return 'No additional inputs provided.';
    }

    const contexts: string[] = [];
    for (const input of inputs) {
      switch (input.type) {
        case 'text':
          contexts.push(`Text Input: ${input.content}`);
          break;
        case 'document':
          contexts.push(`Document: ${input.fileName} (${input.mimeType})`);
          break;
        case 'image':
          contexts.push(`Image: ${input.fileName}`);
          break;
        case 'video':
          contexts.push(`Video: ${input.fileName}`);
          break;
        case 'audio':
          contexts.push(`Audio: ${input.fileName}`);
          break;
      }
    }

    return contexts.join('\n');
  }

  async analyzeWithMultimodal(inputs: WorkflowInput[]): Promise<string> {
    try {
      const parts: any[] = [];

      for (const input of inputs) {
        if (input.type === 'text' && input.content) {
          parts.push({ text: input.content });
        } else if (input.base64Data && input.mimeType) {
          parts.push({
            inlineData: {
              data: input.base64Data,
              mimeType: input.mimeType
            }
          });
        }
      }

      if (parts.length === 0) {
        throw new Error('No valid inputs provided');
      }

      parts.push({
        text: `Analyze the provided content for scriptwriting purposes. Extract key themes, characters,
settings, plot elements, and any other relevant information that would be useful for developing a screenplay.`
      });

      const result = await this.model.generateContent(parts);
      return result.response.text();
    } catch (error) {
      console.error('Error analyzing multimodal input:', error);
      throw error;
    }
  }

  private generateAgentPrompt(agentDef: any, brief: string, inputContext: string): string {
    const prompts: Record<string, string> = {
      'story-intelligence': `As the Content Intelligence Core (The Brain), understand this content:

BRIEF: ${brief}

CONTEXT: ${inputContext}

Your task:
1. Identify the niche, format and target platforms
2. Learn the creator's voice, tone and delivery
3. Detect the content structure (hook, value, CTA)
4. Name the core viewer problem and intended runtime

Provide a structured content intelligence profile.`,

      'knowledge-graph': `As the Creator Asset Graph (The Memory), organize the creator's assets:

BRIEF: ${brief}

CONTEXT: ${inputContext}

Your task:
1. Track people, guests, sponsors and brands
2. Map shoot locations and setups
3. Catalog assets: footage, B-roll, images, audio, graphics, products
4. Index content segments with footage timestamps
5. Link segments to content pillars and recurring series
6. Surface assets that can be reused

Return a structured asset graph.`,

      'temporal-reasoning': `As the Script-to-Footage Aligner (The Timeline Sync), align script and footage:

BRIEF: ${brief}

CONTEXT: ${inputContext}

Your task:
1. Match every script beat to a footage timestamp range
2. Flag retakes, duplicate takes and out-of-order footage
3. Find moments to pull forward as a cold open
4. Detect coverage gaps and ad-libs
5. Assess pacing and retention risk

Return an aligned timeline with any issues found.`,

      'continuity-validator': `As the Quality & Brand Validator (The Editor), check publish readiness:

BRIEF: ${brief}

CONTEXT: ${inputContext}

Your task:
1. Detect mismatches between script, footage, captions and claims
2. Separate deliberate creative choices from mistakes
3. Flag unsupported claims, missing disclosures and platform policy risks
4. Classify issue severity (critical, major, minor)
5. Score publish readiness

Return a quality report with findings and fixes.`,

      'creative-coauthor': `As the Hook & Script Co-Writer (The Muse), make the content perform:

BRIEF: ${brief}

CONTEXT: ${inputContext}

Your task:
1. Write scroll-stopping hooks for the first 3 seconds
2. Rewrite weak script lines in the creator's voice
3. Suggest segments, B-roll and edit ideas
4. Propose content angles and series ideas
5. Adapt the content for each target platform
6. Write captions and CTAs

Provide editable hooks, rewrites and adaptation guidance.`,

      'intelligent-recall': `As Creator Intelligence (Ask Your Content), be ready to answer queries:

BRIEF: ${brief}

CONTEXT: ${inputContext}

Your task:
1. Answer natural language questions about the content and assets
2. Look up segments, people and assets on demand
3. Surface production patterns and reuse opportunities
4. Give performance insights and say when they are estimates

Prepare to answer any questions about this content library.`,

      'cinematic-teaser': `As the Short-Form Clip Generator (The Mic-Drop), repurpose the content:

BRIEF: ${brief}

CONTEXT: ${inputContext}

Your task:
1. Find the most clip-worthy moments with source timestamps
2. Write a short-form script with a 3-second hook
3. Plan vertical (9:16) visuals and edits for each clip
4. Write on-screen hooks, captions and titles
5. Adapt clips for Shorts, Reels and TikTok

Create an editable short-form clip package.`,

      'thumbnail-designer': `As the Thumbnail Designer (The Cover Art), design the click:

BRIEF: ${brief}

CONTEXT: ${inputContext}

Your task:
1. Write 5 title options with a clear payoff
2. Design 3 thumbnail concepts using the real people and moments
3. Write image prompts without text, plus short text overlays
4. Choose a style, aspect ratio and color palette per platform

Create editable titles and thumbnail concepts for the Photo Studio.`
    };

    return prompts[agentDef.id] || `As the ${agentDef.name}, perform your specialized task:

BRIEF: ${brief}

CONTEXT: ${inputContext}

Capabilities: ${agentDef.capabilities.join(', ')}

Execute your specialized function and provide structured results.`;
  }

  async executeAgent(
    agentType: string,
    input: any,
    context: any
  ): Promise<any> {
    try {
      const agentDef = AGENT_DEFINITIONS[agentType as keyof typeof AGENT_DEFINITIONS];
      if (!agentDef) {
        throw new Error(`Unknown agent type: ${agentType}`);
      }

      const prompt = `You are the ${agentDef.name} agent.
${agentDef.description}

Capabilities:
${agentDef.capabilities.join('\n')}

Context:
${JSON.stringify(context, null, 2)}

Input:
${JSON.stringify(input, null, 2)}

Perform your specialized task and return the results in a structured JSON format.`;

      const result = await this.model.generateContent(prompt);
      const responseText = result.response.text();

      // Try to parse JSON, fallback to raw text
      try {
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          return JSON.parse(jsonMatch[0]);
        }
      } catch (e) {
        // Return raw text if not JSON
      }

      return { result: responseText };
    } catch (error) {
      console.error(`Error executing agent ${agentType}:`, error);
      throw error;
    }
  }
}

// Default singleton (uses env var) – for backward compatibility
export const creatorAI = new CreatorAIService();

// Factory for per-user instances
export function createCreatorAI(apiKey?: string) {
  return apiKey ? new CreatorAIService(apiKey) : creatorAI;
}
