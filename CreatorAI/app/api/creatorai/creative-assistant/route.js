import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { getFlashModel } from '@/lib/gemini';
import { getUserGeminiKey } from '@/lib/api-key-utils';
import { runQuery } from '@/lib/neo4j';

/**
 * AI Creative Assistant API
 *
 * Provides intelligent creative suggestions using:
 * - Current scene text
 * - Story knowledge graph from Neo4j
 * - User intent (scene, dialogue, plot, character, theme)
 *
 * Returns suggestions ONLY - never modifies story or writes to database
 *
 * VIDEO GENERATION PURPOSE:
 * Video prompts are visual ideation tools for writers to:
 * - Preview scene atmosphere and mood
 * - Visualize emotional beats between characters
 * - See relationship dynamics and tone
 * NOT for final production - just quick visual references for creative inspiration
 */
export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { documentId, sceneId, currentSceneText, intent } = await request.json();

    if (!currentSceneText || !intent) {
      return NextResponse.json(
        { error: 'Missing required fields: currentSceneText and intent' },
        { status: 400 }
      );
    }

    const validIntents = ['scene', 'dialogue', 'plot', 'character', 'theme'];
    if (!validIntents.includes(intent)) {
      return NextResponse.json(
        { error: `Invalid intent. Must be one of: ${validIntents.join(', ')}` },
        { status: 400 }
      );
    }

    // Query knowledge graph for story context
    const storyContext = await getStoryContext(documentId);

    // Get user's personal API key (falls back to env var)
    const apiKey = await getUserGeminiKey(session);

    // Generate suggestions based on intent
    let suggestions;
    switch (intent) {
      case 'scene':
        suggestions = await generateSceneSuggestions(currentSceneText, storyContext, apiKey);
        break;
      case 'dialogue':
        suggestions = await generateDialogueSuggestions(currentSceneText, storyContext, apiKey);
        break;
      case 'plot':
        suggestions = await generatePlotSuggestions(currentSceneText, storyContext, apiKey);
        break;
      case 'character':
        suggestions = await generateCharacterSuggestions(currentSceneText, storyContext, apiKey);
        break;
      case 'theme':
        suggestions = await generateThemeSuggestions(currentSceneText, storyContext, apiKey);
        break;
    }

    return NextResponse.json({
      success: true,
      intent,
      suggestions,
      context: {
        documentId,
        sceneId,
        timestamp: new Date().toISOString(),
        storyContextAvailable: !!(storyContext.characters.length || storyContext.plotThreads.length)
      }
    });

  } catch (error) {
    console.error('Creative Assistant Error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to generate suggestions' },
      { status: 500 }
    );
  }
}

/**
 * Query Neo4j knowledge graph for story context
 */
async function getStoryContext(documentId) {
  try {
    // Get characters with their traits and motivations
    const characters = await runQuery(`
      MATCH (c:Character)
      OPTIONAL MATCH (c)-[:HAS_STATE]->(s:State)
      WITH c, s
      ORDER BY s.timestamp DESC
      RETURN c.id as id, c.name as name, c.role as role,
             c.description as description,
             COLLECT(DISTINCT s.traits)[0] as traits,
             COLLECT(DISTINCT s.motivations)[0] as motivations
      LIMIT 20
    `);

    // Get locations
    const locations = await runQuery(`
      MATCH (l:Location)
      RETURN l.id as id, l.name as name, l.description as description, l.type as type
      LIMIT 15
    `);

    // Get plot threads
    const plotThreads = await runQuery(`
      MATCH (p:PlotThread)
      RETURN p.id as id, p.name as name, p.status as status,
             p.description as description
      LIMIT 10
    `);

    // Get recent events
    const recentEvents = await runQuery(`
      MATCH (e:Event)
      OPTIONAL MATCH (e)-[:INVOLVES]->(c:Character)
      RETURN e.id as id, e.name as name, e.description as description,
             e.timestamp as timestamp, COLLECT(c.name) as characters
      ORDER BY e.timestamp DESC
      LIMIT 10
    `);

    // Get relationships
    const relationships = await runQuery(`
      MATCH (c1:Character)-[r:RELATES_TO]->(c2:Character)
      RETURN c1.name as from, c2.name as to,
             r.type as relationType, r.description as description
      LIMIT 20
    `);

    // Get story tone/mood if available
    const storyMood = await runQuery(`
      MATCH (ch:Chapter)
      RETURN ch.mood as mood, ch.tension as tension
      ORDER BY ch.number DESC
      LIMIT 1
    `);

    return {
      characters: characters || [],
      locations: locations || [],
      plotThreads: plotThreads || [],
      recentEvents: recentEvents || [],
      relationships: relationships || [],
      currentMood: storyMood?.[0] || null
    };
  } catch (error) {
    console.error('Error fetching story context from Neo4j:', error);
    return {
      characters: [],
      locations: [],
      plotThreads: [],
      recentEvents: [],
      relationships: [],
      currentMood: null
    };
  }
}

