'use client';

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Copy, CheckCircle, XCircle, Loader2, Play, Network, ExternalLink, Edit2, Save, Code, FileText, Video, Film, RefreshCw } from 'lucide-react';
import { useState, useEffect, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import AgentIcon from './AgentIcon';
import { cleanVideoPrompt } from '@/lib/video-prompt';

export default function AgentDetailModal({ agent, isOpen, onClose, onRunAgent, onNodeDataChange }) {
  const [copiedInput, setCopiedInput] = useState(false);
  const [copiedOutput, setCopiedOutput] = useState(false);
  const [isEditingPrompt, setIsEditingPrompt] = useState(false);
  const [editedPrompt, setEditedPrompt] = useState('');
  const [viewMode, setViewMode] = useState('markdown'); // 'markdown', 'json', or 'toon'
  const [videoGenerations, setVideoGenerations] = useState({}); // Track video generation status per prompt
  // Unsaved clip edits in this dialog, keyed by `${nodeId}:${promptKey}`; saved edits live in agent.data.clipEdits
  const [clipPromptEdits, setClipPromptEdits] = useState({});
  const [clipAspectRatios, setClipAspectRatios] = useState({});
  const clipSaveTimers = useRef({});
  const [generatedVideos, setGeneratedVideos] = useState({}); // Store completed video URLs
  const [isLoadingVideos, setIsLoadingVideos] = useState(false);
  const router = useRouter();

  // Get workflow and agent info for API calls
  const getWorkflowInfo = useCallback(() => {
    if (!agent?.data) return null;
    return {
      workflowId: agent.data.workflowId,
      agentType: agent.data.agentType || agent.data.type || 'cinematic-teaser',
      agentId: agent.data.id || agent.id,
      projectName: agent.data.projectName || agent.data.workflowName
    };
  }, [agent]);

  // Save one clip's edit with the workflow so it survives closing the dialog and reloading
  const persistClipEdit = useCallback(async (promptKey, change) => {
    const info = getWorkflowInfo();
    if (!info?.workflowId || !agent?.id) return;
    try {
      const response = await fetch('/api/creatorai/workflows/clip-edits', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workflowId: info.workflowId, nodeId: agent.id, promptKey, ...change }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Save failed');
      // Keep the canvas copy in sync so a later canvas save does not overwrite the edit
      onNodeDataChange?.(agent.id, { clipEdits: data.clipEdits });
    } catch (error) {
      console.error('Failed to save clip edit:', error);
      toast.error('Could not save your clip edit');
    }
  }, [agent, getWorkflowInfo, onNodeDataChange]);

  // Load video data from node data AND database
  const loadVideoData = useCallback(async () => {
    const info = getWorkflowInfo();

    // First, check if videos are stored directly in the node data
    // This is the fastest path - no API call needed
    if (agent?.data?.generatedVideos && Object.keys(agent.data.generatedVideos).length > 0) {
      console.log('Found videos in node data:', agent.data.generatedVideos);
      setGeneratedVideos(prev => ({
        ...prev,
        ...agent.data.generatedVideos
      }));
      // Set statuses for these videos
      const statuses = {};
      Object.keys(agent.data.generatedVideos).forEach(key => {
        statuses[key] = { status: 'completed', message: 'Video ready' };
      });
      setVideoGenerations(prev => ({ ...prev, ...statuses }));
    }

    // Also check the result's visualPrompts for any stored video URLs
    if (agent?.data?.result?.visualPrompts) {
      const resultVideos = {};
      agent.data.result.visualPrompts.forEach((prompt, index) => {
        if (prompt.videoUrl) {
          resultVideos[`prompt_${index}`] = prompt.videoUrl;
        }
      });
      if (Object.keys(resultVideos).length > 0) {
        console.log('Found videos in result visualPrompts:', resultVideos);
        setGeneratedVideos(prev => ({
          ...prev,
          ...resultVideos
        }));
      }
    }

    // Then also fetch from database for any additional videos
    if (!info?.workflowId) {
      console.log('No workflowId available, skipping database video load');
      return;
    }

    setIsLoadingVideos(true);

    try {
      console.log('Loading videos from database for:', info);

      const response = await fetch(
        `/api/creatorai/generated-videos?workflowId=${encodeURIComponent(info.workflowId)}&agentType=${encodeURIComponent(info.agentType)}`
      );

      if (!response.ok) {
        throw new Error('Failed to fetch videos');
      }

      const data = await response.json();
      console.log('Loaded videos from DB:', data);

      if (data.success && data.videos?.[info.agentType]) {
        const agentVideos = data.videos[info.agentType];
        // Merge with any already loaded videos (node data takes precedence)
        setGeneratedVideos(prev => ({
          ...agentVideos.videos,
          ...prev // Keep any videos we already found
        }));
        setVideoGenerations(prev => ({
          ...agentVideos.statuses,
          ...prev // Keep any statuses we already have
        }));
        console.log('Merged DB videos with existing');
      }
    } catch (error) {
      console.error('Failed to load video data from database:', error);
    } finally {
      setIsLoadingVideos(false);
    }
  }, [getWorkflowInfo, agent]);

  // Load data when component mounts or agent changes
  useEffect(() => {
    if (agent?.data && isOpen) {
      loadVideoData();
    }
  }, [agent, isOpen, loadVideoData]);

  // Verify that saved video URLs still exist
  const verifyVideoExists = useCallback(async (videoUrl) => {
    try {
      const response = await fetch(videoUrl, { method: 'HEAD' });
      return response.ok;
    } catch {
      return false;
    }
  }, []);

  // Clean up stale video data
  const cleanupStaleData = useCallback(async () => {
    const videoEntries = Object.entries(generatedVideos);
    if (videoEntries.length === 0) return; const validVideos = {};
    const validGenerations = { ...videoGenerations };

    for (const [key, videoUrl] of videoEntries) {
      const exists = await verifyVideoExists(videoUrl);
      if (exists) {
        validVideos[key] = videoUrl;
      } else {
        // Remove stale generation status too
        delete validGenerations[key];
        console.log('Removed stale video data for:', key);
      }
    }

    // Update states if any videos were removed
    if (Object.keys(validVideos).length !== Object.keys(generatedVideos).length) {
      setGeneratedVideos(validVideos);
      setVideoGenerations(validGenerations);
    }
  }, [generatedVideos, videoGenerations, verifyVideoExists]);

  // Verify videos exist when component mounts
  useEffect(() => {
    if (isOpen && Object.keys(generatedVideos).length > 0) {
      // Delay verification to avoid blocking UI
      const timer = setTimeout(() => {
        cleanupStaleData();
      }, 1000);

      return () => clearTimeout(timer);
    }
  }, [isOpen, generatedVideos, cleanupStaleData]);

  // Initialize edited prompt when agent changes
  useEffect(() => {
    if (agent?.data) {
      setEditedPrompt(agent.data.customPrompt || agent.data.prompt || agent.data.promptContext || '');
      setIsEditingPrompt(false);
    }
  }, [agent]);

  // Wrapper functions for video state updates
  const updateVideoGenerations = useCallback((updater) => {
    setVideoGenerations(prev => {
      const newState = typeof updater === 'function' ? updater(prev) : updater;
      return newState;
    });
  }, []);

  const updateGeneratedVideos = useCallback((updater) => {
    setGeneratedVideos(prev => {
      const newState = typeof updater === 'function' ? updater(prev) : updater;
      return newState;
    });
  }, []);

  // Video generation function using Veo 3.1
  const generateVideo = useCallback(async (promptIndex, promptText, promptData = {}) => {
    const promptKey = `prompt_${promptIndex}`;
    const info = getWorkflowInfo();

    // Set loading state
    updateVideoGenerations(prev => ({
      ...prev,
      [promptKey]: { status: 'starting', message: 'Starting video generation...' }
    }));

    try {
      // Continuity reference from previous clip if available
      let continuityImageUrl = promptData.imageUrl;
      if (!continuityImageUrl && promptIndex > 0) {
        for (let i = promptIndex - 1; i >= 0; i--) {
          const prior = videoGenerations[`prompt_${i}`]?.videoUrl || agent?.data?.generatedVideos?.[`prompt_${i}`];
          if (prior) {
            continuityImageUrl = prior;
            break;
          }
        }
      }

      // Start video generation with all metadata for proper naming and DB storage
      const response = await fetch('/api/creatorai/generate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanVideoPrompt(promptText),
          aspectRatio: promptData.aspectRatio || '9:16',
          duration: 5,
          imageUrl: continuityImageUrl,
          // Pass workflow and scene metadata for proper naming
          workflowId: info?.workflowId,
          agentType: info?.agentType,
          agentId: info?.agentId,
          promptIndex,
          promptKey,
          sceneName: promptData.scene || promptData.sceneName || `scene_${promptIndex + 1}`,
          sceneDetails: {
            location: promptData.location,
            characters: promptData.characters,
            mood: promptData.mood,
            tone: promptData.tone,
            cameraAngle: promptData.cameraAngle
          },
          projectName: info?.projectName || 'draft'
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to start video generation');
      }

      // Check if this is concept-only mode or API error (no polling needed)
      if (data.mode === 'concept-only' || data.status === 'concept_only' || data.status === 'concept_ready' || data.shouldPoll === false) {
        // API unavailable - show concept mode
        updateVideoGenerations(prev => ({
          ...prev,
          [promptKey]: {
            status: 'concept',
            message: data.message || data.error || 'Video generation unavailable. Use the prompt in Google AI Studio.',
            concept: data.concept,
            fallbackUrl: data.fallbackUrl
          }
        }));
        return;
      }

      // Only poll if we have a valid operationId
      const operationId = data.operationId;
      if (!operationId) {
        updateVideoGenerations(prev => ({
          ...prev,
          [promptKey]: {
            status: 'concept',
            message: 'Video generation started but no operation ID returned. Try again.',
          }
        }));
        return;
      }

      updateVideoGenerations(prev => ({
        ...prev,
        [promptKey]: { status: 'processing', message: 'Generating video... This may take 30s-2min', operationId }
      }));

      // Start polling
      pollVideoStatus(promptKey, operationId);

    } catch (error) {
      console.error('Video generation error:', error);
      updateVideoGenerations(prev => ({
        ...prev,
        [promptKey]: { status: 'error', message: error.message }
      }));
    }
  }, []);

  // Poll for video generation status
  const pollVideoStatus = useCallback(async (promptKey, operationId) => {
    let attempts = 0;
    const maxAttempts = 60; // 5 minutes max (5s intervals)

    const poll = async () => {
      if (attempts >= maxAttempts) {
        updateVideoGenerations(prev => ({
          ...prev,
          [promptKey]: { status: 'timeout', message: 'Video generation timed out. Please try again.' }
        }));
        return;
      }

      try {
        const response = await fetch(`/api/creatorai/generate-video?operationId=${encodeURIComponent(operationId)}`);
        const data = await response.json();

        if (data.status === 'completed' && data.videoUrl) {
          // Video ready!
          updateGeneratedVideos(prev => ({
            ...prev,
            [promptKey]: data.videoUrl
          }));
          updateVideoGenerations(prev => ({
            ...prev,
            [promptKey]: { status: 'completed', message: 'Video generated successfully!' }
          }));
          return;
        }

        if (data.status === 'failed' || data.status === 'error' || data.shouldPoll === false) {
          updateVideoGenerations(prev => ({
            ...prev,
            [promptKey]: { status: 'error', message: data.error || 'Video generation failed' }
          }));
          return;
        }

        if (data.status === 'not_found') {
          updateVideoGenerations(prev => ({
            ...prev,
            [promptKey]: { status: 'error', message: 'Operation expired. Please try again.' }
          }));
          return;
        }

        if (data.status === 'concept-only') {
          updateVideoGenerations(prev => ({
            ...prev,
            [promptKey]: { status: 'concept', message: data.message }
          }));
          return;
        }

        // Still processing - continue polling
        attempts++;
        updateVideoGenerations(prev => ({
          ...prev,
          [promptKey]: {
            status: 'processing',
            message: `Generating video... (${attempts * 5}s elapsed)`,
            operationId
          }
        }));

        setTimeout(poll, 5000); // Poll every 5 seconds
      } catch (error) {
        console.error('Poll error:', error);
        attempts++;
        setTimeout(poll, 5000);
      }
    };

    poll();
  }, []);

  if (!agent) return null;

  const isKnowledgeGraphAgent = agent.data?.agentType === 'knowledge-graph' || agent.data?.type === 'knowledge-graph';
  const isStoryIntelligenceAgent = agent.data?.agentType === 'story-intelligence' || agent.data?.type === 'story-intelligence';

  const handleOpenKnowledgeGraph = () => {
    const url = agent.data?.workflowId
      ? `/story-graph?workflowId=${agent.data.workflowId}`
      : '/story-graph';
    router.push(url);
  };

  const handleCopy = async (text, type) => {
    await navigator.clipboard.writeText(text);
    if (type === 'input') {
      setCopiedInput(true);
      setTimeout(() => setCopiedInput(false), 2000);
    } else {
      setCopiedOutput(true);
      setTimeout(() => setCopiedOutput(false), 2000);
    }
  };

  // Convert JSON to TOON (Token-Oriented Object Notation)
  const convertToTOON = (obj, indent = 0) => {
    if (obj === null) return '⊥';
    if (obj === undefined) return '∅';
    
    const spaces = '  '.repeat(indent);
    const type = typeof obj;
    
    if (type === 'string') return `"${obj}"`;
    if (type === 'number') return `${obj}`;
    if (type === 'boolean') return obj ? '⊤' : '⊥';
    
    if (Array.isArray(obj)) {
      if (obj.length === 0) return '[]';
      const items = obj.map((item, idx) => 
        `${spaces}  [${idx}] → ${convertToTOON(item, indent + 1)}`
      ).join('\n');
      return `[\n${items}\n${spaces}]`;
    }
    
    if (type === 'object') {
      const keys = Object.keys(obj);
      if (keys.length === 0) return '{}';
      const items = keys.map(key => {
        const value = obj[key];
        const valueStr = convertToTOON(value, indent + 1);
        return `${spaces}  ${key} ⟹ ${valueStr}`;
      }).join('\n');
      return `{\n${items}\n${spaces}}`;
    }
    
    return String(obj);
  };

  const getStatusInfo = () => {
    switch (agent.data.status) {
      case 'running':
        return {
          icon: <Loader2 className="w-5 h-5 animate-spin text-amber-700 dark:text-amber-400" />,
          text: 'Running',
          color: 'text-amber-600 dark:text-amber-400',
          bg: 'bg-amber-500/10'
        };
      case 'success':
      case 'complete':
        return {
          icon: <CheckCircle className="w-5 h-5 text-brand-500" />,
          text: 'Complete',
          color: 'text-brand-600 dark:text-brand-400',
          bg: 'bg-brand-500/10'
        };
      case 'error':
        return {
          icon: <XCircle className="w-5 h-5 text-destructive" />,
          text: 'Error',
          color: 'text-destructive dark:text-red-400',
          bg: 'bg-red-500/10'
        };
      default:
        return {
          icon: <div className="w-5 h-5 rounded-full border-2 border-muted-foreground" />,
          text: 'Idle',
          color: 'text-muted-foreground',
          bg: 'bg-muted'
        };
    }
  };

  const statusInfo = getStatusInfo();
  const inputText = agent.data.input
    ? (typeof agent.data.input === 'object' ? JSON.stringify(agent.data.input, null, 2) : String(agent.data.input))
    : 'No input available yet';

  // Debug log
  console.log('AgentDetailModal agent data:', {
    status: agent.data.status,
    hasResult: !!agent.data.result,
    hasOutput: !!agent.data.output,
    result: agent.data.result,
    output: agent.data.output
  });

  // Get JSON output
  const getJsonOutput = () => {
    const result = agent.data.result;
    if (!result) return 'No output generated yet';
    return JSON.stringify(result, null, 2);
  };

  // Format output as Markdown for better readability
  const getMarkdownOutput = () => {
    const result = agent.data.result;
    const output = agent.data.output;

    if (!result && !output) return 'No output generated yet';

    // Always prefer formatting the full result object if available
    if (result && typeof result === 'object') {
      return formatResultAsMarkdown(result);
    }

    // If there's a string output, use it
    if (typeof output === 'string') {
      return output;
    }

    return String(output || result);
  };

  // Convert JSON result to readable Markdown
  const formatResultAsMarkdown = (result) => {
    let markdown = '';

    // Handle if result is an array (e.g., intelligent-recall returns array of Q&A)
    if (Array.isArray(result)) {
      markdown += '## 📋 Results\n\n';
      result.forEach((item, i) => {
        if (item.query && item.answer) {
          // Intelligent Recall Q&A format
          markdown += `### ❓ ${item.query}\n\n`;
          markdown += `${item.answer}\n\n`;
          if (item.confidence !== undefined) {
            markdown += `*Confidence: ${Math.round(item.confidence * 100)}%*\n\n`;
          }
          markdown += '---\n\n';
        } else if (typeof item === 'string') {
          markdown += `- ${item}\n`;
        } else {
          markdown += `### Item ${i + 1}\n`;
          markdown += `${JSON.stringify(item, null, 2)}\n\n`;
        }
      });
      return markdown;
    }

    // Handle scene suggestions
    if (result.sceneSuggestions?.length) {
      markdown += '## 🎬 Segment & B-Roll Ideas\n\n';
      result.sceneSuggestions.forEach((scene, i) => {
        if (typeof scene === 'string') {
          markdown += `${scene}\n\n---\n\n`;
        } else {
          markdown += `### ${i + 1}. ${scene.title || scene.name || 'Segment'}\n`;
          markdown += `${scene.description || scene.content || ''}\n\n`;
          if (scene.placement) markdown += `**Placement:** ${scene.placement}\n\n`;
          if (scene.characters?.length) markdown += `**People:** ${scene.characters.join(', ')}\n\n`;
          if (scene.purpose) markdown += `**Purpose:** ${scene.purpose}\n\n`;
          markdown += '---\n\n';
        }
      });
    }

    // Handle plot developments
    if (result.plotDevelopments?.length) {
      markdown += '## 📈 Content Angles & Series Ideas\n\n';
      result.plotDevelopments.forEach((plot, i) => {
        if (typeof plot === 'string') {
          markdown += `${plot}\n\n---\n\n`;
        } else {
          markdown += `### ${i + 1}. ${plot.title || plot.type || plot.name || 'Idea'}\n`;
          markdown += `${plot.description || plot.content || ''}\n\n`;
          if (plot.impact) markdown += `**Impact:** ${plot.impact}\n\n`;
          markdown += '---\n\n';
        }
      });
    }

    // Handle dialogue improvements
    if (result.dialogueImprovements?.length) {
      markdown += '## 🪝 Hooks & Script Rewrites\n\n';
      result.dialogueImprovements.forEach((dialogue, i) => {
        if (typeof dialogue === 'string') {
          markdown += `${dialogue}\n\n---\n\n`;
        } else {
          markdown += `### ${i + 1}. ${dialogue.character || dialogue.title || 'Line'}\n`;
          if (dialogue.original) markdown += `**Original:** "${dialogue.original}"\n\n`;
          if (dialogue.improved) markdown += `**Improved:** "${dialogue.improved}"\n\n`;
          if (dialogue.reason) markdown += `**Reason:** ${dialogue.reason}\n\n`;
          if (dialogue.description) markdown += `${dialogue.description}\n\n`;
          markdown += '---\n\n';
        }
      });
    }

    // Handle character arc guidance
    if (result.characterArcGuidance?.length) {
      markdown += '## 📱 Platform Adaptation\n\n';
      result.characterArcGuidance.forEach((arc, i) => {
        if (typeof arc === 'string') {
          markdown += `${arc}\n\n---\n\n`;
        } else {
          markdown += `### ${i + 1}. ${arc.character || arc.name || arc.title || 'Platform'}\n`;
          markdown += `${arc.guidance || arc.description || arc.content || ''}\n\n`;
          if (arc.currentState) markdown += `**Current Fit:** ${arc.currentState}\n\n`;
          if (arc.suggestedArc) markdown += `**Suggested Changes:** ${arc.suggestedArc}\n\n`;
          markdown += '---\n\n';
        }
      });
    }

    // Handle theme reinforcement (both singular and plural keys)
    const themeData = result.themeReinforcements || result.themeReinforcement;
    if (themeData?.length) {
      markdown += '## 🎯 Message Reinforcement\n\n';
      themeData.forEach((theme, i) => {
        if (typeof theme === 'string') {
          markdown += `${theme}\n\n---\n\n`;
        } else {
          markdown += `### ${i + 1}. ${theme.theme || theme.title || theme.name || 'Message'}\n`;
          markdown += `${theme.suggestion || theme.description || theme.content || ''}\n\n`;
          markdown += '---\n\n';
        }
      });
    }

    // Handle alternative scenarios
    if (result.alternativeScenarios?.length) {
      markdown += '## 🔀 Alternative Formats\n\n';
      result.alternativeScenarios.forEach((scenario, i) => {
        if (typeof scenario === 'string') {
          markdown += `${scenario}\n\n---\n\n`;
        } else {
          markdown += `### ${i + 1}. ${scenario.title || scenario.name || 'Format'}\n`;
          markdown += `${scenario.description || scenario.content || ''}\n\n`;
          markdown += '---\n\n';
        }
      });
    }

    // Handle story intelligence results
    if (result.genre || result.narrativeStructure || result.writingStyle) {
      markdown += `## 📚 Content Analysis\n\n`;
      if (result.genre) markdown += `**Niche & Format:** ${result.genre}\n\n`;
      if (result.themes?.length) markdown += `**Core Topics:** ${result.themes.join(', ')}\n\n`;
      if (result.setting) markdown += `**Shoot Setup:** ${result.setting}\n\n`;
      if (result.timePeriod) markdown += `**Platforms & Runtime:** ${result.timePeriod}\n\n`;
      if (result.mainConflict) markdown += `**Viewer Problem:** ${result.mainConflict}\n\n`;

      if (result.tone) {
        markdown += `### 🎵 Tone\n`;
        if (typeof result.tone === 'object') {
          if (result.tone.formality) markdown += `- **Formality:** ${result.tone.formality}\n`;
          if (result.tone.sentiment) markdown += `- **Sentiment:** ${result.tone.sentiment}\n`;
          if (result.tone.pacing) markdown += `- **Pacing:** ${result.tone.pacing}\n`;
        } else {
          markdown += `${result.tone}\n`;
        }
        markdown += '\n';
      }

      if (result.narrativeStructure) {
        markdown += `### 📐 Content Structure\n`;
        if (typeof result.narrativeStructure === 'object') {
          if (result.narrativeStructure.type) markdown += `- **Type:** ${result.narrativeStructure.type}\n`;
          if (result.narrativeStructure.currentAct) markdown += `- **Current Section:** ${result.narrativeStructure.currentAct}\n`;
          if (result.narrativeStructure.totalActs) markdown += `- **Total Sections:** ${result.narrativeStructure.totalActs}\n`;
        } else {
          markdown += `${result.narrativeStructure}\n`;
        }
        markdown += '\n';
      }

      if (result.writingStyle) {
        markdown += `### 🎙️ Creator Voice\n`;
        if (typeof result.writingStyle === 'object') {
          if (result.writingStyle.perspective) markdown += `- **Perspective:** ${result.writingStyle.perspective}\n`;
          if (result.writingStyle.tense) markdown += `- **Tense:** ${result.writingStyle.tense}\n`;
          if (result.writingStyle.voice) markdown += `- **Voice:** ${result.writingStyle.voice}\n`;
        } else {
          markdown += `${result.writingStyle}\n`;
        }
        markdown += '\n';
      }
    }

    // Handle knowledge graph results
    if (result.characters?.length) {
      markdown += `## 👥 People & Brands (${result.characters.length})\n\n`;
      result.characters.forEach((char, i) => {
        if (typeof char === 'string') {
          markdown += `- ${char}\n`;
        } else {
          markdown += `- **${char.name || `Person ${i + 1}`}** - ${char.role || char.description || 'Unknown role'}\n`;
        }
      });
      markdown += '\n';
    }

    if (result.locations?.length) {
      markdown += `## 📍 Shoot Locations (${result.locations.length})\n\n`;
      result.locations.forEach((loc, i) => {
        if (typeof loc === 'string') {
          markdown += `- ${loc}\n`;
        } else {
          markdown += `- **${loc.name || `Location ${i + 1}`}** - ${loc.type || loc.description || 'Location'}\n`;
        }
      });
      markdown += '\n';
    }

    if (result.objects?.length) {
      markdown += `## 🗂️ Assets (${result.objects.length})\n\n`;
      result.objects.forEach((obj, i) => {
        if (typeof obj === 'string') {
          markdown += `- ${obj}\n`;
        } else {
          markdown += `- **${obj.name || `Asset ${i + 1}`}** - ${obj.significance || obj.description || ''}\n`;
        }
      });
      markdown += '\n';
    }

    if (result.events?.length) {
      markdown += `## 🎞️ Segments (${result.events.length})\n\n`;
      result.events.forEach((event, i) => {
        if (typeof event === 'string') {
          markdown += `${i + 1}. ${event}\n`;
        } else {
          markdown += `${i + 1}. **${event.name || event.title || `Event ${i + 1}`}** - ${event.description || ''}\n`;
        }
      });
      markdown += '\n';
    }

    if (result.relationships?.length) {
      markdown += `## 🔗 Relationships (${result.relationships.length})\n\n`;
      result.relationships.forEach((rel, i) => {
        if (typeof rel === 'string') {
          markdown += `- ${rel}\n`;
        } else {
          markdown += `- ${rel.from || rel.source} ↔ ${rel.to || rel.target}: ${rel.type || rel.relationship || ''}\n`;
        }
      });
      markdown += '\n';
    }

    if (result.plotThreads?.length) {
      markdown += `## 🧵 Content Pillars (${result.plotThreads.length})\n\n`;
      result.plotThreads.forEach((thread, i) => {
        if (typeof thread === 'string') {
          markdown += `- ${thread}\n`;
        } else {
          markdown += `- **${thread.name || thread.title || `Pillar ${i + 1}`}**: ${thread.description || thread.status || ''}\n`;
        }
      });
      markdown += '\n';
    }

    // Handle continuity/validator results
    if (result.continuityScore !== undefined) {
      markdown += `## ✅ Quality & Brand Report\n\n`;
      markdown += `**Publish Readiness:** ${result.continuityScore}/100\n\n`;
    }

    if (result.contradictions?.length) {
      markdown += `### ⚠️ Mismatches (${result.contradictions.length})\n\n`;
      result.contradictions.forEach((c, i) => {
        if (typeof c === 'string') {
          markdown += `${i + 1}. ${c}\n`;
        } else {
          markdown += `${i + 1}. ${c.description || c.issue || JSON.stringify(c)}\n`;
        }
      });
      markdown += '\n';
    }

    if (result.errors?.length) {
      markdown += `### ❌ Errors (${result.errors.length})\n\n`;
      result.errors.forEach((e, i) => {
        if (typeof e === 'string') {
          markdown += `${i + 1}. ${e}\n`;
        } else {
          markdown += `${i + 1}. **${e.type || 'Error'}**: ${e.message || e.description || JSON.stringify(e)}\n`;
        }
      });
      markdown += '\n';
    }

    if (result.warnings?.length) {
      markdown += `### ⚠️ Warnings (${result.warnings.length})\n\n`;
      result.warnings.forEach((w, i) => {
        if (typeof w === 'string') {
          markdown += `${i + 1}. ${w}\n`;
        } else {
          markdown += `${i + 1}. ${w.message || w.description || JSON.stringify(w)}\n`;
        }
      });
      markdown += '\n';
    }

    if (result.recommendations?.length) {
      markdown += `### 💡 Recommendations\n\n`;
      result.recommendations.forEach((rec, i) => {
        if (typeof rec === 'string') {
          markdown += `${i + 1}. ${rec}\n`;
        } else {
          markdown += `${i + 1}. ${rec.suggestion || rec.description || JSON.stringify(rec)}\n`;
        }
      });
      markdown += '\n';
    }

    // Handle parse error fallback
    if (result._parseError) {
      markdown += `## ⚠️ Parse Error\n\n`;
      markdown += `The AI response could not be fully parsed. Here's what we recovered:\n\n`;
      if (result._rawResponse) {
        markdown += `\`\`\`\n${result._rawResponse.substring(0, 500)}${result._rawResponse.length > 500 ? '...' : ''}\n\`\`\`\n\n`;
      }
      markdown += `**Tip:** Try running the agent again for better results.\n\n`;
    }

    // Handle temporal/timeline results
    if (result.chronologicalEvents?.length) {
      markdown += `## ⏰ Script-to-Footage Alignment (${result.chronologicalEvents.length} beats)\n\n`;
      result.chronologicalEvents.forEach((event, i) => {
        if (typeof event === 'string') {
          markdown += `${i + 1}. ${event}\n`;
        } else {
          markdown += `### ${event.timestamp || event.time || `Beat ${i + 1}`}\n`;
          markdown += `**${event.name || event.title || 'Beat'}**\n\n`;
          if (event.description) markdown += `${event.description}\n\n`;
          if (event.participants?.length) markdown += `**On Screen:** ${event.participants.join(', ')}\n\n`;
          if (event.location) markdown += `**Location:** ${event.location}\n\n`;
          if (event.chapter) markdown += `**Script Section:** ${event.chapter}\n\n`;
          markdown += '---\n\n';
        }
      });
    }

    // Handle flashbacks
    if (result.flashbacks?.length) {
      markdown += `## 🔁 Retakes & Out-of-Order Footage (${result.flashbacks.length})\n\n`;
      result.flashbacks.forEach((fb, i) => {
        if (typeof fb === 'string') {
          markdown += `${i + 1}. ${fb}\n`;
        } else if (fb.event) {
          markdown += `### Take ${i + 1}\n`;
          markdown += `**Event:** ${fb.event.name || fb.event.title || 'Unknown'}\n\n`;
          if (fb.event.description) markdown += `${fb.event.description}\n\n`;
          if (fb.narrativePosition) markdown += `**Appears in Chapter:** ${fb.narrativePosition}\n\n`;
          markdown += '---\n\n';
        }
      });
    }

    // Handle flash-forwards
    if (result.flashForwards?.length) {
      markdown += `## ⏩ Cold-Open Candidates (${result.flashForwards.length})\n\n`;
      result.flashForwards.forEach((ff, i) => {
        if (typeof ff === 'string') {
          markdown += `${i + 1}. ${ff}\n`;
        } else if (ff.event) {
          markdown += `### Candidate ${i + 1}\n`;
          markdown += `**Event:** ${ff.event.name || ff.event.title || 'Unknown'}\n\n`;
          if (ff.event.description) markdown += `${ff.event.description}\n\n`;
          if (ff.narrativePosition) markdown += `**Appears in Chapter:** ${ff.narrativePosition}\n\n`;
          markdown += '---\n\n';
        }
      });
    }

    // Handle causal chains
    if (result.causalChains?.length) {
      markdown += `## 🔗 Setup & Payoff Dependencies (${result.causalChains.length})\n\n`;
      result.causalChains.forEach((chain, i) => {
        if (typeof chain === 'string') {
          markdown += `${i + 1}. ${chain}\n`;
        } else {
          markdown += `### Chain ${i + 1}\n`;
          markdown += `**Setup:** ${chain.cause}\n\n`;
          if (chain.effects?.length) markdown += `**Payoffs:** ${chain.effects.join(', ')}\n\n`;
          if (chain.validated !== undefined) markdown += `**Validated:** ${chain.validated ? '✅ Yes' : '❌ No'}\n\n`;
          markdown += '---\n\n';
        }
      });
    }

    // Handle temporal issues
    if (result.temporalIssues?.length) {
      markdown += `## ⚠️ Alignment Issues (${result.temporalIssues.length})\n\n`;
      result.temporalIssues.forEach((issue, i) => {
        if (typeof issue === 'string') {
          markdown += `${i + 1}. ${issue}\n`;
        } else {
          markdown += `### Issue ${i + 1}: ${issue.type || 'Unknown'}\n`;
          markdown += `${issue.description || ''}\n\n`;
          if (issue.severity) markdown += `**Severity:** ${issue.severity}\n\n`;
          if (issue.affectedEvents?.length) markdown += `**Affected Beats:** ${issue.affectedEvents.join(', ')}\n\n`;
          if (issue.suggestion) markdown += `**Suggestion:** ${issue.suggestion}\n\n`;
          markdown += '---\n\n';
        }
      });
    }

    // Handle story duration and narrative pace
    if (result.storyDuration) {
      markdown += `**📅 Runtime:** ${result.storyDuration}\n\n`;
    }
    if (result.narrativePace) {
      markdown += `**🏃 Pacing & Retention:** ${result.narrativePace}\n\n`;
    }

    // Handle cinematic teaser results
    if (result.trailerScript || result.visualPrompts || result.teaserText || result.essence) {
      markdown += `## 🎬 Short-Form Clip Package\n\n`;

      // Story Essence
      if (result.essence) {
        markdown += `### 🎯 Content Essence\n\n`;
        if (result.essence.genre) markdown += `**Niche & Format:** ${result.essence.genre}\n\n`;
        if (result.essence.mainConflict) markdown += `**Viewer Problem:** ${result.essence.mainConflict}\n\n`;
        if (result.essence.mood) markdown += `**Energy:** ${result.essence.mood}\n\n`;
        if (result.essence.hook) markdown += `**Hook:** *"${result.essence.hook}"*\n\n`;
        if (result.essence.tone) {
          markdown += `**Tone Suggestions:**\n`;
          if (result.essence.tone.visual) markdown += `- 🎨 Visual: ${result.essence.tone.visual}\n`;
          if (result.essence.tone.emotional) markdown += `- 💭 Emotional: ${result.essence.tone.emotional}\n`;
          if (result.essence.tone.pacing) markdown += `- ⚡ Pacing: ${result.essence.tone.pacing}\n`;
          markdown += '\n';
        }
        if (result.essence.keyMoments?.length) {
          markdown += `**Clip-Worthy Moments:**\n`;
          result.essence.keyMoments.forEach((moment, i) => {
            markdown += `${i + 1}. ${moment}\n`;
          });
          markdown += '\n';
        }
      }

      if (result.teaserText) markdown += `${result.teaserText}\n\n`;

      // Teaser Script
      if (result.teaserScript) {
        markdown += `### 🎥 Short-Form Script\n\n`;
        if (typeof result.teaserScript === 'string') {
          markdown += `${result.teaserScript}\n\n`;
        } else {
          if (result.teaserScript.duration) markdown += `**Duration:** ${result.teaserScript.duration}s\n\n`;
          if (result.teaserScript.narration?.length) {
            markdown += `**Lines:**\n`;
            result.teaserScript.narration.forEach((line, i) => {
              markdown += `> ${line}\n\n`;
            });
          }
          if (result.teaserScript.musicSuggestion) {
            const music = result.teaserScript.musicSuggestion;
            if (typeof music === 'string') {
              markdown += `**🎵 Sound:** ${music}\n\n`;
            } else {
              markdown += `**🎵 Sound Suggestion:**\n`;
              if (music.genre) markdown += `- Genre: ${music.genre}\n`;
              if (music.mood) markdown += `- Mood: ${music.mood}\n`;
              if (music.reference) markdown += `- Reference: ${music.reference}\n`;
              markdown += '\n';
            }
          }
          if (result.teaserScript.pacing) markdown += `**Pacing:** ${result.teaserScript.pacing}\n\n`;
        }
      }

      // Visual Prompts - Enhanced display
      if (result.visualPrompts?.length) {
        markdown += `### 🖼️ Clips (generate each one below)\n\n`;
        result.visualPrompts.forEach((prompt, i) => {
          if (typeof prompt === 'string') {
            markdown += `**${i + 1}.** ${prompt}\n\n`;
          } else {
            markdown += `**${i + 1}. ${prompt.scene || `Clip ${i + 1}`}**\n`;
            if (prompt.location) markdown += `📍 *${prompt.location}*\n`;
            if (prompt.characters?.length) markdown += `👥 *On screen: ${prompt.characters.join(', ')}*\n`;
            if (prompt.mood || prompt.tone) {
              markdown += `🎭 *Mood: ${prompt.mood || ''} ${prompt.tone ? `| Tone: ${prompt.tone}` : ''}*\n`;
            }
            if (prompt.cameraAngle) markdown += `📷 *Framing: ${prompt.cameraAngle}*\n`;
            markdown += `\n${prompt.prompt || prompt.description || ''}\n`;
            if (prompt.storyContext) markdown += `\n> 💡 *${prompt.storyContext}*\n`;
            markdown += '\n---\n\n';
          }
        });
        markdown += `*🎬 Use the "Generate Clip" buttons below to render each clip with Veo.*\n\n`;
      }

      // Hooks
      if (result.hooks?.length) {
        markdown += `### 🪝 On-Screen Hooks\n\n`;
        result.hooks.forEach((hook, i) => {
          markdown += `${i + 1}. *"${hook}"*\n`;
        });
        markdown += '\n';
      }

      // Tagline
      if (result.tagline) markdown += `### ⭐ Caption / Title\n\n> **"${result.tagline}"**\n\n`;

      // Creative Suggestions
      if (result.creativeSuggestions) {
        markdown += `### 💡 Creative Suggestions\n\n`;
        if (result.creativeSuggestions.targetAudience) {
          markdown += `**Target Audience:** ${result.creativeSuggestions.targetAudience}\n\n`;
        }
        if (result.creativeSuggestions.alternativeTones?.length) {
          markdown += `**Alternative Angles:**\n`;
          result.creativeSuggestions.alternativeTones.forEach(alt => {
            markdown += `- **${alt.tone}:** ${alt.description}\n`;
          });
          markdown += '\n';
        }
        if (result.creativeSuggestions.visualStyles?.length) {
          markdown += `**Visual Style Options:**\n`;
          result.creativeSuggestions.visualStyles.forEach(style => {
            markdown += `- **${style.style}:** ${style.description}\n`;
          });
          markdown += '\n';
        }
      }

      if (result.hookLine && !result.hooks) markdown += `**Hook:** *"${result.hookLine}"*\n\n`;
      if (result.mood && !result.essence?.mood) markdown += `**Mood:** ${result.mood}\n\n`;
    }

    // If nothing specific matched, show a generic but nice summary
    if (!markdown) {
      const keys = Object.keys(result);
      markdown = '## 📊 Result Summary\n\n';
      keys.forEach(key => {
        const value = result[key];
        const formattedKey = key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());

        if (Array.isArray(value)) {
          if (value.length === 0) {
            markdown += `**${formattedKey}:** None\n\n`;
          } else if (typeof value[0] === 'string') {
            markdown += `**${formattedKey}:**\n`;
            value.forEach((item, i) => {
              markdown += `${i + 1}. ${item}\n`;
            });
            markdown += '\n';
          } else {
            markdown += `**${formattedKey}:** ${value.length} items\n\n`;
          }
        } else if (typeof value === 'object' && value !== null) {
          markdown += `**${formattedKey}:**\n`;
          Object.entries(value).forEach(([k, v]) => {
            markdown += `- ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}\n`;
          });
          markdown += '\n';
        } else if (value !== undefined && value !== null) {
          markdown += `**${formattedKey}:** ${value}\n\n`;
        }
      });
    }

    return markdown;
  };

  const promptText = agent.data.customPrompt || agent.data.prompt || agent.data.promptContext || 'Prompt will be generated during execution';

  const handleSavePrompt = () => {
    setIsEditingPrompt(false);
    // The edited prompt will be passed to onRunAgent
  };

  const handleRunWithPrompt = () => {
    onRunAgent?.(agent, editedPrompt);
  };

  // Check if this agent has visual prompts (for cinematic teaser)
  const hasVisualPrompts = agent.data?.result?.visualPrompts?.length > 0;
  const isCinematicTeaserAgent = agent.data?.agentType === 'cinematic-teaser' || agent.data?.type === 'cinematic-teaser' || hasVisualPrompts;

  // Render Visual Prompts with Video Generation
  const renderVisualPromptsWithVideo = () => {
    const result = agent.data?.result;
    if (!result?.visualPrompts?.length) return null;

    return (
      <div className="mt-6 space-y-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Film className="w-5 h-5 text-brand-500" />
            <h3 className="text-lg font-semibold text-foreground">Clip Previews</h3>
          </div>
          <Button
            onClick={() => {
              console.log('Manual refresh triggered');
              loadVideoData();
            }}
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
        <p className="text-sm text-muted-foreground mb-4">
          Render each planned clip with Veo on Vertex AI. <span className="text-brand-500 font-medium">Edit the prompt first if you want a different framing, style or energy</span>, then generate.
        </p>

        <div className="space-y-4">
          {result.visualPrompts.map((prompt, index) => {
            const promptKey = `prompt_${index}`;
            const originalPromptText = typeof prompt === 'string' ? prompt : (prompt.prompt || prompt.description || prompt.scene || '');
            // AI output stays editable: an edit in this dialog, then a saved edit, then the AI prompt
            const editKey = `${agent.id}:${promptKey}`;
            const savedEdit = agent.data?.clipEdits?.[promptKey] || {};
            const promptText = clipPromptEdits[editKey] ?? savedEdit.prompt ?? originalPromptText;
            const aspectRatio = clipAspectRatios[editKey] || savedEdit.aspectRatio || '9:16';
            const isEdited = promptText !== originalPromptText;
            const sceneName = typeof prompt === 'object' ? (prompt.scene || `Clip ${index + 1}`) : `Clip ${index + 1}`;
            const videoStatus = videoGenerations[promptKey];
            const videoUrl = generatedVideos[promptKey];

            // Extract enhanced metadata for video naming
            const location = typeof prompt === 'object' ? prompt.location : null;
            const characters = typeof prompt === 'object' ? prompt.characters : null;
            const mood = typeof prompt === 'object' ? prompt.mood : null;
            const tone = typeof prompt === 'object' ? prompt.tone : null;
            const cameraAngle = typeof prompt === 'object' ? prompt.cameraAngle : null;
            const storyContext = typeof prompt === 'object' ? prompt.storyContext : null;

            // Create prompt data object for video generation
            const promptData = typeof prompt === 'object' ? {
              scene: prompt.scene,
              sceneName: sceneName,
              location,
              characters,
              mood,
              tone,
              cameraAngle,
              aspectRatio
            } : { sceneName, aspectRatio };

            return (
              <div
                key={index}
                className="p-4 rounded-lg border border-border bg-muted/30 hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <h4 className="font-medium text-foreground mb-1 flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-brand-500/20 text-brand-500 text-xs">
                        {index + 1}
                      </span>
                      {sceneName}
                    </h4>

                    {/* Enhanced metadata display */}
                    <div className="flex flex-wrap gap-2 mb-2">
                      {location && (
                        <span className="text-xs px-2 py-0.5 rounded bg-brand-500/10 text-brand-500">
                          📍 {location}
                        </span>
                      )}
                      {characters?.length > 0 && (
                        <span className="text-xs px-2 py-0.5 rounded bg-brand-500/10 text-brand-500">
                          👥 {characters.join(', ')}
                        </span>
                      )}
                      {(mood || tone) && (
                        <span className="text-xs px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400">
                          🎭 {mood || tone}
                        </span>
                      )}
                      {cameraAngle && (
                        <span className="text-xs px-2 py-0.5 rounded bg-brand-500/10 text-brand-500">
                          📷 {cameraAngle}
                        </span>
                      )}
                    </div>

                    <Textarea
                      value={promptText}
                      onChange={(e) => {
                        const value = e.target.value;
                        setClipPromptEdits(prev => ({ ...prev, [editKey]: value }));
                        clearTimeout(clipSaveTimers.current[editKey]);
                        clipSaveTimers.current[editKey] = setTimeout(() => persistClipEdit(promptKey, { prompt: value }), 800);
                      }}
                      className="text-sm min-h-[90px] bg-background/60"
                      aria-label={`Prompt for ${sceneName}`}
                    />
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-xs text-muted-foreground">Aspect ratio</span>
                      {['9:16', '16:9', '1:1'].map(ratio => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() => {
                            setClipAspectRatios(prev => ({ ...prev, [editKey]: ratio }));
                            persistClipEdit(promptKey, { aspectRatio: ratio });
                          }}
                          className={`text-xs px-2 py-0.5 rounded border transition-colors ${aspectRatio === ratio ? 'border-brand-500 bg-brand-500/20 text-brand-500' : 'border-border text-muted-foreground hover:bg-muted'}`}
                        >
                          {ratio}
                        </button>
                      ))}
                      {isEdited && (
                        <button
                          type="button"
                          onClick={() => {
                            clearTimeout(clipSaveTimers.current[editKey]);
                            setClipPromptEdits(prev => ({ ...prev, [editKey]: originalPromptText }));
                            persistClipEdit(promptKey, { prompt: null });
                          }}
                          className="text-xs px-2 py-0.5 rounded text-muted-foreground hover:text-foreground underline"
                        >
                          Reset to AI prompt
                        </button>
                      )}
                    </div>

                    {storyContext && (
                      <p className="text-xs text-brand-400/80 mt-2 italic">
                        💡 {storyContext}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0">
                    {videoUrl ? (
                      <Badge className="bg-brand-500/20 text-brand-500 border-0">
                        <CheckCircle className="w-3 h-3 mr-1" />
                        Ready
                      </Badge>
                    ) : videoStatus?.status === 'processing' || videoStatus?.status === 'starting' ? (
                      <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-400 border-0">
                        <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                        Generating...
                      </Badge>
                    ) : videoStatus?.status === 'error' ? (
                      <Badge className="bg-red-500/20 text-destructive border-0">
                        <XCircle className="w-3 h-3 mr-1" />
                        Failed
                      </Badge>
                    ) : videoStatus?.status === 'concept' ? (
                      <Badge className="bg-brand-500/20 text-brand-500 border-0">
                        Concept Mode
                      </Badge>
                    ) : null}
                  </div>
                </div>

                {/* Video Player */}
                {videoUrl && (
                  <div className="mt-4">
                    <video
                      controls
                      className="w-full rounded-lg max-h-64 bg-black"
                      src={videoUrl}
                    >
                      Your browser does not support video playback.
                    </video>
                  </div>
                )}

                {/* Status Message */}
                {videoStatus && !videoUrl && (
                  <div className={`mt-3 text-sm ${videoStatus.status === 'error' ? 'text-destructive' :
                      videoStatus.status === 'concept' ? 'text-brand-500' :
                        'text-muted-foreground'
                    }`}>
                    {videoStatus.message}
                    {videoStatus.status === 'concept' && (
                      <div className="mt-2">
                        <a
                          href="https://aistudio.google.com"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-brand-500 hover:underline inline-flex items-center gap-1"
                        >
                          Open Google AI Studio <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>
                )}

                {/* Action Buttons */}
                <div className="mt-3 flex items-center gap-2">
                  {!videoUrl && videoStatus?.status !== 'processing' && videoStatus?.status !== 'starting' && (
                    <Button
                      size="sm"
                      onClick={() => generateVideo(index, promptText, promptData)}
                      className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow"
                      disabled={!promptText}
                    >
                      <Video className="w-4 h-4 mr-2" />
                      Generate Clip
                    </Button>
                  )}

                  {videoStatus?.status === 'error' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => generateVideo(index, promptText, promptData)}
                      className="text-amber-700 dark:text-amber-400 border-amber-400/50 hover:bg-amber-500/10"
                    >
                      <RefreshCw className="w-4 h-4 mr-2" />
                      Retry
                    </Button>
                  )}

                  {videoUrl && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => generateVideo(index, promptText, promptData)}
                      className="text-brand-500 border-brand-400/50 hover:bg-brand-500/10"
                    >
                      <RefreshCw className="w-4 h-4 mr-2" />
                      Regenerate
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleCopy(promptText, 'output')}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <Copy className="w-4 h-4 mr-2" />
                    Copy Prompt
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] bg-card/95 backdrop-blur-xl border border-border flex flex-col overflow-hidden">
        <DialogHeader className="shrink-0">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-4">
              <div
                className="p-3 rounded-xl shrink-0 border border-border"
                style={{
                  backgroundColor: `${agent.data.color}15`,
                }}
              >
                <AgentIcon name={agent.data.icon} className="w-7 h-7" color={agent.data.color} />
              </div>
              <div>
                <DialogTitle className="text-2xl font-bold text-foreground mb-2">
                  {agent.data.label}
                </DialogTitle>
                <p className="text-sm text-muted-foreground mb-3">
                  {agent.data.description}
                </p>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className={`${statusInfo.bg} ${statusInfo.color} border-0`}>
                    <span className="flex items-center gap-1.5">
                      {statusInfo.icon}
                      {statusInfo.text}
                    </span>
                  </Badge>
                  <Badge variant="outline" className="text-xs bg-muted text-brand-600 dark:text-brand-400 border-border">
                    ID: {agent.id}
                  </Badge>
                </div>
              </div>
            </div>

            {(agent.data.status !== 'running') ? (
              <div className="flex flex-col gap-2">
                {isKnowledgeGraphAgent && (
                  <Button
                    onClick={handleOpenKnowledgeGraph}
                    className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow"
                  >
                    <Network className="w-4 h-4 mr-2" />
                    Open 3D Graph
                    <ExternalLink className="w-3 h-3 ml-2" />
                  </Button>
                )}
                <Button
                  onClick={handleRunWithPrompt}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow"
                >
                  <Play className="w-4 h-4 mr-2" />
                  Run Agent
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <Button
                  disabled
                  className="bg-amber-500/80 text-white shadow-lg cursor-not-allowed"
                >
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Running...
                </Button>
              </div>
            )}
          </div>
        </DialogHeader>

        <Separator className="my-4" />

        <div className="flex-1 min-h-0 overflow-hidden">
          <Tabs defaultValue="output" className="w-full h-full flex flex-col">
            <TabsList className="grid w-full grid-cols-4 shrink-0">
              <TabsTrigger value="output">Output</TabsTrigger>
              <TabsTrigger value="result">Full Result</TabsTrigger>
              <TabsTrigger value="input">Input</TabsTrigger>
              <TabsTrigger value="prompt">Prompt</TabsTrigger>
            </TabsList>

            <TabsContent value="output" className="mt-4 flex-1 min-h-0">
              <div className="space-y-3 h-full flex flex-col">
                <div className="flex items-center justify-between shrink-0">
                  <h3 className="text-sm font-semibold text-brand-600 dark:text-brand-400">
                    Agent Output Summary
                  </h3>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleCopy(getMarkdownOutput(), 'output')}
                    className="text-xs"
                  >
                    {copiedOutput ? (
                      <>
                        <CheckCircle className="w-3 h-3 mr-1" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 mr-1" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>
                <div className="flex-1 min-h-0 rounded-lg border border-border bg-muted/50 overflow-auto">
                  <div className="h-full max-h-[calc(90vh-320px)] overflow-y-auto agent-modal-scroll">
                    <div className="p-4 prose prose-sm dark:prose-invert max-w-none prose-headings:text-foreground prose-headings:font-semibold prose-h2:text-lg prose-h3:text-base prose-p:text-muted-foreground prose-strong:text-foreground prose-ul:text-muted-foreground prose-ol:text-muted-foreground prose-li:text-muted-foreground prose-hr:border-border prose-pre:bg-background/50 prose-pre:text-xs prose-code:text-xs">
                      {getMarkdownOutput() === 'No output generated yet' ? (
                        <p className="text-muted-foreground italic">No output generated yet</p>
                      ) : (
                        <>
                          <ReactMarkdown>{getMarkdownOutput()}</ReactMarkdown>
                          {/* Video Generation Section for Cinematic Teaser */}
                          {hasVisualPrompts && renderVisualPromptsWithVideo()}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="result" className="mt-4 flex-1 min-h-0">
              <div className="space-y-3 h-full flex flex-col">
                <div className="flex items-center justify-between shrink-0">
                  <h3 className="text-sm font-semibold text-brand-600 dark:text-brand-400">
                    Full Structured Result
                  </h3>
                  <div className="flex items-center gap-2">
                    {/* View Mode Toggle */}
                    <div className="flex items-center bg-muted rounded-lg p-0.5">
                      <Button
                        variant={viewMode === 'markdown' ? 'default' : 'ghost'}
                        size="sm"
                        onClick={() => setViewMode('markdown')}
                        className={`text-xs h-7 px-2 ${viewMode === 'markdown' ? 'bg-primary text-primary-foreground hover:bg-primary/90 btn-glow' : ''}`}
                      >
                        <FileText className="w-3 h-3 mr-1" />
                        Formatted
                      </Button>
                      <Button
                        variant={viewMode === 'json' ? 'default' : 'ghost'}
                        size="sm"
                        onClick={() => setViewMode('json')}
                        className={`text-xs h-7 px-2 ${viewMode === 'json' ? 'bg-primary text-primary-foreground hover:bg-primary/90 btn-glow' : ''}`}
                      >
                        <Code className="w-3 h-3 mr-1" />
                        JSON
                      </Button>
                      <Button
                        variant={viewMode === 'toon' ? 'default' : 'ghost'}
                        size="sm"
                        onClick={() => setViewMode('toon')}
                        className={`text-xs h-7 px-2 ${viewMode === 'toon' ? 'bg-primary text-primary-foreground hover:bg-primary/90 btn-glow' : ''}`}
                      >
                        <Network className="w-3 h-3 mr-1" />
                        TOON
                      </Button>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopy(
                        agent.data.result 
                          ? viewMode === 'toon' 
                            ? convertToTOON(agent.data.result)
                            : JSON.stringify(agent.data.result, null, 2) 
                          : 'No result',
                        'output'
                      )}
                      className="text-xs"
                    >
                      {copiedOutput ? (
                        <>
                          <CheckCircle className="w-3 h-3 mr-1" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 mr-1" />
                          Copy
                        </>
                      )}
                    </Button>
                  </div>
                </div>
                <div className="flex-1 min-h-0 rounded-lg border border-border bg-muted/50 overflow-auto">
                  <div className="h-full max-h-[calc(90vh-320px)] overflow-y-auto agent-modal-scroll">
                    {viewMode === 'markdown' ? (
                      <div className="p-4 prose prose-sm dark:prose-invert max-w-none prose-headings:text-foreground prose-headings:font-semibold prose-h2:text-lg prose-h3:text-base prose-p:text-muted-foreground prose-strong:text-foreground prose-ul:text-muted-foreground prose-ol:text-muted-foreground prose-li:text-muted-foreground prose-hr:border-border prose-pre:bg-background/50 prose-pre:text-xs prose-code:text-xs">
                        {getMarkdownOutput() === 'No output generated yet' ? (
                          <p className="text-muted-foreground italic">No output generated yet</p>
                        ) : (
                          <ReactMarkdown>{getMarkdownOutput()}</ReactMarkdown>
                        )}
                      </div>
                    ) : viewMode === 'toon' ? (
                      <pre className="p-4 text-xs text-muted-foreground font-mono whitespace-pre-wrap break-words leading-relaxed">
                        {agent.data.result
                          ? convertToTOON(agent.data.result)
                          : 'No structured result available yet. Run the agent to generate output.'}
                      </pre>
                    ) : (
                      <pre className="p-4 text-xs text-muted-foreground font-mono whitespace-pre-wrap break-words">
                        {agent.data.result
                          ? JSON.stringify(agent.data.result, null, 2)
                          : 'No structured result available yet. Run the agent to generate output.'}
                      </pre>
                    )}
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="input" className="mt-4 flex-1 min-h-0">
              <div className="space-y-3 h-full flex flex-col">
                <div className="flex items-center justify-between shrink-0">
                  <h3 className="text-sm font-semibold text-brand-600 dark:text-brand-400">
                    Input Context & Data
                  </h3>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleCopy(inputText, 'input')}
                    className="text-xs"
                  >
                    {copiedInput ? (
                      <>
                        <CheckCircle className="w-3 h-3 mr-1" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 mr-1" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>
                <div className="flex-1 min-h-0 rounded-lg border border-border bg-muted/50 overflow-auto">
                  <div className="h-full max-h-[calc(90vh-320px)] overflow-y-auto agent-modal-scroll">
                    <pre className="p-4 text-xs text-muted-foreground font-mono whitespace-pre-wrap break-words">
                      {inputText}
                    </pre>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="prompt" className="mt-4 flex-1 min-h-0">
              <div className="space-y-3 h-full flex flex-col">
                <div className="flex items-center justify-between shrink-0">
                  <h3 className="text-sm font-semibold text-brand-600 dark:text-brand-400">
                    Input Prompt {isEditingPrompt && <span className="text-amber-700 dark:text-amber-400">(Editing)</span>}
                  </h3>
                  <div className="flex gap-2">
                    {isEditingPrompt ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleSavePrompt}
                        className="text-xs bg-brand-500/10 text-brand-600 hover:bg-brand-500/20"
                      >
                        <Save className="w-3 h-3 mr-1" />
                        Done
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsEditingPrompt(true)}
                        className="text-xs"
                      >
                        <Edit2 className="w-3 h-3 mr-1" />
                        Edit
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopy(editedPrompt || promptText, 'input')}
                      className="text-xs"
                    >
                      {copiedInput ? (
                        <>
                          <CheckCircle className="w-3 h-3 mr-1" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 mr-1" />
                          Copy
                        </>
                      )}
                    </Button>
                  </div>
                </div>
                {isEditingPrompt ? (
                  <div className="space-y-2 flex-1 min-h-0">
                    <Textarea
                      value={editedPrompt}
                      onChange={(e) => setEditedPrompt(e.target.value)}
                      placeholder="Enter your custom prompt for this agent..."
                      className="h-[320px] w-full rounded-lg border border-border bg-background text-sm font-mono resize-none focus:ring-2 focus:ring-brand-500/50"
                    />
                    <p className="text-xs text-muted-foreground">
                      💡 Tip: You can customize the prompt to modify how the agent processes your content. Click &quot;Done&quot; when finished, then &quot;Run Agent&quot; to execute.
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 rounded-lg border border-border bg-muted/50 overflow-auto">
                    <div className="h-full max-h-[calc(90vh-320px)] overflow-y-auto agent-modal-scroll">
                      <pre className="p-4 text-xs text-muted-foreground font-mono whitespace-pre-wrap break-words">
                        {editedPrompt || promptText}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </div>

        {agent.data.error && (
          <>
            <Separator className="my-4" />
            <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <XCircle className="w-4 h-4 text-destructive" />
                <h4 className="text-sm font-semibold text-destructive dark:text-red-400">Error Details</h4>
              </div>
              <p className="text-xs text-destructive dark:text-red-300 font-mono break-all">
                {agent.data.error}
              </p>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
