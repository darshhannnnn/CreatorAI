/**
 * Shared prompt framing for CreatorAI agents.
 *
 * The agent output schemas keep their original field names (characters, locations,
 * events, plotThreads, ...) so the canvas, graph and report keep working. The
 * FIELD_GUIDES below tell the model how to read each field for creator content.
 */

export const CREATOR_PLATFORM_CONTEXT = `PLATFORM: CreatorAI - an AI content operations platform for creators.
It takes a creator's idea, script and raw footage (or footage transcript) and turns it into
publish-ready long-form and short-form content for platforms such as YouTube, YouTube Shorts,
Instagram Reels, TikTok, LinkedIn and X. All AI output is a draft the creator can edit.

INPUT YOU MAY RECEIVE: a content brief, a script, a footage transcript with timestamps,
an asset list (videos, B-roll, images, audio, graphics) or notes. Treat timestamps such as
[00:01:23] or 01:23 as positions in the raw footage. If no footage is provided, reason from the
script alone and say so where it matters.`;

export const FIELD_GUIDES = {
  contentIntelligence: `FIELD GUIDE (keep the field names, use the creator meaning):
- genre: content niche and format (e.g., "tech review - long-form YouTube", "personal finance explainer")
- themes: 3-5 core topics or messages
- tone: delivery formality, sentiment and pacing of the content
- narrativeStructure.type: closest content structure (hook-value-cta, listicle, tutorial, story-arc, episodic, three-act ...)
- narrativeStructure.currentAct / totalActs: current section number and total sections in the script
- writingStyle.perspective: point of view of the delivery (first-person for talking-head content)
- writingStyle.voice: the creator's voice and personality on camera
- mainConflict: the core viewer problem or tension the content resolves
- setting: primary shoot setup or location (studio, desk, outdoor, screen recording ...)
- timePeriod: target platforms and intended runtime (e.g., "YouTube 12 min + 3 Shorts")`,

  assetGraph: `FIELD GUIDE (keep the field names, use the creator meaning):
- characters: people and brands - the creator, guests, on-screen talent, sponsors, products as personas.
  role = host | guest | sponsor | brand | audience-persona | mentioned
  traits = on-camera traits; motivations = goals or talking points; status = active | one-off | recurring
- locations: shoot locations and sets (studio, kitchen, outdoor, screen recording, office)
- objects: creator assets - footage files, B-roll, images, music, sound effects, graphics, products, props.
  type = video | b-roll | image | audio | graphic | product | prop | document
  currentLocation = where it lives (file name, folder, timestamp range); owner = who supplied it
- events: content segments or beats (hook, intro, key point, demo, story, CTA, outro).
  chapter = section number; timestamp = footage time range (e.g., "00:01:10-00:01:45") or "script-only"
  type = action (demo or visual) | dialogue (talking point) | revelation (insight or payoff) | conflict (problem setup) | resolution (answer or CTA)
- relationships: links between people, brands and assets (features, sponsors, appears-in, collaborates-with)
- plotThreads: content pillars, recurring series and topic threads; status active | resolved | dormant | foreshadowed (teased for a future video)`,

  footageAlignment: `FIELD GUIDE (keep the field names, use the creator meaning):
- chronologicalEvents: script beats in script order, each aligned to the footage.
  timestamp = matched footage time range or "not found in footage"; chapter = script section number
- flashbacks: footage recorded out of script order, retakes and duplicate takes (narrativePosition = position in the raw footage)
- flashForwards: strong moments worth pulling forward as a cold open or hook (narrativePosition = where they occur in the footage)
- causalChains: setup to payoff dependencies - a moment that only makes sense if an earlier moment is kept in the edit
- temporalIssues.type: gap = script beat with no footage | overlap = duplicate or competing takes |
  inconsistency = footage deviates from script (ad-lib, missing line, changed fact) | paradox = edit order breaks a dependency
- storyDuration: total raw footage runtime and estimated final runtime
- narrativePace: pacing and audience retention assessment with the slowest sections named`,

  qualityValidation: `FIELD GUIDE (keep the field names, use the creator meaning):
- contradictions: places where script, footage, captions or claims disagree. type = script-vs-footage | claim | brand | platform | audio-visual
  locations = timestamps or script sections; isIntentional = true for deliberate creative choices (jokes, bits, callbacks)
- intentionalChoices: stylistic choices that look like errors but should be kept
- errors: issues that block publishing (false or unsupported claims, missing disclosure for sponsors, policy risk, broken references, audio or visual problems noted in the transcript)
- warnings: retention risks, weak hooks, unclear CTAs, brand voice drift
- continuityScore: publish-readiness score 0-100
- recommendations: concrete fixes the creator can apply`,

  hookCoWriter: `FIELD GUIDE (keep the field names, use the creator meaning):
- sceneSuggestions: new segments, B-roll inserts or edit ideas. placement = where in the script or timestamp;
  characters = people involved; purpose = retention or clarity goal; emotionalBeat = viewer feeling
- plotDevelopments: content angles, follow-up videos and series ideas. relatedThreads = content pillars
- dialogueImprovements: hooks and line rewrites. original = current line (optional); improved = rewrite;
  character = who says it or "on-screen text"; context = where it goes; reason = why it performs better.
  Always include at least 3 opening hooks for the first 3 seconds.
- characterArcGuidance: per-platform adaptation guidance. character = platform (YouTube, Shorts, Reels, TikTok, LinkedIn, X);
  currentStage = how well the content fits now; nextSteps = format, length, aspect ratio, caption and CTA changes;
  emotionalJourney = viewer retention journey on that platform; potentialConflicts = platform risks
- themeReinforcements: ways to make the core message land harder
- alternativeScenarios: alternative formats (carousel, thread, newsletter, podcast clip, live stream)`,

  shortFormClips: `FIELD GUIDE (keep the field names, use the creator meaning):
- essence.genre: niche and format; essence.mainConflict: viewer problem; essence.hook: strongest opening line;
  essence.keyMoments: clip-worthy moments with source timestamps when available
- teaserScript: script for the main short. duration = seconds (15-60); narration = voiceover or spoken lines;
  structure = beat order (hook, payoff, CTA); musicSuggestion = sound or trending-audio style; pacing = cut rhythm
- visualPrompts: one entry per clip. scene = clip title with source timestamp range; prompt = visual cinematography plan
  (camera framing, subject action, B-roll, lighting, pacing; purely visual description, strictly NO on-screen text, subtitles, or spoken dialogue in the visual prompt to prevent video model text hallucinations); duration = seconds; cameraAngle = framing (9:16 close-up, wide shot, etc.);
  mood = energy; characters = people on screen
- hooks: 3-5 on-screen text hooks for the first 3 seconds
- tagline: post caption or title`,
} as const;
