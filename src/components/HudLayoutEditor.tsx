import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import {
  drawTouchControlsLayer,
  getHudBarHeight,
  getTouchLayout,
  TouchLayout,
} from '../game/hud';
import { CustomTouchLayout, TouchControlId } from '../game/types';

interface HudLayoutEditorProps {
  initialLayout?: CustomTouchLayout;
  onSave: (layout: CustomTouchLayout) => void;
  onCancel: () => void;
}

const CONTROL_META: {
  id: TouchControlId;
  label: string;
  getGeom: (L: TouchLayout) => { x: number; y: number; r: number };
}[] = [
  { id: 'joy', label: '移動スティック', getGeom: (L) => ({ x: L.joyX, y: L.joyY, r: L.joyR }) },
  { id: 'fire', label: '発砲', getGeom: (L) => ({ x: L.fireX, y: L.fireY, r: L.fireR }) },
  { id: 'jump', label: 'ジャンプ', getGeom: (L) => ({ x: L.jumpX, y: L.jumpY, r: L.jumpR }) },
  { id: 'swap', label: '武器切替', getGeom: (L) => ({ x: L.swapX, y: L.swapY, r: L.swapR }) },
  { id: 'heal', label: '回復 (♡+)', getGeom: (L) => ({ x: L.healX, y: L.healY, r: L.healR }) },
];

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

function cloneLayout(layout?: CustomTouchLayout): CustomTouchLayout {
  const out: CustomTouchLayout = {};
  if (!layout) return out;
  for (const { id } of CONTROL_META) {
    const entry = layout[id];
    if (entry) {
      out[id] = { x: entry.x, y: entry.y, scale: entry.scale };
    }
  }
  return out;
}

