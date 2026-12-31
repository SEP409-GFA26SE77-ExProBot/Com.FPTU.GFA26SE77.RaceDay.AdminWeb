import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import * as jsxRuntime from "react/jsx-runtime";

function load(file, dependencies = {}, globals = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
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

function nodes(node) {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(nodes);
  return [node, ...nodes(node.props?.children)];
}

const strings = (tree) => nodes(tree).flatMap((node) => [node.props?.children].flat()).filter((child) => typeof child === "string");

/** Màn quét với hook giả: mỗi lần render đọc lại state đã lưu. */
function scanner(row = {}, { online = true } = {}) {
  const values = [];
  let cursor = 0;
  const calls = [];
  const runner = {
    eventId: "race", registrationId: "runner", bibNumber: "00123", fullName: "Nguyễn An",
    status: "confirmed", checkedIn: false, requiresTicketClaim: false, canConfirmPresence: true, ...row,
  };
  const Scanner = () => null;
  const Photo = () => null;
  const Manual = () => null;
  const Kit = () => null;
  const checkedIn = (extra = {}) => {
    runner.checkedIn = true;
    runner.checkedInAtUtc = "2026-12-31T02:00:00Z";
    return { ...runner, ...extra };
  };
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in values)) values[index] = initial;
      return [values[index], (next) => { values[index] = typeof next === "function" ? next(values[index]) : next; }];
    },
    useRef(initial) {
      const index = cursor++;
      values[index] ??= { current: initial };
      return values[index];
    },
    useEffect() {},
    useCallback: (callback) => callback,
    useMemo: (callback) => callback(),
  };
  const { default: CheckInScanner } = load("src/components/sections/CheckInScanner.tsx", {
    react, "react/jsx-runtime": jsxRuntime,
    "@yudiel/react-qr-scanner": { Scanner },
    "lucide-react": new Proxy({}, { get: () => () => null }),
    "@/context/ActiveTabContext": { RouteTab: () => null },
    "@/context/StaffEventContext": {
      useStaffEvent: () => ({ selected: { eventName: "Race", stationLabel: "Quầy 1", role: "race-staff" }, eventId: "race", loading: false, error: null, reload() {} }),
    },
    "./ManualRecordPanel": Manual,
    "./CheckInGroupDialog": { __esModule: true, default: () => null, CheckInTicketType: () => null },
    "./KitPhotoDialog": Kit,
    "./IdentityPhotoViewer": Photo,
    "@/api/check-in": {
      previewCheckIn: async (request) => { calls.push(`preview ${request.qrPayload ? "qr" : request.idNumber ? "id" : "bib"}`); return { ...runner }; },
      checkInRegistration: async () => { calls.push("check-in"); return checkedIn({ alreadyCheckedIn: false }); },
      listEventCheckIns: async () => [{ ...runner }],
    },
    "@/lib/check-in-offline": {
      cacheCheckInList() {},
      isProbablyOffline: () => false,
      mergeListWithPending: (rows) => rows,
      readCachedCheckInList: () => [],
      readQueue: () => [],
      previewOfflineCheckIn: () => { calls.push("offline preview"); return { ...runner, idNumber: null, fromCache: true }; },
      offlineCheckIn: () => { calls.push("offline check-in"); return checkedIn({ status: "pending_sync", alreadyCheckedIn: false }); },
    },
    "@/lib/error": { getApiErrorMessage: (error) => error.message },
    "@/lib/identity-check": load("src/lib/identity-check.ts"),
  }, { navigator: { onLine: online }, window: { setTimeout: (callback) => callback() } });

  const render = () => { cursor = 0; return CheckInScanner({ roleLabel: "Race-staff" }); };
  const button = (label) => nodes(render()).find((node) => node.type === "button" && strings(node).join("").includes(label));
  return {
    calls,
    button,
    press: async (label) => { button(label).props.onClick(); await new Promise(setImmediate); },
    scan: async (rawValue) => {
      nodes(render()).find((node) => node.type === Scanner).props.onScan([{ rawValue }]);
      await new Promise(setImmediate);
    },
    lookUp: async (idNumber) => {
      nodes(render()).filter((node) => node.type === "button" && node.props.role === "tab").at(-1).props.onClick();
      await nodes(render()).find((node) => node.type === Manual).props.onSubmit(idNumber);
    },
    text: () => strings(render()).join("|"),
    /** Camera dừng khi khung đối chiếu đang mở. */
    paused: () => nodes(render()).find((node) => node.type === Scanner).props.paused,
    photo: () => nodes(render()).find((node) => node.type === Photo),
  };
}

