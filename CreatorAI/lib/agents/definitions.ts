import { AgentDefinition, AgentType } from '@/types/workflow';

// Agent IDs are kept stable for stored workflows; names and roles target the creator workflow.
// Icon names that will be rendered as Lucide React components
export const AGENT_DEFINITIONS: Record<AgentType, AgentDefinition> = {
  'story-intelligence': {
    id: 'story-intelligence',
    type: 'story-intelligence',
    name: 'Content Intelligence Core',
    description: 'The brain - Understands the script, brief and footage transcript: niche, audience, format, tone, structure and creator voice',
    icon: 'Brain',
    color: '#7c8cff',
    category: 'Analysis',
    capabilities: [
      'Script & brief understanding',
      'Niche and format detection',
      'Audience & tone analysis',
      'Creator voice learning',
      'Content structure detection (hook, value, CTA)'
    ],
    inputs: ['script', 'brief', 'transcript', 'document'],
    outputs: ['content_context', 'voice_profile', 'structure_analysis']
  },
  'knowledge-graph': {
    id: 'knowledge-graph',
    type: 'knowledge-graph',
    name: 'Creator Asset Graph',
    description: 'The memory - Organizes people, brands, shoot locations, assets (video, B-roll, images, audio), content segments and topic pillars',
    icon: 'Network',
    color: '#2fbf8f',
    category: 'Knowledge',
    capabilities: [
      'Asset cataloging (video, image, audio, graphics)',
      'People & brand tracking',
      'Shoot location mapping',
      'Content segment indexing',
      'Topic & pillar linking',
      'Series & recurring format tracking',
      'Asset reuse discovery'
    ],
    inputs: ['content_context', 'script', 'transcript', 'assets'],
    outputs: ['asset_graph', 'entity_data', 'relationships']
  },
  'temporal-reasoning': {
    id: 'temporal-reasoning',
    type: 'temporal-reasoning',
    name: 'Script-to-Footage Aligner',
    description: 'The timeline sync - Maps script beats to footage timestamps, finds coverage gaps, retakes, ad-libs and pacing problems',
    icon: 'Clock',
    color: '#f0a63a',
    category: 'Analysis',
    capabilities: [
      'Script beat to timestamp alignment',
      'Coverage gap detection',
      'Retake & duplicate take detection',
      'Ad-lib and off-script detection',
      'Setup and payoff dependencies',
      'Pacing & retention analysis'
    ],
    inputs: ['asset_graph', 'content_context', 'transcript'],
    outputs: ['aligned_timeline', 'dependencies', 'alignment_issues']
  },
  'continuity-validator': {
    id: 'continuity-validator',
    type: 'continuity-validator',
    name: 'Quality & Brand Validator',
    description: 'The editor - Checks script vs footage consistency, factual claims, brand and platform policy risks, and publish readiness',
    icon: 'CheckSquare',
    color: '#ff747c',
    category: 'Quality',
    capabilities: [
      'Script vs footage consistency',
      'Claim & fact checking',
      'Brand voice consistency',
      'Platform policy risk detection',
      'Severity assessment',
      'Publish-readiness scoring'
    ],
    inputs: ['asset_graph', 'aligned_timeline', 'script'],
    outputs: ['quality_report', 'errors', 'warnings']
  },
  'creative-coauthor': {
    id: 'creative-coauthor',
    type: 'creative-coauthor',
    name: 'Hook & Script Co-Writer',
    description: 'The muse - Generates hooks, script rewrites, B-roll and edit ideas, content angles and per-platform adaptation guidance',
    icon: 'Sparkles',
    color: '#db347d',
    category: 'Creation',
    capabilities: [
      'Hook generation',
      'Script rewrites',
      'Segment & B-roll ideas',
      'Content angle & series ideas',
      'Platform adaptation guidance',
      'Caption & CTA writing',
      'Alternative formats'
    ],
    inputs: ['content_context', 'asset_graph', 'user_intent'],
    outputs: ['hooks', 'script_rewrites', 'content_ideas']
  },
  'intelligent-recall': {
    id: 'intelligent-recall',
    type: 'intelligent-recall',
    name: 'Creator Intelligence',
    description: 'Ask your content - Natural language questions about assets, segments, production patterns and content performance',
    icon: 'Search',
    color: '#3478eb',
    category: 'Knowledge',
    capabilities: [
      'Natural language queries',
      'Asset & segment lookups',
      'Production pattern insights',
      'Performance insights',
      'Cross-referencing',
      'Contextual answers',
      'Content library Q&A'
    ],
    inputs: ['asset_graph', 'query', 'content_context'],
    outputs: ['answer', 'references', 'related_info']
  },
  'cinematic-teaser': {
    id: 'cinematic-teaser',
    type: 'cinematic-teaser',
    name: 'Short-Form Clip Generator',
    description: 'The mic-drop - Finds clip-worthy moments, writes short-form scripts, hooks and captions, and generates vertical video clips',
    icon: 'Film',
    color: '#8c6ce0',
    category: 'Creation',
    capabilities: [
      'Clip-worthy moment detection',
      'Short-form script generation',
      'Hook & caption writing',
      'Platform formatting (Reels, Shorts, TikTok)',
      'Visual prompt creation',
      'Video generation (Veo)',
      'Thumbnail & title ideas'
    ],
    inputs: ['content_context', 'asset_graph', 'preferences'],
    outputs: ['clip_plan', 'visual_prompts', 'video']
  },
  'thumbnail-designer': {
    id: 'thumbnail-designer',
    type: 'thumbnail-designer',
    name: 'Thumbnail Designer',
    description: 'The cover art - Writes title options and thumbnail concepts, then generates and edits thumbnails in the Photo Studio',
    icon: 'Image',
    color: '#3fc6d4',
    category: 'Creation',
    capabilities: [
      'Title options',
      'Thumbnail concepts',
      'Text overlay copy',
      'Style & color direction',
      'AI image generation',
      'AI image editing',
      'Per-platform sizes'
    ],
    inputs: ['content_context', 'asset_graph', 'hooks'],
    outputs: ['title_options', 'thumbnail_concepts', 'images']
  }
};

export const AGENT_CATEGORIES = {
  'Analysis': ['story-intelligence', 'temporal-reasoning'],
  'Knowledge': ['knowledge-graph', 'intelligent-recall'],
  'Quality': ['continuity-validator'],
  'Creation': ['creative-coauthor', 'cinematic-teaser', 'thumbnail-designer']
};