/**
 * Generate scene suggestions with video prompts
 */
async function generateSceneSuggestions(sceneText, storyContext, apiKey) {
  const model = getFlashModel(undefined, apiKey);

  const characterList = storyContext.characters.map(c =>
    `${c.name} (${c.role || 'character'})${c.traits ? ` - traits: ${Array.isArray(c.traits) ? c.traits.join(', ') : c.traits}` : ''}`
  ).join('\n');

  const locationList = storyContext.locations.map(l => l.name).join(', ') || 'No locations tracked yet';

  const unresolvedPlots = storyContext.plotThreads
    .filter(p => p.status !== 'resolved')
    .map(p => p.name)
    .join(', ') || 'No active plot threads';

  const inactiveCharacters = storyContext.characters
    .filter(c => {
      const recentChars = storyContext.recentEvents.flatMap(e => e.characters || []);
      return !recentChars.includes(c.name);
    })
    .map(c => c.name)
    .join(', ') || 'All characters recently active';

  const prompt = `You are a creator content assistant helping develop the next segment of a video script.

CURRENT SCRIPT SECTION:
${sceneText}

CONTENT CONTEXT FROM ASSET GRAPH:
People & brands:
${characterList || 'No people tracked yet'}

Shoot Locations: ${locationList}

Open Content Pillars: ${unresolvedPlots}

People Not Featured Recently: ${inactiveCharacters}

Current Content Energy: ${storyContext.currentMood?.mood || 'Not specified'}

YOUR TASK:
Analyze the current script section and the open content pillars. Generate 3-4 diverse segment suggestions that could follow
(talking point, demo, story, B-roll sequence, pattern interrupt or CTA).

For EACH suggestion, provide:
1. A compelling one-sentence segment summary
2. The shoot location or setup
3. People involved (from the known people)
4. The purpose (retention, clarity, proof or conversion)
5. Pacing intent: "tension" (raises curiosity) or "relief" (breather, humor, recap)
6. A detailed VIDEO PROMPT for Veo to generate B-roll or a visual reference

VIDEO PROMPT GUIDELINES (B-roll and visual reference for the creator):
- Describe framing and aspect ratio (9:16 for short-form, 16:9 for long-form)
- Describe lighting, setting and on-screen action
- Keep it concrete and shootable, 2-3 sentences max

Return ONLY valid JSON in this exact format:
{
  "suggestions": [
    {
      "type": "sceneSuggestion",
      "summary": "Brief segment description",
      "setting": "Shoot location or setup",
      "characters": ["Person1", "Person2"],
      "purpose": "What this segment achieves for the viewer",
      "pacing": "tension",
      "emotionalTone": "curious/urgent/funny/inspiring/calm/etc",
      "advancesPlot": ["content pillar 1"],
      "visualConcept": {
        "purpose": "B-roll or visual reference for this segment",
        "videoPrompt": "Concrete visual description with framing, lighting, setting and action (strictly visual footage only, no on-screen text or titles)"
      }
    }
  ]
}`;

  const result = await model.generateContent(prompt);
  const text = result.response.text();

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      return JSON.parse(jsonMatch[0]);
    } catch (e) {
      console.error('JSON parse error:', e);
    }
  }

  return { suggestions: [], error: 'Failed to parse suggestions' };
}

/**
 * Generate dialogue enhancement suggestions
 */
