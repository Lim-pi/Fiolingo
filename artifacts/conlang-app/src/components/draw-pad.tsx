import { useEffect, useRef, useState } from "react";
import { Eraser, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Pt = [number, number];
const SIZE = 512; // drawing resolution; shown at half that

/**
 * A square to draw a character in. Once `revealed`, the reference shows through under the
 * drawing so the learner can compare shape, proportion and stroke placement.
 * Nothing is uploaded or saved: the drawing only lives on screen.
 */
export function DrawPad({ reference, revealed, onDrawn }: { reference: React.ReactNode; revealed: boolean; onDrawn?: (hasInk: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Pt[][]>([]);
  const current = useRef<Pt[] | null>(null);
  const [count, setCount] = useState(0);

  const paint = () => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 14;
    const dark = document.documentElement.classList.contains("dark");
    ctx.strokeStyle = revealed ? (dark ? "#fb7185" : "#e11d48") : (dark ? "#f3f4f6" : "#111827");
    for (const s of [...strokes.current, ...(current.current ? [current.current] : [])]) {
      if (s.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(s[0]![0], s[0]![1]);
      if (s.length === 1) ctx.lineTo(s[0]![0] + 0.1, s[0]![1]);
      for (const p of s.slice(1)) ctx.lineTo(p[0], p[1]);
      ctx.stroke();
    }
  };
  useEffect(paint, [revealed, count]); // eslint-disable-line react-hooks/exhaustive-deps

  const point = (e: React.PointerEvent): Pt => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * SIZE, ((e.clientY - r.top) / r.height) * SIZE];
  };
  const down = (e: React.PointerEvent) => {
    if (revealed) return;
    canvas.current!.setPointerCapture(e.pointerId);
    current.current = [point(e)];
    paint();
  };
  const move = (e: React.PointerEvent) => {
    if (!current.current) return;
    current.current.push(point(e));
    paint();
  };
  const up = () => {
    if (!current.current) return;
    strokes.current.push(current.current);
    current.current = null;
    setCount(strokes.current.length);
    onDrawn?.(strokes.current.length > 0);
  };
  const undo = () => { strokes.current.pop(); setCount(strokes.current.length); onDrawn?.(strokes.current.length > 0); };
  const clear = () => { strokes.current = []; setCount(0); onDrawn?.(false); };

  return (
    <div className="space-y-2">
      <div className="relative mx-auto h-64 w-64 overflow-hidden rounded-xl border-2 bg-background">
        <div
          aria-hidden={!revealed}
          className={cn("absolute inset-0 flex items-center justify-center transition-opacity [&_img]:h-52 [&_img]:w-52 [&_span]:!text-[9rem] [&_span]:!leading-none", revealed ? "opacity-30" : "opacity-0")}
        >
          {reference}
        </div>
        <canvas
          ref={canvas}
          width={SIZE}
          height={SIZE}
          role="img"
          aria-label="Drawing area"
          className="absolute inset-0 h-full w-full touch-none cursor-crosshair"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
      </div>
      {!revealed && (
        <div className="flex justify-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={undo} disabled={count === 0}><Undo2 className="mr-1.5 h-4 w-4" />Undo</Button>
          <Button type="button" variant="ghost" size="sm" onClick={clear} disabled={count === 0}><Eraser className="mr-1.5 h-4 w-4" />Clear</Button>
        </div>
      )}
    </div>
  );
}
