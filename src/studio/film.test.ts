import assert from "node:assert/strict";
import { test } from "node:test";
import { filmCall, framePolicy, makeShot } from "./adapters/film.ts";
import { frameFileError } from "./frame.ts";

globalThis.URL.createObjectURL = (blob: Blob) => `blob:test/${blob.type}/${blob.size}`;
type Seen = { url: string; init: RequestInit };
function mock(reply: (url: string, n: number) => Response) {
  const seen: Seen[] = [];
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    seen.push({ url, init });
    return reply(url, seen.length);
  }) as unknown as typeof fetch;
  return { seen, fetcher };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const ask = {
  prompt: "A Byzantine mosaic shot of Matthew 5:3",
  seconds: 8,
  aspect: "16:9" as const,
};
const fast = { every: 1, tries: 5 };

test("Gemini Omni: Interactions API with a video response format, polled until completed", async () => {
  const { seen, fetcher } = mock((url, n) =>
    n === 1
      ? json({ id: "int-1", status: "in_progress" })
      : json({
          id: "int-1",
          status: "completed",
          steps: [
            {
              content: [{ type: "text" }, { type: "video", data: "QUJD", mime_type: "video/mp4" }],
            },
          ],
        }),
  );
  const out = await makeShot(
    { ...ask, id: "google", key: "AIzaTest", model: "gemini-omni-1.2-flash" },
    fetcher,
    fast,
  );
  assert.deepEqual(out, { ok: true, src: "blob:test/video/mp4/3", mime: "video/mp4" });
  assert.equal(seen[0].url, "https://generativelanguage.googleapis.com/v1beta/interactions");
  assert.deepEqual(JSON.parse(String(seen[0].init.body)), {
    model: "gemini-omni-1.2-flash",
    input: ask.prompt,
    response_format: { type: "video", aspect_ratio: "16:9", resolution: "720p", duration: "8s" },
  });
  assert.equal(seen[1].url, "https://generativelanguage.googleapis.com/v1beta/interactions/int-1");
  assert.ok(
    seen.every(
      (call) => (call.init.headers as Record<string, string>)["x-goog-api-key"] === "AIzaTest",
    ),
  );
});

test("Gemini Omni safety failures become one calm line", async () => {
  const { fetcher } = mock(() =>
    json({ id: "int-2", status: "failed", error: { message: "Blocked by safety policy" } }),
  );
  const out = await makeShot(
    { ...ask, id: "google", key: "AIzaTest", model: "gemini-omni-1.2-flash" },
    fetcher,
    fast,
  );
  assert.equal(!out.ok && out.safety, true);
});

test("Grok Imagine Video: submit, poll /v1/videos/{id} until done, return the video URL", async () => {
  const { seen, fetcher } = mock((url, n) =>
    n === 1
      ? json({ request_id: "req-9" })
      : n === 2
        ? json({ status: "pending" })
        : json({
            status: "done",
            video: { url: "https://vidgen.x.ai/v.mp4", respect_moderation: true },
          }),
  );
  const out = await makeShot(
    { ...ask, id: "xai", key: "xai-test", model: "grok-imagine-video-1.5" },
    fetcher,
    fast,
  );
  assert.equal(out.ok && out.src, "https://vidgen.x.ai/v.mp4");
  assert.equal(seen[0].url, "https://api.x.ai/v1/videos/generations");
  assert.equal(JSON.parse(String(seen[0].init.body)).duration, 8);
  assert.equal(seen[2].url, "https://api.x.ai/v1/videos/req-9");
});

test("fal Kling: queue flow with a 5 or 10 second clip", async () => {
  const { seen, fetcher } = mock((url) => {
    if (url.endsWith("text-to-video"))
      return json({
        status_url: "https://queue.fal.run/x/requests/1/status",
        response_url: "https://queue.fal.run/x/requests/1",
      });
    if (url.endsWith("/status")) return json({ status: "COMPLETED" });
    return json({ video: { url: "https://v3.fal.media/files/shot.mp4" } });
  });
  const out = await makeShot(
    { ...ask, id: "fal", key: "id:secret", model: "fal-ai/kling-video/v3/pro/text-to-video" },
    fetcher,
    fast,
  );
  assert.equal(out.ok && out.src, "https://v3.fal.media/files/shot.mp4");
  assert.equal(JSON.parse(String(seen[0].init.body)).duration, "5");
});

const jpeg = "data:image/jpeg;base64,QUJD";
const png = "data:image/png;base64,REVG";
const startFrame = { mime: "image/jpeg", dataUrl: jpeg };
const endFrame = { mime: "image/png", dataUrl: png };

function callFor(id: "google" | "xai" | "fal", extra: Record<string, unknown> = {}) {
  const model =
    id === "fal"
      ? "fal-ai/kling-video/v3/pro/text-to-video"
      : id === "xai"
        ? "grok-imagine-video-1.5"
        : "gemini-omni-1.2-flash";
  const call = filmCall({ ...ask, id, key: "test-key", model, ...extra });
  if ("error" in call) assert.fail(call.error);
  return call;
}

