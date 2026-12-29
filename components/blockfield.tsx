import { useEffect, useRef, useState } from "react";
import { useRecoilValue } from "recoil";
import { themeState } from "@/state/theme";

/**
 * Crewbase's artwork: a field of building blocks that rises into a hill.
 * The glowing blocks are staff on shift, and every so often one hops as someone clocks on.
 * Used on the landing page, sign-in and other full-screen pages.
 */

export type Look = "dark" | "light";

/* ------------------------------------------------------------------ */
/* The block field                                                     */
/* ------------------------------------------------------------------ */

const N = 22; // blocks along each side

// A fixed pseudo-random sequence, so the field looks the same on every visit
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

// Each block's height in levels: a big hill, a smaller one, and a low ridge, stepped like terraces
const LEVELS: number[][] = Array.from({ length: N }, (_, i) =>
  Array.from({ length: N }, (_, j) => {
    const g = (cx: number, cy: number, r: number, a: number) => a * Math.exp(-((i - cx) ** 2 + (j - cy) ** 2) / (2 * r * r));
    const h = g(9, 10, 4.6, 9) + g(15, 5, 3, 4.5) + g(5, 17, 3.4, 3) + 0.6 * Math.sin(i * 0.7) * Math.cos(j * 0.6);
    return Math.max(0, Math.round(h));
  })
);
const MAX_LEVEL = Math.max(...LEVELS.flat());

// Blocks that are "on shift": the higher ground is busier
const LIT = (() => {
  const rnd = seeded(42);
  const lit = new Set<string>();
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) if (rnd() < 0.02 + (LEVELS[i][j] / MAX_LEVEL) * 0.13) lit.add(`${i},${j}`);
  return lit;
})();

const PALETTE: Record<Look, { tops: string[]; lit: string; litSide: string; edge: string; glow: string }> = {
  dark: {
    tops: ["#141a16", "#16231b", "#173020", "#153f27", "#0f5233", "#0b6640", "#0d7a4f", "#129163", "#1eaa75", "#3bc48c", "#62d9a5"],
    lit: "#b6ffd9",
    litSide: "#4fe3a0",
    edge: "rgba(0,0,0,0.35)",
    glow: "rgba(120,255,190,0.55)",
  },
  light: {
    tops: ["#e9ece6", "#e1e8e0", "#d3e3d6", "#bfdcc8", "#a3d1b5", "#80c19c", "#58ad80", "#2f9566", "#137f52", "#0d6a45", "#0a5538"],
    lit: "#6df0ae",
    litSide: "#2fcf86",
    edge: "rgba(16,18,16,0.10)",
    glow: "rgba(40,220,140,0.55)",
  },
};

function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

