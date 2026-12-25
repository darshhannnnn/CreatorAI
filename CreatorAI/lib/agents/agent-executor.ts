/**
 * Agent Executor - Legacy execution engine for all CreatorAI agents (fallback for the AI SDK executor)
 * Uses Gemini API for intelligent processing with specialized prompts per agent
 */

import { getFlashModel, getKnowledgeGraphModel, generateWithRetry, parseJSONFromResponse } from '@/lib/gemini';
import { AGENT_DEFINITIONS } from './definitions';
import { updateGraph, getGraphOverview, clearGraph } from './story-knowledge-graph';
import { CREATOR_PLATFORM_CONTEXT, FIELD_GUIDES } from './creator-context';

// Shared context that flows between agents
export interface AgentContext {
  storyBrief: string;
  manuscript?: string;
  storyContext?: StoryContext;
  knowledgeGraph?: KnowledgeGraphData;
  timeline?: TimelineData;
  continuityReport?: ContinuityReport;
  suggestions?: CreativeSuggestions;
  recallAnswers?: RecallAnswer[];
  teaserContent?: TeaserContent;
  previousResults: Record<string, any>;
  customPrompt?: string | null; // User-provided custom prompt override
  workflowId?: string; // Workflow ID for Neo4j storage
  apiKey?: string; // Per-user Gemini API key (decrypted)
}

export interface StoryContext {
  genre: string;
  themes: string[];
  tone: { formality: string; sentiment: string; pacing: string };
  narrativeStructure: { type: string; currentAct: number; totalActs: number };
  writingStyle: { perspective: string; tense: string; voice: string };
  mainConflict: string;
  setting: string;
  timePeriod: string;
}

export interface KnowledgeGraphData {
  characters: Character[];
  locations: Location[];
  objects: StoryObject[];
  events: StoryEvent[];
  relationships: Relationship[];
  plotThreads: PlotThread[];
}

export interface Character {
  id: string;
  name: string;
  role: string;
  description: string;
  traits: string[];
  motivations: string[];
  relationships: string[];
  firstAppearance: string;
  status: string;
}

export interface Location {
  id: string;
  name: string;
  type: string;
  description: string;
  significance: string;
  connectedLocations: string[];
}

export interface StoryObject {
  id: string;
  name: string;
  type: string;
  description: string;
  significance: string;
  currentLocation: string;
  owner: string;
}

export interface StoryEvent {
  id: string;
  name: string;
  description: string;
  chapter: number;
  timestamp: string;
  participants: string[];
  location: string;
  causedBy: string[];
  effects: string[];
  type: 'action' | 'dialogue' | 'revelation' | 'conflict' | 'resolution';
}

export interface Relationship {
  id: string;
  from: string;
  to: string;
  type: string;
  description: string;
  strength: number;
  evolution: string[];
}

export interface PlotThread {
  id: string;
  name: string;
  description: string;
  status: 'active' | 'resolved' | 'dormant' | 'foreshadowed';
  startChapter: number;
  endChapter?: number;
  relatedCharacters: string[];
  relatedEvents: string[];
}

export interface TimelineData {
  chronologicalEvents: StoryEvent[];
  flashbacks: { event: StoryEvent; narrativePosition: number }[];
  flashForwards: { event: StoryEvent; narrativePosition: number }[];
  causalChains: { cause: string; effects: string[]; validated: boolean }[];
  temporalIssues: TemporalIssue[];
  storyDuration: string;
  narrativePace: string;
}

export interface TemporalIssue {
  id: string;
  type: 'paradox' | 'inconsistency' | 'gap' | 'overlap';
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  affectedEvents: string[];
  suggestion: string;
}

export interface ContinuityReport {
  contradictions: Contradiction[];
  intentionalChoices: string[];
  errors: ContinuityError[];
  warnings: string[];
  continuityScore: number;
  recommendations: string[];
}

export interface Contradiction {
  id: string;
  type: string;
  description: string;
  locations: string[];
  isIntentional: boolean;
}

export interface ContinuityError {
  id: string;
  type: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  suggestion: string;
}

export interface CreativeSuggestions {
  sceneSuggestions: SceneSuggestion[];
  plotDevelopments: PlotDevelopment[];
  dialogueImprovements: DialogueImprovement[];
  characterArcGuidance: CharacterArcGuidance[];
  themeReinforcements: string[];
  alternativeScenarios: string[];
}

