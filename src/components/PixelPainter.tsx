import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Pipette, Pencil, Grid, Upload } from 'lucide-react';
import { dataUrlToImageData, imageDataToDataUrl } from '../utils/pixelEngine';

interface PixelPainterProps {
  textureDataUrl: string;
  textureSize: 16 | 32 | 64;
  onChangeTexture: (nextUrl: string) => void;
}

const SWATCHES = [
  '#10b981',
  '#22c55e',
  '#f59e0b',
  '#fde047',
  '#ef4444',
  '#991b1b',
  '#3b82f6',
  '#06b6d4',
  '#a855f7',
  '#7c5333',
  '#475569',
  '#f8fafc',
  '#18181b',
];

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return [255, 255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

function rgbaToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => v.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export const PixelPainter: React.FC<PixelPainterProps> = ({
  textureDataUrl,
  textureSize,
  onChangeTexture,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);

  const [tool, setTool] = useState<'pencil' | 'eraser' | 'eyedropper'>('pencil');
  const [color, setColor] = useState('#10b981');
  const [showPixelGrid, setShowPixelGrid] = useState(true);
  const [isDrawing, setIsDrawing] = useState(false);

  const canvasDisplaySize = 192;

  const drawPreview = () => {
    const canvas = canvasRef.current;
    const imgData = imageDataRef.current;
    if (!canvas || !imgData) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvasDisplaySize, canvasDisplaySize);

    // Checkerboard transparency backdrop
    const cell = canvasDisplaySize / textureSize;
    for (let y = 0; y < textureSize; y++) {
      for (let x = 0; x < textureSize; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#1b1f28' : '#242936';
        ctx.fillRect(x * cell, y * cell, cell, cell);
        const offset = (y * textureSize + x) * 4;
        const a = imgData.data[offset + 3];
        if (a > 0) {
          ctx.fillStyle = `rgba(${imgData.data[offset]},${imgData.data[offset + 1]},${imgData.data[offset + 2]},${a / 255})`;
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }

    if (showPixelGrid && textureSize <= 32) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= textureSize; i++) {
        const pos = Math.round(i * cell) + 0.5;
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, canvasDisplaySize);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, pos);
        ctx.lineTo(canvasDisplaySize, pos);
        ctx.stroke();
      }
    }
  };

  useEffect(() => {
    let active = true;
    dataUrlToImageData(textureDataUrl, textureSize)
      .then((imgData) => {
        if (!active) return;
        imageDataRef.current = imgData;
        drawPreview();
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [textureDataUrl, textureSize]);

  useEffect(() => {
    drawPreview();
  }, [showPixelGrid]);

  const applyAtPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const imgData = imageDataRef.current;
    if (!canvas || !imgData) return;

    const rect = canvas.getBoundingClientRect();
    const px = Math.floor(((e.clientX - rect.left) / rect.width) * textureSize);
    const py = Math.floor(((e.clientY - rect.top) / rect.height) * textureSize);
    if (px < 0 || py < 0 || px >= textureSize || py >= textureSize) return;

    const offset = (py * textureSize + px) * 4;

    if (tool === 'eyedropper') {
      if (imgData.data[offset + 3] > 0) {
        setColor(rgbaToHex(imgData.data[offset], imgData.data[offset + 1], imgData.data[offset + 2]));
        setTool('pencil');
      }
      return;
    }

    if (tool === 'eraser') {
      imgData.data[offset + 3] = 0;
    } else {
      const [r, g, b, a] = hexToRgba(color);
      imgData.data[offset] = r;
      imgData.data[offset + 1] = g;
      imgData.data[offset + 2] = b;
      imgData.data[offset + 3] = a;
    }

    drawPreview();
    onChangeTexture(imageDataToDataUrl(imgData));
  };

  const handleUploadPng = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeTexture(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col sm:flex-row items-start gap-5">
      <div className="shrink-0">
        <canvas
          ref={canvasRef}
          width={canvasDisplaySize}
          height={canvasDisplaySize}
          onPointerDown={(e) => {
            setIsDrawing(true);
            applyAtPointer(e);
          }}
          onPointerMove={(e) => {
            if (isDrawing) applyAtPointer(e);
          }}
          onPointerUp={() => setIsDrawing(false)}
          onPointerLeave={() => setIsDrawing(false)}
          className="rounded-lg border border-white/15 cursor-crosshair pixelated touch-none"
        />
      </div>

      <div className="flex-1 space-y-3 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTool('pencil')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              tool === 'pencil'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-[#1E222B] text-slate-300 hover:text-white border border-white/10'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            画笔
          </button>
          <button
            type="button"
            onClick={() => setTool('eraser')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              tool === 'eraser'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-[#1E222B] text-slate-300 hover:text-white border border-white/10'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" />
            橡皮擦
          </button>
          <button
            type="button"
            onClick={() => setTool('eyedropper')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              tool === 'eyedropper'
                ? 'bg-sky-400 text-slate-950'
                : 'bg-[#1E222B] text-slate-300 hover:text-white border border-white/10'
            }`}
          >
            <Pipette className="w-3.5 h-3.5" />
            吸色
          </button>
          <button
            type="button"
            onClick={() => setShowPixelGrid((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              showPixelGrid
                ? 'bg-[#262B36] text-slate-100 border border-white/20'
                : 'bg-[#1E222B] text-slate-400 border border-white/10'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            像素网格
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap bg-[#1E222B] text-slate-200 hover:bg-[#262B36] border border-white/10 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            导入 PNG 贴图
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png"
            onChange={handleUploadPng}
            className="hidden"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <span>颜色</span>
            <input
              type="color"
              value={color}
              onChange={(e) => {
                setColor(e.target.value);
                setTool('pencil');
              }}
              className="w-7 h-7 rounded cursor-pointer bg-transparent border border-white/15"
            />
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            {SWATCHES.map((sw) => (
              <button
                key={sw}
                type="button"
                aria-label={`选择颜色 ${sw}`}
                onClick={() => {
                  setColor(sw);
                  setTool('pencil');
                }}
                style={{ backgroundColor: sw }}
                className={`w-5 h-5 rounded border transition-transform ${
                  color.toLowerCase() === sw.toLowerCase()
                    ? 'border-white scale-110'
                    : 'border-white/20 hover:scale-105'
                }`}
              />
            ))}
          </div>
        </div>

        <p className="text-xs text-slate-400">
          当前画布分辨率：<span className="font-mono-tabular text-slate-200">{textureSize}×{textureSize}</span> 像素。在左侧画板涂绘或导入 PNG 后，中央 3D 模型会即时同步刷新。
        </p>
      </div>
    </div>
  );
};
