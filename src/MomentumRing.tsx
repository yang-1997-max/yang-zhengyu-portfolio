import { useRef, useState, type PointerEvent } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";

export type MomentumRingItem = {
  id: string;
  title: string;
  description?: string;
  meta?: string;
  image?: string;
};

type MomentumRingProps = {
  items: MomentumRingItem[];
  index: number;
  onIndexChange: (index: number) => void;
  className?: string;
};

const cardWidth = 154;
const ringRadius = 174;
const ringStep = 0.72;

const wrapIndex = (value: number, total: number) =>
  ((value % total) + total) % total;

const circularOffset = (value: number, total: number) => {
  let offset = value;
  if (offset < -total / 2) offset += total;
  if (offset > total / 2) offset -= total;
  return offset;
};

export default function MomentumRing({
  items,
  index,
  onIndexChange,
  className = "",
}: MomentumRingProps) {
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, time: 0 });
  const didDrag = useRef(false);

  const moveTo = (nextIndex: number) => {
    onIndexChange(wrapIndex(nextIndex, items.length));
  };

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = { x: event.clientX, time: performance.now() };
    didDrag.current = false;
    setIsDragging(true);
    setDragOffset(0);
  };

  const updateDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const offset = event.clientX - dragStart.current.x;
    if (Math.abs(offset) > 6) didDrag.current = true;
    setDragOffset(offset);
  };

  const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const elapsed = Math.max(performance.now() - dragStart.current.time, 1);
    const velocity = dragOffset / elapsed;
    const projectedOffset = dragOffset + velocity * 120;
    const stepCount = Math.min(
      3,
      Math.max(1, Math.round(Math.abs(projectedOffset) / 105)),
    );

    if (Math.abs(projectedOffset) > 42) {
      moveTo(index + (projectedOffset < 0 ? stepCount : -stepCount));
    }

    setIsDragging(false);
    setDragOffset(0);
  };

  const effectiveIndex = index + dragOffset / 112;

  return (
    <div
      className={`relative overflow-hidden rounded-[26px] border border-white/10 bg-black/25 px-2 pb-3 pt-4 ${className}`}
      aria-label="视频项目圆环"
    >
      <div
        className="momentum-ring__stage relative mx-auto w-full touch-pan-y select-none"
        style={{ perspective: "900px" }}
        onPointerDown={startDrag}
        onPointerMove={updateDrag}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
      >
        <div className="momentum-ring__orbit" aria-hidden="true" />
        {items.map((item, itemIndex) => {
          const offset = circularOffset(itemIndex - effectiveIndex, items.length);
          const distance = Math.abs(offset);
          if (distance > 2.55) return null;

          const angle = offset * ringStep;
          const x = Math.sin(angle) * ringRadius;
          const z = (Math.cos(angle) - 1) * 132;
          const rotateY = -Math.sin(angle) * 36;
          const scale = Math.max(0.64, 1.02 - distance * 0.15);
          const blur = Math.min(distance * 1.8, 4.2);
          const opacity = Math.max(0.28, 1 - distance * 0.28);
          const active = distance < 0.34;

          return (
            <motion.button
              key={item.id}
              type="button"
              aria-pressed={itemIndex === index}
              animate={{
                x,
                z,
                rotateY,
                scale,
                opacity,
                filter: `blur(${blur}px)`,
              }}
              transition={
                isDragging
                  ? { duration: 0 }
                  : {
                      type: "spring",
                      stiffness: 250,
                      damping: 27,
                      mass: 0.78,
                    }
              }
              style={{
                width: cardWidth,
                zIndex: 30 - Math.round(distance * 7),
                transformStyle: "preserve-3d",
              }}
              onClick={() => {
                if (didDrag.current) return;
                moveTo(itemIndex);
              }}
              className={`momentum-ring__card absolute left-1/2 top-1/2 -ml-[77px] -mt-[70px] overflow-hidden rounded-[18px] border text-left ${
                active
                  ? "border-white/55 bg-[#111116] shadow-[0_18px_50px_rgba(0,0,0,0.58),0_0_28px_rgba(215,226,234,0.16)]"
                  : "border-white/12 bg-[#0d0d11]"
              }`}
            >
              {item.image ? (
                <img
                  src={item.image}
                  alt=""
                  loading="lazy"
                  draggable={false}
                  className="h-[92px] w-full object-cover"
                />
              ) : null}
              <span className="block px-2.5 pb-2.5 pt-2">
                <span className="flex items-start justify-between gap-2">
                  <span className="truncate text-[0.78rem] font-semibold text-[#E7EEF3]">
                    {item.title}
                  </span>
                  {item.meta ? (
                    <span className="shrink-0 text-[0.5rem] tracking-[0.14em] text-[#D7E2EA]/38">
                      {item.meta}
                    </span>
                  ) : null}
                </span>
                {item.description ? (
                  <span className="mt-1 block text-[0.54rem] uppercase tracking-[0.13em] text-[#D7E2EA]/46">
                    {item.description}
                  </span>
                ) : null}
              </span>
            </motion.button>
          );
        })}
      </div>

      <div className="relative z-40 mt-1 flex items-center justify-center gap-3">
        <button
          type="button"
          aria-label="上一个视频"
          onClick={() => moveTo(index - 1)}
          className="grid h-9 w-9 place-items-center rounded-full border border-white/12 bg-black/65 text-[#D7E2EA]/75 transition-colors hover:border-white/30 hover:text-white active:scale-95"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="min-w-16 text-center text-[0.58rem] tracking-[0.18em] text-[#D7E2EA]/55">
          {String(index + 1).padStart(2, "0")} /{" "}
          {String(items.length).padStart(2, "0")}
        </span>
        <button
          type="button"
          aria-label="下一个视频"
          onClick={() => moveTo(index + 1)}
          className="grid h-9 w-9 place-items-center rounded-full border border-white/12 bg-black/65 text-[#D7E2EA]/75 transition-colors hover:border-white/30 hover:text-white active:scale-95"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <p className="relative z-40 mt-1 text-center text-[0.56rem] tracking-[0.16em] text-[#D7E2EA]/38">
        左右拖动旋转 · 停靠即切换
      </p>
    </div>
  );
}