export interface SceneSuggestion {
  title: string;
  description: string;
  placement: string;
  characters: string[];
  purpose: string;
  emotionalBeat: string;
}

export interface PlotDevelopment {
  idea: string;
  rationale: string;
  impact: string;
  relatedThreads: string[];
}

export interface DialogueImprovement {
  original?: string;
  improved: string;
  character: string;
  context: string;
  reason: string;
}

export interface CharacterArcGuidance {
  character: string;
  currentStage: string;
  nextSteps: string[];
  emotionalJourney: string;
  potentialConflicts: string[];
}

export interface RecallAnswer {
  query: string;
  answer: string;
  confidence: number;
  references: { type: string; id: string; excerpt: string }[];
  relatedInfo: string[];
}

export interface TeaserContent {
  essence: {
    genre: string;
    mainConflict: string;
    mood: string;
    hook: string;
    keyMoments: string[];
  };
  teaserScript: {
    duration: number;
    narration: string[];
    structure: string[];
    musicSuggestion: string;
    pacing: string;
  };
  visualPrompts: VisualPrompt[];
  hooks: string[];
  tagline: string;
}

export interface VisualPrompt {
  scene: string;
  prompt: string;
  duration: number;
  cameraAngle: string;
  mood: string;
  characters: string[];
}

/**
 * Build prompt with optional custom instructions
 */
function buildPrompt(defaultPrompt: string, customPrompt?: string | null): string {
  if (customPrompt && customPrompt.trim()) {
    return `${customPrompt.trim()}

--- DEFAULT CONTEXT (for reference) ---
${defaultPrompt}`;
  }
  return defaultPrompt;
}

/**
 * Execute a specific agent with the given context
 */
export async function executeAgent(
  agentType: string,
  context: AgentContext
): Promise<{ result: any; updatedContext: AgentContext }> {
  // Input validation
  if (!context) {
    throw new Error('Agent context is required');
  }

  // Validate storyBrief for agents that need it
  const needsStoryBrief = ['story-intelligence', 'knowledge-graph', 'temporal-reasoning',
                           'continuity-validator', 'creative-coauthor', 'intelligent-recall',
                           'cinematic-teaser'];

  if (needsStoryBrief.includes(agentType)) {
    if (!context.storyBrief || typeof context.storyBrief !== 'string' || context.storyBrief.trim().length === 0) {
      throw new Error(`Agent '${agentType}' requires a non-empty storyBrief in context`);
    }
  }

  const model = getFlashModel(undefined, context.apiKey);

  switch (agentType) {
    case 'story-intelligence':
      return executeStoryIntelligence(model, context);
    case 'knowledge-graph':
      // Asset graph model has a higher output token limit for full graph extraction
      const kgModel = getKnowledgeGraphModel(undefined, context.apiKey);
      return executeKnowledgeGraph(kgModel, context);
    case 'temporal-reasoning':
      return executeTemporalReasoning(model, context);
    case 'continuity-validator':
      return executeContinuityValidator(model, context);
    case 'creative-coauthor':
      return executeCreativeCoAuthor(model, context);
    case 'intelligent-recall':
      return executeIntelligentRecall(model, context);
    case 'cinematic-teaser':
      return executeCinematicTeaser(model, context);
    default:
      throw new Error(`Unknown agent type: ${agentType}`);
  }
}

/**
 * Content Intelligence Core - The Brain
 */
