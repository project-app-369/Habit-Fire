"use client";

import { useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { GripHorizontal, ImagePlus, StickyNote, X } from "lucide-react";
import { todayLocal } from "@habit-fire/core";
import { DatePicker } from "@/components/ui/DatePicker";
import { useToast } from "@/components/Toasts";
import { useI18n } from "@/lib/i18n";
import { deleteImages, putImage, shrinkImage, useImageUrl } from "@/lib/goalImages";
import { newId, type BoardItem, type PlannerData } from "@/lib/goalStore";

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const MIN_W = 16;
const BOARD_H = 640;

type Drag = { id: string; kind: "move" | "size"; sx: number; sy: number; ox: number; oy: number; ow: number; moved: boolean };

/**
 * A free board: drop pictures and short notes, drag them anywhere, pull the corner to resize.
 * The vision board and the journey board are the same thing with different items.
 */
export function FreeBoard({
  board,
  items,
  goalId,
  update,
  showDates,
  emptyText,
  label,
}: {
  board: BoardItem["board"];
  /** Items of this board that are on show (already filtered). */
  items: BoardItem[];
  /** The goal new items belong to; null = general. */
  goalId: string | null;
  update: (f: (d: PlannerData) => PlannerData) => void;
  showDates?: boolean;
  emptyText: string;
  label: string;
}) {
  const { m } = useI18n();
  const t = m.goal.board;
  const toast = useToast();
  const surface = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const drag = useRef<Drag | null>(null);
  const [live, setLive] = useState<{ id: string; x: number; y: number; w: number } | null>(null);

  const place = (n: number) => ({ x: 4 + ((n * 9) % 40), y: 12 + ((n * 36) % 320) });

  function add(item: Omit<BoardItem, "id" | "board" | "goalId" | "date" | "x" | "y" | "w"> & { w?: number }) {
    update((d) => {
      const n = d.board.filter((b) => b.board === board).length;
      return { ...d, board: [...d.board, { id: newId(), board, goalId, date: todayLocal(), w: 42, ...place(n), ...item }] };
    });
  }

  async function addFiles(list: FileList | null) {
    if (!list) return;
    for (const f of Array.from(list)) {
      if (!f.type.startsWith("image/")) {
        toast("error", t.notImage);
        continue;
      }
      try {
        const id = newId();
        await putImage(id, await shrinkImage(f));
        add({ kind: "image", text: "", imageId: id });
      } catch {
        toast("error", t.tooBig);
      }
    }
    if (file.current) file.current.value = "";
  }

  function remove(item: BoardItem) {
    update((d) => ({ ...d, board: d.board.filter((b) => b.id !== item.id) }));
    if (item.imageId) void deleteImages([item.imageId]).catch(() => {});
    toast("info", t.removed);
  }

  function down(e: RPointerEvent<HTMLElement>, item: BoardItem, kind: Drag["kind"]) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: item.id, kind, sx: e.clientX, sy: e.clientY, ox: item.x, oy: item.y, ow: item.w, moved: false };
    setLive({ id: item.id, x: item.x, y: item.y, w: item.w });
  }

  function move(e: RPointerEvent<HTMLElement>) {
    const g = drag.current;
    const box = surface.current?.getBoundingClientRect();
    if (!g || !box) return;
    const dx = ((e.clientX - g.sx) / box.width) * 100;
    const dy = e.clientY - g.sy;
    g.moved = true;
    if (g.kind === "move") setLive({ id: g.id, x: clamp(g.ox + dx, 0, 100 - g.ow), y: clamp(g.oy + dy, 0, BOARD_H - 60), w: g.ow });
    else {
      const w = clamp(g.ow + dx, MIN_W, 100 - g.ox);
      setLive({ id: g.id, x: g.ox, y: g.oy, w });
    }
  }

  function up() {
    const g = drag.current;
    drag.current = null;
    const l = live;
    setLive(null);
    if (!g || !l || !g.moved) return;
    // The moved item goes on top.
    update((d) => {
      const it = d.board.find((b) => b.id === l.id);
      if (!it) return d;
      return { ...d, board: [...d.board.filter((b) => b.id !== l.id), { ...it, x: l.x, y: l.y, w: l.w }] };
    });
  }

  return (
    <section className="card flex flex-col gap-3 p-3 sm:p-4" aria-label={label}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-ghost" onClick={() => file.current?.click()}>
          <ImagePlus className="h-4 w-4" aria-hidden />
          {t.addPicture}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => add({ kind: "note", text: "", imageId: null })}>
          <StickyNote className="h-4 w-4" aria-hidden />
          {t.addNote}
        </button>
        <input ref={file} type="file" accept="image/*" multiple className="hidden" onChange={(e) => void addFiles(e.target.files)} aria-label={t.addPicture} />
        <p className="meta ml-auto hidden sm:block">{t.moveHint}</p>
      </div>

      <div
        ref={surface}
        className="relative w-full overflow-hidden rounded-xl border border-dashed border-line bg-base/40"
        style={{ height: BOARD_H, backgroundImage: "radial-gradient(var(--line) 1px, transparent 1px)", backgroundSize: "22px 22px" }}
      >
        {items.length === 0 && (
          <p className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-zinc-500">{emptyText}</p>
        )}
        {items.map((item, i) => {
          const at = live && live.id === item.id ? live : item;
          return (
            <BoardCard
              key={item.id}
              item={item}
              x={at.x}
              y={at.y}
              w={at.w}
              z={i + 1}
              active={live?.id === item.id}
              showDate={!!showDates}
              onDown={down}
              onMove={move}
              onUp={up}
              onRemove={() => remove(item)}
              onText={(text) => update((d) => ({ ...d, board: d.board.map((b) => (b.id === item.id ? { ...b, text } : b)) }))}
              onDate={(date) => update((d) => ({ ...d, board: d.board.map((b) => (b.id === item.id ? { ...b, date } : b)) }))}
            />
          );
        })}
      </div>
    </section>
  );
}

