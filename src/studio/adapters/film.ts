/**
 * One film on the reader's own account: Gemini Omni (Interactions API),
 * Grok Imagine Video, or fal Kling. Shapes follow provider docs (Dec 2026);
 * untested against live accounts. Every request goes straight to the provider.
 *
 * Frames: xAI `image` / `last_frame` (https://docs.x.ai/developers/model-capabilities/video/image-to-video),
 * Gemini Omni input images (https://aistudio.google.com/docs/omni),
 * Kling `start_image_url` / `end_image_url` (https://fal.ai/models/fal-ai/kling-video/v3/pro/image-to-video/api).
 */
import { provider, type ProviderId } from "../catalog.ts";
import { failure, networkFailure, type Failure, type Fetch } from "../http.ts";
import { inlineMedia } from "./song.ts";
import { falQueue } from "./fal.ts";

export type FilmAspect = "16:9" | "9:16" | "1:1";
export type FilmFrame = { mime: string; dataUrl: string };
export type ShotAsk = {
  id: ProviderId;
  key: string;
  model: string;
  prompt: string;
  seconds: number;
  aspect: FilmAspect;
  startFrame?: FilmFrame;
  endFrame?: FilmFrame;
};
export type ShotResult = { ok: true; src: string; mime: string } | Failure;
type Poll = { every?: number; tries?: number; onWait?: (n: number) => void };
type Body = Record<string, unknown>;
export type FilmCall =
  | { provider: "google"; url: string; body: Body }
  | { provider: "xai"; url: string; body: Body }
  | { provider: "fal"; model: string; body: Body };
export type FramePolicy = { start: boolean; end: boolean; endNeedsStart: boolean; why: string };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const safety = (name: string): Failure => ({
  ok: false,
  safety: true,
  error: `${name} declined this for safety. Try a gentler description.`,
});
const slow = (name: string): Failure => ({
  ok: false,
  error: `${name} is still working on this video. It may finish and bill later; check your account before trying again.`,
});
const IMAGE = /^data:(image\/(?:jpeg|png|webp));base64,[A-Za-z0-9+/=\s]+$/;

export function framePolicy(id: ProviderId): FramePolicy {
  if (id === "xai") return { start: true, end: true, endNeedsStart: false, why: "" };
  if (id === "google")
    return {
      start: true,
      end: true,
      endNeedsStart: true,
      why: "Gemini Omni needs an opening frame before an ending one.",
    };
  if (id === "fal")
    return {
      start: true,
      end: true,
      endNeedsStart: true,
      why: "Kling needs an opening frame before an ending one.",
    };
  return {
    start: false,
    end: false,
    endNeedsStart: false,
    why: "This provider takes a prompt only.",
  };
}

export function frameBlock(policy: FramePolicy, hasStart: boolean, hasEnd: boolean) {
  if ((hasStart && !policy.start) || (hasEnd && !policy.end))
    return policy.why || "This provider takes a prompt only.";
  if (hasEnd && !hasStart && policy.endNeedsStart) return policy.why;
  return "";
}

function bad(which: "opening" | "ending"): { error: string } {
  return { error: `That ${which} photo could not be sent. Use a JPEG, PNG, or WebP.` };
}

function imagePart(frame: FilmFrame) {
  const match = IMAGE.exec(frame.dataUrl.trim());
  if (!match) return null;
  return {
    type: "image",
    data: match[0].slice(match[0].indexOf(",") + 1).replace(/\s/g, ""),
    mime_type: match[1],
  };
}