const SIGNED_QR = '{"bib":"00123","sig":"x"}';

test("scanning a ticket only opens the comparison panel; the confirm press sends one check-in", async () => {
  const page = scanner();
  await page.scan(SIGNED_QR);
  assert.deepEqual(page.calls, ["preview qr"]);
  assert.ok(page.text().includes("Chưa ghi nhận check-in"));
  assert.equal(page.paused(), true);

  await page.press("Xác nhận check-in");
  assert.deepEqual(page.calls, ["preview qr", "check-in"]);
  assert.equal(page.button("Xác nhận check-in"), undefined);
  assert.ok(page.text().includes("Check-in thành công"));
  // Vé còn trong khung hình khi camera chạy lại.
  await page.scan(SIGNED_QR);
  assert.deepEqual(page.calls, ["preview qr", "check-in"]);
});

test("«Huỷ» sends nothing and the same ticket still in view does not reopen the panel", async () => {
  const page = scanner();
  await page.scan(SIGNED_QR);
  await page.press("Huỷ");
  assert.equal(page.button("Xác nhận check-in"), undefined);
  await page.scan(SIGNED_QR);
  assert.deepEqual(page.calls, ["preview qr"]);
  await page.scan('{"bib":"00456","sig":"y"}');
  assert.deepEqual(page.calls, ["preview qr", "preview qr"]);
  assert.ok(page.button("Xác nhận check-in"));
});

test("looking a runner up by document number opens the same panel", async () => {
  const page = scanner();
  await page.lookUp("012345678901");
  assert.deepEqual(page.calls, ["preview id"]);
  assert.ok(page.button("Xác nhận check-in"));
});

test("without a network a scanned ticket also waits for the confirm press", async () => {
  const page = scanner({}, { online: false });
  await page.scan(SIGNED_QR);
  assert.deepEqual(page.calls, ["offline preview"]);
  assert.ok(page.text().includes("Đang mất mạng nên không xem được ảnh giấy tờ, hãy xem giấy tờ thật"));
  assert.equal(page.photo(), undefined);
  await page.press("Xác nhận check-in");
  assert.deepEqual(page.calls, ["offline preview", "offline check-in"]);
});

test("the panel shows birth date, gender, the comparison line and the photo of the ticket holder", async () => {
  const page = scanner({
    dateOfBirth: "2000-01-31", gender: "Female", idNumber: "012345678901",
    hasIdentityPhoto: true, identityDocumentType: "cccd", identityQrRead: true, identityMismatches: ["dateOfBirth", "idNumber"],
  });
  await page.scan(SIGNED_QR);
  for (const shown of ["Nguyễn An", "31/01/2000 · Nữ", "012345678901", "Ngày sinh, số CCCD khác với ảnh CCCD"])
    assert.ok(page.text().includes(shown), shown);
  const { registrationId, label, title, description } = page.photo().props;
  assert.deepEqual({ registrationId, label, title, description }, {
    registrationId: "runner", label: "Xem ảnh CCCD", title: "Ảnh CCCD của Nguyễn An", description: "31/01/2000 · Nữ · 012345678901",
  });
});

test("a ticket nobody has claimed yet, or one already checked in, has no confirm button", async () => {
  for (const row of [{ requiresTicketClaim: true, canConfirmPresence: false }, { checkedIn: true, checkedInAtUtc: "2026-12-31T01:00:00Z" }]) {
    const page = scanner(row);
    await page.scan(SIGNED_QR);
    assert.equal(page.button("Xác nhận check-in"), undefined);
    assert.ok(page.button("Đóng"));
    assert.deepEqual(page.calls, ["preview qr"]);
  }
});