async function generateDialogueSuggestions(sceneText, storyContext, apiKey) {
  const model = getFlashModel(undefined, apiKey);

  const characterDetails = storyContext.characters.map(c =>
    `${c.name}: Role: ${c.role || 'unknown'}, Traits: ${Array.isArray(c.traits) ? c.traits.join(', ') : (c.traits || 'unknown')}, Description: ${c.description || 'Not detailed'}`
  ).join('\n');

  const relationshipDetails = storyContext.relationships.map(r =>
    `${r.from} → ${r.to}: ${r.relationType} (${r.description || 'no details'})`
  ).join('\n');

  const prompt = `You are a hook and script-line specialist for creator content.

CURRENT SCRIPT SECTION:
${sceneText}

PEOPLE & BRANDS FROM ASSET GRAPH:
${characterDetails || 'No people data available'}

RELATIONSHIPS:
${relationshipDetails || 'No relationships tracked'}

YOUR TASK:
Find 3-4 spoken lines or on-screen text lines in this section that could hook or hold viewers better,
while keeping the creator's voice. Prioritize the opening hook.

For EACH suggestion:
1. Quote the original line
2. Provide an improved version that is shorter, clearer or more curiosity-driven
3. Name who says it (or "on-screen text")
4. Explain why the improvement performs better
5. Include a VIDEO PROMPT for the visual that goes with the line

VIDEO PROMPT GUIDELINES:
- Describe the framing, expression and gesture of the speaker
- Mention captions, zooms or B-roll that reinforce the line

Return ONLY valid JSON:
{
  "suggestions": [
    {
      "type": "dialogueSuggestion",
      "character": "Speaker name or on-screen text",
      "originalLine": "The original line",
      "suggestedLine": "The improved line",
      "reason": "Why this line performs better",
      "improvementType": "hook/clarity/curiosity/voice/rhythm",
      "visualConcept": {
        "purpose": "visual that supports the line",
        "videoPrompt": "Framing, expression, setting and B-roll for this line (strictly visual cinematography only, no on-screen text, words or captions)"
      }
    }
  ]
}`;

  const result = await model.generateContent(prompt);
  const text = result.response.text();

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      return JSON.parse(jsonMatch[0]);
    } catch (e) {
      console.error('JSON parse error:', e);
    }
  }

  return { suggestions: [], error: 'Failed to parse suggestions' };
}

/**
 * Generate character arc suggestions
 */
async function generateCharacterSuggestions(sceneText, storyContext, apiKey) {
  const model = getFlashModel(undefined, apiKey);

  const characterDetails = storyContext.characters.map(c =>
    `${c.name}: Role: ${c.role}, Traits: ${Array.isArray(c.traits) ? c.traits.join(', ') : (c.traits || 'unknown')}, Motivations: ${Array.isArray(c.motivations) ? c.motivations.join(', ') : (c.motivations || 'unknown')}`
  ).join('\n');

  const relationshipDetails = storyContext.relationships.map(r =>
    `${r.from} → ${r.to}: ${r.relationType}`
  ).join('\n');

  const prompt = `You are an on-camera presence and audience specialist for creator content.

CURRENT SCRIPT SECTION:
${sceneText}

PEOPLE FROM ASSET GRAPH:
${characterDetails || 'No people data'}

RELATIONSHIPS:
${relationshipDetails || 'No relationships tracked'}

YOUR TASK:
Suggest 3-4 ways the people on camera can build trust and connection with the audience in this section
(personal story, vulnerability, expertise proof, guest interaction, audience call-out).

For EACH suggestion:
1. Identify the person
2. Describe the moment
3. Explain how it builds the creator's brand or audience connection
4. Note impact on guests, sponsors or collaborators
5. Include a VIDEO PROMPT for the visual

Return ONLY valid JSON:
{
  "suggestions": [
    {
      "type": "characterSuggestion",
      "character": "Person name",
      "suggestionType": "personal story/expertise proof/guest interaction/audience call-out",
      "description": "What happens in this moment",
      "arcProgress": "How this builds the creator brand or audience connection",
      "emotionalImpact": "high/medium/low",
      "relationshipImpact": "Which guests, sponsors or collaborators are affected and how",
      "visualConcept": {
        "purpose": "visual reference for this on-camera moment",
        "videoPrompt": "Framing, expression, setting and B-roll for this moment (strictly visual cinematography only, no on-screen text or captions)"
      }
    }
  ]
}`;

  const result = await model.generateContent(prompt);
  const text = result.response.text();

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      return JSON.parse(jsonMatch[0]);
    } catch (e) {
      console.error('JSON parse error:', e);
    }
  }

  return { suggestions: [], error: 'Failed to parse suggestions' };
}

