import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, Download, Trash2, X } from 'lucide-react';
import { ImageAttachment } from '../types/sheet';
import { formatBytes, resolveImageSrc } from '../utils/id';

interface ImageLightboxProps {
  images: ImageAttachment[];
  activeIndex: number;
  columnName: string;
  onChangeIndex: (idx: number) => void;
  onDeleteImage: (id: string) => void;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  images,
  activeIndex,
  columnName,
  onChangeIndex,
  onDeleteImage,
  onClose,
}) => {
  const current = images[activeIndex];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && activeIndex > 0) onChangeIndex(activeIndex - 1);
      if (e.key === 'ArrowRight' && activeIndex < images.length - 1) onChangeIndex(activeIndex + 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, images.length, onChangeIndex, onClose]);

  if (!current) return null;

  const src = resolveImageSrc(current);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 text-white backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex items-center justify-between border-b border-white/10 px-5 py-3"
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

        <div className="flex items-center gap-2">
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

      <div
        className="relative flex flex-1 items-center justify-center overflow-hidden p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {activeIndex > 0 && (
          <button
            type="button"
            onClick={() => onChangeIndex(activeIndex - 1)}
            className="absolute left-4 z-10 rounded-full bg-black/50 p-2.5 text-white hover:bg-black/80"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        <img
          src={src}
          alt={current.name}
          className="max-h-full max-w-full rounded-lg border border-white/10 object-contain shadow-2xl"
        />

        {activeIndex < images.length - 1 && (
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
                i === activeIndex ? 'border-indigo-400 scale-105' : 'border-transparent opacity-60 hover:opacity-100'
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
