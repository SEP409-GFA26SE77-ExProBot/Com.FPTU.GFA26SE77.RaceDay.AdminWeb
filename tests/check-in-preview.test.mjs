import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(file, dependencies = {}, globals = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, {
    exports,
    require(id) {
      if (id in dependencies) return dependencies[id];
      throw new Error(`Unexpected dependency: ${id}`);
    },
    ...globals,
  });
  return exports;
}

test("preview calls the read-only endpoint and preserves HTTP/network errors", async () => {
  const calls = [];
  let failure;
  const api = load("src/api/check-in.ts", {
    "@/config/axios": { post: async (...args) => { calls.push(args); if (failure) throw failure; return { bibNumber: "90002" }; } },
    "@/lib/error": { getApiErrorMessage: (error) => error.message },
  });
  const request = { eventId: "race", idNumber: "079198000002" };
  const result = await api.previewCheckIn(request);
  assert.equal(result.bibNumber, "90002");
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "api/v1/event/check-in/preview");
  assert.deepEqual(calls[0][1], request);
  failure = { message: "Network Error", code: "ERR_NETWORK" };
  await assert.rejects(api.previewCheckIn(request), (error) => error.code === "ERR_NETWORK");
  failure = { message: "Forbidden", response: { status: 403 } };
  await assert.rejects(api.previewCheckIn(request), (error) => error.response.status === 403);
});

test("offline preview never writes; only Verify queues and marks check-in", () => {
  const values = new Map();
  const localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const offline = load("src/lib/check-in-offline.ts", {}, { localStorage, window: {}, navigator: { onLine: false } });
  offline.cacheCheckInList("race", [{
    registrationId: "runner", bibNumber: "90002", fullName: "Nguyễn An",
    status: "confirmed", checkedIn: false, distanceLabel: "5KM", groupId: "group", isProxy: true,
  }]);
  const before = JSON.stringify([...values]);
  const preview = offline.previewOfflineCheckIn({ eventId: "race", bib: "90002" });
  assert.equal(preview.checkedIn, false);
  assert.equal(preview.checkedInAtUtc, undefined);
  assert.equal(preview.idNumber, null);
  assert.equal(preview.fromCache, true);
  assert.equal(preview.groupId, "group");
  assert.equal(preview.isProxy, true);
  assert.equal(JSON.stringify([...values]), before);
  assert.equal(offline.readQueue("race").length, 0);
  // Discarding preview is equivalent to cancel: cached roster is unchanged.
  assert.equal(offline.readCachedCheckInList("race")[0].checkedIn, false);
  const result = offline.offlineCheckIn({ eventId: "race", bib: preview.bibNumber });
  assert.equal(result.status, "pending_sync");
  assert.equal(result.groupId, "group");
  assert.equal(result.isProxy, true);
  assert.equal(offline.readQueue("race").length, 1);
  assert.equal(offline.readCachedCheckInList("race")[0].checkedIn, true);
  assert.equal(offline.previewOfflineCheckIn({ eventId: "race", bib: "90002" }).checkedIn, true);
  assert.equal(offline.offlineCheckIn({ eventId: "race", bib: "90002" }).alreadyCheckedIn, true);
  assert.equal(offline.readQueue("race").length, 1);
});

test("offline QR preview rejects another event and unknown BIB without changing storage", () => {
  const values = new Map();
  const localStorage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const offline = load("src/lib/check-in-offline.ts", {}, { localStorage, window: {}, navigator: { onLine: false } });
  const before = JSON.stringify([...values]);
  assert.throws(() => offline.previewOfflineCheckIn({
    eventId: "race", qrPayload: JSON.stringify({ eventId: "other-race", bib: "90002" }),
  }), /QR không thuộc giải/);
  assert.throws(() => offline.previewOfflineCheckIn({ eventId: "race", bib: "unknown" }), /không thấy BIB/);
  assert.equal(JSON.stringify([...values]), before);
});
