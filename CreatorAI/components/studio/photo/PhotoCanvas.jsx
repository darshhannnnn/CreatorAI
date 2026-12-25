'use client';

/**
 * Konva canvas for the Photo Studio. Client-only: load it with next/dynamic and ssr: false.
 *
 * All element coordinates are in canvas units (for example 1280x720). The stage is scaled
 * to fit the screen, and export renders at full canvas resolution.
 */

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import Konva from 'konva';
import {
  Stage, Layer, Group, Rect, Ellipse, Line, Star, Arrow, Text, Image as KImage, Transformer,
} from 'react-konva';

const SNAP_PX = 6; // snap distance in screen pixels

const htmlImageCache = new Map();

function useHtmlImage(src) {
  const [loaded, setLoaded] = useState({ src: null, image: null });

  useEffect(() => {
    if (!src || htmlImageCache.has(src)) return undefined;

    let cancelled = false;
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      htmlImageCache.set(src, img);
      if (!cancelled) setLoaded({ src, image: img });
    };
    img.onerror = () => {
      if (!cancelled) setLoaded({ src, image: null });
    };
    img.src = src;

    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
    };
  }, [src]);

  if (!src) return null;
  const cached = htmlImageCache.get(src);
  if (cached) return cached;
  return loaded.src === src ? loaded.image : null;
}

export function backgroundFilters(adjustments = {}) {
  const filters = [];
  if (adjustments.brightness) filters.push(Konva.Filters.Brighten);
  if (adjustments.contrast) filters.push(Konva.Filters.Contrast);
  if (adjustments.saturation || adjustments.hue) filters.push(Konva.Filters.HSL);
  if (adjustments.blur) filters.push(Konva.Filters.Blur);
  if (adjustments.grayscale) filters.push(Konva.Filters.Grayscale);
  if (adjustments.sepia) filters.push(Konva.Filters.Sepia);
  return filters;
}

function BackgroundImage({ background, width, height, selected, onSelect, onChange }) {
  const image = useHtmlImage(background.imageUrl);
  const ref = useRef(null);
  const adjustments = background.adjustments || {};
  const cacheTimerRef = useRef(null);

  // Filters need a cached node; debounce re-caching so slider adjustments don't freeze the canvas
  useEffect(() => {
    const node = ref.current;
    if (!node || !image) return;

    if (cacheTimerRef.current) {
      clearTimeout(cacheTimerRef.current);
    }

    cacheTimerRef.current = setTimeout(() => {
      if (!ref.current) return;
      try {
        ref.current.cache({ pixelRatio: 1 });
        ref.current.getLayer()?.batchDraw();
      } catch {
        // Ignore cross-origin canvas security errors
      }
    }, 120);

    return () => {
      if (cacheTimerRef.current) clearTimeout(cacheTimerRef.current);
    };
  }, [image, adjustments.brightness, adjustments.contrast, adjustments.saturation, adjustments.hue, adjustments.blur, adjustments.grayscale, adjustments.sepia, background.rotation, background.flipX, background.flipY]);

  if (!image) return null;

  // Cover-fit at zoom 1, rotated around the canvas center plus the creator's pan offset
  const quarterTurn = Math.abs((background.rotation || 0) % 180) === 90;
  const naturalW = quarterTurn ? image.height : image.width;
  const naturalH = quarterTurn ? image.width : image.height;
  const scale = Math.max(width / naturalW, height / naturalH) * (background.zoom || 1);
  const drawW = image.width * scale;
  const drawH = image.height * scale;

  return (
    <KImage
      ref={ref}
      name="background-image"
      image={image}
      width={drawW}
      height={drawH}
      offsetX={drawW / 2}
      offsetY={drawH / 2}
      x={width / 2 + (background.offsetX || 0)}
      y={height / 2 + (background.offsetY || 0)}
      rotation={background.rotation || 0}
      scaleX={background.flipX ? -1 : 1}
      scaleY={background.flipY ? -1 : 1}
      filters={backgroundFilters(adjustments)}
      brightness={(adjustments.brightness || 0) / 100}
      contrast={adjustments.contrast || 0}
      saturation={(adjustments.saturation || 0) / 50}
      hue={adjustments.hue || 0}
      blurRadius={adjustments.blur || 0}
      draggable={selected}
      onMouseDown={onSelect}
      onTap={onSelect}
      onDragEnd={(e) => onChange({ offsetX: e.target.x() - width / 2, offsetY: e.target.y() - height / 2 })}
    />
  );
}