/**
 * Generate plot development suggestions
 */
async function generatePlotSuggestions(sceneText, storyContext, apiKey) {
  const model = getFlashModel(undefined, apiKey);

  const plotThreads = storyContext.plotThreads.map(p =>
    `${p.name}: Status: ${p.status || 'active'}, Description: ${p.description || 'No details'}`
  ).join('\n');

  const recentEvents = storyContext.recentEvents.map(e =>
    `${e.name || 'Event'}: ${e.description || 'No description'}`
  ).join('\n');

  const prompt = `You are a content strategy specialist for creators.

CURRENT SCRIPT SECTION:
${sceneText}

ACTIVE CONTENT PILLARS FROM ASSET GRAPH:
${plotThreads || 'No content pillars tracked'}

RECENT SEGMENTS:
${recentEvents || 'No segments tracked'}

YOUR TASK:
Suggest 3-4 content angles that build on this section: follow-up videos, series episodes, spin-off shorts or collaborations.

For EACH suggestion:
1. Describe the content angle
2. Note which content pillars it advances
3. Suggest a curiosity gap or open loop to tease it
4. Explain the expected audience impact
5. Include a VIDEO PROMPT for a teaser visual

Return ONLY valid JSON:
{
  "suggestions": [
    {
      "type": "plotSuggestion",
      "direction": "Brief description of the content angle",
      "plotThreads": ["pillar1", "pillar2"],
      "twist": "Curiosity gap or open loop to tease it",
      "stakesImpact": "Expected audience impact",
      "pacing": "accelerate/maintain/decelerate",
      "visualConcept": {
        "purpose": "teaser visual for this content angle",
        "videoPrompt": "Concrete teaser visual with framing, setting and action (strictly visual footage only, no on-screen text)"
      }
    }
  ]
}`;

  const result = await model.generateContent(prompt);
  const text = result.response.text();

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      return JSON.parse(jsonMatch[0]);
    } catch (e) {
      console.error('JSON parse error:', e);
    }
  }

  return { suggestions: [], error: 'Failed to parse suggestions' };
}

/**
 * Generate theme suggestions
 */
async function generateThemeSuggestions(sceneText, storyContext, apiKey) {
  const model = getFlashModel(undefined, apiKey);

  const prompt = `You are a messaging and brand specialist for creator content.

CURRENT SCRIPT SECTION:
${sceneText}

CONTENT ELEMENTS:
People & brands: ${storyContext.characters.map(c => c.name).join(', ') || 'Unknown'}
Shoot locations: ${storyContext.locations.map(l => l.name).join(', ') || 'Unknown'}
Content pillars: ${storyContext.plotThreads.map(p => p.name).join(', ') || 'Unknown'}
Current energy: ${storyContext.currentMood?.mood || 'Not specified'}

YOUR TASK:
Identify the core messages in this section. Suggest 3-4 ways to make them land harder and stay on-brand.

For EACH suggestion:
1. Name the message
2. Describe how it is currently delivered
3. Suggest how to strengthen it
4. Recommend visual or verbal brand elements (catchphrases, graphics, recurring bits)
5. Include a VIDEO PROMPT for a supporting visual

Return ONLY valid JSON:
{
  "suggestions": [
    {
      "type": "themeSuggestion",
      "theme": "Message (e.g., 'consistency beats talent', 'save before you invest')",
      "currentPresence": "How the message is currently delivered",
      "enhancement": "Specific ways to strengthen it",
      "symbolism": "Brand elements that reinforce it",
      "visualConcept": {
        "purpose": "supporting visual for this message",
        "videoPrompt": "Concrete visual scene that makes the message memorable (strictly visual cinematography only, no on-screen text, titles, or words)"
      }
    }
  ]
}`;

  const result = await model.generateContent(prompt);
  const text = result.response.text();

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      return JSON.parse(jsonMatch[0]);
    } catch (e) {
      console.error('JSON parse error:', e);
    }
  }

  return { suggestions: [], error: 'Failed to parse suggestions' };
}