function googleBody(ask: ShotAsk): { body: Body } | { error: string } {
  const both = Boolean(ask.startFrame && ask.endFrame);
  const duration = `${Math.max(3, Math.min(both ? 10 : 15, ask.seconds))}s`;
  const body: Body = {
    model: ask.model,
    response_format: { type: "video", aspect_ratio: ask.aspect, resolution: "720p", duration },
  };
  if (!ask.startFrame && !ask.endFrame) return { body: { ...body, input: ask.prompt } };
  if (ask.endFrame && !ask.startFrame)
    return { error: "Gemini Omni uses an ending frame only together with an opening frame." };
  const start = imagePart(ask.startFrame as FilmFrame);
  if (!start) return bad("opening");
  const parts: unknown[] = [start];
  if (ask.endFrame) {
    const end = imagePart(ask.endFrame);
    if (!end) return bad("ending");
    parts.push(end);
  }
  const steer = ask.endFrame
    ? "The video opens on the first image and ends on the second image. "
    : "The video opens on the supplied image and moves on from that frame. ";
  parts.push({ type: "text", text: `${steer}${ask.prompt}` });
  if (!ask.endFrame) body.generation_config = { video_config: { task: "image_to_video" } };
  return { body: { ...body, input: parts } };
}

function xaiBody(ask: ShotAsk): { body: Body } | { error: string } {
  const body: Body = {
    model: ask.model,
    prompt: ask.prompt,
    duration: Math.max(1, Math.min(15, ask.seconds)),
    aspect_ratio: ask.aspect,
    resolution: "720p",
  };
  if (ask.startFrame) {
    if (!IMAGE.test(ask.startFrame.dataUrl.trim())) return bad("opening");
    body.image = { url: ask.startFrame.dataUrl.trim() };
  }
  if (ask.endFrame) {
    if (!/imagine-video-1\.5/.test(ask.model))
      return { error: "This Grok video model takes an opening frame, not an ending frame." };
    if (!IMAGE.test(ask.endFrame.dataUrl.trim())) return bad("ending");
    body.last_frame = { url: ask.endFrame.dataUrl.trim() };
  }
  return { body };
}

function falBody(ask: ShotAsk): { model: string; body: Body } | { error: string } {
  if (ask.endFrame && !ask.startFrame)
    return { error: "Kling uses an ending frame only together with an opening frame." };
  const framed = Boolean(ask.startFrame || ask.endFrame);
  if (framed && !/\/(?:text|image)-to-video$/.test(ask.model))
    return { error: "This fal model takes a prompt only." };
  if (ask.prompt.length > 2500)
    return { error: "Kling takes 2,500 characters. Shorten the prompt." };
  const body: Body = {
    prompt: ask.prompt,
    duration: ask.seconds >= 10 ? "10" : "5",
    aspect_ratio: ask.aspect,
    negative_prompt: "blur, distortion, text, captions, gore, nudity",
  };
  if (ask.startFrame) {
    if (!IMAGE.test(ask.startFrame.dataUrl.trim())) return bad("opening");
    body.start_image_url = ask.startFrame.dataUrl.trim();
  }
  if (ask.endFrame) {
    if (!IMAGE.test(ask.endFrame.dataUrl.trim())) return bad("ending");
    body.end_image_url = ask.endFrame.dataUrl.trim();
  }
  return {
    model: framed ? ask.model.replace(/\/text-to-video$/, "/image-to-video") : ask.model,
    body,
  };
}

/** The provider request for one video, including a start or end frame when the API has a field for it. */
export function filmCall(ask: ShotAsk): FilmCall | { error: string } {
  if (ask.id === "google") {
    const built = googleBody(ask);
    if ("error" in built) return built;
    return {
      provider: "google",
      url: "https://generativelanguage.googleapis.com/v1beta/interactions",
      body: built.body,
    };
  }
  if (ask.id === "xai") {
    const built = xaiBody(ask);
    if ("error" in built) return built;
    return { provider: "xai", url: "https://api.x.ai/v1/videos/generations", body: built.body };
  }
  if (ask.id === "fal") {
    const built = falBody(ask);
    if ("error" in built) return built;
    return { provider: "fal", model: built.model, body: built.body };
  }
  return { error: `${provider(ask.id).name} does not make films.` };
}

type Step = { content?: { type?: string; data?: string; uri?: string; mime_type?: string }[] };
type Interaction = { id?: string; status?: string; error?: { message?: string }; steps?: Step[] };