export default function HudLayoutEditor({
  initialLayout,
  onSave,
  onCancel,
}: HudLayoutEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [draft, setDraft] = useState<CustomTouchLayout>(() => cloneLayout(initialLayout));
  const [selected, setSelected] = useState<TouchControlId>('joy');
  const [viewport, setViewport] = useState(() => ({
    w: window.innerWidth,
    h: window.innerHeight,
  }));

  const dragStateRef = useRef<{
    mode: 'move' | 'resize' | null;
    id: TouchControlId;
    pointerId: number | null;
    offsetX: number;
    offsetY: number;
  }>({
    mode: null,
    id: 'joy',
    pointerId: null,
    offsetX: 0,
    offsetY: 0,
  });

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const defaultLayout = useMemo(
    () => getTouchLayout(viewport.w, viewport.h),
    [viewport.w, viewport.h]
  );

  const activeLayout = useMemo(
    () => getTouchLayout(viewport.w, viewport.h, draft),
    [viewport.w, viewport.h, draft]
  );

  const selectedScale = draft[selected]?.scale ?? 1;
  const selectedMeta = CONTROL_META.find((m) => m.id === selected) ?? CONTROL_META[0];

  const getResizeHandlePos = useCallback((L: TouchLayout, id: TouchControlId) => {
    const meta = CONTROL_META.find((m) => m.id === id)!;
    const g = meta.getGeom(L);
    const angle = Math.PI / 4;
    return {
      hx: g.x + Math.cos(angle) * g.r,
      hy: g.y + Math.sin(angle) * g.r,
    };
  }, []);

  // Draw visual editor canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = viewport.w;
    const cssH = viewport.h;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    const g = canvas.getContext('2d');
    if (!g) return;
    const W = canvas.width;
    const H = canvas.height;
    g.clearRect(0, 0, W, H);

    // Subtle alignment grid
    g.save();
    g.strokeStyle = 'rgba(255, 220, 160, 0.08)';
    g.lineWidth = Math.max(1, dpr);
    const step = Math.max(40, Math.min(cssW, cssH) / 10);
    for (let x = step; x < cssW; x += step) {
      g.beginPath();
      g.moveTo(x * dpr, 0);
      g.lineTo(x * dpr, H);
      g.stroke();
    }
    for (let y = step; y < cssH; y += step) {
      g.beginPath();
      g.moveTo(0, y * dpr);
      g.lineTo(W, y * dpr);
      g.stroke();
    }
    // Center cross guides
    g.strokeStyle = 'rgba(255, 190, 90, 0.16)';
    g.setLineDash([6 * dpr, 6 * dpr]);
    g.beginPath();
    g.moveTo(W / 2, 0);
    g.lineTo(W / 2, H);
    g.moveTo(0, H / 2);
    g.lineTo(W, H / 2);
    g.stroke();
    g.restore();

    // Bottom HUD bar reference zone
    const barH = getHudBarHeight(cssW, cssH) * dpr;
    g.save();
    g.fillStyle = 'rgba(28, 24, 20, 0.65)';
    g.fillRect(0, H - barH, W, barH);
    g.strokeStyle = 'rgba(180, 160, 120, 0.45)';
    g.lineWidth = Math.max(1, 1.5 * dpr);
    g.strokeRect(0, H - barH, W, barH);
    g.fillStyle = 'rgba(220, 200, 160, 0.55)';
    g.font = `bold ${Math.round(12 * dpr)}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('HUD ステータスバー（下段）', W / 2, H - barH / 2);
    g.restore();

    // Draw all 5 actual buttons using the shared HUD renderer
    drawTouchControlsLayer(g, dpr, activeLayout, {
      showHeal: true,
      elapsed: 0.4,
    });

    // Draw selection outlines, labels, and corner resize handle
    for (const meta of CONTROL_META) {
      const geom = meta.getGeom(activeLayout);
      const isSel = meta.id === selected;
      const cx = geom.x * dpr;
      const cy = geom.y * dpr;
      const r = geom.r * dpr;

      g.save();
      if (isSel) {
        g.strokeStyle = '#ffcc55';
        g.lineWidth = Math.max(2, 2.5 * dpr);
        g.setLineDash([7 * dpr, 4 * dpr]);
        g.beginPath();
        g.arc(cx, cy, r + 5 * dpr, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);

        // Corner resize handle
        const { hx, hy } = getResizeHandlePos(activeLayout, meta.id);
        const hr = 11 * dpr;
        g.fillStyle = '#ff9922';
        g.beginPath();
        g.arc(hx * dpr, hy * dpr, hr, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#111';
        g.lineWidth = Math.max(1.5, 2 * dpr);
        g.stroke();

        // Diagonal resize arrows inside handle
        const ar = hr * 0.48;
        g.strokeStyle = '#fff';
        g.lineWidth = Math.max(1.5, 1.8 * dpr);
        g.beginPath();
        g.moveTo(hx * dpr - ar, hy * dpr - ar);
        g.lineTo(hx * dpr + ar, hy * dpr + ar);
        g.stroke();
      } else {
        g.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        g.lineWidth = Math.max(1, 1.2 * dpr);
        g.setLineDash([4 * dpr, 4 * dpr]);
        g.beginPath();
        g.arc(cx, cy, r + 3 * dpr, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
      }

      // Label tag near button
      const labelY = cy - r - 15 * dpr > 70 * dpr ? cy - r - 14 * dpr : cy + r + 16 * dpr;
      g.font = `bold ${Math.round(11 * dpr)}px sans-serif`;
      const textW = g.measureText(meta.label).width;
      const padX = 7 * dpr;
      const boxH = 18 * dpr;
      g.fillStyle = isSel ? 'rgba(180, 70, 10, 0.92)' : 'rgba(16, 14, 14, 0.78)';
      g.fillRect(cx - textW / 2 - padX, labelY - boxH / 2, textW + padX * 2, boxH);
      g.strokeStyle = isSel ? '#ffcc55' : 'rgba(200, 185, 160, 0.4)';
      g.lineWidth = Math.max(1, dpr);
      g.strokeRect(cx - textW / 2 - padX, labelY - boxH / 2, textW + padX * 2, boxH);
      g.fillStyle = isSel ? '#fff' : '#ddd';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(meta.label, cx, labelY);
      g.restore();
    }
  }, [activeLayout, selected, viewport, getResizeHandlePos]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    const px = e.clientX;
    const py = e.clientY;

    // 1) Check selected button's resize handle first
    const { hx, hy } = getResizeHandlePos(activeLayout, selected);
    if (Math.hypot(px - hx, py - hy) <= 22) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragStateRef.current = {
        mode: 'resize',
        id: selected,
        pointerId: e.pointerId,
        offsetX: 0,
        offsetY: 0,
      };
      return;
    }

    // 2) Hit test all buttons (smallest/top-priority first)
    const hitOrder: TouchControlId[] = ['heal', 'swap', 'jump', 'fire', 'joy'];
    for (const id of hitOrder) {
      const meta = CONTROL_META.find((m) => m.id === id)!;
      const geom = meta.getGeom(activeLayout);
      if (Math.hypot(px - geom.x, py - geom.y) <= geom.r + 10) {
        setSelected(id);
        e.currentTarget.setPointerCapture(e.pointerId);
        dragStateRef.current = {
          mode: 'move',
          id,
          pointerId: e.pointerId,
          offsetX: geom.x - px,
          offsetY: geom.y - py,
        };
        return;
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = dragStateRef.current;
    if (!st.mode || st.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const meta = CONTROL_META.find((m) => m.id === st.id)!;
    const baseGeom = meta.getGeom(defaultLayout);
    const curGeom = meta.getGeom(activeLayout);

    if (st.mode === 'move') {
      let nx = e.clientX + st.offsetX;
      let ny = e.clientY + st.offsetY;

      // Subtle magnetic alignment with sibling buttons & screen center
      const snapThreshold = 7;
      if (Math.abs(nx - viewport.w / 2) < snapThreshold) nx = viewport.w / 2;
      for (const other of CONTROL_META) {
        if (other.id === st.id) continue;
        const og = other.getGeom(activeLayout);
        if (Math.abs(nx - og.x) < snapThreshold) nx = og.x;
        if (Math.abs(ny - og.y) < snapThreshold) ny = og.y;
      }

      const r = curGeom.r;
      const clampedX = clamp(nx, r + 6, Math.max(r + 6, viewport.w - r - 6));
      const clampedY = clamp(ny, r + 6, Math.max(r + 6, viewport.h - r - 6));

      setDraft((prev) => ({
        ...prev,
        [st.id]: {
          x: clampedX / Math.max(1, viewport.w),
          y: clampedY / Math.max(1, viewport.h),
          scale: prev[st.id]?.scale ?? 1,
        },
      }));
    } else if (st.mode === 'resize') {
      const dist = Math.hypot(e.clientX - curGeom.x, e.clientY - curGeom.y);
      const nextScale = clamp(Math.round((dist / Math.max(1, baseGeom.r)) * 20) / 20, 0.5, 1.8);
      setDraft((prev) => ({
        ...prev,
        [st.id]: {
          x: prev[st.id]?.x ?? curGeom.x / Math.max(1, viewport.w),
          y: prev[st.id]?.y ?? curGeom.y / Math.max(1, viewport.h),
          scale: nextScale,
        },
      }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current.pointerId === e.pointerId) {
      dragStateRef.current.mode = null;
      dragStateRef.current.pointerId = null;
    }
  };

  const handleScaleSlider = (val: number) => {
    const meta = CONTROL_META.find((m) => m.id === selected)!;
    const curGeom = meta.getGeom(activeLayout);
    setDraft((prev) => ({
      ...prev,
      [selected]: {
        x: prev[selected]?.x ?? curGeom.x / Math.max(1, viewport.w),
        y: prev[selected]?.y ?? curGeom.y / Math.max(1, viewport.h),
        scale: val,
      },
    }));
  };

  const handleResetSelected = () => {
    setDraft((prev) => {
      const next = { ...prev };
      delete next[selected];
      return next;
    });
  };

  const handleResetAll = () => {
    setDraft({});
  };

  // Dock control bar at bottom-center if selected button is near the top, otherwise top-center
  const selGeom = selectedMeta.getGeom(activeLayout);
  const dockBottom = selGeom.y < 145;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[20] select-none bg-[#0a080acc] font-sans text-[#eee]"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
      />

      <div
        className={`pointer-events-auto fixed left-1/2 z-[21] flex w-[min(94vw,430px)] -translate-x-1/2 flex-col gap-2 border border-[#743] bg-[#140e0ee8] px-3.5 py-2.5 shadow-xl ${
          dockBottom ? 'bottom-3' : 'top-3'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-bold tracking-wide text-[#fc8]">
            選択中: <span className="text-white">{selectedMeta.label}</span>
          </span>
          <span className="text-[11px] text-[#bba]">ドラッグで移動 / 橙丸・スライダーで拡大縮小</span>
        </div>

        <label className="flex items-center gap-2.5 text-xs">
          <span className="min-w-[44px] text-[#e5d8c0]">大きさ</span>
          <input
            type="range"
            min={0.5}
            max={1.8}
            step={0.05}
            value={selectedScale}
            onChange={(e) => handleScaleSlider(Number(e.target.value))}
            className="flex-1 accent-[#d21]"
          />
          <span className="w-[44px] text-right font-mono text-xs text-[#fc8]">
            {Math.round(selectedScale * 100)}%
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#322] pt-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleResetSelected}
              className="cursor-pointer border border-[#544] bg-[#201818] px-2 py-1 text-[11px] text-[#dcb] hover:border-[#fc8] hover:text-white"
            >
              選択を戻す
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              className="flex cursor-pointer items-center gap-1 border border-[#644] bg-[#241616] px-2 py-1 text-[11px] text-[#ebb] hover:border-[#f66] hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              全リセット
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCancel}
              className="flex cursor-pointer items-center gap-1 border border-[#655] bg-[#1a1414] px-2.5 py-1 text-xs text-[#ccc] hover:border-[#aaa] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              戻る
            </button>
            <button
              type="button"
              onClick={() => onSave(cloneLayout(draft))}
              className="flex cursor-pointer items-center gap-1 border border-[#d21] bg-[#5a120a] px-3 py-1 text-xs font-bold text-[#fc8] hover:bg-[#7a1a0e] hover:text-white"
            >
              <Check className="h-3.5 w-3.5" />
              保存
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