test("xAI sends a start frame as image.url and an end frame as last_frame.url", () => {
  const both = callFor("xai", { startFrame, endFrame });
  assert.equal(both.provider, "xai");
  assert.deepEqual(both.body.image, { url: jpeg });
  assert.deepEqual(both.body.last_frame, { url: png });
  const ending = callFor("xai", { endFrame });
  assert.equal(ending.body.image, undefined);
  assert.deepEqual(ending.body.last_frame, { url: png });
  const classic = filmCall({
    ...ask,
    id: "xai",
    key: "xai-test",
    model: "grok-imagine-video",
    endFrame,
  });
  assert.equal("error" in classic, true);
});

test("Gemini Omni puts the opening image first and the ending image second", () => {
  const opening = callFor("google", { startFrame });
  const input = opening.body.input as { type: string; data?: string; text?: string }[];
  assert.equal(input[0].type, "image");
  assert.equal(input[0].data, "QUJD");
  assert.match(input[1].text ?? "", /opens on the supplied image/);
  assert.equal(
    (opening.body.generation_config as { video_config?: { task?: string } }).video_config?.task,
    "image_to_video",
  );
  const both = callFor("google", { startFrame, endFrame });
  const parts = both.body.input as { type: string; data?: string }[];
  assert.deepEqual(
    parts.map((part) => part.data ?? part.type),
    ["QUJD", "REVG", "text"],
  );
  assert.equal(both.body.generation_config, undefined);
  const ending = filmCall({
    ...ask,
    id: "google",
    key: "AIzaTest",
    model: "gemini-omni-1.2-flash",
    endFrame,
  });
  assert.match("error" in ending ? ending.error : "", /opening frame/);
});

test("Kling uses image-to-video with start_image_url and end_image_url", () => {
  const opening = callFor("fal", { startFrame });
  assert.equal(opening.provider, "fal");
  if (opening.provider !== "fal") return;
  assert.equal(opening.model, "fal-ai/kling-video/v3/pro/image-to-video");
  assert.equal(opening.body.start_image_url, jpeg);
  assert.equal(opening.body.end_image_url, undefined);
  const both = callFor("fal", { startFrame, endFrame });
  assert.equal(both.provider, "fal");
  if (both.provider !== "fal") return;
  assert.equal(both.body.end_image_url, png);
  const ending = filmCall({
    ...ask,
    id: "fal",
    key: "id:secret",
    model: "fal-ai/kling-video/v3/pro/text-to-video",
    endFrame,
  });
  assert.match("error" in ending ? ending.error : "", /opening frame/);
  assert.equal(framePolicy("google").endNeedsStart, true);
  assert.equal(framePolicy("fal").endNeedsStart, true);
  assert.equal(framePolicy("xai").end, true);
  assert.equal(framePolicy("xai").endNeedsStart, false);
  assert.equal(framePolicy("openai").start, false);
});

test("a frame must be a jpeg, png, or webp data URL under 12 MB", () => {
  assert.equal(frameFileError({ type: "image/jpeg", size: 1000 }), null);
  assert.match(frameFileError({ type: "image/gif", size: 1000 }) ?? "", /JPEG/);
  assert.match(frameFileError({ type: "image/png", size: 13 * 1024 * 1024 }) ?? "", /12 MB/);
  const refused = filmCall({
    ...ask,
    id: "xai",
    key: "xai-test",
    model: "grok-imagine-video-1.5",
    startFrame: { mime: "image/gif", dataUrl: "data:image/gif;base64,QUJD" },
  });
  assert.match("error" in refused ? refused.error : "", /JPEG/);
});

test("makeShot posts the xAI start frame on the generation request", async () => {
  const { seen, fetcher } = mock(() =>
    json({
      request_id: "req-3",
      status: "done",
      video: { url: "https://vidgen.x.ai/v.mp4", respect_moderation: true },
    }),
  );
  const out = await makeShot(
    { ...ask, id: "xai", key: "xai-test", model: "grok-imagine-video-1.5", startFrame },
    fetcher,
    fast,
  );
  assert.equal(out.ok && out.src, "https://vidgen.x.ai/v.mp4");
  assert.deepEqual(JSON.parse(String(seen[0].init.body)).image, { url: jpeg });
});

test("a shot that never finishes says so (it may still bill)", async () => {
  const { fetcher } = mock((url, n) =>
    n === 1 ? json({ request_id: "req-1" }) : json({ status: "pending" }),
  );
  const out = await makeShot(
    { ...ask, id: "xai", key: "xai-test", model: "grok-imagine-video-1.5" },
    fetcher,
    fast,
  );
  assert.equal(out.ok, false);
  assert.match(!out.ok ? out.error : "", /may finish and bill later/);
});
