'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  X, Image as ImageIcon, Eye, EyeOff, Download, Loader2, Copy, Type, MousePointer2, Square, Circle, Triangle,
  Star as StarIcon, Minus, MoveRight, Smile, Upload, Undo2, Redo2, Trash2, CopyPlus, Lock, Unlock,
  AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal,
  BringToFront, SendToBack, ArrowUp, ArrowDown, Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, CaseUpper,
  RotateCcw, RotateCw, FlipHorizontal2, FlipVertical2, Lightbulb, Layers, Shapes, Sparkles, SlidersHorizontal, Crop, Send,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { StudioImagePanel, StudioSelect, StudioSlider, uploadStudioImage } from './StudioControls';

const PhotoCanvas = dynamic(() => import('./photo/PhotoCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex items-center gap-2 text-muted-foreground text-sm"><Loader2 className="w-4 h-4 animate-spin" /> Loading canvas...</div>
  ),
});

const CANVAS_SIZES = {
  '16:9': { width: 1280, height: 720, label: 'YouTube thumbnail' },
  '9:16': { width: 1080, height: 1920, label: 'Shorts / Reels / TikTok' },
  '1:1': { width: 1080, height: 1080, label: 'Square post' },
  '4:5': { width: 1080, height: 1350, label: 'Portrait post' },
};

const FONTS = [
  { id: 'Anton', label: 'Anton', google: 'Anton' },
  { id: 'Bebas Neue', label: 'Bebas Neue', google: 'Bebas+Neue' },
  { id: 'Montserrat', label: 'Montserrat', google: 'Montserrat:ital,wght@0,400;0,700;0,900;1,700' },
  { id: 'Poppins', label: 'Poppins', google: 'Poppins:ital,wght@0,400;0,700;0,900;1,700' },
  { id: 'Oswald', label: 'Oswald', google: 'Oswald:wght@400;700' },
  { id: 'Bangers', label: 'Bangers', google: 'Bangers' },
  { id: 'Permanent Marker', label: 'Permanent Marker', google: 'Permanent+Marker' },
  { id: 'Lobster', label: 'Lobster', google: 'Lobster' },
  { id: 'Playfair Display', label: 'Playfair Display', google: 'Playfair+Display:ital,wght@0,400;0,700;1,700' },
  { id: 'Inter', label: 'Inter', google: 'Inter:wght@400;700;900' },
  { id: 'Impact', label: 'Impact (system)' },
  { id: 'Georgia', label: 'Georgia (system)' },
];

const STICKERS = ['🔥', '😱', '🤯', '😂', '👀', '💰', '🚀', '💡', '⭐', '✅', '❌', '⚠️', '👉', '👇', '❤️', '💯', '🎯', '📈', '📉', '🏆', '⚡', '🎉', '🤔', '👍'];

const SHAPES = [
  { type: 'rect', label: 'Rectangle', icon: Square },
  { type: 'ellipse', label: 'Ellipse', icon: Circle },
  { type: 'triangle', label: 'Triangle', icon: Triangle },
  { type: 'star', label: 'Star', icon: StarIcon },
  { type: 'line', label: 'Line', icon: Minus },
  { type: 'arrow', label: 'Arrow', icon: MoveRight },
];

const DEFAULT_ADJUSTMENTS = { brightness: 0, contrast: 0, saturation: 0, hue: 0, blur: 0, grayscale: false, sepia: false };
const FILTER_PRESETS = [
  { id: 'original', label: 'Original', values: DEFAULT_ADJUSTMENTS },
  { id: 'vivid', label: 'Vivid', values: { ...DEFAULT_ADJUSTMENTS, saturation: 40, contrast: 15 } },
  { id: 'bright', label: 'Bright', values: { ...DEFAULT_ADJUSTMENTS, brightness: 15, saturation: 15 } },
  { id: 'warm', label: 'Warm', values: { ...DEFAULT_ADJUSTMENTS, hue: -12, saturation: 20 } },
  { id: 'cool', label: 'Cool', values: { ...DEFAULT_ADJUSTMENTS, hue: 18, saturation: 10 } },
  { id: 'dramatic', label: 'Dramatic', values: { ...DEFAULT_ADJUSTMENTS, contrast: 40, brightness: -8, saturation: 20 } },
  { id: 'mono', label: 'Mono', values: { ...DEFAULT_ADJUSTMENTS, grayscale: true, contrast: 20 } },
  { id: 'vintage', label: 'Vintage', values: { ...DEFAULT_ADJUSTMENTS, sepia: true, contrast: -10, brightness: 5 } },
];
const PRESET_PREVIEW_CSS = {
  original: 'none', vivid: 'saturate(1.4) contrast(1.15)', bright: 'brightness(1.15) saturate(1.15)', warm: 'hue-rotate(-12deg) saturate(1.2)',
  cool: 'hue-rotate(18deg) saturate(1.1)', dramatic: 'contrast(1.4) brightness(0.92) saturate(1.2)', mono: 'grayscale(1) contrast(1.2)', vintage: 'sepia(1) contrast(0.9) brightness(1.05)',
};

