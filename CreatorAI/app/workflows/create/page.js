"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useApiKeyContext } from "@/components/ApiKeyProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sparkles, Upload, FileText, Image, Video, Music, X,
  Loader2, CheckCircle2, AlertCircle, FileType, Eye, EyeOff, Scissors, Wand2, Share2, ShieldCheck
} from "lucide-react";
import toast from "react-hot-toast";

const EXAMPLE_WORKFLOWS = [
  {
    id: 'podcast-to-shorts',
    icon: <Scissors className="w-5 h-5" />,
    title: 'Podcast to Shorts',
    description: 'I recorded a 45-minute podcast episode with a guest founder about bootstrapping a SaaS to $1M ARR. Find the 5 most clip-worthy moments with timestamps, write a 3-second hook and caption for each, and turn them into vertical Shorts, Reels and TikToks.'
  },
  {
    id: 'youtube-launch-kit',
    icon: <Wand2 className="w-5 h-5" />,
    title: 'YouTube Video Launch Kit',
    description: 'I have the script and raw footage for a 12-minute tech review of a budget mirrorless camera. Match the script to the footage, flag retakes and gaps, then write 5 title options, 3 opening hooks, thumbnail ideas, a description with chapters and a pinned comment.'
  },
  {
    id: 'multi-platform-repurposing',
    icon: <Share2 className="w-5 h-5" />,
    title: 'Multi-Platform Repurposing',
    description: 'Repurpose my 10-minute "5 meal prep mistakes" cooking tutorial for every platform: a YouTube Short, an Instagram Reel, a TikTok, a LinkedIn post, an X thread and a newsletter section. Keep my casual voice and adapt length, format and CTA per platform.'
  },
  {
    id: 'sponsored-video-check',
    icon: <ShieldCheck className="w-5 h-5" />,
    title: 'Sponsored Video Check',
    description: 'My fitness vlog has a 60-second sponsor read for a protein brand. Check the script and footage for unsupported health claims, missing sponsor disclosure and brand voice issues, give a publish-readiness score, and suggest a smoother sponsor transition.'
  }
];

const DOCUMENT_EXTENSIONS = ['.pdf', '.docx', '.txt', '.md', '.rtf', '.csv', '.json'];

