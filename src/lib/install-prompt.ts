/**
 * One deferred install prompt for the whole tab.
 * Quick Start and the home Install link share it. Nothing is written to storage.
 */

export type InstallSurface = "ios" | "android" | "safari" | "menu";

export type InstallGuide = {
  /** A direction, not a second question. */
  title: string;
  /** One line. Browsers that cannot prompt still need the taps named. */
  line: string;
};

const GUIDES: Record<InstallSurface, InstallGuide> = {
  ios: {
    title: "Add it from Safari",
    line: "Tap Share, then Add to Home Screen.",
  },
  android: {
    title: "Add it from the browser menu",
    line: "Tap Install app, or Add to Home screen.",
  },
  safari: {
    title: "Add it from Safari",
    line: "Open Share, then Add to Dock.",
  },
  menu: {
    title: "Install it from the browser menu",
    line: "Choose Install app, or Add to Home Screen.",
  },
};

/** Which short hint fits this device. iOS includes iPadOS desktop-mode. */
export function installSurface(ua: string, platform = "", touchPoints = 0): InstallSurface {
  const ipadDesktop = platform === "MacIntel" && touchPoints > 1;
  if (/iPad|iPhone|iPod/i.test(ua) || ipadDesktop) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|FxiOS/i.test(ua)) return "safari";
  return "menu";
}

export function installGuide(surface: InstallSurface): InstallGuide {
  return GUIDES[surface];
}

export function currentInstallGuide(): InstallGuide {
  if (typeof navigator === "undefined") return GUIDES.menu;
  const nav = navigator as Navigator & { platform?: string; maxTouchPoints?: number };
  return installGuide(
    installSurface(nav.userAgent || "", nav.platform || "", nav.maxTouchPoints || 0),
  );
}

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome?: string }>;
};

type InstallWindow = Window & {
  __injeelInstallPrompt?: InstallPromptEvent | null;
};

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function isPromptEvent(event: Event): event is InstallPromptEvent {
  return typeof (event as InstallPromptEvent).prompt === "function";
}

/** True when this tab is already the installed app, including iOS and the store shell. */
export function isRunningStandalone() {
  if (typeof window === "undefined") return false;
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  try {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      window.matchMedia("(display-mode: minimal-ui)").matches
    );
  } catch {
    return false;
  }
}

export function subscribeInstallPrompt(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function hasInstallPrompt() {
  return deferred !== null && !isRunningStandalone();
}

/** Open the browser's install sheet. Unavailable means the caller should show the manual steps. */
export async function runInstallPrompt(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const event = deferred;
  if (!event || isRunningStandalone()) {
    if (event) {
      deferred = null;
      emit();
    }
    return "unavailable";
  }
  deferred = null;
  emit();
  try {
    await event.prompt();
    const choice = await event.userChoice;
    return choice?.outcome === "accepted" ? "accepted" : "dismissed";
  } catch {
    return "unavailable";
  }
}

function hold(event: InstallPromptEvent) {
  event.preventDefault();
  deferred = event;
  (window as InstallWindow).__injeelInstallPrompt = event;
  emit();
}

if (typeof window !== "undefined") {
  // The shell script may already have caught the event, before this module loaded.
  const stashed = (window as InstallWindow).__injeelInstallPrompt;
  if (stashed && isPromptEvent(stashed)) deferred = stashed;
  window.addEventListener("beforeinstallprompt", (event) => {
    if (!isPromptEvent(event)) return;
    hold(event);
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    (window as InstallWindow).__injeelInstallPrompt = null;
    emit();
  });
}
