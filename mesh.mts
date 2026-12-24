import { existsSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { setTimeout as wait } from "node:timers/promises";
import { crystal } from "./sample.mts";

export const model = "meshy/meshy-6-text";
const base = "https://api.tryleap.ai/v1/";
const maxSize = 128 * 1024 * 1024;
class SafeError extends Error {}

export function inspect(file: Buffer) {
  if (
    file.length < 24 ||
    file.toString("ascii", 0, 4) !== "glTF" ||
    file.readUInt32LE(4) !== 2 ||
    file.readUInt32LE(8) !== file.length ||
    file.readUInt32LE(16) !== 0x4e4f534a
  )
    throw new SafeError("Expected a GLB 2.0 file.");
  const end = 20 + file.readUInt32LE(12);
  if (end > file.length || end % 4) throw new SafeError("Invalid GLB chunk size.");
  const scene = JSON.parse(file.toString("utf8", 20, end));
  if (
    scene.asset?.version !== "2.0" ||
    !Array.isArray(scene.meshes) ||
    !scene.meshes.length ||
    [...(scene.buffers ?? []), ...(scene.images ?? [])].some((item) => item.uri)
  ) {
    throw new SafeError("Expected a self-contained mesh. Check the result in Leap.");
  }
  return scene.meshes.length;
}

export async function download(output: unknown) {
  if (!Array.isArray(output)) throw new SafeError("No output.");
  const item = output.find((x) => x?.type === "3d" && x.content_type === "model/gltf-binary");
  if (
    !item ||
    typeof item.url !== "string" ||
    !item.url.startsWith("https://api.tryleap.ai/files/")
  )
    throw new SafeError("No supported GLB link. Check the output in Leap.");
  // Signed links carry their own authorization. Never send the workspace key.
  const response = await fetch(item.url, { signal: AbortSignal.timeout(90000) });
  if (!response.ok || !response.body) throw new SafeError("Download failed. Resume the same ID.");
  const parts = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxSize) throw new SafeError("Over 128 MiB. Download from Leap instead.");
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}

type Payload = { model: string; input: { prompt: string } };
async function request(path: string, key: string, payload?: Payload, token?: string) {
  const headers = new Headers({ Authorization: "Bearer " + key });
  if (token) headers.set("Idempotency-Key", token);
  if (payload) headers.set("Content-Type", "application/json");
  return fetch(base + path, {
    method: payload ? "POST" : "GET",
    headers,
    redirect: "error",
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000),
  });
}

async function quote(payload: Payload, key: string) {
  const response = await request("quotes", key, payload);
  if (!response.ok)
    throw new SafeError(
      "Quote failed (HTTP " + response.status + "). Check your key, prompt and plan.",
    );
  const result = await response.json();
  if (
    result.model !== model ||
    typeof result.cost_usd !== "string" ||
    !/^\d+(\.\d+)?$/.test(result.cost_usd)
  )
    throw new SafeError("Unexpected quote.");
  return result.cost_usd;
}

export async function start(
  prompt: string,
  key: string,
  confirm?: (price: string) => Promise<boolean>,
) {
  if (!prompt.trim() || Array.from(prompt).length > 600)
    throw new SafeError("Use 1 to 600 characters.");
  const payload = { model, input: { prompt } };
  const price = await quote(payload, key);
  console.log("Quote in USD", price);
  if (!confirm || !(await confirm(price))) return;
  if ((await quote(payload, key)) !== price) throw new SafeError("Price changed. No run started.");
  try {
    const response = await request("generations", key, payload, crypto.randomUUID());
    if (!response.ok) throw new Error();
    const run = await response.json();
    if (typeof run.id !== "string" || !/^gen_[a-zA-Z0-9]{24}$/.test(run.id)) throw new Error();
    const id: string = run.id;
    return id;
  } catch {
    throw new SafeError(
      "Could not verify submission. Check Leap before retrying. Resume an existing run by ID.",
    );
  }
}

export async function finish(id: string, key: string, pause = (ms: number) => wait(ms)) {
  if (!/^gen_[a-zA-Z0-9]{24}$/.test(id)) throw new SafeError("Check the generation ID.");
  console.log("Resume with node mesh.mts resume", id);
  for (let attempt = 0; attempt < 90; attempt++) {
    const response = await request("generations/" + id, key).catch(() => null);
    if (response?.ok) {
      const run = await response.json();
      if (run.id !== id || run.model !== model) throw new SafeError("Unexpected generation.");
      if (run.status === "succeeded") return download(run.output);
      if (!["queued", "running"].includes(run.status))
        throw new SafeError("Run stopped. Check Leap for details.");
    } else if (response && response.status !== 429 && response.status < 500) {
      throw new SafeError("Check the ID and key. HTTP " + response.status);
    }
    const delay = Number(response?.headers.get("retry-after") ?? (response?.ok ? 4 : 10));
    if (!Number.isFinite(delay) || delay > 60) break;
    await pause(Math.max(delay, 2) * 1000);
  }
  throw new SafeError("Polling paused. Resume the same ID later.");
}

async function approve(amount: string) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (
      (await terminal.question("Spend $" + amount + "? Type GENERATE to confirm. ")) === "GENERATE"
    );
  } finally {
    terminal.close();
  }
}

async function main([command = "sample", value, extra]: string[]) {
  if (
    extra !== undefined ||
    (command === "sample"
      ? value !== undefined
      : !["generate", "quote", "resume"].includes(command) || !value)
  )
    throw new SafeError(
      'Try node mesh.mts sample, quote "prompt", generate "prompt" or resume gen_ID.',
    );
  const path = command === "sample" ? "jade.glb" : "model.glb";
  if (command !== "quote" && existsSync(path))
    throw new SafeError("Move the existing " + path + " first.");
  let file: Buffer;
  if (command === "sample") {
    file = crystal();
    console.log("Offline sample. No request sent.");
  } else {
    const key = process.env.LEAP_API_KEY?.trim();
    if (!key || !value) throw new SafeError("Set LEAP_API_KEY in your terminal.");
    const id =
      command === "resume"
        ? value
        : await start(value, key, command === "generate" ? approve : undefined);
    if (!id) return;
    file = await finish(id, key);
  }
  const meshes = inspect(file);
  writeFileSync(path, file, { flag: "wx", mode: 0o600 });
  console.log(path, file.length, "bytes. Mesh count", meshes);
}

if (import.meta.main)
  main(process.argv.slice(2)).catch((error) => {
    console.error(
      error instanceof SafeError
        ? error.message
        : "Could not read or save the result. Check Leap before retrying.",
    );
    process.exitCode = 1;
  });