const uid = () => `el-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function emptyProject(node) {
  const result = node?.data?.result || {};
  const concept = result.thumbnails?.[0];
  const aspect = CANVAS_SIZES[concept?.aspectRatio] ? concept.aspectRatio : '16:9';
  const { width, height } = CANVAS_SIZES[aspect];
  const elements = [];
  if (concept?.textOverlay) {
    elements.push(makeText(width, height, concept.textOverlay, { y: Math.round(height * 0.68) }));
  }
  return {
    version: 2,
    aspectRatio: aspect,
    width,
    height,
    background: { color: '#111827', imageUrl: null, zoom: 1, offsetX: 0, offsetY: 0, rotation: 0, flipX: false, flipY: false, adjustments: DEFAULT_ADJUSTMENTS },
    elements,
    conceptIndex: concept ? 0 : null,
  };
}

function makeText(width, height, text = 'Your headline', overrides = {}) {
  const fontSize = Math.round(width * 0.09);
  return {
    id: uid(), type: 'text', name: 'Text', text,
    x: Math.round(width * 0.1), y: Math.round(height * 0.4), width: Math.round(width * 0.8), height: fontSize,
    rotation: 0, opacity: 1, visible: true, locked: false,
    fontFamily: 'Anton', fontSize, bold: false, italic: false, underline: false, uppercase: true,
    align: 'center', letterSpacing: 0, lineHeight: 1.05,
    fill: '#FFFFFF', stroke: '#000000', strokeWidth: Math.round(fontSize * 0.08), shadow: true, background: false, backgroundColor: '#000000',
    ...overrides,
  };
}

function makeShape(type, width, height) {
  const size = Math.round(Math.min(width, height) * 0.3);
  const isLine = type === 'line' || type === 'arrow';
  return {
    id: uid(), type, name: SHAPES.find((s) => s.type === type)?.label || 'Shape',
    x: Math.round(width / 2 - (isLine ? size : size / 2)), y: Math.round(height / 2 - (isLine ? 20 : size / 2)),
    width: isLine ? size * 2 : size, height: isLine ? 40 : size,
    rotation: 0, opacity: 1, visible: true, locked: false,
    fill: type === 'star' ? '#FACC15' : '#7c8cff', stroke: isLine ? '#FFFFFF' : '', strokeWidth: isLine ? 10 : 0, cornerRadius: type === 'rect' ? 16 : 0,
  };
}

function makeSticker(emoji, width, height) {
  const size = Math.round(Math.min(width, height) * 0.22);
  return {
    id: uid(), type: 'sticker', name: `Sticker ${emoji}`, text: emoji,
    x: Math.round(width / 2 - size / 2), y: Math.round(height / 2 - size / 2), width: size, height: size,
    rotation: 0, opacity: 1, visible: true, locked: false,
  };
}

function makeImage(src, width, height) {
  const w = Math.round(width * 0.35);
  return {
    id: uid(), type: 'image', name: 'Image', src,
    x: Math.round(width / 2 - w / 2), y: Math.round(height / 2 - w / 2), width: w, height: w,
    rotation: 0, opacity: 1, visible: true, locked: false,
  };
}

const ELEMENT_ICONS = { text: Type, rect: Square, ellipse: Circle, triangle: Triangle, star: StarIcon, line: Minus, arrow: MoveRight, sticker: Smile, image: ImageIcon };

function NumberField({ label, value, onChange, step = 1, suffix }) {
  return (
    <label className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2 h-8 text-xs">
      <span className="text-muted-foreground w-4 shrink-0">{label}</span>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? Math.round(value * 10) / 10 : 0}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full min-w-0 bg-transparent text-foreground outline-none"
      />
      {suffix && <span className="text-muted-foreground">{suffix}</span>}
    </label>
  );
}

function ColorField({ label, value, onChange, allowNone = false }) {
  return (
    <label className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 h-9 text-xs">
      <span className="font-medium text-foreground">{label}</span>
      <span className="ml-auto font-mono text-muted-foreground">{value || 'none'}</span>
      {allowNone && value && (
        <button type="button" className="text-muted-foreground hover:text-foreground" onClick={(e) => { e.preventDefault(); onChange(''); }}>×</button>
      )}
      <input type="color" value={value || '#000000'} onChange={(e) => onChange(e.target.value)} className="h-6 w-8 bg-transparent cursor-pointer" />
    </label>
  );
}

function ToolButton({ title, active, onClick, children, disabled, shortcut }) {
  return (
    <button
      type="button"
      title={shortcut ? `${title} (${shortcut})` : title}
      disabled={disabled}
      onClick={onClick}
      className={`h-8 w-8 rounded-md flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${active ? 'bg-primary text-primary-foreground hover:bg-primary/90 btn-glow' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
    >
      {children}
    </button>
  );
}

const isTyping = (target) => ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName) || target?.isContentEditable;

