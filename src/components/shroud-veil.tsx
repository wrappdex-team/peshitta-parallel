import { useEffect, useRef, useState } from "react";
import { SHROUD_LAG, shroudRepeat } from "@/lib/shroud";
import { usePrefs } from "@/lib/use-prefs";

/** The cloth behind every page, once the reader has turned the theme on. */
export function ShroudLayer() {
  const { prefs, ready } = usePrefs();
  if (!ready || prefs.shroudOn !== true) return null;
  return <ShroudVeil night={prefs.theme === "night"} />;
}

/** Centered copies of the cloth. Scroll only moves a transform. */
export function ShroudVeil({ night }: { night: boolean }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(2);

  useEffect(() => {
    const frame = frameRef.current;
    const stack = stackRef.current;
    const root = frame?.closest(".app-root");
    if (!frame || !stack || !(root instanceof HTMLElement)) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frameId = 0;

    const fit = () => {
      const next = shroudRepeat(root.offsetHeight, window.innerHeight, window.innerWidth, reduce.matches);
      stack.style.width = `${next.width}px`;
      stack.style.transform = `translate3d(-50%, ${next.lag * window.scrollY}px, 0)`;
      setCount(next.count);
    };
    const paint = () => {
      frameId = 0;
      const lag = reduce.matches ? 0 : SHROUD_LAG;
      stack.style.transform = `translate3d(-50%, ${lag * window.scrollY}px, 0)`;
    };
    const onScroll = () => {
      if (frameId) return;
      frameId = window.requestAnimationFrame(paint);
    };

    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(root);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", fit);
    reduce.addEventListener("change", fit);
    return () => {
      watch.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", fit);
      reduce.removeEventListener("change", fit);
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, [night]);

  const full = night ? "/shroud-night.webp" : "/shroud.webp";
  const small = night ? "/shroud-night-700.webp" : "/shroud-700.webp";
  return (
    <div ref={frameRef} className="shroud-frame" aria-hidden="true">
      <div ref={stackRef} className="shroud-veil">
        {Array.from({ length: count }, (_, index) => (
          <img
            key={index}
            className="shroud-tile"
            src={full}
            srcSet={`${small} 700w, ${full} 1389w`}
            sizes="(max-width: 800px) 340px, 720px"
            alt=""
            width={1389}
            height={5575}
            decoding="async"
          />
        ))}
      </div>
    </div>
  );
}