test("comparison line for every kind of photo", () => {
  const { identityCheck } = load("src/lib/identity-check.ts");
  const line = (row) => { const { tone, text, photoLabel } = identityCheck(row); return [tone, text, photoLabel]; };
  const cccd = { hasIdentityPhoto: true, identityDocumentType: "cccd", identityQrRead: true, identityMismatches: [] };
  assert.deepEqual(line(cccd), ["match", "Thông tin khớp với ảnh CCCD", "Xem ảnh CCCD"]);
  assert.deepEqual(line({ ...cccd, identityMismatches: ["fullName"] }), ["warning", "Họ tên khác với ảnh CCCD", "Xem ảnh CCCD"]);
  assert.deepEqual(line({ ...cccd, identityQrRead: false }), ["look", "Hãy xem ảnh CCCD để đối chiếu", "Xem ảnh CCCD"]);
  assert.deepEqual(line({ ...cccd, identityDocumentType: "passport", identityQrRead: false }), ["look", "Hãy xem ảnh hộ chiếu để đối chiếu", "Xem ảnh hộ chiếu"]);
  assert.deepEqual(line({ ...cccd, isGuardianDocument: true, identityQrRead: false }), ["look", "Ảnh là giấy tờ của người giám hộ, hãy đối chiếu với người đi cùng", "Xem ảnh CCCD"]);
  assert.deepEqual(line({ hasIdentityPhoto: false }), ["warning", "Chưa có ảnh giấy tờ, hãy xem giấy tờ thật", null]);
});

test("the photo comes from the registration and a refusal keeps the server's message", async () => {
  const calls = [];
  let failure;
  const api = load("src/api/check-in.ts", {
    "@/config/axios": { get: async (...args) => { calls.push(args); if (failure) throw failure; return new Blob(["photo"]); } },
    "@/lib/error": { getApiErrorMessage: (error, fallback) => error.response?.data?.error ?? fallback },
  });
  await api.getIdentityPhoto("runner");
  assert.equal(calls[0][0], "api/v1/event/registrations/runner/identity-photo");
  assert.equal(calls[0][1].responseType, "blob");
  const refused = async (response) => { failure = response ? { response } : {}; let caught; await api.getIdentityPhoto("runner").catch((error) => { caught = error; }); return caught; };
  const early = await refused({ status: 400, data: new Blob([JSON.stringify({ error: "Bạn cần điểm danh ca trực trước.", code: "STAFF_CHECK_IN_REQUIRED" })]) });
  assert.equal(early.message, "Bạn cần điểm danh ca trực trước.");
  assert.equal(early.code, "STAFF_CHECK_IN_REQUIRED");
  assert.match((await refused({ status: 404, data: new Blob([]) })).message, /Hãy xem giấy tờ thật/);
  assert.match((await refused(null)).message, /mất kết nối/);
});

test("closing the photo aborts the download and drops the photo from memory", async () => {
  const revoked = [];
  const states = [];
  let cursor = 0;
  let effects = [];
  let signal;
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in states)) states[index] = initial;
      return [states[index], (next) => { states[index] = typeof next === "function" ? next(states[index]) : next; }];
    },
    useEffect: (effect) => effects.push(effect),
  };
  const { default: Viewer } = load("src/components/sections/IdentityPhotoViewer.tsx", {
    react, "react/jsx-runtime": jsxRuntime,
    "lucide-react": new Proxy({}, { get: () => () => null }),
    "@/api/check-in": { getIdentityPhoto: async (id, value) => { signal = value; return new Blob(["x"], { type: "image/jpeg" }); } },
    "@/components/ui/dialog": new Proxy({}, { get: () => ({ children }) => children }),
  }, { AbortController, URL: { createObjectURL: () => "blob:identity", revokeObjectURL: (url) => revoked.push(url) } });
  const props = { registrationId: "runner", label: "Xem ảnh CCCD", title: "Ảnh CCCD", description: "" };
  const loaded = (tree) => nodes(tree).find((node) => node.type?.name === "LoadedPhoto");
  // Chưa bấm thì chưa tải ảnh.
  assert.equal(loaded(Viewer(props)), undefined);

  states[0] = true; cursor = 0;
  const panel = loaded(Viewer(props));
  states.length = 0; cursor = 0; effects = [];
  panel.type(panel.props);
  const cleanup = effects[0]();
  await new Promise(setImmediate);
  cursor = 0;
  assert.ok(nodes(panel.type(panel.props)).some((node) => node.type === "img" && node.props.src === "blob:identity"));
  cleanup();
  assert.equal(signal.aborted, true);
  assert.deepEqual(revoked, ["blob:identity"]);
});

test("admin deletes a user's identity photo through its own endpoint", async () => {
  const calls = [];
  const api = load("src/api/admin-users.ts", { "@/config/axios": { delete: async (url) => calls.push(url) } });
  await api.deleteUserIdentityPhoto("user-1");
  assert.deepEqual(calls, ["api/v1/iam/admin/users/user-1/identity-photo"]);
});