async function omni(
  name: string,
  key: string,
  url: string,
  body: Body,
  fetcher: Fetch,
  poll: Poll,
): Promise<ShotResult> {
  const headers = { "Content-Type": "application/json", "x-goog-api-key": key };
  const start = await fetcher(url, { method: "POST", headers, body: JSON.stringify(body) });
  if (!start.ok) return failure(name, start, key);
  let job = (await start.json()) as Interaction;
  for (let n = 0; n < (poll.tries ?? 90) && job.status !== "completed"; n++) {
    if (job.status === "failed" || job.status === "cancelled")
      return /safety|policy|blocked/i.test(job.error?.message ?? "")
        ? safety(name)
        : { ok: false, error: `${name} could not make this video. Try again.` };
    if (!job.id || !/^[\w./-]+$/.test(job.id))
      return { ok: false, error: `${name} returned an unexpected job. Try again.` };
    await wait(poll.every ?? 5000);
    poll.onWait?.(n);
    const res = await fetcher(`${url}/${job.id}`, { headers: { "x-goog-api-key": key } });
    if (!res.ok) return failure(name, res, key);
    job = (await res.json()) as Interaction;
  }
  if (job.status !== "completed") return slow(name);
  const video = job.steps
    ?.flatMap((step) => step.content ?? [])
    .find((part) => part.type === "video");
  if (video?.data)
    return {
      ok: true,
      src: inlineMedia(video.data, video.mime_type ?? "video/mp4"),
      mime: video.mime_type ?? "video/mp4",
    };
  if (video?.uri?.startsWith("https://generativelanguage.googleapis.com/")) {
    const file = await fetcher(video.uri, { headers: { "x-goog-api-key": key } });
    if (!file.ok) return failure(name, file, key);
    const blob = await file.blob();
    return { ok: true, src: URL.createObjectURL(blob), mime: blob.type || "video/mp4" };
  }
  return { ok: false, error: `${name} returned no video. Try again.` };
}

async function grok(
  name: string,
  key: string,
  url: string,
  body: Body,
  fetcher: Fetch,
  poll: Poll,
): Promise<ShotResult> {
  const auth = { Authorization: `Bearer ${key}` };
  const start = await fetcher(url, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!start.ok) return failure(name, start, key);
  const id = ((await start.json()) as { request_id?: string }).request_id ?? "";
  if (!/^[\w-]+$/.test(id))
    return { ok: false, error: `${name} returned an unexpected job. Try again.` };
  for (let n = 0; n < (poll.tries ?? 90); n++) {
    await wait(poll.every ?? 5000);
    poll.onWait?.(n);
    const res = await fetcher(`https://api.x.ai/v1/videos/${id}`, { headers: auth });
    if (!res.ok) return failure(name, res, key);
    const job = (await res.json()) as {
      status?: string;
      video?: { url?: string; respect_moderation?: boolean };
      error?: string;
    };
    if (job.status === "done") {
      if (job.video?.respect_moderation === false) return safety(name);
      return job.video?.url?.startsWith("https://")
        ? { ok: true, src: job.video.url, mime: "video/mp4" }
        : { ok: false, error: `${name} returned no video. Try again.` };
    }
    if (job.status === "failed" || job.status === "expired")
      return /moderat|safety/i.test(job.error ?? "")
        ? safety(name)
        : { ok: false, error: `${name} could not make this video. Try again.` };
  }
  return slow(name);
}

export async function makeShot(
  ask: ShotAsk,
  fetcher: Fetch = fetch,
  poll: Poll = {},
): Promise<ShotResult> {
  const name = provider(ask.id).name;
  const call = filmCall(ask);
  if ("error" in call) return { ok: false, error: call.error };
  try {
    if (call.provider === "google")
      return await omni(name, ask.key, call.url, call.body, fetcher, poll);
    if (call.provider === "xai")
      return await grok(name, ask.key, call.url, call.body, fetcher, poll);
    const out = await falQueue(call.model, ask.key, call.body, fetcher, undefined, poll);
    if (!out.ok) return out;
    const url = (out.body.video as { url?: string } | undefined)?.url ?? "";
    return url.startsWith("https://")
      ? { ok: true, src: url, mime: "video/mp4" }
      : { ok: false, error: "fal returned no video. Try again." };
  } catch (error) {
    return networkFailure(name, error);
  }
}
