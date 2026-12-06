import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  EyeOff,
  Loader2,
  Pencil,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { ImageAttachment } from '../types/sheet';
import { formatBytes, resolveImageSrc } from '../utils/id';

type AnnotationTool = 'box' | 'arrow' | 'pen' | 'blur';

interface Point {
  x: number; // Normalized 0..1 relative to image width
  y: number; // Normalized 0..1 relative to image height
}

interface AnnotationShape {
  tool: AnnotationTool;
  color: string;
  points: Point[]; // For box/arrow/blur: [start, end]; for pen: polyline points
}

interface ImageLightboxProps {
  images: ImageAttachment[];
  activeIndex: number;
  columnName: string;
  onChangeIndex: (idx: number) => void;
  onDeleteImage: (id: string) => void;
  onSaveAnnotatedImage?: (imageId: string, dataUrl: string) => Promise<void> | void;
  onClose: () => void;
}

const COLORS = ['#ef4444', '#f59e0b', '#3b82f6', '#10b981'];

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  lineWidth: number
) {
  const headLen = Math.max(12, lineWidth * 4.5);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - headLen * Math.cos(angle - Math.PI / 6),
    y2 - headLen * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x2 - headLen * Math.cos(angle + Math.PI / 6),
    y2 - headLen * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
}

