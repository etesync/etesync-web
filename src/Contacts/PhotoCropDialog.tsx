// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { ZoomInIcon, ZoomOutIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const VIEW = 288;
const OUTPUT = 256;
const MAX_ZOOM = 4;

interface PropsType {
  file: File | undefined;
  onCancel: () => void;
  onApply: (jpegDataUrl: string) => void;
}

interface Offset {
  x: number;
  y: number;
}

export default function PhotoCropDialog(props: PropsType) {
  const { file } = props;
  const [image, setImage] = React.useState<{ el: HTMLImageElement; url: string }>();
  const [error, setError] = React.useState(false);
  const [zoom, setZoom] = React.useState(1);
  const [offset, setOffset] = React.useState<Offset>({ x: 0, y: 0 });
  const drag = React.useRef<{ x: number; y: number; start: Offset }>(undefined);

  React.useEffect(() => {
    setImage(undefined);
    setError(false);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    if (!file) {
      return undefined;
    }
    const url = URL.createObjectURL(file);
    const el = new Image();
    el.onload = () => setImage({ el, url });
    el.onerror = () => setError(true);
    el.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const width = image?.el.naturalWidth ?? 1;
  const height = image?.el.naturalHeight ?? 1;
  const scale = (VIEW / Math.min(width, height)) * zoom;
  const shownWidth = width * scale;
  const shownHeight = height * scale;

  function clamp(next: Offset, atScale = scale): Offset {
    const maxX = (width * atScale - VIEW) / 2;
    const maxY = (height * atScale - VIEW) / 2;
    return { x: Math.max(-maxX, Math.min(maxX, next.x)), y: Math.max(-maxY, Math.min(maxY, next.y)) };
  }

  function changeZoom(value: number) {
    const next = Math.max(1, Math.min(MAX_ZOOM, value));
    const nextScale = (VIEW / Math.min(width, height)) * next;
    setZoom(next);
    setOffset((prev) => clamp({ x: (prev.x * next) / zoom, y: (prev.y * next) / zoom }, nextScale));
  }

  function apply() {
    if (!image) {
      return;
    }
    const left = (VIEW - shownWidth) / 2 + offset.x;
    const top = (VIEW - shownHeight) / 2 + offset.y;
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, OUTPUT, OUTPUT);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image.el, -left / scale, -top / scale, VIEW / scale, VIEW / scale, 0, 0, OUTPUT, OUTPUT);
    props.onApply(canvas.toDataURL("image/jpeg", 0.85));
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const step = e.shiftKey ? 32 : 8;
    const moves: Record<string, Offset> = {
      ArrowLeft: { x: step, y: 0 },
      ArrowRight: { x: -step, y: 0 },
      ArrowUp: { x: 0, y: step },
      ArrowDown: { x: 0, y: -step },
    };
    if (moves[e.key]) {
      e.preventDefault();
      setOffset((prev) => clamp({ x: prev.x + moves[e.key].x, y: prev.y + moves[e.key].y }));
    } else if (e.key === "+" || e.key === "=") {
      changeZoom(zoom + 0.25);
    } else if (e.key === "-") {
      changeZoom(zoom - 0.25);
    }
  }

  return (
    <Dialog open={!!file} onOpenChange={(open) => !open && props.onCancel()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Crop photo</DialogTitle>
          <DialogDescription>Drag to move the photo and use the slider to zoom.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4">
          <button
            type="button"
            aria-label="Photo crop area. Use the arrow keys to move the photo."
            className="relative cursor-grab touch-none overflow-hidden rounded-lg bg-muted outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing"
            style={{ width: VIEW, height: VIEW }}
            onKeyDown={onKeyDown}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY, start: offset };
            }}
            onPointerMove={(e) => {
              const start = drag.current;
              if (start) {
                setOffset(clamp({ x: start.start.x + e.clientX - start.x, y: start.start.y + e.clientY - start.y }));
              }
            }}
            onPointerUp={() => {
              drag.current = undefined;
            }}
            onWheel={(e) => changeZoom(zoom - e.deltaY / 500)}
          >
            {image && (
              <img
                src={image.url}
                alt=""
                draggable={false}
                className="pointer-events-none absolute max-w-none"
                style={{
                  width: shownWidth,
                  height: shownHeight,
                  left: (VIEW - shownWidth) / 2 + offset.x,
                  top: (VIEW - shownHeight) / 2 + offset.y,
                }}
              />
            )}
            <span className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_9999px_rgb(0_0_0/0.45)]" />
            {error && (
              <span className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm">
                This file couldn't be read as an image.
              </span>
            )}
          </button>
          <div className="flex w-full items-center gap-2 text-muted-foreground">
            <ZoomOutIcon className="size-4" aria-hidden />
            <input
              type="range"
              aria-label="Zoom"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              value={zoom}
              disabled={!image}
              className="h-1.5 flex-1 accent-primary"
              onChange={(e) => changeZoom(Number(e.target.value))}
            />
            <ZoomInIcon className="size-4" aria-hidden />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={props.onCancel}>
            Cancel
          </Button>
          <Button disabled={!image} onClick={apply}>
            Use photo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