export default function PhotoStudio({ isOpen, onClose, workflow, node, onNodeDataChange, onOpenDetails }) {
  const workflowId = workflow?._id;
  const result = node?.data?.result || {};
  const concepts = Array.isArray(result.thumbnails) ? result.thumbnails : [];
  const [project, setProject] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [panelKey, setPanelKey] = useState(0);
  const [saveState, setSaveState] = useState('saved');
  const [fontsVersion, setFontsVersion] = useState(0);
  const [leftTab, setLeftTab] = useState('layers');
  const [dragLayerId, setDragLayerId] = useState(null);
  const [openMenu, setOpenMenu] = useState(null); // 'shapes' | 'stickers'
  const [aiInstruction, setAiInstruction] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const history = useRef({ undo: [], redo: [] });
  const [historySize, setHistorySize] = useState({ undo: 0, redo: 0 });
  // Mirror the history stacks into state once the update has run, for the toolbar buttons
  const syncHistorySize = () => queueMicrotask(() => setHistorySize({ undo: history.current.undo.length, redo: history.current.redo.length }));
  const saveTimer = useRef(null);
  const loadedNodeId = useRef(null);
  const canvasApi = useRef(null);
  const fileInputRef = useRef(null);

  // Load Google Fonts once
  useEffect(() => {
    if (!isOpen || document.getElementById('creatorai-studio-fonts')) return;
    const link = document.createElement('link');
    link.id = 'creatorai-studio-fonts';
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${FONTS.filter((f) => f.google).map((f) => `family=${f.google}`).join('&')}&display=swap`;
    document.head.appendChild(link);
    link.onload = () => {
      document.fonts.ready.then(() => setFontsVersion((v) => v + 1));
    };
  }, [isOpen]);

  const nodeRef = useRef(node);
  useEffect(() => {
    nodeRef.current = node;
  }, [node]);

  useEffect(() => {
    if (!isOpen || !node || loadedNodeId.current === node.id) return;
    loadedNodeId.current = node.id;
    const saved = node.data?.studio;
    setProject(saved?.version === 2 ? saved : emptyProject(node));
    history.current = { undo: [], redo: [] };
    setHistorySize({ undo: 0, redo: 0 });
    setSelectedId(null);
    setPanelKey((k) => k + 1);
  }, [isOpen, node]);

  useEffect(() => {
    if (!isOpen) loadedNodeId.current = null;
  }, [isOpen]);

  const persist = useCallback((next) => {
    const currentNode = nodeRef.current;
    if (!workflowId || !currentNode) return;
    setSaveState('saving');
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        const res = await fetch('/api/creatorai/workflows/studio', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workflowId, nodeId: currentNode.id, studio: next }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        onNodeDataChange?.(currentNode.id, { studio: data.studio });
        setSaveState('saved');
      } catch (error) {
        setSaveState('error');
        toast.error(`Could not save the design: ${error.message}`);
      }
    }, 900);
  }, [workflowId, onNodeDataChange]);

  // Every change goes through commit, so undo/redo and saving work everywhere
  const commit = useCallback((updater) => {
    setProject((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next === prev) return prev;
      history.current.undo.push(prev);
      if (history.current.undo.length > 80) history.current.undo.shift();
      history.current.redo = [];
      persist(next);
      return next;
    });
    syncHistorySize();
  }, [persist]);

  const undo = useCallback(() => {
    const previous = history.current.undo.pop();
    if (!previous) return;
    setProject((current) => { history.current.redo.push(current); persist(previous); return previous; });
    syncHistorySize();
  }, [persist]);

  const redo = useCallback(() => {
    const next = history.current.redo.pop();
    if (!next) return;
    setProject((current) => { history.current.undo.push(current); persist(next); return next; });
    syncHistorySize();
  }, [persist]);

  const updateElement = useCallback((id, patch) => {
    commit((prev) => ({ ...prev, elements: prev.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)) }));
  }, [commit]);

  // Live update while dragging sliders without pushing 100 entries to undo stack or saving on every pixel
  const updateElementLive = useCallback((id, patch) => {
    setProject((prev) => ({ ...prev, elements: prev.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)) }));
  }, []);

  const updateBackground = useCallback((patch) => {
    commit((prev) => ({ ...prev, background: { ...prev.background, ...patch } }));
  }, [commit]);

  const updateBackgroundLive = useCallback((patch) => {
    setProject((prev) => ({ ...prev, background: { ...prev.background, ...patch } }));
  }, []);

  const runAiEdit = async () => {
    if (!aiInstruction.trim() || !project || aiBusy) return;
    setAiBusy(true);
    try {
      const response = await fetch('/api/creatorai/generate-image', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiInstruction.trim().slice(0, 2000),
          aspectRatio: project.aspectRatio, count: 1,
          sourceImageUrl: project.background.imageUrl || undefined, workflowId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'AI image edit failed');
      setAiResult(data.imageUrl);
      setAiInstruction('');
      toast.success('Image ready. Apply it to the canvas when you like it.');
    } catch (error) {
      toast.error(error.message || 'AI image edit failed');
    } finally {
      setAiBusy(false);
    }
  };

  const addElement = useCallback((element) => {
    commit((prev) => ({ ...prev, elements: [...prev.elements, element] }));
    setSelectedId(element.id);
    setLeftTab('layers');
  }, [commit]);

  const selected = project?.elements.find((el) => el.id === selectedId) || null;

  const deleteSelected = useCallback(() => {
    if (!selectedId || selectedId === 'background') return;
    commit((prev) => ({ ...prev, elements: prev.elements.filter((el) => el.id !== selectedId) }));
    setSelectedId(null);
  }, [selectedId, commit]);

  const duplicateSelected = useCallback(() => {
    if (!selected) return;
    const copy = { ...selected, id: uid(), name: `${selected.name} copy`, x: selected.x + 24, y: selected.y + 24, locked: false };
    commit((prev) => {
      const index = prev.elements.findIndex((el) => el.id === selected.id);
      const elements = [...prev.elements];
      elements.splice(index + 1, 0, copy);
      return { ...prev, elements };
    });
    setSelectedId(copy.id);
  }, [selected, commit]);

  const reorder = (id, mode) => {
    commit((prev) => {
      const elements = [...prev.elements];
      const index = elements.findIndex((el) => el.id === id);
      if (index === -1) return prev;
      const [item] = elements.splice(index, 1);
      const target = { front: elements.length, back: 0, up: Math.min(elements.length, index + 1), down: Math.max(0, index - 1) }[mode];
      elements.splice(target, 0, item);
      return { ...prev, elements };
    });
  };

  const moveLayerTo = (id, targetId) => {
    if (!id || id === targetId) return;
    commit((prev) => {
      const elements = [...prev.elements];
      const from = elements.findIndex((el) => el.id === id);
      const [item] = elements.splice(from, 1);
      const to = elements.findIndex((el) => el.id === targetId);
      elements.splice(to + 1, 0, item); // layers list is shown top-first
      return { ...prev, elements };
    });
  };

  const shortcutsRef = useRef({});
  useEffect(() => {
    shortcutsRef.current = { redo, undo, duplicateSelected, deleteSelected, setSelectedId, addElement, project, selected, updateElement };
  }, [redo, undo, duplicateSelected, deleteSelected, setSelectedId, addElement, project, selected, updateElement]);

  // Keyboard shortcuts, attached once per studio open session
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (isTyping(e.target)) return;
      const {
        redo: r, undo: u, duplicateSelected: dup, deleteSelected: del,
        setSelectedId: setSel, addElement: addEl, project: proj,
        selected: sel, updateElement: updEl,
      } = shortcutsRef.current;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? r() : u(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); r(); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); dup(); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); del(); return; }
      if (e.key === 'Escape') { setSel(null); return; }
      if (!mod && e.key.toLowerCase() === 't' && proj) { addEl(makeText(proj.width, proj.height)); return; }
      if (sel && !sel.locked && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        updEl(sel.id, { x: sel.x + dx, y: sel.y + dy });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  const setCanvasSize = (aspect) => {
    const { width, height } = CANVAS_SIZES[aspect];
    commit((prev) => {
      // Keep elements in the same relative place on the new canvas
      const sx = width / prev.width;
      const sy = height / prev.height;
      return {
        ...prev,
        aspectRatio: aspect,
        width,
        height,
        elements: prev.elements.map((el) => ({ ...el, x: Math.round(el.x * sx), y: Math.round(el.y * sy) })),
      };
    });
  };

  const applyConcept = (concept, index) => {
    const aspect = CANVAS_SIZES[concept.aspectRatio] ? concept.aspectRatio : project.aspectRatio;
    const { width, height } = CANVAS_SIZES[aspect];
    commit((prev) => {
      const firstText = prev.elements.find((el) => el.type === 'text');
      const elements = firstText
        ? prev.elements.map((el) => (el.id === firstText.id ? { ...el, text: concept.textOverlay || el.text } : el))
        : [...prev.elements, makeText(width, height, concept.textOverlay || 'Your headline', { y: Math.round(height * 0.68) })];
      return { ...prev, aspectRatio: aspect, width, height, elements, conceptIndex: index };
    });
    setSelectedId('background');
    setPanelKey((k) => k + 1);
  };

  const uploadAsElement = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const url = await uploadStudioImage(file);
      addElement(makeImage(url, project.width, project.height));
      toast.success('Image added');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const exportPng = () => {
    const url = canvasApi.current?.exportPng();
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = `thumbnail_${project.width}x${project.height}_${Date.now()}.png`;
    link.click();
    toast.success(`Exported ${project.width}x${project.height} PNG`);
  };

  if (!isOpen) return null;

  const concept = project?.conceptIndex != null ? concepts[project.conceptIndex] : null;
  const background = project?.background;
  const canAlign = !!selected && !selected.locked;

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      {/* Header */}
      <div className="h-14 shrink-0 border-b border-border bg-card/80 backdrop-blur-xl flex items-center gap-3 px-4">
        <Button variant="ghost" size="sm" onClick={onClose} className="h-8 px-2"><X className="w-4 h-4 mr-1" /> Close</Button>
        <div className="h-6 w-px bg-border" />
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-brand-500/10"><ImageIcon className="w-4 h-4 text-brand-500" /></div>
          <span className="text-sm font-semibold text-foreground">Photo Studio</span>
          <Badge variant="outline" className="text-[10px] border-brand-500/40 text-brand-600 dark:text-brand-400">
            {saveState === 'saving' ? 'Saving...' : saveState === 'error' ? 'Not saved' : 'Saved'}
          </Badge>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenDetails?.(node.id)}>
            <Eye className="w-3.5 h-3.5 mr-1.5" /> Agent output
          </Button>
          <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow h-8 text-xs" onClick={exportPng} disabled={!project}>
            <Download className="w-3.5 h-3.5 mr-1.5" /> Export PNG
          </Button>
        </div>
      </div>

      {!project ? (
        <div className="flex-1 flex items-center justify-center text-muted-foreground gap-2"><Loader2 className="w-5 h-5 animate-spin" /> Loading studio...</div>
      ) : (
        <div className="flex-1 min-h-0 flex">
          {/* Left: layers and ideas */}
          <aside className="w-64 shrink-0 border-r border-border bg-card/40 flex flex-col min-h-0">
            <Tabs value={leftTab} onValueChange={setLeftTab} className="flex flex-col min-h-0 flex-1">
              <TabsList className="grid grid-cols-2 m-3 mb-2">
                <TabsTrigger value="layers" className="text-xs"><Layers className="w-3.5 h-3.5 mr-1" /> Layers</TabsTrigger>
                <TabsTrigger value="ideas" className="text-xs"><Lightbulb className="w-3.5 h-3.5 mr-1" /> Ideas</TabsTrigger>
              </TabsList>

              <TabsContent value="layers" className="flex-1 overflow-y-auto px-2 pb-3 mt-0 space-y-0.5">
                {[...project.elements].reverse().map((el) => {
                  const Icon = ELEMENT_ICONS[el.type] || Square;
                  return (
                    <div
                      key={el.id}
                      draggable
                      onDragStart={() => setDragLayerId(el.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => { moveLayerTo(dragLayerId, el.id); setDragLayerId(null); }}
                      onClick={() => setSelectedId(el.id)}
                      className={`group flex items-center gap-2 rounded-md px-2 h-8 text-xs cursor-pointer ${selectedId === el.id ? 'bg-brand-500/15 text-foreground' : 'text-muted-foreground hover:bg-muted/60'} ${dragLayerId === el.id ? 'opacity-50' : ''}`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className={`truncate flex-1 ${el.visible === false ? 'line-through opacity-60' : ''}`}>
                        {el.type === 'text' ? el.text?.split('\n')[0] || 'Text' : el.name}
                      </span>
                      <button type="button" title={el.locked ? 'Unlock' : 'Lock'} onClick={(e) => { e.stopPropagation(); updateElement(el.id, { locked: !el.locked }); }} className={`${el.locked ? '' : 'opacity-0 group-hover:opacity-100'} hover:text-foreground`}>
                        {el.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      </button>
                      <button type="button" title={el.visible === false ? 'Show' : 'Hide'} onClick={(e) => { e.stopPropagation(); updateElement(el.id, { visible: el.visible === false }); }} className={`${el.visible === false ? '' : 'opacity-0 group-hover:opacity-100'} hover:text-foreground`}>
                        {el.visible === false ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      </button>
                    </div>
                  );
                })}
                <div
                  onClick={() => setSelectedId('background')}
                  className={`flex items-center gap-2 rounded-md px-2 h-8 text-xs cursor-pointer ${selectedId === 'background' ? 'bg-brand-500/15 text-foreground' : 'text-muted-foreground hover:bg-muted/60'}`}
                >
                  <ImageIcon className="w-3.5 h-3.5" /> <span className="flex-1">Background</span> <Lock className="w-3 h-3 opacity-50" />
                </div>
                <p className="text-[10px] text-muted-foreground px-2 pt-3 leading-relaxed">
                  Drag layers to reorder. Double-click text on the canvas to edit it. Shortcuts: T text, Del delete, Ctrl+D duplicate, Ctrl+Z undo, arrows nudge.
                </p>
              </TabsContent>

              <TabsContent value="ideas" className="flex-1 overflow-y-auto px-3 pb-3 mt-0 space-y-4">
                <section className="space-y-2">
                  <h4 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Thumbnail concepts</h4>
                  {concepts.length === 0 && <p className="text-xs text-muted-foreground">Run the Thumbnail Designer to get AI concepts.</p>}
                  {concepts.map((item, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => applyConcept(item, index)}
                      className={`w-full text-left rounded-lg p-2.5 transition-colors ${project.conceptIndex === index ? 'bg-brand-500/10 ring-1 ring-brand-500/40' : 'bg-muted/30 hover:bg-muted/60'}`}
                    >
                      <div className="text-xs font-semibold text-foreground">{item.concept}</div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">“{item.textOverlay}” · {item.aspectRatio}</div>
                      {item.why && <div className="text-[10px] text-muted-foreground mt-1 line-clamp-2">{item.why}</div>}
                    </button>
                  ))}
                </section>
                {result.titleOptions?.length > 0 && (
                  <section className="space-y-2">
                    <h4 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Title options</h4>
                    {result.titleOptions.map((title) => (
                      <button key={title} type="button" onClick={() => { navigator.clipboard.writeText(title); toast.success('Title copied'); }} className="w-full flex items-start gap-2 rounded-lg p-2 text-left text-xs text-foreground bg-muted/30 hover:bg-muted/60">
                        <Copy className="w-3 h-3 mt-0.5 shrink-0 text-muted-foreground" /><span>{title}</span>
                      </button>
                    ))}
                  </section>
                )}
                {result.colorPalette?.length > 0 && (
                  <section className="space-y-2">
                    <h4 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Palette</h4>
                    <div className="flex flex-wrap gap-2">
                      {result.colorPalette.filter((c) => /^#[0-9a-f]{3,8}$/i.test(c)).map((color) => (
                        <button
                          key={color}
                          type="button"
                          title={selected ? `Apply ${color} to selection` : color}
                          onClick={() => {
                            if (selected?.type === 'text') updateElement(selected.id, { fill: color });
                            else if (selected && !['line', 'arrow', 'sticker', 'image'].includes(selected.type)) updateElement(selected.id, { fill: color });
                            else if (selected) updateElement(selected.id, { stroke: color });
                            else updateBackground({ color });
                          }}
                          className="w-8 h-8 rounded-lg border border-border"
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                  </section>
                )}
              </TabsContent>
            </Tabs>
          </aside>

          {/* Center: toolbar and canvas */}
          <main className="flex-1 min-w-0 flex flex-col bg-muted/20">
            <div className="shrink-0 flex justify-center pt-3">
              <div className="flex items-center gap-0.5 rounded-xl border border-border bg-card/90 backdrop-blur px-1.5 py-1 shadow-lg">
                <ToolButton title="Select" shortcut="Esc" active={!selected} onClick={() => setSelectedId(null)}><MousePointer2 className="w-4 h-4" /></ToolButton>
                <ToolButton title="Text" shortcut="T" onClick={() => addElement(makeText(project.width, project.height))}><Type className="w-4 h-4" /></ToolButton>
                <Popover open={openMenu === 'shapes'} onOpenChange={(open) => setOpenMenu(open ? 'shapes' : null)}>
                  <PopoverTrigger asChild>
                    <button type="button" title="Shapes" className="h-8 w-8 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted"><Shapes className="w-4 h-4" /></button>
                  </PopoverTrigger>
                  <PopoverContent className="w-48 p-1.5" align="center">
                    {SHAPES.map(({ type, label, icon: Icon }) => (
                      <button key={type} type="button" onClick={() => { addElement(makeShape(type, project.width, project.height)); setOpenMenu(null); }} className="w-full flex items-center gap-2 rounded-md px-2 h-8 text-xs hover:bg-muted">
                        <Icon className="w-3.5 h-3.5" /> {label}
                      </button>
                    ))}
                  </PopoverContent>
                </Popover>
                <Popover open={openMenu === 'stickers'} onOpenChange={(open) => setOpenMenu(open ? 'stickers' : null)}>
                  <PopoverTrigger asChild>
                    <button type="button" title="Stickers" className="h-8 w-8 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted"><Smile className="w-4 h-4" /></button>
                  </PopoverTrigger>
                  <PopoverContent className="w-56 p-2" align="center">
                    <div className="grid grid-cols-6 gap-1">
                      {STICKERS.map((emoji) => (
                        <button key={emoji} type="button" onClick={() => { addElement(makeSticker(emoji, project.width, project.height)); setOpenMenu(null); }} className="h-8 rounded-md text-lg hover:bg-muted">{emoji}</button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
                <ToolButton title="Add image" onClick={() => fileInputRef.current?.click()}><Upload className="w-4 h-4" /></ToolButton>
                <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={uploadAsElement} />
                <ToolButton title="AI background image" onClick={() => setSelectedId('background')}><Sparkles className="w-4 h-4" /></ToolButton>
                <div className="w-px h-5 bg-border mx-1" />
                <ToolButton title="Align left" disabled={!canAlign} onClick={() => canvasApi.current?.align('left')}><AlignStartVertical className="w-4 h-4" /></ToolButton>
                <ToolButton title="Align horizontal center" disabled={!canAlign} onClick={() => canvasApi.current?.align('center')}><AlignCenterVertical className="w-4 h-4" /></ToolButton>
                <ToolButton title="Align right" disabled={!canAlign} onClick={() => canvasApi.current?.align('right')}><AlignEndVertical className="w-4 h-4" /></ToolButton>
                <ToolButton title="Align top" disabled={!canAlign} onClick={() => canvasApi.current?.align('top')}><AlignStartHorizontal className="w-4 h-4" /></ToolButton>
                <ToolButton title="Align vertical middle" disabled={!canAlign} onClick={() => canvasApi.current?.align('middle')}><AlignCenterHorizontal className="w-4 h-4" /></ToolButton>
                <ToolButton title="Align bottom" disabled={!canAlign} onClick={() => canvasApi.current?.align('bottom')}><AlignEndHorizontal className="w-4 h-4" /></ToolButton>
                <div className="w-px h-5 bg-border mx-1" />
                <ToolButton title="Bring to front" disabled={!selected} onClick={() => reorder(selected.id, 'front')}><BringToFront className="w-4 h-4" /></ToolButton>
                <ToolButton title="Send to back" disabled={!selected} onClick={() => reorder(selected.id, 'back')}><SendToBack className="w-4 h-4" /></ToolButton>
                <ToolButton title="Duplicate" shortcut="Ctrl+D" disabled={!selected} onClick={duplicateSelected}><CopyPlus className="w-4 h-4" /></ToolButton>
                <ToolButton title="Delete" shortcut="Del" disabled={!selected} onClick={deleteSelected}><Trash2 className="w-4 h-4" /></ToolButton>
                <div className="w-px h-5 bg-border mx-1" />
                <ToolButton title="Undo" shortcut="Ctrl+Z" disabled={!historySize.undo} onClick={undo}><Undo2 className="w-4 h-4" /></ToolButton>
                <ToolButton title="Redo" shortcut="Ctrl+Shift+Z" disabled={!historySize.redo} onClick={redo}><Redo2 className="w-4 h-4" /></ToolButton>
              </div>
            </div>

            <div className="flex-1 min-h-0 p-4">
              <PhotoCanvas
                width={project.width}
                height={project.height}
                background={background}
                elements={project.elements}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onChangeElement={updateElement}
                onChangeBackground={updateBackground}
                apiRef={canvasApi}
                fontsVersion={fontsVersion}
              />
            </div>
            <div className="shrink-0 pb-2 text-center text-[11px] text-muted-foreground">
              {project.width}x{project.height} · {CANVAS_SIZES[project.aspectRatio]?.label}{concept ? ` · concept: ${concept.concept}` : ''}
            </div>
            <div className="shrink-0 border-t border-border/80 bg-muted/[0.16] p-3">
              <div className="mb-2 flex items-center justify-between gap-3 text-xs"><span className="flex items-center gap-2 font-medium"><Sparkles className="h-3.5 w-3.5 text-brand-500" /> AI-assisted image editing</span><span className="tabular-nums text-muted-foreground">{aiInstruction.length.toLocaleString()} / 2,000</span></div>
              {aiResult && <button type="button" onClick={() => { updateBackground({ imageUrl: aiResult }); setAiResult(null); }} className="flex items-center gap-2 text-xs text-brand-500"><img src={aiResult} alt="AI edit preview" className="h-12 w-12 rounded object-cover" /> Apply generated image to canvas</button>}
              <div className="group mt-2 flex items-end gap-2 rounded-2xl border border-border bg-background p-2 shadow-sm transition-[border-color,box-shadow] focus-within:border-brand-500/65 focus-within:shadow-[0_0_0_3px_rgba(99,102,241,0.12)]">
                <Textarea value={aiInstruction} onChange={(event) => setAiInstruction(event.target.value)} maxLength={2000} placeholder={project.background.imageUrl ? 'Describe the changes you want to make…' : 'Describe the image you want to create…'} className="min-h-12 max-h-32 resize-none border-0 bg-transparent px-2 py-2 text-sm shadow-none placeholder:text-muted-foreground/80 focus-visible:ring-0" />
                <Button size="icon" onClick={runAiEdit} disabled={aiBusy || !aiInstruction.trim()} className="mb-0.5 size-10 shrink-0 rounded-xl bg-brand-500 text-white shadow-[0_8px_20px_-8px_rgba(99,102,241,.8)] hover:bg-brand-600 disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none" aria-label="Generate image edit">{aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</Button>
              </div>
            </div>
          </main>

          {/* Right: properties */}
          <aside className="w-80 shrink-0 border-l border-border bg-card/40 overflow-y-auto p-4 space-y-5">
            {selected ? (
              <>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-foreground">{selected.type === 'text' ? 'Text' : selected.name}</h3>
                  <div className="flex gap-0.5">
                    <ToolButton title="Bring forward" onClick={() => reorder(selected.id, 'up')}><ArrowUp className="w-3.5 h-3.5" /></ToolButton>
                    <ToolButton title="Send backward" onClick={() => reorder(selected.id, 'down')}><ArrowDown className="w-3.5 h-3.5" /></ToolButton>
                    <ToolButton title={selected.locked ? 'Unlock' : 'Lock'} onClick={() => updateElement(selected.id, { locked: !selected.locked })}>{selected.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}</ToolButton>
                  </div>
                </div>

                <section className="space-y-2">
                  <h4 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Position & size</h4>
                  <div className="grid grid-cols-2 gap-2">
                    <NumberField label="X" value={selected.x} onChange={(x) => updateElement(selected.id, { x })} />
                    <NumberField label="Y" value={selected.y} onChange={(y) => updateElement(selected.id, { y })} />
                    <NumberField label="W" value={selected.width} onChange={(width) => updateElement(selected.id, { width: Math.max(10, width) })} />
                    {selected.type !== 'text' && <NumberField label="H" value={selected.height} onChange={(height) => updateElement(selected.id, { height: Math.max(10, height) })} />}
                    <NumberField label="R" value={selected.rotation || 0} suffix="°" onChange={(rotation) => updateElement(selected.id, { rotation })} />
                  </div>
                  <StudioSlider label="Opacity" value={Math.round((selected.opacity ?? 1) * 100)} min={0} max={100} unit="%" onChange={(v) => updateElementLive(selected.id, { opacity: v / 100 })} onChangeEnd={(v) => updateElement(selected.id, { opacity: v / 100 })} />
                </section>

                {selected.type === 'text' && (
                  <section className="space-y-3">
                    <h4 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Typography</h4>
                    <Textarea value={selected.text} onChange={(e) => updateElement(selected.id, { text: e.target.value })} className="text-sm min-h-[64px]" />
                    <label className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 h-9 text-xs">
                      <span className="font-medium text-foreground shrink-0">Font</span>
                      <select value={selected.fontFamily} onChange={(e) => updateElement(selected.id, { fontFamily: e.target.value })} className="flex-1 bg-transparent text-right outline-none cursor-pointer" style={{ fontFamily: selected.fontFamily }}>
                        {FONTS.map((f) => <option key={f.id} value={f.id} className="bg-background text-foreground">{f.label}</option>)}
                      </select>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <NumberField label="Aa" value={selected.fontSize} onChange={(fontSize) => updateElement(selected.id, { fontSize: Math.max(6, fontSize) })} suffix="px" />
                      <NumberField label="↔" value={selected.letterSpacing || 0} onChange={(letterSpacing) => updateElement(selected.id, { letterSpacing })} />
                    </div>
                    <div className="flex items-center gap-1 flex-wrap">
                      <ToolButton title="Bold" active={selected.bold} onClick={() => updateElement(selected.id, { bold: !selected.bold })}><Bold className="w-4 h-4" /></ToolButton>
                      <ToolButton title="Italic" active={selected.italic} onClick={() => updateElement(selected.id, { italic: !selected.italic })}><Italic className="w-4 h-4" /></ToolButton>
                      <ToolButton title="Underline" active={selected.underline} onClick={() => updateElement(selected.id, { underline: !selected.underline })}><Underline className="w-4 h-4" /></ToolButton>
                      <ToolButton title="Uppercase" active={selected.uppercase} onClick={() => updateElement(selected.id, { uppercase: !selected.uppercase })}><CaseUpper className="w-4 h-4" /></ToolButton>
                      <div className="w-px h-5 bg-border mx-1" />
                      <ToolButton title="Align text left" active={selected.align === 'left'} onClick={() => updateElement(selected.id, { align: 'left' })}><AlignLeft className="w-4 h-4" /></ToolButton>
                      <ToolButton title="Center text" active={selected.align === 'center'} onClick={() => updateElement(selected.id, { align: 'center' })}><AlignCenter className="w-4 h-4" /></ToolButton>
                      <ToolButton title="Align text right" active={selected.align === 'right'} onClick={() => updateElement(selected.id, { align: 'right' })}><AlignRight className="w-4 h-4" /></ToolButton>
                    </div>
                    <StudioSlider label="Line height" value={selected.lineHeight || 1.1} min={0.7} max={2} step={0.05} onChange={(lineHeight) => updateElementLive(selected.id, { lineHeight })} onChangeEnd={(lineHeight) => updateElement(selected.id, { lineHeight })} />
                    <ColorField label="Fill" value={selected.fill} onChange={(fill) => updateElement(selected.id, { fill })} />
                    <ColorField label="Outline" value={selected.stroke} onChange={(stroke) => updateElement(selected.id, { stroke })} />
                    <StudioSlider label="Outline width" value={selected.strokeWidth || 0} min={0} max={40} onChange={(strokeWidth) => updateElementLive(selected.id, { strokeWidth })} onChangeEnd={(strokeWidth) => updateElement(selected.id, { strokeWidth })} />
                    <div className="flex items-center justify-between text-xs"><span className="text-foreground font-medium">Drop shadow</span><Switch checked={!!selected.shadow} onCheckedChange={(shadow) => updateElement(selected.id, { shadow })} /></div>
                    <div className="flex items-center justify-between text-xs"><span className="text-foreground font-medium">Background box</span><Switch checked={!!selected.background} onCheckedChange={(bg) => updateElement(selected.id, { background: bg })} /></div>
                    {selected.background && <ColorField label="Box color" value={selected.backgroundColor} onChange={(backgroundColor) => updateElement(selected.id, { backgroundColor })} />}
                  </section>
                )}

                {['rect', 'ellipse', 'triangle', 'star'].includes(selected.type) && (
                  <section className="space-y-3">
                    <h4 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Appearance</h4>
                    <ColorField label="Fill" value={selected.fill} onChange={(fill) => updateElement(selected.id, { fill })} allowNone />
                    <ColorField label="Stroke" value={selected.stroke} onChange={(stroke) => updateElement(selected.id, { stroke, strokeWidth: stroke && !selected.strokeWidth ? 6 : selected.strokeWidth })} allowNone />
                    <StudioSlider label="Stroke width" value={selected.strokeWidth || 0} min={0} max={40} onChange={(strokeWidth) => updateElementLive(selected.id, { strokeWidth })} onChangeEnd={(strokeWidth) => updateElement(selected.id, { strokeWidth })} />
                    {selected.type === 'rect' && <StudioSlider label="Corner radius" value={selected.cornerRadius || 0} min={0} max={200} onChange={(cornerRadius) => updateElementLive(selected.id, { cornerRadius })} onChangeEnd={(cornerRadius) => updateElement(selected.id, { cornerRadius })} />}
                  </section>
                )}

                {['line', 'arrow'].includes(selected.type) && (
                  <section className="space-y-3">
                    <h4 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Stroke</h4>
                    <ColorField label="Color" value={selected.stroke} onChange={(stroke) => updateElement(selected.id, { stroke })} />
                    <StudioSlider label="Width" value={selected.strokeWidth || 8} min={1} max={40} onChange={(strokeWidth) => updateElementLive(selected.id, { strokeWidth })} onChangeEnd={(strokeWidth) => updateElement(selected.id, { strokeWidth })} />
                  </section>
                )}
              </>
            ) : (
              <>
                <section className="space-y-2">
                  <h4 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Canvas</h4>
                  <div className="grid grid-cols-2 gap-1.5">
                    {Object.entries(CANVAS_SIZES).map(([id, item]) => (
                      <button key={id} type="button" onClick={() => setCanvasSize(id)} className={`rounded-lg px-2 py-2 text-left text-xs transition-colors ${project.aspectRatio === id ? 'bg-brand-500/10 ring-1 ring-brand-500/40 text-foreground' : 'bg-muted/30 hover:bg-muted/60 text-muted-foreground'}`}>
                        <div className="font-semibold">{id}</div>
                        <div className="text-[10px]">{item.label}</div>
                      </button>
                    ))}
                  </div>
                  <ColorField label="Background" value={background.color} onChange={(color) => updateBackground({ color })} />
                </section>

                <Tabs defaultValue="ai">
                  <TabsList className="grid grid-cols-3 w-full">
                    <TabsTrigger value="ai" className="text-xs"><Sparkles className="w-3.5 h-3.5 mr-1" /> Image</TabsTrigger>
                    <TabsTrigger value="filters" className="text-xs"><SlidersHorizontal className="w-3.5 h-3.5 mr-1" /> Filters</TabsTrigger>
                    <TabsTrigger value="crop" className="text-xs"><Crop className="w-3.5 h-3.5 mr-1" /> Crop</TabsTrigger>
                  </TabsList>

                  <TabsContent value="ai" className="pt-3">
                    <StudioImagePanel
                      key={panelKey}
                      title="Background image"
                      subtitle="Generate, regenerate or upload. Edit it with AI."
                      imageUrl={background.imageUrl}
                      defaultPrompt={concept?.prompt || ''}
                      defaultStyle={concept?.style || 'youtube-thumbnail'}
                      aspectRatio={project.aspectRatio}
                      workflowId={workflowId}
                      applyLabel="Use as background"
                      onApply={(imageUrl) => updateBackground({ imageUrl, zoom: 1, offsetX: 0, offsetY: 0 })}
                    />
                  </TabsContent>

                  <TabsContent value="filters" className="pt-3 space-y-4">
                    <div className="grid grid-cols-4 gap-1.5">
                      {FILTER_PRESETS.map((preset) => (
                        <button key={preset.id} type="button" onClick={() => updateBackground({ adjustments: preset.values })} className="rounded-md overflow-hidden border border-border hover:border-brand-500/60 text-[10px] text-muted-foreground">
                          <div className="aspect-square bg-muted overflow-hidden">
                            {background.imageUrl && <img src={background.imageUrl} alt="" className="w-full h-full object-cover" style={{ filter: PRESET_PREVIEW_CSS[preset.id] }} />}
                          </div>
                          <div className="py-0.5">{preset.label}</div>
                        </button>
                      ))}
                    </div>
                    {[
                      ['brightness', 'Brightness', -100, 100],
                      ['contrast', 'Contrast', -100, 100],
                      ['saturation', 'Saturation', -100, 100],
                      ['hue', 'Hue', -180, 180],
                      ['blur', 'Blur', 0, 20],
                    ].map(([key, label, min, max]) => (
                      <StudioSlider key={key} label={label} value={background.adjustments?.[key] || 0} min={min} max={max} onChange={(v) => updateBackgroundLive({ adjustments: { ...background.adjustments, [key]: v } })} onChangeEnd={(v) => updateBackground({ adjustments: { ...background.adjustments, [key]: v } })} />
                    ))}
                    <div className="flex items-center justify-between text-xs"><span className="text-foreground font-medium">Black & white</span><Switch checked={!!background.adjustments?.grayscale} onCheckedChange={(grayscale) => updateBackground({ adjustments: { ...background.adjustments, grayscale } })} /></div>
                    <div className="flex items-center justify-between text-xs"><span className="text-foreground font-medium">Sepia</span><Switch checked={!!background.adjustments?.sepia} onCheckedChange={(sepia) => updateBackground({ adjustments: { ...background.adjustments, sepia } })} /></div>
                  </TabsContent>

                  <TabsContent value="crop" className="pt-3 space-y-4">
                    <p className="text-xs text-muted-foreground">Select the background (click the image or the Background layer) and drag it on the canvas to reposition. Zoom to crop.</p>
                    <StudioSlider label="Zoom" value={Math.round((background.zoom || 1) * 100)} min={100} max={300} unit="%" onChange={(v) => updateBackgroundLive({ zoom: v / 100 })} onChangeEnd={(v) => updateBackground({ zoom: v / 100 })} />
                    <div className="grid grid-cols-4 gap-1.5">
                      <Button variant="outline" size="sm" className="h-9" title="Rotate left" onClick={() => updateBackground({ rotation: ((background.rotation || 0) - 90 + 360) % 360 })}><RotateCcw className="w-4 h-4" /></Button>
                      <Button variant="outline" size="sm" className="h-9" title="Rotate right" onClick={() => updateBackground({ rotation: ((background.rotation || 0) + 90) % 360 })}><RotateCw className="w-4 h-4" /></Button>
                      <Button variant="outline" size="sm" className={`h-9 ${background.flipX ? 'bg-brand-500/15' : ''}`} title="Flip horizontal" onClick={() => updateBackground({ flipX: !background.flipX })}><FlipHorizontal2 className="w-4 h-4" /></Button>
                      <Button variant="outline" size="sm" className={`h-9 ${background.flipY ? 'bg-brand-500/15' : ''}`} title="Flip vertical" onClick={() => updateBackground({ flipY: !background.flipY })}><FlipVertical2 className="w-4 h-4" /></Button>
                    </div>
                    <Button variant="outline" size="sm" className="w-full h-8 text-xs" onClick={() => updateBackground({ zoom: 1, offsetX: 0, offsetY: 0, rotation: 0, flipX: false, flipY: false })}>
                      Reset crop & rotation
                    </Button>
                    <StudioSelect label="Canvas" value={project.aspectRatio} onChange={setCanvasSize} options={Object.keys(CANVAS_SIZES).map((id) => ({ id, label: `${id} · ${CANVAS_SIZES[id].label}` }))} />
                  </TabsContent>
                </Tabs>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