function renderAnnotations(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  shapes: AnnotationShape[],
  baseImage?: HTMLImageElement | null
) {
  const scaleFactor = Math.max(2.5, Math.min(width, height) / 260);
  for (const shape of shapes) {
    if (shape.points.length === 0) continue;
    ctx.save();
    ctx.strokeStyle = shape.color;
    ctx.fillStyle = shape.color;
    ctx.lineWidth = scaleFactor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (shape.tool === 'pen') {
      ctx.beginPath();
      shape.points.forEach((pt, idx) => {
        const px = pt.x * width;
        const py = pt.y * height;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    } else if (shape.points.length >= 2) {
      const p0 = shape.points[0];
      const p1 = shape.points[shape.points.length - 1];
      const x1 = p0.x * width;
      const y1 = p0.y * height;
      const x2 = p1.x * width;
      const y2 = p1.y * height;

      if (shape.tool === 'box') {
        ctx.strokeRect(
          Math.min(x1, x2),
          Math.min(y1, y2),
          Math.abs(x2 - x1),
          Math.abs(y2 - y1)
        );
      } else if (shape.tool === 'arrow') {
        drawArrow(ctx, x1, y1, x2, y2, scaleFactor);
      } else if (shape.tool === 'blur') {
        const rx = Math.min(x1, x2);
        const ry = Math.min(y1, y2);
        const rw = Math.max(4, Math.abs(x2 - x1));
        const rh = Math.max(4, Math.abs(y2 - y1));
        if (baseImage) {
          ctx.filter = 'blur(10px)';
          ctx.drawImage(
            baseImage,
            (rx / width) * baseImage.naturalWidth,
            (ry / height) * baseImage.naturalHeight,
            (rw / width) * baseImage.naturalWidth,
            (rh / height) * baseImage.naturalHeight,
            rx,
            ry,
            rw,
            rh
          );
          ctx.filter = 'none';
          ctx.strokeStyle = 'rgba(255,255,255,0.6)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(rx, ry, rw, rh);
        } else {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(rx, ry, rw, rh);
        }
      }
    }
    ctx.restore();
  }
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  images,
  activeIndex,
  columnName,
  onChangeIndex,
  onDeleteImage,
  onSaveAnnotatedImage,
  onClose,
}) => {
  const current = images[activeIndex];
  const [annotating, setAnnotating] = useState(false);
  const [tool, setTool] = useState<AnnotationTool>('box');
  const [color, setColor] = useState(COLORS[0]);
  const [shapes, setShapes] = useState<AnnotationShape[]>([]);
  const [draftShape, setDraftShape] = useState<AnnotationShape | null>(null);
  const [savingAnnotation, setSavingAnnotation] = useState(false);
  const [annotateError, setAnnotateError] = useState<string | null>(null);

  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setAnnotating(false);
    setShapes([]);
    setDraftShape(null);
    setAnnotateError(null);
  }, [current?.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (annotating) setAnnotating(false);
        else onClose();
      }
      if (!annotating) {
        if (e.key === 'ArrowLeft' && activeIndex > 0) onChangeIndex(activeIndex - 1);
        if (e.key === 'ArrowRight' && activeIndex < images.length - 1) onChangeIndex(activeIndex + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, images.length, onChangeIndex, onClose, annotating]);

  const redrawOverlay = useCallback(() => {
    const canvas = canvasRef.current;
    const imgEl = imgRef.current;
    if (!canvas || !imgEl) return;
    const rect = imgEl.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const all = draftShape ? [...shapes, draftShape] : shapes;
    renderAnnotations(ctx, rect.width, rect.height, all, imgEl);
  }, [shapes, draftShape]);

  useEffect(() => {
    if (!annotating) return;
    redrawOverlay();
    window.addEventListener('resize', redrawOverlay);
    return () => window.removeEventListener('resize', redrawOverlay);
  }, [annotating, redrawOverlay]);

  if (!current) return null;

  const src = resolveImageSrc(current);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);
    setDraftShape({ tool, color, points: [pt] });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draftShape) return;
    const pt = getNormalizedPoint(e);
    setDraftShape((prev) => {
      if (!prev) return null;
      if (prev.tool === 'pen') {
        return { ...prev, points: [...prev.points, pt] };
      }
      return { ...prev, points: [prev.points[0], pt] };
    });
  };

  const handlePointerUp = () => {
    if (!draftShape) return;
    if (draftShape.points.length >= 2 || draftShape.tool === 'pen') {
      setShapes((prev) => [...prev, draftShape]);
    }
    setDraftShape(null);
  };

  const handleSaveAnnotations = async () => {
    if (!onSaveAnnotatedImage || shapes.length === 0) return;
    setSavingAnnotation(true);
    setAnnotateError(null);
    try {
      const loadedImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Could not load image for export'));
        image.src = src;
      });

      const outCanvas = document.createElement('canvas');
      outCanvas.width = loadedImg.naturalWidth || 800;
      outCanvas.height = loadedImg.naturalHeight || 600;
      const ctx = outCanvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable');

      ctx.drawImage(loadedImg, 0, 0, outCanvas.width, outCanvas.height);
      renderAnnotations(ctx, outCanvas.width, outCanvas.height, shapes, loadedImg);

      const dataUrl = outCanvas.toDataURL('image/png');
      await onSaveAnnotatedImage(current.id, dataUrl);
      setShapes([]);
      setAnnotating(false);
    } catch (err) {
      setAnnotateError(
        err instanceof Error ? err.message : 'Failed to save annotated screenshot'
      );
    } finally {
      setSavingAnnotation(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/92 text-white backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-medium">
            <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-slate-300">
              {columnName}
            </span>
            <span className="truncate">{current.name}</span>
            <span className="text-xs text-slate-400">
              ({activeIndex + 1} / {images.length})
            </span>
          </div>
          <div className="mt-0.5 text-xs text-slate-400">
            {formatBytes(current.size)} • Added {new Date(current.createdAt).toLocaleString()}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSaveAnnotatedImage && (
            <button
              type="button"
              onClick={() => {
                setAnnotating((v) => !v);
                setAnnotateError(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                annotating
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              {annotating ? 'Exit Annotate' : 'Annotate'}
            </button>
          )}

          <a
            href={src}
            download={current.name}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium hover:bg-white/20"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </a>
          <button
            type="button"
            onClick={() => {
              onDeleteImage(current.id);
              if (images.length <= 1) {
                onClose();
              } else if (activeIndex >= images.length - 1) {
                onChangeIndex(activeIndex - 1);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {annotating && (
        <div
          className="flex flex-wrap items-center justify-center gap-2 border-b border-white/10 bg-slate-900/90 px-4 py-2"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1 rounded-lg bg-white/5 p-1">
            {(
              [
                { id: 'box', label: 'Box', icon: <Square className="h-3.5 w-3.5" /> },
                { id: 'arrow', label: 'Arrow', icon: <ArrowUpRight className="h-3.5 w-3.5" /> },
                { id: 'pen', label: 'Pen', icon: <Pencil className="h-3.5 w-3.5" /> },
                { id: 'blur', label: 'Blur', icon: <EyeOff className="h-3.5 w-3.5" /> },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTool(t.id)}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  tool === t.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 px-2">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                style={{ backgroundColor: c }}
                className={`h-5 w-5 rounded-full border-2 transition ${
                  color === c ? 'scale-110 border-white' : 'border-transparent opacity-70'
                }`}
                title="Annotation color"
              />
            ))}
          </div>

          <button
            type="button"
            disabled={shapes.length === 0}
            onClick={() => setShapes((prev) => prev.slice(0, -1))}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-medium hover:bg-white/20 disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Undo
          </button>

          <button
            type="button"
            disabled={shapes.length === 0}
            onClick={() => setShapes([])}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-medium hover:bg-white/20 disabled:opacity-40"
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear
          </button>

          <button
            type="button"
            disabled={shapes.length === 0 || savingAnnotation}
            onClick={handleSaveAnnotations}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
          >
            {savingAnnotation ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            {savingAnnotation ? 'Saving...' : 'Save Annotation'}
          </button>

          {annotateError && (
            <span className="text-xs text-rose-300">{annotateError}</span>
          )}
        </div>
      )}

      <div
        className="relative flex flex-1 items-center justify-center overflow-hidden p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {!annotating && activeIndex > 0 && (
          <button
            type="button"
            onClick={() => onChangeIndex(activeIndex - 1)}
            className="absolute left-4 z-10 rounded-full bg-black/50 p-2.5 text-white hover:bg-black/80"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        <div className="relative inline-flex max-h-full max-w-full items-center justify-center">
          <img
            ref={imgRef}
            src={src}
            alt={current.name}
            crossOrigin="anonymous"
            onLoad={() => annotating && redrawOverlay()}
            className="max-h-[76vh] max-w-full rounded-lg border border-white/10 object-contain shadow-2xl select-none"
          />
          {annotating && (
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="absolute inset-0 h-full w-full cursor-crosshair touch-none rounded-lg"
            />
          )}
        </div>

        {!annotating && activeIndex < images.length - 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex(activeIndex + 1)}
            className="absolute right-4 z-10 rounded-full bg-black/50 p-2.5 text-white hover:bg-black/80"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>

      {images.length > 1 && (
        <div
          className="flex items-center justify-center gap-2 border-t border-white/10 px-4 py-3"
          onClick={(e) => e.stopPropagation()}
        >
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => onChangeIndex(i)}
              className={`h-12 w-16 overflow-hidden rounded border-2 transition ${
                i === activeIndex
                  ? 'scale-105 border-indigo-400'
                  : 'border-transparent opacity-60 hover:opacity-100'
              }`}
            >
              <img src={resolveImageSrc(img)} alt={img.name} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