async function executeStoryIntelligence(
  model: any,
  context: AgentContext
): Promise<{ result: StoryContext; updatedContext: AgentContext }> {
  const defaultPrompt = `You are the Content Intelligence Core - the brain of CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CONTENT BRIEF / SCRIPT TO ANALYZE:
${context.storyBrief}
${context.manuscript ? `\n\nFULL SCRIPT / FOOTAGE TRANSCRIPT:\n${context.manuscript}` : ''}

YOUR TASK:
Understand this content the way a senior content strategist would:
1. Identify the niche and format (be specific: "budget travel vlog", "SaaS tutorial", "fitness myth-busting short")
2. Extract 3-5 core topics or messages
3. Analyze tone and delivery (formality, sentiment, pacing)
4. Detect the content structure (hook-value-cta, listicle, tutorial, story-arc, interview, review ...)
5. Describe the creator's voice and on-camera personality
6. Name the core viewer problem the content resolves
7. Identify the shoot setup, target platforms and intended runtime

${FIELD_GUIDES.contentIntelligence}

Return ONLY a valid JSON object (no markdown, no explanation) with this exact structure:
{
  "genre": "string",
  "themes": ["theme1", "theme2", "theme3"],
  "tone": {
    "formality": "formal|informal|mixed",
    "sentiment": "dark|light|neutral|complex",
    "pacing": "slow|steady|fast|variable"
  },
  "narrativeStructure": {
    "type": "hook-value-cta|listicle|tutorial|story-arc|interview|review|three-act|hero-journey|nonlinear|episodic|frame-narrative",
    "currentAct": 1,
    "totalActs": 3
  },
  "writingStyle": {
    "perspective": "first-person|third-person-limited|third-person-omniscient|second-person",
    "tense": "past|present|mixed",
    "voice": "the creator's voice and on-camera personality"
  },
  "mainConflict": "core viewer problem the content resolves",
  "setting": "primary shoot setup or location",
  "timePeriod": "target platforms and intended runtime"
}`;

  const prompt = buildPrompt(defaultPrompt, context.customPrompt);
  const response = await generateWithRetry(model, prompt, 3);
  const storyContext = parseJSONFromResponse(response) as StoryContext;

  return {
    result: storyContext,
    updatedContext: {
      ...context,
      storyContext,
      previousResults: { ...context.previousResults, 'story-intelligence': storyContext }
    }
  };
}

/**
 * Creator Asset Graph - The Memory
 */