function ElementShape({ element }) {
  const { width: w, height: h } = element;
  const stroke = element.stroke || undefined;
  const strokeWidth = element.stroke ? element.strokeWidth || 0 : 0;
  switch (element.type) {
    case 'rect':
      return <Rect width={w} height={h} fill={element.fill} stroke={stroke} strokeWidth={strokeWidth} cornerRadius={element.cornerRadius || 0} />;
    case 'ellipse':
      return <Ellipse x={w / 2} y={h / 2} radiusX={w / 2} radiusY={h / 2} fill={element.fill} stroke={stroke} strokeWidth={strokeWidth} />;
    case 'triangle':
      return <Line points={[w / 2, 0, w, h, 0, h]} closed fill={element.fill} stroke={stroke} strokeWidth={strokeWidth} lineJoin="round" />;
    case 'star':
      return <Star x={w / 2} y={h / 2} numPoints={5} innerRadius={Math.min(w, h) / 4.2} outerRadius={Math.min(w, h) / 2} scaleX={w >= h ? w / h : 1} scaleY={h > w ? h / w : 1} fill={element.fill} stroke={stroke} strokeWidth={strokeWidth} />;
    case 'line':
      return <Line points={[0, h / 2, w, h / 2]} stroke={element.stroke || '#ffffff'} strokeWidth={element.strokeWidth || 8} lineCap="round" hitStrokeWidth={30} />;
    case 'arrow':
      return <Arrow points={[0, h / 2, w, h / 2]} stroke={element.stroke || '#ffffff'} fill={element.stroke || '#ffffff'} strokeWidth={element.strokeWidth || 8} pointerLength={(element.strokeWidth || 8) * 3} pointerWidth={(element.strokeWidth || 8) * 3} lineCap="round" hitStrokeWidth={30} />;
    default:
      return null;
  }
}

function ImageElement({ element }) {
  const image = useHtmlImage(element.src);
  return image ? <KImage image={image} width={element.width} height={element.height} /> : <Rect width={element.width} height={element.height} fill="#33415580" />;
}

function textProps(element, scale = 1) {
  const fontStyle = [element.italic ? 'italic' : '', element.bold ? 'bold' : ''].filter(Boolean).join(' ') || 'normal';
  return {
    text: element.uppercase ? (element.text || '').toUpperCase() : element.text || '',
    width: element.width * scale,
    fontSize: element.fontSize * scale,
    fontFamily: element.fontFamily,
    fontStyle,
    textDecoration: element.underline ? 'underline' : '',
    align: element.align || 'center',
    letterSpacing: (element.letterSpacing || 0) * scale,
    lineHeight: element.lineHeight || 1.1,
    fill: element.fill || '#ffffff',
    stroke: element.strokeWidth ? element.stroke || '#000000' : undefined,
    strokeWidth: (element.strokeWidth || 0) * scale,
    fillAfterStrokeEnabled: true,
    shadowEnabled: !!element.shadow,
    shadowColor: '#000000',
    shadowBlur: 12 * scale,
    shadowOffset: { x: 0, y: 4 * scale },
    shadowOpacity: 0.6,
    padding: element.background ? element.fontSize * 0.15 * scale : 0,
  };
}

const textHeightCache = new Map();

function getTextHeight(element) {
  if (element.type !== 'text') return 0;
  const key = `${element.text}|${element.fontSize}|${element.width}|${element.fontFamily}|${element.lineHeight}|${element.bold}|${element.italic}|${element.letterSpacing}|${element.uppercase}`;
  if (textHeightCache.has(key)) return textHeightCache.get(key);
  try {
    const h = new Konva.Text(textProps(element)).height();
    textHeightCache.set(key, h);
    if (textHeightCache.size > 200) {
      const firstKey = textHeightCache.keys().next().value;
      textHeightCache.delete(firstKey);
    }
    return h;
  } catch {
    return element.fontSize * 1.4;
  }
}

