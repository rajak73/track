import { execFile } from "node:child_process";
import fsSync, { promises as fs } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { registerManagedTempDir } from "@growthos/shared/temp-dirs";

let resolved: string | null | undefined;

/** Generous on purpose: this is a liveness probe, not a render. */
const FFMPEG_PROBE_TIMEOUT_MS = Number(process.env.FFMPEG_PROBE_TIMEOUT_MS ?? 60_000);

/**
 * FFMPEG_PATH → ffmpeg-static → system ffmpeg. Returns null when unavailable.
 *
 * The existence check on the ffmpeg-static path is load-bearing, not defensive noise. Next's
 * standalone output traces the package's JavaScript but not its 45 MB binary blob, so in a
 * deployed bundle `require("ffmpeg-static")` happily returns a path to a file that is not there.
 * Without this check we commit to that path and never fall back, and every render fails with
 * "ffmpeg is not available" on exactly the artefact production runs.
 */
export function resolveFfmpeg(): string | null {
  if (resolved !== undefined) return resolved;
  if (process.env.FFMPEG_PATH) return (resolved = process.env.FFMPEG_PATH);
  try {
    const require = createRequire(import.meta.url);
    const p = require("ffmpeg-static") as string | null;
    if (p && fsSync.existsSync(p)) return (resolved = p);
  } catch {
    /* not installed */
  }
  // Whatever is on PATH. `ffmpegAvailable()` probes it before anything depends on it.
  resolved = "ffmpeg";
  return resolved;
}

export function run(
  bin: string,
  args: string[],
  timeoutMs = 120000,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolvePromise, reject) => {
    execFile(
      bin,
      args,
      { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) reject(new Error(`${bin} failed: ${err.message}\n${String(stderr).slice(-2000)}`));
        else resolvePromise({ stdout: String(stdout), stderr: String(stderr) });
      },
    );
  });
}

/**
 * Probing is not free, and on a loaded host it is not fast either.
 *
 * This used to spawn `ffmpeg -version` with a 10s ceiling on *every* render and treat any failure
 * as "not installed". Under real load — a busy worker, a cold 78 MB static binary — the spawn
 * alone can exceed that, so a perfectly good ffmpeg was reported missing and the render failed
 * telling an operator to install software that was already there. A successful probe is cached,
 * because a binary does not stop existing between renders.
 */
let probed: boolean | undefined;

export async function ffmpegAvailable(): Promise<boolean> {
  if (probed) return true;
  const bin = resolveFfmpeg();
  if (!bin) return false;
  try {
    await run(bin, ["-version"], FFMPEG_PROBE_TIMEOUT_MS);
    probed = true;
    return true;
  } catch {
    return false;
  }
}

/**
 * Why a render could not start, distinguishing a missing binary from a probe that did not answer.
 * Those need opposite responses and must never share a message.
 */
export async function ffmpegDiagnosis(): Promise<{ ok: boolean; reason: string }> {
  const bin = resolveFfmpeg();
  if (!bin)
    return {
      ok: false,
      reason: "No ffmpeg binary was found. Install ffmpeg-static or set FFMPEG_PATH.",
    };
  if (await ffmpegAvailable()) return { ok: true, reason: `ffmpeg resolved at ${bin}` };
  return {
    ok: false,
    reason:
      `ffmpeg was found at ${bin} but did not answer within ${FFMPEG_PROBE_TIMEOUT_MS / 1000}s. ` +
      "It is installed; the host is most likely overloaded. Retrying usually succeeds.",
  };
}

export interface SlideshowInput {
  frames: { png: Buffer; durationSec: number }[];
  audio?: { bytes: Buffer; ext: string } | null;
  voiceover?: { bytes: Buffer; ext: string } | null;
  width?: number;
  height?: number;
  fps?: number;
}

/** Renders frames (PNG) into an H.264 MP4 using the concat demuxer, muxing optional audio/voiceover. */
export async function renderSlideshow(
  input: SlideshowInput,
): Promise<{ bytes: Buffer; durationSec: number }> {
  const bin = resolveFfmpeg();
  if (!bin) throw new Error("ffmpeg not available");
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "growthos-render-"));
  // The finally below is the normal path; registering also covers an interrupt mid-render.
  registerManagedTempDir(dir);
  try {
    const list: string[] = [];
    for (let i = 0; i < input.frames.length; i++) {
      const f = input.frames[i]!;
      const file = path.join(dir, `frame-${String(i).padStart(3, "0")}.png`);
      await fs.writeFile(file, f.png);
      list.push(`file '${file}'`, `duration ${f.durationSec.toFixed(2)}`);
    }
    // concat demuxer requires the last file repeated without duration
    list.push(
      `file '${path.join(dir, `frame-${String(input.frames.length - 1).padStart(3, "0")}.png`)}'`,
    );
    const listFile = path.join(dir, "list.txt");
    await fs.writeFile(listFile, list.join("\n"));
    const total = input.frames.reduce((a, f) => a + f.durationSec, 0);
    const w = input.width ?? 1080;
    const h = input.height ?? 1920;
    const out = path.join(dir, "out.mp4");
    const args = ["-y", "-f", "concat", "-safe", "0", "-i", listFile];
    let audioIdx = -1;
    let voIdx = -1;
    if (input.voiceover) {
      const vo = path.join(dir, `vo.${input.voiceover.ext}`);
      await fs.writeFile(vo, input.voiceover.bytes);
      args.push("-i", vo);
      voIdx = 1;
    }
    if (input.audio) {
      const au = path.join(dir, `music.${input.audio.ext}`);
      await fs.writeFile(au, input.audio.bytes);
      args.push("-stream_loop", "-1", "-i", au);
      audioIdx = voIdx === 1 ? 2 : 1;
    }
    const filters = [
      `[0:v]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,format=yuv420p,fps=${input.fps ?? 30}[v]`,
    ];
    let audioMap: string[] = [];
    if (voIdx >= 0 && audioIdx >= 0) {
      filters.push(
        `[${audioIdx}:a]volume=0.15[bg];[${voIdx}:a][bg]amix=inputs=2:duration=first:dropout_transition=2[a]`,
      );
      audioMap = ["-map", "[a]"];
    } else if (voIdx >= 0) audioMap = ["-map", `${voIdx}:a`];
    else if (audioIdx >= 0) audioMap = ["-map", `${audioIdx}:a`];
    args.push(
      "-filter_complex",
      filters.join(";"),
      "-map",
      "[v]",
      ...audioMap,
      "-t",
      total.toFixed(2),
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "23",
      "-movflags",
      "+faststart",
    );
    if (audioMap.length) args.push("-c:a", "aac", "-b:a", "128k", "-shortest");
    args.push(out);
    await run(bin, args, 240000);
    return { bytes: await fs.readFile(out), durationSec: total };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}
