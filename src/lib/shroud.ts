/** Reading progress for the home tile. The Shroud theme does not wait on it. */

export type ReadingWhole = {
  /** Lowest number of times any chapter has been read. Above 0 means every chapter. */
  times: number;
  /** Chapters opened at least once. */
  touched: number;
  /** Chapters in the Injeel. */
  chapters: number;
  /** Chapters opened at least once, as a percent of the Injeel. */
  percent: number;
  /** Chapters ahead on the next time through, as a percent. */
  nextPercent: number;
};

/** The percent of a first reading, then of the next time through. */
export function yourReadingPercent(whole: Pick<ReadingWhole, "times" | "percent" | "nextPercent">) {
  return whole.times > 0 ? whole.nextPercent : whole.percent;
}

/** What the home “Your reading” tile says. A finished pass is not shown as 0%. */
export function yourReadingNote(whole: Pick<ReadingWhole, "times" | "touched" | "chapters" | "nextPercent">) {
  if (whole.times > 0) {
    const through = `Read through ${whole.times}×`;
    return whole.nextPercent > 0 ? `${through} · next ${whole.nextPercent}%` : through;
  }
  return `${whole.touched} of ${whole.chapters}`;
}

/** Height ÷ width of one cloth. The picture is never stretched to the page. */
export const SHROUD_ASPECT = 5575 / 1389;
/** How far the cloth lags the page. Higher drifts slower. */
export const SHROUD_LAG = 0.28;

/** One cloth stays this wide. A phone keeps the small copy's size. */
export function shroudTileWidth(viewWidth: number) {
  const view = Math.max(1, viewWidth);
  if (view <= 800) return Math.round(Math.min(340, view));
  return Math.round(Math.min(720, view));
}

export type ShroudRepeat = {
  width: number;
  tileHeight: number;
  count: number;
  /** Stacked height of every copy, including the parallax slack. */
  height: number;
  lag: number;
};

/**
 * Repeat the cloth at its own aspect until a slower scroll still shows it
 * from the top of the page to the last line.
 */
export function shroudRepeat(pageHeight: number, viewHeight: number, viewWidth: number, reduce: boolean): ShroudRepeat {
  const width = shroudTileWidth(viewWidth);
  const tileHeight = Math.max(1, Math.ceil(width * SHROUD_ASPECT));
  const height = Math.max(1, pageHeight);
  const view = Math.max(1, viewHeight);
  const travel = Math.max(0, height - view);
  const lag = reduce ? 0 : SHROUD_LAG;
  const need = Math.ceil(height + lag * travel + 48);
  const count = Math.max(1, Math.ceil(need / tileHeight));
  return { width, tileHeight, count, height: count * tileHeight, lag };
}