async function executeKnowledgeGraph(
  model: any,
  context: AgentContext
): Promise<{ result: KnowledgeGraphData; updatedContext: AgentContext }> {
  const prompt = `You are the Creator Asset Graph - the memory of CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CONTENT BRIEF / SCRIPT TO ANALYZE:
${context.storyBrief}
${context.manuscript ? `\n\nFULL SCRIPT / FOOTAGE TRANSCRIPT:\n${context.manuscript}` : ''}

YOUR MISSION: Build a complete, reusable graph of this content and its assets.

EXTRACTION REQUIREMENTS:
1. PEOPLE & BRANDS: the creator, guests, sponsors, featured products and brands
2. SHOOT LOCATIONS: every set or setup the content uses
3. ASSETS: footage files, B-roll, images, music, graphics, products and props - mentioned or needed
4. SEGMENTS: every content beat (hook, intro, key points, demos, stories, CTA, outro) with footage timestamps when available (up to 20)
5. RELATIONSHIPS: who features in, sponsors or appears with what
6. CONTENT PILLARS: topic threads and recurring series this content belongs to

${FIELD_GUIDES.assetGraph}

CRITICAL RULES:
- Return ONLY valid JSON - no markdown code blocks, no explanations before or after
- Ensure the JSON is complete with all closing braces and brackets
- Use descriptive IDs like "person-host-maya", "asset-broll-city-drone", "seg-hook" not just "char-1"
- Include all details from the text

Return this JSON structure:
{
  "characters": [
    {
      "id": "char-character-name",
      "name": "Full Character Name",
      "role": "host|guest|sponsor|brand|audience-persona|mentioned",
      "description": "Who they are and their role in the content",
      "traits": ["on-camera trait 1", "on-camera trait 2"],
      "motivations": ["goals or talking points"],
      "relationships": ["link to other people, brands or assets"],
      "firstAppearance": "Section X or timestamp",
      "status": "active|one-off|recurring"
    }
  ],
  "locations": [
    {
      "id": "loc-location-name",
      "name": "Location Name",
      "type": "studio|home|outdoor|office|screen-recording|other",
      "description": "Description of the setup",
      "significance": "Which segments are shot here",
      "connectedLocations": ["loc-other-location"]
    }
  ],
  "objects": [
    {
      "id": "obj-object-name",
      "name": "Object Name",
      "type": "video|b-roll|image|audio|graphic|product|prop|document",
      "description": "What the asset is",
      "significance": "Where it is used or could be reused",
      "currentLocation": "File name, folder or timestamp range",
      "owner": "Who supplied it"
    }
  ],
  "events": [
    {
      "id": "event-descriptive-name",
      "name": "Event Name",
      "description": "What happened in detail",
      "chapter": 1,
      "timestamp": "Footage time range (e.g., '00:01:10-00:01:45') or 'script-only'",
      "participants": ["char-character-name"],
      "location": "loc-location-name",
      "causedBy": ["event-previous"],
      "effects": ["What resulted from this event"],
      "type": "action|dialogue|revelation|conflict|resolution|mystery"
    }
  ],
  "relationships": [
    {
      "id": "rel-descriptive",
      "from": "char-character-a",
      "to": "char-character-b",
      "type": "features|sponsors|appears-in|collaborates-with|uses",
      "description": "Nature of the link",
      "strength": 0.8,
      "evolution": ["How it has changed"]
    }
  ],
  "plotThreads": [
    {
      "id": "plot-thread-name",
      "name": "Plot Thread Name",
      "description": "What this content pillar or series is about",
      "status": "active|resolved|dormant|foreshadowed",
      "startChapter": 1,
      "relatedCharacters": ["char-character-name"],
      "relatedEvents": ["event-name"]
    }
  ]
}

Analyze the content thoroughly and return the complete JSON:`;

  const response = await generateWithRetry(model, prompt, 3);
  const knowledgeGraph = parseJSONFromResponse(response) as KnowledgeGraphData;

  // Ensure arrays exist even if parsing partially failed
  const safeKnowledgeGraph: KnowledgeGraphData = {
    characters: knowledgeGraph.characters || [],
    locations: knowledgeGraph.locations || [],
    objects: knowledgeGraph.objects || [],
    events: knowledgeGraph.events || [],
    relationships: knowledgeGraph.relationships || [],
    plotThreads: knowledgeGraph.plotThreads || []
  };

  // Log extraction results for debugging
  console.log('Knowledge Graph extraction results:', {
    characters: safeKnowledgeGraph.characters.length,
    locations: safeKnowledgeGraph.locations.length,
    objects: safeKnowledgeGraph.objects.length,
    events: safeKnowledgeGraph.events.length,
    relationships: safeKnowledgeGraph.relationships.length,
    plotThreads: safeKnowledgeGraph.plotThreads.length,
    parseError: (knowledgeGraph as any)._parseError || false
  });

  // Store in Neo4j if we have any data
  const hasData = safeKnowledgeGraph.characters.length > 0 ||
                  safeKnowledgeGraph.locations.length > 0 ||
                  safeKnowledgeGraph.events.length > 0;

  if (hasData) {
    try {
      // Use workflowId as the chapterId to uniquely identify this workflow's data
      const chapterId = context.workflowId ? `workflow-${context.workflowId}` : 'workflow-analysis';

      const storeResult = await updateGraph({
        chapterId: chapterId,
        chapterNumber: 1,
        summary: context.storyBrief.substring(0, 200),
        workflowId: context.workflowId, // Pass workflowId for filtering
        characters: safeKnowledgeGraph.characters,
        locations: safeKnowledgeGraph.locations,
        objects: safeKnowledgeGraph.objects,
        events: safeKnowledgeGraph.events.map(e => ({
          ...e,
          characters: e.participants || [],
          type: e.type || 'action'
        })),
        relationships: safeKnowledgeGraph.relationships.map(r => ({
          id: r.id,
          source: r.from,
          sourceType: 'Character' as const,
          target: r.to,
          targetType: 'Character' as const,
          type: r.type,
          description: r.description,
          strength: r.strength
        })),
        plotThreads: safeKnowledgeGraph.plotThreads.map(p => ({
          ...p,
          status: p.status === 'active' ? 'developing' :
                  p.status === 'resolved' ? 'resolved' :
                  p.status === 'dormant' ? 'abandoned' : 'introduced'
        })),
        stateChanges: [],
        temporalMarkers: [],
        version: 1,
        timestamp: new Date().toISOString(),
        context: {
          activeCharacters: safeKnowledgeGraph.characters.map(c => c.name),
          currentLocation: safeKnowledgeGraph.locations[0]?.name || null,
          currentTimeline: 'present',
          recentEvents: safeKnowledgeGraph.events.slice(0, 5).map(e => e.name),
          openPlotThreads: safeKnowledgeGraph.plotThreads.filter(p => p.status === 'active').map(p => p.name),
          mood: 'neutral',
          tension: 'medium' as const
        }
      });
      console.log('Neo4j storage result:', storeResult);
    } catch (error) {
      console.warn('Failed to store in Neo4j (optional):', error);
    }
  } else {
    console.warn('No knowledge graph data to store - AI response may have been truncated');
  }

  return {
    result: safeKnowledgeGraph,
    updatedContext: {
      ...context,
      knowledgeGraph: safeKnowledgeGraph,
      previousResults: { ...context.previousResults, 'knowledge-graph': safeKnowledgeGraph }
    }
  };
}

