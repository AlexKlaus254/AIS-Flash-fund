import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

/**
 * Lightweight confetti burst (no extra dependency).
 * Call `burstConfetti()` from anywhere; <ConfettiHost /> is mounted once in the root layout.
 */
type Listener = () => void;
const listeners = new Set<Listener>();

export function burstConfetti() {
  listeners.forEach((l) => l());
}

const COLORS = ["var(--primary)", "var(--navy)", "var(--success)", "var(--info)", "var(--warning)"];
const PIECES = 36;

interface Piece {
  id: number;
  x: number;
  y: number;
  rotate: number;
  color: string;
  w: number;
  h: number;
  delay: number;
}

function makePieces(seed: number): Piece[] {
  return Array.from({ length: PIECES }, (_, i) => {
    const angle = (Math.PI * 2 * i) / PIECES + Math.random() * 0.5;
    const dist = 140 + Math.random() * 220;
    return {
      id: seed * 1000 + i,
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist - 120,
      rotate: (Math.random() - 0.5) * 720,
      color: COLORS[i % COLORS.length] ?? "var(--primary)",
      w: 6 + Math.random() * 6,
      h: 10 + Math.random() * 8,
      delay: Math.random() * 0.08,
    };
  });
}

export function ConfettiHost() {
  const reduce = useReducedMotion();
  const [bursts, setBursts] = useState<{ key: number; pieces: Piece[] }[]>([]);

  useEffect(() => {
    const l = () => {
      if (reduce) return;
      const key = Date.now();
      setBursts((b) => [...b, { key, pieces: makePieces(key % 997) }]);
      window.setTimeout(() => setBursts((b) => b.filter((x) => x.key !== key)), 1600);
    };
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, [reduce]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[100] overflow-hidden">
      <AnimatePresence>
        {bursts.map((b) =>
          b.pieces.map((p) => (
            <motion.span
              key={p.id}
              className="absolute left-1/2 top-1/2 rounded-[2px]"
              style={{ width: p.w, height: p.h, backgroundColor: p.color }}
              initial={{ x: 0, y: 0, rotate: 0, opacity: 1, scale: 0.6 }}
              animate={{
                x: p.x,
                y: [0, p.y, p.y + 260],
                rotate: p.rotate,
                opacity: [1, 1, 0],
                scale: 1,
              }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.4, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
            />
          )),
        )}
      </AnimatePresence>
    </div>
  );
}
