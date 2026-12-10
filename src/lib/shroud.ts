/** Whether the Shroud theme is earned from the reading record already on this device. */

export type ReadingWhole = {
  /** Lowest number of times any chapter has been read. Above 0 means every chapter. */
  times: number;
  /** Chapters opened at least once, as a percent of the Injeel. */
  percent: number;
  /** Chapters ahead on the next time through, as a percent. */
  nextPercent: number;
};

/** The percent the home “Your reading” tile shows. */
export function yourReadingPercent(whole: ReadingWhole) {
  return whole.times > 0 ? whole.nextPercent : whole.percent;
}

/**
 * Unlocks at 100% of that tile, and also once every chapter has been read.
 * Finishing the last chapter moves the tile onto the next time through, so a
 * completed Injeel still counts.
 */
export function shroudEarned(whole: ReadingWhole) {
  return whole.times > 0 || yourReadingPercent(whole) >= 100;
}