export default function BlockField({ look, density = 1 }: { look: Look; density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const colours = PALETTE[look];
    let frame = 0;
    let started = 0;
    let lastPulse = 0;
    const pulses = new Map<string, number>(); // block -> when it clocked on

    const draw = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);

      // Size the field to the box: it overflows a little so it bleeds off the edges
      const s = Math.max(rect.width / (N * 1.55), rect.height / (N * 0.95)) * density; // half-width of a block
      const hx = s;
      const hy = s * 0.5;
      const unit = s * 0.62; // height of one level
      const ox = rect.width * 0.52;
      const oy = rect.height * 0.5 - N * hy + unit * 3.2;

      // One orchestrated moment: the field rises from flat when the page opens
      const rise = still ? 1 : Math.min(1, (now - started) / 1400);
      const ease = 1 - Math.pow(1 - rise, 3);

      for (let sum = 0; sum <= 2 * (N - 1); sum++) {
        for (let i = Math.max(0, sum - N + 1); i <= Math.min(N - 1, sum); i++) {
          const j = sum - i;
          const lvl = LEVELS[i][j];
          const key = `${i},${j}`;
          const lit = LIT.has(key);
          const delay = ((i + j) / (2 * N)) * 0.35;
          const local = still ? 1 : Math.max(0, Math.min(1, (ease - delay) / (1 - delay)));
          const pulse = pulses.get(key);
          const bump = pulse ? Math.max(0, 1 - (now - pulse) / 900) : 0;
          const h = (lvl + 1) * unit * local + bump * unit * 0.6;

          const cx = ox + (i - j) * hx;
          const cy = oy + (i + j) * hy - h;
          const top = lit ? colours.lit : colours.tops[Math.min(colours.tops.length - 1, Math.round((lvl / MAX_LEVEL) * (colours.tops.length - 1)))];
          const sideBase = lit ? colours.litSide : top;

          // Left side
          ctx.beginPath();
          ctx.moveTo(cx - hx, cy);
          ctx.lineTo(cx, cy + hy);
          ctx.lineTo(cx, cy + hy + h);
          ctx.lineTo(cx - hx, cy + h);
          ctx.closePath();
          ctx.fillStyle = shade(sideBase, look === "dark" ? 0.62 : 0.86);
          ctx.fill();
          // Right side
          ctx.beginPath();
          ctx.moveTo(cx + hx, cy);
          ctx.lineTo(cx, cy + hy);
          ctx.lineTo(cx, cy + hy + h);
          ctx.lineTo(cx + hx, cy + h);
          ctx.closePath();
          ctx.fillStyle = shade(sideBase, look === "dark" ? 0.42 : 0.74);
          ctx.fill();
          // Top
          ctx.beginPath();
          ctx.moveTo(cx, cy - hy);
          ctx.lineTo(cx + hx, cy);
          ctx.lineTo(cx, cy + hy);
          ctx.lineTo(cx - hx, cy);
          ctx.closePath();
          if (lit) {
            ctx.shadowColor = colours.glow;
            ctx.shadowBlur = s * 1.1;
          }
          ctx.fillStyle = top;
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = colours.edge;
          ctx.lineWidth = 1;
          ctx.stroke();
          // A stud on top, like a building block
          ctx.beginPath();
          ctx.ellipse(cx, cy - unit * 0.06, hx * 0.38, hy * 0.38, 0, 0, Math.PI * 2);
          ctx.fillStyle = lit ? "rgba(255,255,255,0.7)" : look === "dark" ? "rgba(255,255,255,0.07)" : "rgba(255,255,255,0.32)";
          ctx.fill();
        }
      }

      if (!still) {
        // Every so often someone clocks on and their block hops
        if (rise >= 1 && now - lastPulse > 1100) {
          lastPulse = now;
          const keys = Array.from(LIT);
          pulses.set(keys[Math.floor(Math.random() * keys.length)], now);
        }
        frame = requestAnimationFrame(draw);
      }
    };

    const start = (t: number) => {
      started = t;
      draw(t);
    };
    frame = requestAnimationFrame(start);
    const onResize = () => still && draw(performance.now());
    window.addEventListener("resize", onResize);
    // Pause the animation while the tab is hidden
    const onVisible = () => {
      if (still) return;
      cancelAnimationFrame(frame);
      if (!document.hidden) frame = requestAnimationFrame(draw);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [look]);

  return <canvas ref={ref} aria-hidden="true" className="block h-full w-full" />;
}


/**
 * The block field as a page backdrop, following the site's light/dark setting.
 * `className` places it; the edges fade into the page so text can sit beside it.
 */
export function PageArt({ className = "", fade = "left" }: { className?: string; fade?: "left" | "none" }) {
  const theme = useRecoilValue(themeState);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const look: Look = mounted && theme === "light" ? "light" : "dark";
  return (
    <div className={`pointer-events-none absolute ${className}`} aria-hidden="true">
      <BlockField look={look} density={0.9} />
      {fade === "left" && <div className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-[#f5f6f3] to-transparent dark:from-[#0c0f0d]" />}
      <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#f5f6f3] via-[#f5f6f3]/70 to-transparent dark:from-[#0c0f0d] dark:via-[#0c0f0d]/70" />
    </div>
  );
}