export default function CreateWorkflowPage() {
  const router = useRouter();
  const { ensureKey } = useApiKeyContext();
  const fileInputRef = useRef(null);
  const [brief, setBrief] = useState('');
  const [inputs, setInputs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [charCount, setCharCount] = useState(0);
  const [extractingFiles, setExtractingFiles] = useState({});
  const [expandedPreviews, setExpandedPreviews] = useState({});

  const handleBriefChange = (e) => {
    const value = e.target.value;
    setBrief(value);
    setCharCount(value.length);
  };

  const isDocumentFile = (fileName) => {
    const lowerName = fileName.toLowerCase();
    return DOCUMENT_EXTENSIONS.some(ext => lowerName.endsWith(ext));
  };

  const extractTextFromFile = async (file, endpoint = '/api/extract-text') => {
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (data.success) {
        return {
          text: data.text,
          wordCount: data.wordCount,
          charCount: data.charCount,
          fileType: data.fileType
        };
      } else {
        throw new Error(data.error || 'Failed to extract text');
      }
    } catch (error) {
      console.error('Text extraction error:', error);
      throw error;
    }
  };

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files);

    for (const file of files) {
      const fileId = Date.now() + Math.random();
      const fileName = file.name;
      const isDocument = isDocumentFile(fileName);

      // Determine file type
      let fileType = 'document';
      if (file.type.startsWith('image/')) fileType = 'image';
      else if (file.type.startsWith('video/')) fileType = 'video';
      else if (file.type.startsWith('audio/')) fileType = 'audio';

      // Documents are converted to text; video and audio footage is watched by
      // Gemini and turned into a timestamped footage log.
      const isFootage = fileType === 'video' || fileType === 'audio';
      if (isDocument || isFootage) {
        setExtractingFiles(prev => ({ ...prev, [fileId]: true }));

        // Add placeholder while extracting
        const placeholderInput = {
          id: fileId,
          type: fileType,
          fileName: file.name,
          mimeType: file.type,
          extracting: true,
          isFootage,
          extractedText: null,
          wordCount: 0,
          charCount: 0
        };
        setInputs(prev => [...prev, placeholderInput]);

        try {
          const extracted = await extractTextFromFile(file, isFootage ? '/api/creatorai/analyze-footage' : '/api/extract-text');

          // Update with extracted text
          setInputs(prev => prev.map(input =>
            input.id === fileId
              ? {
                  ...input,
                  extracting: false,
                  extractedText: extracted.text,
                  wordCount: extracted.wordCount,
                  charCount: extracted.charCount,
                  extractedFileType: extracted.fileType
                }
              : input
          ));

          toast.success(isFootage
            ? `Logged ${file.name}: transcript, shots and clip moments`
            : `Extracted ${extracted.wordCount.toLocaleString()} words from ${file.name}`);
        } catch (error) {
          // Update with error state
          setInputs(prev => prev.map(input =>
            input.id === fileId
              ? {
                  ...input,
                  extracting: false,
                  error: error.message || 'Failed to extract text'
                }
              : input
          ));
          toast.error(`Failed to extract text from ${file.name}`);
        } finally {
          setExtractingFiles(prev => {
            const updated = { ...prev };
            delete updated[fileId];
            return updated;
          });
        }
      } else {
        // For non-documents (images, videos, audio), just store as base64
        const reader = new FileReader();

        reader.onload = async (event) => {
          const base64Data = event.target.result.split(',')[1];

          const newInput = {
            id: fileId,
            type: fileType,
            fileName: file.name,
            mimeType: file.type,
            base64Data
          };

          setInputs(prev => [...prev, newInput]);
          toast.success(`${file.name} uploaded`);
        };

        reader.readAsDataURL(file);
      }
    }

    e.target.value = '';
  };

  const removeInput = (id) => {
    setInputs(prev => prev.filter(input => input.id !== id));
    setExpandedPreviews(prev => {
      const updated = { ...prev };
      delete updated[id];
      return updated;
    });
  };

  const togglePreview = (id) => {
    setExpandedPreviews(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const appendTextToBrief = (text) => {
    const newBrief = brief ? `${brief}\n\n---\n\n${text}` : text;
    setBrief(newBrief);
    setCharCount(newBrief.length);
    toast.success('Text appended to brief');
  };

  const handleExampleClick = (example) => {
    setBrief(example.description);
    setCharCount(example.description.length);
  };

  const handleGenerateWorkflow = async () => {
    if (!ensureKey()) return;

    if (!brief.trim()) {
      toast.error('Please describe your workflow');
      return;
    }

    // Check if any files are still extracting
    if (Object.keys(extractingFiles).length > 0) {
      toast.error('Please wait for file extraction to complete');
      return;
    }

    setLoading(true);
    try {
      // Prepare inputs with extracted text included
      const processedInputs = inputs.map(input => ({
        ...input,
        // Include extracted text in the input for the API
        content: input.extractedText || input.base64Data
      }));

      const response = await fetch('/api/creatorai/workflows/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          brief,
          inputs: processedInputs
        })
      });

      const data = await response.json();

      if (data.success) {
        toast.success('Workflow generated!');
        router.push(`/workflows/${data.workflow._id}`);
      } else {
        toast.error(data.error || 'Failed to generate workflow');
      }
    } catch (error) {
      toast.error('An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const getFileIcon = (input) => {
    if (input.extracting) return <Loader2 className="w-4 h-4 animate-spin" />;
    if (input.error) return <AlertCircle className="w-4 h-4 text-destructive" />;
    if (input.extractedText) return <CheckCircle2 className="w-4 h-4 text-brand-500" />;

    switch (input.type) {
      case 'image': return <Image className="w-4 h-4" />;
      case 'video': return <Video className="w-4 h-4" />;
      case 'audio': return <Music className="w-4 h-4" />;
      default: return <FileText className="w-4 h-4" />;
    }
  };

  const getFileExtension = (fileName) => {
    return fileName.split('.').pop()?.toUpperCase() || 'FILE';
  };

  return (
    <div className="min-h-screen relative">
      <div className="container mx-auto px-4 py-8 pt-24 relative z-10">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Sparkles className="w-10 h-10 text-brand-500 dark:text-brand-400" />
            <h1 className="text-5xl text-foreground dark:text-white">
              AI-Powered <span className="display-em">Content Workflow</span> Generator
            </h1>
          </div>
          <p className="text-foreground text-lg">
            Describe your content, and AI builds a workflow from script and footage to publish-ready posts
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 max-w-7xl mx-auto">
          {/* Left: Brief Input */}
          <div className="lg:col-span-2">
            <Card className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-slate-200/60 dark:border-slate-800">
              <CardHeader>
                <CardTitle className="text-foreground dark:text-white">Describe Your Content Project</CardTitle>
                <CardDescription className="text-foreground">
                  Tell CreatorAI what you recorded and where you want to publish. AI builds a workflow that organizes your assets, aligns script and footage, writes hooks and creates clips for each platform.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Brief Textarea */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-sm font-medium text-foreground">
                      Content Brief
                    </label>
                    <span className="text-xs text-muted-foreground">{charCount.toLocaleString()} characters</span>
                  </div>
                  <Textarea
                    value={brief}
                    onChange={handleBriefChange}
                    placeholder="I recorded a 20-minute YouTube video about budgeting for students. Turn it into 3 Shorts and an Instagram Reel with hooks, captions and a thumbnail idea. Paste the script or the footage transcript with timestamps below..."
                    className="min-h-[200px] max-h-[500px] resize-y bg-white/50 dark:bg-slate-800/50 border-slate-300 dark:border-slate-700 text-foreground dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:border-brand-500 focus:ring-brand-500"
                  />
                  <p className="text-xs text-muted-foreground mt-2">
                    Include: niche, target platforms, audience, runtime, people or sponsors on screen, and the script or transcript with timestamps
                  </p>
                </div>

                {/* File Uploads */}
                <div>
                  <div className="mb-3">
                    <label className="text-sm font-medium text-foreground">
                      Upload script and raw footage
                    </label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Scripts: PDF, Word, text, Markdown. Footage: video or audio up to 19 MB, watched and logged by AI.
                    </p>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.txt,.md,.rtf,.csv,.json,image/*,video/*,audio/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />

                  {/* Drag and Drop Zone */}
                  <div
                    className="border-2 border-dashed border-slate-300 dark:border-gray-700 rounded-lg p-6 text-center hover:border-brand-500 dark:hover:border-brand-500 transition-colors cursor-pointer mb-4"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.currentTarget.classList.add('border-brand-500', 'bg-brand-500/5');
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      e.currentTarget.classList.remove('border-brand-500', 'bg-brand-500/5');
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.currentTarget.classList.remove('border-brand-500', 'bg-brand-500/5');
                      const files = e.dataTransfer.files;
                      if (files.length > 0) {
                        const event = { target: { files, value: '' } };
                        handleFileUpload(event);
                      }
                    }}
                  >
                    <FileType className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
                    <p className="text-sm text-muted-foreground">
                      Drag & drop files here or click to browse
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Scripts are read as text; footage gets a timestamped transcript and shot log
                    </p>
                  </div>

                  {/* Uploaded Files List */}
                  {inputs.length > 0 && (
                    <div className="space-y-2">
                      {inputs.map((input) => (
                        <div
                          key={input.id}
                          className="bg-slate-100/80 dark:bg-gray-800/50 border border-slate-200 dark:border-gray-700 rounded-lg overflow-hidden"
                        >
                          {/* File Header */}
                          <div className="flex items-center gap-3 p-3">
                            <div className={`p-2 rounded-lg ${
                              input.error
                                ? 'bg-red-500/10'
                                : input.extractedText
                                  ? 'bg-brand-500/10'
                                  : 'bg-slate-200 dark:bg-gray-700'
                            }`}>
                              {getFileIcon(input)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">
                                {input.fileName}
                              </p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <Badge variant="outline" className="text-xs px-1.5 py-0">
                                  {getFileExtension(input.fileName)}
                                </Badge>
                                {input.extracting && (
                                  <span className="text-xs text-amber-700 dark:text-amber-400">{input.isFootage ? 'Watching footage...' : 'Extracting text...'}</span>
                                )}
                                {input.extractedText && (
                                  <span className="text-xs text-brand-500">
                                    {input.isFootage ? 'Footage log ready' : `${input.wordCount.toLocaleString()} words extracted`}
                                  </span>
                                )}
                                {input.error && (
                                  <span className="text-xs text-destructive">{input.error}</span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1">
                              {input.extractedText && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => togglePreview(input.id)}
                                    className="h-8 px-2 text-muted-foreground hover:text-foreground"
                                  >
                                    {expandedPreviews[input.id] ? (
                                      <EyeOff className="w-4 h-4" />
                                    ) : (
                                      <Eye className="w-4 h-4" />
                                    )}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => appendTextToBrief(input.extractedText)}
                                    className="h-8 px-2 text-brand-500 hover:text-brand-600 hover:bg-brand-500/10"
                                  >
                                    <span className="text-xs">Add to Brief</span>
                                  </Button>
                                </>
                              )}
                              <button
                                onClick={() => removeInput(input.id)}
                                className="p-1.5 text-muted-foreground hover:text-red-400 dark:hover:text-red-400 transition-colors"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* Extracted Text Preview */}
                          {input.extractedText && expandedPreviews[input.id] && (
                            <div className="border-t border-slate-200 dark:border-gray-700">
                              <ScrollArea className="h-40">
                                <pre className="p-3 text-xs text-muted-foreground whitespace-pre-wrap font-mono">
                                  {input.extractedText.slice(0, 2000)}
                                  {input.extractedText.length > 2000 && '...'}
                                </pre>
                              </ScrollArea>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Generate Button */}
                <Button
                  onClick={handleGenerateWorkflow}
                  disabled={loading || !brief.trim() || Object.keys(extractingFiles).length > 0}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow w-full h-14 text-lg font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                      Generating Workflow...
                    </>
                  ) : Object.keys(extractingFiles).length > 0 ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                      Extracting Text...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5 mr-2" />
                      Generate Workflow
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Right: Quick Examples */}
          <div>
            <Card className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-slate-200/60 dark:border-slate-800">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-brand-500 dark:text-brand-400" />
                  <CardTitle className="text-foreground dark:text-white">Quick Examples</CardTitle>
                </div>
                <CardDescription className="text-foreground">
                  Click to use these example workflows
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {EXAMPLE_WORKFLOWS.map((example) => (
                  <Card
                    key={example.id}
                    className="bg-white/50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:border-brand-500 cursor-pointer transition-all group hover:shadow-lg"
                    onClick={() => handleExampleClick(example)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-brand-500/10 rounded-lg text-brand-500 dark:text-brand-400 group-hover:bg-brand-500/20 transition-colors">
                          {example.icon}
                        </div>
                        <div className="flex-1">
                          <h3 className="font-semibold text-foreground dark:text-white mb-1">
                            {example.title}
                          </h3>
                          <p className="text-xs text-muted-foreground line-clamp-3">
                            {example.description}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