/**
 * Script-to-Footage Aligner - The Timeline Sync
 */
async function executeTemporalReasoning(
  model: any,
  context: AgentContext
): Promise<{ result: TimelineData; updatedContext: AgentContext }> {
  const prompt = `You are the Script-to-Footage Aligner - the timeline sync of CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CONTENT CONTEXT:
${JSON.stringify(context.storyContext || {}, null, 2)}

ASSET GRAPH (Segments, People & Assets):
${JSON.stringify(context.knowledgeGraph || {}, null, 2)}

CONTENT BRIEF / SCRIPT:
${context.storyBrief}
${context.manuscript ? `\n\nFULL SCRIPT / FOOTAGE TRANSCRIPT:\n${context.manuscript}` : ''}

YOUR TASK:
Align the script with the footage:
1. List the script beats in order and match each one to a footage timestamp range
2. Flag retakes, duplicate takes and footage recorded out of script order
3. Find strong moments worth pulling forward as a cold open or hook
4. Map setup-to-payoff dependencies the edit must preserve
5. Detect coverage gaps, ad-libs and deviations from the script
6. Estimate raw and final runtime and assess pacing and retention risk

${FIELD_GUIDES.footageAlignment}

CRITICAL INSTRUCTIONS:
- Return ONLY valid JSON, no explanations or markdown
- Do NOT truncate the response - complete all arrays fully
- Keep descriptions concise (under 100 words each)
- Limit to 10 most important beats if the content is long
- Ensure all JSON is properly closed with matching braces

Return ONLY this JSON structure (no markdown code blocks):
{
  "chronologicalEvents": [
    {
      "id": "event-1",
      "name": "Beat Name",
      "description": "what is said or shown",
      "chapter": 1,
      "timestamp": "footage time range (e.g., '00:00:00-00:00:08') or 'not found in footage'",
      "participants": ["char-1"],
      "location": "loc-1",
      "causedBy": [],
      "effects": ["event-2"],
      "type": "action"
    }
  ],
  "flashbacks": [],
  "flashForwards": [],
  "causalChains": [
    {
      "cause": "event-1",
      "effects": ["event-2"],
      "validated": true
    }
  ],
  "temporalIssues": [],
  "storyDuration": "raw footage runtime and estimated final runtime",
  "narrativePace": "pacing and retention assessment naming the slowest sections"
}`;

  const response = await generateWithRetry(model, prompt, 3);
  const timeline = parseJSONFromResponse(response) as TimelineData;

  return {
    result: timeline,
    updatedContext: {
      ...context,
      timeline,
      previousResults: { ...context.previousResults, 'temporal-reasoning': timeline }
    }
  };
}

/**
 * Quality & Brand Validator - The Editor
 */
