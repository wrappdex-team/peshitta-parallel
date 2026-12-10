/** Whether the Shroud theme is earned from the reading record already on this device. */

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

/** Unlocks only when every chapter has been read. A rounded 100% does not count. */
export function shroudEarned(whole: Pick<ReadingWhole, "touched" | "chapters">) {
  return whole.chapters > 0 && whole.touched === whole.chapters;
}

/** Height ÷ width of the full-length cloth. */
const ASPECT = 5575 / 1389;
/** How far the cloth lags the page. Higher drifts slower. */
export const SHROUD_LAG = 0.28;

/**
 * Size the cloth so a slower scroll still covers the screen from the top of
 * the page to the bottom, without stretching its aspect.
 */
export function shroudSize(pageHeight: number, viewHeight: number, reduce: boolean) {
  const height = Math.max(1, pageHeight);
  const view = Math.max(1, viewHeight);
  const travel = Math.max(0, height - view);
  const cover = reduce ? height : Math.ceil(travel * (1 - SHROUD_LAG) + view + 48);
  const cloth = Math.max(height, cover);
  return { width: Math.ceil(cloth / ASPECT), height: cloth, lag: reduce ? 0 : SHROUD_LAG };
}
