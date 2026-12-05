import React, { useRef, useState } from 'react';
import { ClipboardPaste, ImagePlus, X } from 'lucide-react';
import { ImageAttachment } from '../../types/sheet';
import { resolveImageSrc } from '../../utils/id';
import { extractClipboardImages, filesToImageAttachments } from '../../utils/images';

interface ImageCellProps {
  images: ImageAttachment[];
  onChange: (nextImages: ImageAttachment[]) => void;
  onOpenLightbox: (index: number) => void;
  compact?: boolean;
}

export const ImageCell: React.FC<ImageCellProps> = ({
  images,
  onChange,
  onOpenLightbox,
  compact = true,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const addFiles = async (files: Iterable<File>) => {
    const added = await filesToImageAttachments(files);
    if (added.length > 0) {
      onChange([...images, ...added]);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const pastedFiles = extractClipboardImages(e.clipboardData);
    if (pastedFiles.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      await addFiles(pastedFiles);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      await addFiles(e.dataTransfer.files);
    }
  };

  const handleRemove = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    onChange(images.filter((img) => img.id !== id));
  };

  const visibleLimit = compact ? 3 : images.length;
  const visibleImages = images.slice(0, visibleLimit);
  const hiddenCount = images.length - visibleImages.length;

  return (
    <div
      tabIndex={0}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      onPaste={handlePaste}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`group/img relative flex min-h-[44px] w-full flex-wrap items-center gap-1.5 rounded-md p-1 outline-none transition ${
        isDragging
          ? 'bg-indigo-50 ring-2 ring-indigo-500 dark:bg-indigo-950/50'
          : isFocused
          ? 'bg-indigo-50/40 ring-2 ring-indigo-400/70 dark:bg-indigo-950/30'
          : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
      }`}
      title="Click cell and press Ctrl+V to paste screenshot, or drop/upload image"
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={async (e) => {
          if (e.target.files?.length) {
            await addFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {visibleImages.map((img, idx) => (
        <div
          key={img.id}
          onClick={(e) => {
            e.stopPropagation();
            onOpenLightbox(idx);
          }}
          className="group/thumb relative h-10 w-12 cursor-zoom-in overflow-hidden rounded border border-slate-200 bg-slate-100 shadow-xs"
        >
          <img
            src={resolveImageSrc(img)}
            alt={img.name}
            className="h-full w-full object-cover"
          />
          <button
            type="button"
            onClick={(e) => handleRemove(e, img.id)}
            className="absolute right-0.5 top-0.5 hidden rounded-full bg-slate-900/75 p-0.5 text-white hover:bg-rose-600 group-hover/thumb:block"
            title="Remove screenshot"
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </div>
      ))}

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenLightbox(visibleLimit);
          }}
          className="flex h-10 w-10 items-center justify-center rounded border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-600 hover:bg-slate-200"
        >
          +{hiddenCount}
        </button>
      )}

      {images.length === 0 ? (
        <div className="flex w-full items-center justify-between gap-1 px-1 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1 truncate">
            <ClipboardPaste className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>{isFocused ? 'Press Ctrl+V now!' : 'Click & Ctrl+V'}</span>
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white"
          >
            Upload
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            inputRef.current?.click();
          }}
          className="flex h-8 w-8 items-center justify-center rounded border border-dashed border-slate-300 text-slate-400 opacity-0 transition hover:border-indigo-400 hover:text-indigo-600 group-hover/img:opacity-100 group-focus/img:opacity-100"
          title="Add another image (or press Ctrl+V)"
        >
          <ImagePlus className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};