async function executeContinuityValidator(
  model: any,
  context: AgentContext
): Promise<{ result: ContinuityReport; updatedContext: AgentContext }> {
  const prompt = `You are the Quality & Brand Validator - the editor of CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CONTENT CONTEXT:
${JSON.stringify(context.storyContext || {}, null, 2)}

ASSET GRAPH:
${JSON.stringify(context.knowledgeGraph || {}, null, 2)}

SCRIPT-TO-FOOTAGE ALIGNMENT:
${JSON.stringify(context.timeline || {}, null, 2)}

CONTENT BRIEF / SCRIPT:
${context.storyBrief}

YOUR TASK:
Decide whether this content is ready to publish:
1. Find mismatches between script, footage, on-screen text and claims
2. Separate deliberate creative choices from real mistakes
3. Flag unsupported claims, missing sponsor disclosures and platform policy risks
4. Check brand voice consistency
5. Classify every issue by severity
6. Give a publish-readiness score and concrete fixes

${FIELD_GUIDES.qualityValidation}

Return ONLY a valid JSON object:
{
  "contradictions": [
    {
      "id": "contra-1",
      "type": "script-vs-footage|claim|brand|platform|audio-visual",
      "description": "what contradicts what",
      "locations": ["00:02:14", "Script section 3"],
      "isIntentional": false
    }
  ],
  "intentionalChoices": ["Stylistic choices that look like errors but should be kept"],
  "errors": [
    {
      "id": "err-1",
      "type": "claim|disclosure|policy|audio|visual|script",
      "description": "what the error is",
      "severity": "low|medium|high|critical",
      "suggestion": "how to fix"
    }
  ],
  "warnings": ["Retention risks, weak hooks, unclear CTAs, brand voice drift"],
  "continuityScore": 85,
  "recommendations": ["Improvement suggestions"]
}`;

  const response = await generateWithRetry(model, prompt, 3);
  const report = parseJSONFromResponse(response) as ContinuityReport;

  return {
    result: report,
    updatedContext: {
      ...context,
      continuityReport: report,
      previousResults: { ...context.previousResults, 'continuity-validator': report }
    }
  };
}

/**
 * Hook & Script Co-Writer - The Muse
 */
async function executeCreativeCoAuthor(
  model: any,
  context: AgentContext
): Promise<{ result: CreativeSuggestions; updatedContext: AgentContext }> {
  const prompt = `You are the Hook & Script Co-Writer - the muse of CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CONTENT CONTEXT:
${JSON.stringify(context.storyContext || {}, null, 2)}

ASSET GRAPH:
${JSON.stringify(context.knowledgeGraph || {}, null, 2)}

QUALITY REPORT:
${JSON.stringify(context.continuityReport || {}, null, 2)}

CONTENT BRIEF / SCRIPT:
${context.storyBrief}

YOUR TASK:
Help the creator make this content perform:
1. Write scroll-stopping hooks for the first 3 seconds (at least 3)
2. Rewrite weak script lines (2-3 examples)
3. Suggest new segments, B-roll inserts and edit ideas (2-3)
4. Propose content angles, follow-ups and series ideas (2-3)
5. Give adaptation guidance for each target platform
6. Reinforce the core message and suggest alternative formats

Use the creator's own voice. Every suggestion must be editable copy, not advice.

${FIELD_GUIDES.hookCoWriter}

Return ONLY a valid JSON object:
{
  "sceneSuggestions": [
    {
      "title": "Segment or B-roll idea",
      "description": "what is shown or said",
      "placement": "script section or timestamp",
      "characters": ["person-host"],
      "purpose": "retention or clarity goal",
      "emotionalBeat": "what the viewer feels"
    }
  ],
  "plotDevelopments": [
    {
      "idea": "content angle, follow-up or series idea",
      "rationale": "why this would perform",
      "impact": "expected effect on audience or channel",
      "relatedThreads": ["pillar-1"]
    }
  ],
  "dialogueImprovements": [
    {
      "original": "current line (optional)",
      "improved": "hook or rewritten line",
      "character": "who says it or 'on-screen text'",
      "context": "where it goes",
      "reason": "why it performs better"
    }
  ],
  "characterArcGuidance": [
    {
      "character": "Platform (YouTube, Shorts, Reels, TikTok, LinkedIn, X)",
      "currentStage": "how well the content fits this platform now",
      "nextSteps": ["format, length, aspect ratio, caption and CTA changes"],
      "emotionalJourney": "viewer retention journey on this platform",
      "potentialConflicts": ["platform risks"]
    }
  ],
  "themeReinforcements": ["ways to make the core message land harder"],
  "alternativeScenarios": ["alternative formats: carousel, thread, newsletter, podcast clip"]
}`;

  const response = await generateWithRetry(model, prompt, 3);
  const suggestions = parseJSONFromResponse(response) as CreativeSuggestions;

  return {
    result: suggestions,
    updatedContext: {
      ...context,
      suggestions,
      previousResults: { ...context.previousResults, 'creative-coauthor': suggestions }
    }
  };
}

/**
 * Creator Intelligence - Ask Your Content
 */