function BoardCard({
  item,
  x,
  y,
  w,
  z,
  active,
  showDate,
  onDown,
  onMove,
  onUp,
  onRemove,
  onText,
  onDate,
}: {
  item: BoardItem;
  x: number;
  y: number;
  w: number;
  z: number;
  active: boolean;
  showDate: boolean;
  onDown: (e: RPointerEvent<HTMLElement>, item: BoardItem, kind: Drag["kind"]) => void;
  onMove: (e: RPointerEvent<HTMLElement>) => void;
  onUp: () => void;
  onRemove: () => void;
  onText: (t: string) => void;
  onDate: (d: string) => void;
}) {
  const { m, fmt } = useI18n();
  const t = m.goal.board;
  const url = useImageUrl(item.imageId);
  return (
    <article
      className={`absolute flex flex-col overflow-hidden rounded-xl border bg-surface shadow-lg ${active ? "border-accent" : "border-line"}`}
      style={{ left: `${x}%`, top: y, width: `${w}%`, zIndex: active ? 999 : z }}
    >
      <div
        className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center bg-line/60 text-zinc-500 active:cursor-grabbing"
        onPointerDown={(e) => onDown(e, item, "move")}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        aria-label={t.moveHint}
        title={t.moveHint}
      >
        <GripHorizontal className="h-4 w-4" aria-hidden />
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`${t.remove}: ${item.kind === "image" ? t.pictureLabel : t.noteLabel}`}
        className="absolute right-0.5 top-0 flex h-6 w-6 items-center justify-center rounded-full text-zinc-300 hover:text-white"
      >
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
      {item.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        url ? <img src={url} alt="" draggable={false} className="block h-auto w-full select-none" /> : <div className="aspect-[4/3] w-full animate-pulse bg-line/40" />
      ) : (
        <textarea
          value={item.text}
          onChange={(e) => onText(e.target.value)}
          placeholder={t.notePlaceholder}
          aria-label={t.noteLabel}
          maxLength={400}
          className="min-h-[7rem] w-full resize-none bg-transparent p-2.5 text-sm leading-snug text-zinc-100 outline-none placeholder:text-zinc-600"
        />
      )}
      {showDate && (
        <div className="flex items-center justify-between gap-1 border-t border-line py-1 pl-2 pr-6">
          <span className="meta whitespace-nowrap">{fmt.dayMonth(item.date)}</span>
          <DatePicker label={t.date} value={item.date} onChange={onDate} compact align="right" />
        </div>
      )}
      <span
        role="presentation"
        aria-label={t.resize}
        title={t.resize}
        className="absolute bottom-0 right-0 h-5 w-5 cursor-nwse-resize touch-none"
        style={{ background: "linear-gradient(135deg, transparent 55%, var(--accent) 55%)", opacity: 0.8 }}
        onPointerDown={(e) => onDown(e, item, "size")}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
    </article>
  );
}
