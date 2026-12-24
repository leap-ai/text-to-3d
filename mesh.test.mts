import test from "node:test";
import assert from "node:assert/strict";
import { inspect, start, finish, model, download } from "./mesh.mts";
import { crystal } from "./sample.mts";

const id = "gen_" + "a".repeat(24);
const output = [
  { type: "3d", content_type: "model/gltf-binary", url: "https://api.tryleap.ai/files/sample" },
];
const key = "offline";
const quote = { model, cost_usd: "1.6" };

test("local crystal is reproducible and has one mesh", () => {
  assert.equal(inspect(crystal()), 1);
  assert.deepEqual(crystal(), crystal());
  assert.throws(() => inspect(crystal().subarray(1)));
  assert.throws(() => inspect(crystal().subarray(0, -1)));
});

test("blank and long prompts stay local", async (t) => {
  const request = t.mock.method(globalThis, "fetch", () => {
    throw new Error();
  });
  for (const prompt of [" ", "a".repeat(601)]) await assert.rejects(start(prompt, key), /600/);
  assert.equal(request.mock.callCount(), 0);
});

test("quote alone and declining never submit", async (t) => {
  const request = t.mock.method(globalThis, "fetch", () => Response.json(quote));
  assert.equal(await start("jade", key), undefined);
  assert.equal(await start("jade", key, async () => false), undefined);
  assert.equal(request.mock.callCount(), 2);
  for (const call of request.mock.calls)
    assert.equal(call.arguments[0], "https://api.tryleap.ai/v1/quotes");
});

test("a changed price stops a confirmed run", async (t) => {
  let count = 0;
  t.mock.method(globalThis, "fetch", () => Response.json({ model, cost_usd: String(++count) }));
  await assert.rejects(
    start("jade", key, async () => true),
    /Price changed/,
  );
  assert.equal(count, 2);
});

test("identical body, single idempotent submission even if the connection fails", async (t) => {
  let count = 0;
  t.mock.method(globalThis, "fetch", (url: string, init: RequestInit) => {
    count++;
    assert.deepEqual(JSON.parse(String(init.body)), { model, input: { prompt: "jade" } });
    assert.equal(init.redirect, "error");
    if (url.endsWith("quotes")) return Response.json(quote);
    assert.match(new Headers(init.headers).get("Idempotency-Key") ?? "", /^[a-f0-9-]{36}$/);
    throw new Error("network");
  });
  await assert.rejects(
    start("jade", key, async () => true),
    /before retrying/,
  );
  assert.equal(count, 3);
});

test("create, back off, resume and download without forwarding credentials", async (t) => {
  const replies = [
    Response.json(quote),
    Response.json(quote),
    Response.json({ id }),
    new Response(null, { status: 429, headers: { "Retry-After": "12" } }),
    Response.json({ model, id, status: "running" }),
    Response.json({ model, id, status: "succeeded", output }),
  ];
  t.mock.method(globalThis, "fetch", (url: string, init: RequestInit) => {
    if (url === output[0].url) {
      assert.equal(new Headers(init.headers).has("authorization"), false);
      return Promise.resolve(new Response(new Uint8Array(crystal())));
    }
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer " + key);
    return Promise.resolve(replies.shift());
  });
  const run = await start("jade", key, async () => true);
  assert.equal(run, id);
  const delays: number[] = [];
  const file = await finish(id, key, async (ms) => {
    delays.push(ms);
  });
  assert.deepEqual(delays, [12000, 4000]);
  assert.deepEqual(file, crystal());
});

test("reject missing, foreign and non-GLB assets before fetching", async (t) => {
  const request = t.mock.method(globalThis, "fetch", () => {
    throw new Error();
  });
  for (const data of [
    [],
    [{ ...output[0], url: "https://example.org/files/model" }],
    [{ ...output[0], type: "image" }],
  ])
    await assert.rejects(download(data), /GLB/);
  assert.equal(request.mock.callCount(), 0);
});

test("bad IDs, unrelated runs and stopped jobs cannot trigger a download", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ model, id, status: "failed" }),
  );
  await assert.rejects(finish("../files", key), /ID/);
  await assert.rejects(finish(id, key), /stopped/);
  await assert.rejects(finish(id.replace("a", "b"), key), /Unexpected/);
  assert.equal(request.mock.callCount(), 2);
});