async function executeIntelligentRecall(
  model: any,
  context: AgentContext
): Promise<{ result: RecallAnswer[]; updatedContext: AgentContext }> {
  // Generate insightful queries about the content
  const queryPrompt = `${CREATOR_PLATFORM_CONTEXT}

Based on this content and its asset graph, generate 5 insightful questions a creator would ask
about their assets, segments, production patterns and likely content performance:

CONTENT BRIEF / SCRIPT: ${context.storyBrief}
ASSET GRAPH: ${JSON.stringify(context.knowledgeGraph || {}, null, 2)}

Return ONLY a JSON array of question strings: ["question1", "question2", ...]`;

  const queriesResponse = await generateWithRetry(model, queryPrompt, 2);
  let queries: string[];
  try {
    queries = parseJSONFromResponse(queriesResponse);
  } catch {
    queries = [
      "Which segments work best as standalone short-form clips?",
      "Which assets and B-roll can be reused in future content?",
      "Where is the biggest audience drop-off risk?",
      "Which content pillars does this piece strengthen?",
      "What production steps can be automated next time?"
    ];
  }

  // Answer each query
  const answers: RecallAnswer[] = [];

  for (const query of queries.slice(0, 5)) {
    const answerPrompt = `You are Creator Intelligence - the content library memory of CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CONTENT CONTEXT:
${JSON.stringify(context.storyContext || {}, null, 2)}

ASSET GRAPH:
${JSON.stringify(context.knowledgeGraph || {}, null, 2)}

QUESTION: ${query}

Provide a direct, actionable answer with references to specific segments, timestamps, people or assets.
Say when performance statements are estimates.
Return ONLY a valid JSON object:
{
  "query": "${query}",
  "answer": "detailed answer",
  "confidence": 0.95,
  "references": [
    { "type": "person|segment|asset|location|pillar", "id": "ref-id", "excerpt": "relevant quote, timestamp or fact" }
  ],
  "relatedInfo": ["additional context"]
}`;

    try {
      const answerResponse = await generateWithRetry(model, answerPrompt, 2);
      const answer = parseJSONFromResponse(answerResponse) as RecallAnswer;
      answers.push(answer);
    } catch (error) {
      answers.push({
        query,
        answer: "Unable to process this query at the moment.",
        confidence: 0,
        references: [],
        relatedInfo: []
      });
    }
  }

  return {
    result: answers,
    updatedContext: {
      ...context,
      recallAnswers: answers,
      previousResults: { ...context.previousResults, 'intelligent-recall': answers }
    }
  };
}

/**
 * Short-Form Clip Generator - The Mic-Drop
 */
