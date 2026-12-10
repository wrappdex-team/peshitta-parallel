import { useEffect, useRef } from "react";
import { SHROUD_LAG, shroudSize } from "@/lib/shroud";

/** A centered cloth behind the home page. Scroll only moves a transform. */
export function ShroudVeil({ night }: { night: boolean }) {
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = ref.current;
    const root = img?.closest(".home-root");
    if (!img || !(root instanceof HTMLElement)) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    const fit = () => {
      const next = shroudSize(root.offsetHeight, window.innerHeight, reduce.matches);
      img.style.width = `${next.width}px`;
      img.style.height = `${next.height}px`;
      img.style.transform = `translate3d(-50%, ${next.lag * window.scrollY}px, 0)`;
    };
    const paint = () => {
      frame = 0;
      const lag = reduce.matches ? 0 : SHROUD_LAG;
      img.style.transform = `translate3d(-50%, ${lag * window.scrollY}px, 0)`;
    };
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(paint);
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
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [night]);

  const full = night ? "/shroud-night.webp" : "/shroud.webp";
  const small = night ? "/shroud-night-700.webp" : "/shroud-700.webp";
  return (
    <div className="shroud-frame" aria-hidden="true">
      <img
        ref={ref}
        className="shroud-veil"
        src={full}
        srcSet={`${small} 700w, ${full} 1389w`}
        sizes="(max-width: 800px) 340px, 720px"
        alt=""
        width={1389}
        height={5575}
        decoding="async"
      />
    </div>
  );
}