function ElementNodeBase({ element, isEditing, onSelect, onDragStart, onDragMove, onDragEnd, onTransformEnd, onDblClick }) {
  const isText = element.type === 'text';
  const textHeight = isText ? getTextHeight(element) : 0;
  const isSticker = element.type === 'sticker';

  return (
    <Group
      id={element.id}
      name="element"
      x={element.x}
      y={element.y}
      rotation={element.rotation || 0}
      opacity={element.opacity ?? 1}
      visible={element.visible !== false && !isEditing}
      draggable={!element.locked}
      onMouseDown={onSelect}
      onTap={onSelect}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
      onTransformEnd={onTransformEnd}
      onDblClick={onDblClick}
      onDblTap={onDblClick}
    >
      {isText && element.background && (
        <Rect
          width={element.width}
          height={textHeight || element.fontSize * 1.4}
          fill={element.backgroundColor || '#000000'}
          opacity={0.7}
          cornerRadius={element.fontSize * 0.15}
        />
      )}
      {isText && <Text {...textProps(element)} />}
      {isSticker && (
        <Text
          text={element.text}
          width={element.width}
          height={element.height}
          // Emoji glyphs are about 1.37x as wide as the font size; Konva drops text that cannot fit the box
          fontSize={Math.min(element.width, element.height) * 0.68}
          wrap="none"
          // Default canvas fonts have no emoji glyphs on Windows; use the platform emoji fonts
          fontFamily='"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'
          fill="#000000"
          align="center"
          verticalAlign="middle"
        />
      )}
      {element.type === 'image' && <ImageElement element={element} />}
      {!isText && !isSticker && element.type !== 'image' && <ElementShape element={element} />}
    </Group>
  );
}

const ElementNode = ElementNodeBase;

/**
 * Props:
 *  width, height        canvas size in canvas units
 *  background           { color, imageUrl, zoom, offsetX, offsetY, rotation, flipX, flipY, adjustments }
 *  elements             layer list, bottom to top
 *  selectedId           element id, 'background' or null
 *  onSelect(id)         select an element, 'background' or null
 *  onChangeElement(id, patch)    commit a change to an element
 *  onChangeBackground(patch)     commit a change to the background
 *  apiRef               receives { exportPng(), align(direction), elementBox(id) }
 */