async function executeCinematicTeaser(
  model: any,
  context: AgentContext
): Promise<{ result: TeaserContent; updatedContext: AgentContext }> {
  // Extract key story elements for context
  const storyContext = context.storyContext || {} as StoryContext;
  const knowledgeGraph = context.knowledgeGraph || {} as KnowledgeGraphData;
  const characters = knowledgeGraph.characters || (storyContext as any).characters || [];
  const locations = knowledgeGraph.locations || (storyContext as any).locations || [];
  const themes = (storyContext as any).themes || (knowledgeGraph as any).themes || [];

  const prompt = `You are the Short-Form Clip Generator - turns long-form content into short-form clips for CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CRITICAL: Every clip MUST come from THIS content's actual segments, people and timestamps. NO generic clips!

=== CONTENT BRIEF / SCRIPT ===
${context.storyBrief}
${context.manuscript ? `\n\n=== FULL SCRIPT / FOOTAGE TRANSCRIPT ===\n${context.manuscript}` : ''}

=== CONTENT CONTEXT ===
${JSON.stringify(storyContext, null, 2)}

=== ASSET GRAPH ===
People & brands: ${JSON.stringify(characters, null, 2)}
Shoot locations: ${JSON.stringify(locations, null, 2)}
Topics: ${JSON.stringify(themes, null, 2)}
Full Graph: ${JSON.stringify(knowledgeGraph, null, 2)}

=== YOUR TASK ===
Create a short-form clip package that:
1. Picks the 4-6 most clip-worthy moments with their source timestamps
2. Gives each clip a vertical (9:16) visual and edit plan usable for AI video generation or B-roll
3. Writes on-screen hooks, a short-form script and a caption/title
4. Suggests platform-specific variants (Shorts, Reels, TikTok)

${FIELD_GUIDES.shortFormClips}

=== OUTPUT FORMAT ===
Return ONLY a valid JSON object:
{
  "essence": {
    "genre": "niche and format (e.g., 'SaaS tutorial - talking head + screen recording')",
    "mainConflict": "the viewer problem this content solves",
    "mood": "overall energy",
    "hook": "strongest opening line from the content",
    "keyMoments": ["clip-worthy moment 1 (00:01:10-00:01:40)", "moment 2", "moment 3"],
    "tone": {
      "visual": "clean studio / raw handheld / fast-cut / etc.",
      "emotional": "curious / urgent / funny / inspiring / etc.",
      "pacing": "fast-cut / steady / slow build"
    }
  },
  "teaserScript": {
    "duration": 45,
    "narration": [
      "Hook line for the first 3 seconds...",
      "Payoff line...",
      "Proof or example line...",
      "CTA line..."
    ],
    "structure": ["hook", "payoff", "proof", "cta"],
    "musicSuggestion": {
      "genre": "lo-fi/electronic/trending audio/etc.",
      "mood": "energy description",
      "reference": "similar trending sound style"
    },
    "pacing": "cut rhythm, caption style and zoom cadence"
  },
  "visualPrompts": [
    {
      "scene": "Clip title (source 00:03:12-00:03:48)",
      "prompt": "DETAILED visual cinematography plan: 9:16 framing, subject action, camera movement, B-roll, lighting, color palette, style (strictly visual footage only - NEVER include on-screen text, titles, subtitles, words, or dialogue in the visual prompt to prevent text hallucination in video generation)",
      "duration": 30,
      "cameraAngle": "9:16 close-up / screen recording / split-screen / etc.",
      "mood": "energy of the clip",
      "tone": "visual tone (bright, moody, high-contrast, etc.)",
      "characters": ["people on screen"],
      "location": "shoot location",
      "action": "what happens in the clip",
      "storyContext": "why this moment works as a standalone clip"
    }
  ],
  "hooks": [
    "On-screen text hook 1",
    "On-screen text hook 2",
    "On-screen text hook 3"
  ],
  "tagline": "Post caption or title",
  "creativeSuggestions": {
    "alternativeTones": [
      {"tone": "more educational", "description": "how to adapt it"},
      {"tone": "more entertaining", "description": "how to adapt it"}
    ],
    "visualStyles": [
      {"style": "style name", "description": "how it would change the feel"}
    ],
    "targetAudience": "who these clips are for"
  }
}

IMPORTANT RULES:
1. Every clip MUST reference actual segments and timestamps from the content (or script sections if no footage)
2. Clip titles describe WHAT HAPPENS, not generic labels
3. Visual prompts must be detailed enough for AI video generation or an editor (50-100 words each)
4. Hooks must work in the first 3 seconds with sound off
5. Everything is a draft the creator can edit`;

  const response = await generateWithRetry(model, prompt, 3);
  const teaser = parseJSONFromResponse(response) as TeaserContent;

  return {
    result: teaser,
    updatedContext: {
      ...context,
      teaserContent: teaser,
      previousResults: { ...context.previousResults, 'cinematic-teaser': teaser }
    }
  };
}

/**
 * Execute a full workflow with all agents in sequence
 */
export async function executeFullWorkflow(
  storyBrief: string,
  manuscript?: string,
  selectedAgents?: string[]
): Promise<{
  results: Record<string, any>;
  context: AgentContext;
  success: boolean;
  errors: string[];
}> {
  const allAgents = selectedAgents || [
    'story-intelligence',
    'knowledge-graph',
    'temporal-reasoning',
    'continuity-validator',
    'creative-coauthor',
    'intelligent-recall',
    'cinematic-teaser'
  ];

  let context: AgentContext = {
    storyBrief,
    manuscript,
    previousResults: {}
  };

  const results: Record<string, any> = {};
  const errors: string[] = [];

  for (const agentType of allAgents) {
    try {
      console.log(`Executing agent: ${agentType}`);
      const { result, updatedContext } = await executeAgent(agentType, context);
      results[agentType] = result;
      context = updatedContext;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error(`Error in ${agentType}:`, error);
      errors.push(`${agentType}: ${errorMsg}`);
      results[agentType] = { error: errorMsg };
    }
  }

  return {
    results,
    context,
    success: errors.length === 0,
    errors
  };
}