function PhotoCanvas({
  width, height, background, elements, selectedId, onSelect, onChangeElement, onChangeBackground, apiRef, fontsVersion,
}) {
  const containerRef = useRef(null);
  const stageRef = useRef(null);
  const transformerRef = useRef(null);
  const [box, setBox] = useState({ w: 800, h: 450 });
  const snapTargetsRef = useRef({ vTargets: [], hTargets: [] });
  const guideLineVRef = useRef(null);
  const guideLineHRef = useRef(null);
  const [editing, setEditing] = useState(null); // { id, value }

  // Fit the canvas into the available space
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      setBox({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scale = Math.min((box.w - 32) / width, (box.h - 32) / height, 1.5);
  const stageW = Math.max(1, Math.round(width * scale));
  const stageH = Math.max(1, Math.round(height * scale));

  const selectedElement = elements.find((el) => el.id === selectedId);

  // Attach the transformer to the selected element
  useEffect(() => {
    const transformer = transformerRef.current;
    const stage = stageRef.current;
    if (!transformer || !stage) return;
    const node = selectedElement && !selectedElement.locked && editing?.id !== selectedElement.id
      ? stage.findOne(`#${selectedElement.id}`)
      : null;
    transformer.nodes(node ? [node] : []);
    transformer.getLayer()?.batchDraw();
  }, [selectedElement, editing, scale, fontsVersion]);

  const elementBox = (id) => {
    const node = stageRef.current?.findOne(`#${id}`);
    return node ? node.getClientRect({ relativeTo: node.getLayer(), skipShadow: true }) : null;
  };

  // Pre-calculate snap target lines once on drag start
  const handleDragStart = (element) => () => {
    const vTargets = [0, width / 2, width];
    const hTargets = [0, height / 2, height];
    elements.forEach((other) => {
      if (other.id === element.id || other.visible === false) return;
      const r = elementBox(other.id);
      if (!r) return;
      vTargets.push(r.x, r.x + r.width / 2, r.x + r.width);
      hTargets.push(r.y, r.y + r.height / 2, r.y + r.height);
    });
    snapTargetsRef.current = { vTargets, hTargets };
  };

  // Snapping: canvas edges and center, plus other elements' edges and centers
  // Uses direct Konva line refs to avoid full React re-renders during mouse move
  const handleDragMove = (element) => (e) => {
    const node = e.target;
    const rect = node.getClientRect({ relativeTo: node.getLayer(), skipShadow: true });
    const threshold = SNAP_PX / scale;
    const { vTargets, hTargets } = snapTargetsRef.current;

    const findSnap = (edges, targets) => {
      let best = null;
      for (let i = 0; i < edges.length; i++) {
        const edge = edges[i];
        for (let j = 0; j < targets.length; j++) {
          const target = targets[j];
          const diff = target - edge;
          if (Math.abs(diff) <= threshold && (!best || Math.abs(diff) < Math.abs(best.diff))) {
            best = { diff, target };
          }
        }
      }
      return best;
    };

    const v = findSnap([rect.x, rect.x + rect.width / 2, rect.x + rect.width], vTargets);
    const h = findSnap([rect.y, rect.y + rect.height / 2, rect.y + rect.height], hTargets);

    let needsBatchDraw = false;
    if (v) {
      node.x(node.x() + v.diff);
      if (guideLineVRef.current) {
        guideLineVRef.current.points([v.target, 0, v.target, height]);
        guideLineVRef.current.visible(true);
        needsBatchDraw = true;
      }
    } else if (guideLineVRef.current?.visible()) {
      guideLineVRef.current.visible(false);
      needsBatchDraw = true;
    }

    if (h) {
      node.y(node.y() + h.diff);
      if (guideLineHRef.current) {
        guideLineHRef.current.points([0, h.target, width, h.target]);
        guideLineHRef.current.visible(true);
        needsBatchDraw = true;
      }
    } else if (guideLineHRef.current?.visible()) {
      guideLineHRef.current.visible(false);
      needsBatchDraw = true;
    }

    if (needsBatchDraw) {
      guideLineVRef.current?.getLayer()?.batchDraw();
    }
  };

  const handleDragEnd = (element) => (e) => {
    let needsBatchDraw = false;
    if (guideLineVRef.current?.visible()) {
      guideLineVRef.current.visible(false);
      needsBatchDraw = true;
    }
    if (guideLineHRef.current?.visible()) {
      guideLineHRef.current.visible(false);
      needsBatchDraw = true;
    }
    if (needsBatchDraw) {
      guideLineVRef.current?.getLayer()?.batchDraw();
    }
    onChangeElement(element.id, { x: Math.round(e.target.x()), y: Math.round(e.target.y()) });
  };

  // Turn the transformer's scale into real width, height and font size
  const handleTransformEnd = (element) => (e) => {
    const node = e.target;
    const sx = node.scaleX();
    const sy = node.scaleY();
    node.scaleX(1);
    node.scaleY(1);
    const patch = {
      x: Math.round(node.x()),
      y: Math.round(node.y()),
      rotation: Math.round(node.rotation() * 10) / 10,
      width: Math.max(10, Math.round(element.width * sx)),
      height: Math.max(10, Math.round(element.height * sy)),
    };
    if (element.type === 'text' && Math.abs(sy - 1) > 0.01) {
      patch.fontSize = Math.max(8, Math.round(element.fontSize * sy));
    }
    onChangeElement(element.id, patch);
  };

  const startTextEdit = (element) => () => {
    if (element.type !== 'text' || element.locked) return;
    setEditing({ id: element.id, value: element.text || '' });
  };

  const finishTextEdit = () => {
    if (!editing) return;
    onChangeElement(editing.id, { text: editing.value });
    setEditing(null);
  };

  // Imperative API for the toolbar: export, alignment and element bounds
  useEffect(() => {
    if (!apiRef) return;
    apiRef.current = {
      elementBox,
      exportPng: () => {
        const stage = stageRef.current;
        const transformer = transformerRef.current;
        transformer?.visible(false);
        if (guideLineVRef.current) guideLineVRef.current.visible(false);
        if (guideLineHRef.current) guideLineHRef.current.visible(false);
        const url = stage.toDataURL({ pixelRatio: 1 / scale, mimeType: 'image/png' });
        transformer?.visible(true);
        return url;
      },
      align: (direction) => {
        if (!selectedElement) return;
        const rect = elementBox(selectedElement.id);
        if (!rect) return;
        const dx = { left: -rect.x, center: width / 2 - (rect.x + rect.width / 2), right: width - (rect.x + rect.width) }[direction] || 0;
        const dy = { top: -rect.y, middle: height / 2 - (rect.y + rect.height / 2), bottom: height - (rect.y + rect.height) }[direction] || 0;
        onChangeElement(selectedElement.id, { x: Math.round(selectedElement.x + dx), y: Math.round(selectedElement.y + dy) });
      },
    };
  }, [apiRef, selectedElement, width, height, scale, onChangeElement]);

  const editingElement = editing ? elements.find((el) => el.id === editing.id) : null;
  const editorStyle = useMemo(() => {
    if (!editingElement) return null;
    const props = textProps(editingElement, scale);
    return {
      position: 'absolute',
      left: editingElement.x * scale,
      top: editingElement.y * scale,
      width: props.width,
      minHeight: props.fontSize * props.lineHeight,
      fontSize: props.fontSize,
      fontFamily: props.fontFamily,
      fontWeight: editingElement.bold ? 700 : 400,
      fontStyle: editingElement.italic ? 'italic' : 'normal',
      textDecoration: editingElement.underline ? 'underline' : 'none',
      textTransform: editingElement.uppercase ? 'uppercase' : 'none',
      textAlign: props.align,
      letterSpacing: props.letterSpacing,
      lineHeight: props.lineHeight,
      color: props.fill,
      transform: `rotate(${editingElement.rotation || 0}deg)`,
      transformOrigin: 'top left',
      background: 'rgba(124,140,255,0.14)',
      outline: '2px solid rgb(124,140,255)',
      border: 'none',
      padding: 0,
      margin: 0,
      resize: 'none',
      overflow: 'hidden',
    };
  }, [editingElement, scale]);

  return (
    <div ref={containerRef} className="relative w-full h-full flex items-center justify-center">
      <div className="relative shadow-2xl" style={{ width: stageW, height: stageH }}>
        <Stage
          ref={stageRef}
          width={stageW}
          height={stageH}
          scaleX={scale}
          scaleY={scale}
          onMouseDown={(e) => {
            if (e.target === e.target.getStage() || e.target.name() === 'canvas-bg') onSelect(null);
          }}
        >
          <Layer>
            <Group clipX={0} clipY={0} clipWidth={width} clipHeight={height}>
              <Rect name="canvas-bg" width={width} height={height} fill={background.color || '#111827'} />
              <BackgroundImage
                background={background}
                width={width}
                height={height}
                selected={selectedId === 'background'}
                onSelect={() => onSelect('background')}
                onChange={onChangeBackground}
              />
            </Group>
          </Layer>
          <Layer>
            <Group clipX={0} clipY={0} clipWidth={width} clipHeight={height}>
              {elements.map((element) => (
                <ElementNode
                  key={`${element.id}-${fontsVersion}`}
                  element={element}
                  isEditing={editing?.id === element.id}
                  onSelect={() => onSelect(element.id)}
                  onDragStart={handleDragStart(element)}
                  onDragMove={handleDragMove(element)}
                  onDragEnd={handleDragEnd(element)}
                  onTransformEnd={handleTransformEnd(element)}
                  onDblClick={startTextEdit(element)}
                />
              ))}
            </Group>
            <Line
              ref={guideLineVRef}
              visible={false}
              points={[0, 0, 0, height]}
              stroke="#f43f5e"
              strokeWidth={1 / scale}
              dash={[4 / scale, 4 / scale]}
              listening={false}
            />
            <Line
              ref={guideLineHRef}
              visible={false}
              points={[0, 0, width, 0]}
              stroke="#f43f5e"
              strokeWidth={1 / scale}
              dash={[4 / scale, 4 / scale]}
              listening={false}
            />
            <Transformer
              ref={transformerRef}
              rotateEnabled
              rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]}
              rotationSnapTolerance={4}
              keepRatio={selectedElement?.type === 'sticker' || selectedElement?.type === 'image'}
              enabledAnchors={selectedElement?.type === 'line' || selectedElement?.type === 'arrow'
                ? ['middle-left', 'middle-right']
                : ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'middle-left', 'middle-right', 'top-center', 'bottom-center']}
              anchorSize={9}
              anchorCornerRadius={2}
              anchorStroke="#7c8cff"
              borderStroke="#7c8cff"
              anchorFill="#ffffff"
              rotateAnchorOffset={24}
              boundBoxFunc={(oldBox, newBox) => (Math.abs(newBox.width) < 10 || Math.abs(newBox.height) < 10 ? oldBox : newBox)}
            />
          </Layer>
        </Stage>

        {editingElement && editorStyle && (
          <textarea
            autoFocus
            value={editing.value}
            onChange={(e) => setEditing((prev) => ({ ...prev, value: e.target.value }))}
            onBlur={finishTextEdit}
            onKeyDown={(e) => {
              if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
                e.preventDefault();
                finishTextEdit();
              }
              e.stopPropagation();
            }}
            style={editorStyle}
          />
        )}
      </div>
    </div>
  );
}

export default memo(PhotoCanvas);
