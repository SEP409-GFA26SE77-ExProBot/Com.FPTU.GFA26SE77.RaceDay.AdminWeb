import { test, expect, type Page } from "@playwright/test";
import { createServer, type Server } from "node:http";

// Isolated API fixtures. Start AdminWeb with BACKEND_API_URL=http://127.0.0.1:5105.
// CHECKIN_MOCK_BACKEND=1 E2E_ORIGIN=http://localhost:3101
// npx playwright test e2e/check-in-verify.spec.ts
test.skip(!process.env.CHECKIN_MOCK_BACKEND, "Requires isolated mock backend, not a live race API");
test.use({ channel: process.env.E2E_BROWSER_CHANNEL, video: "off" });
const user = { id: "staff-fixture", username: "staff.fixture", fullName: "Staff kiểm thử", roleName: "RACE_STAFF" };
const eventId = "event-fixture";
const runner = {
  eventId, registrationId: "runner-fixture", bibNumber: "90002",
  fullName: "Nguyễn Văn Runner kiểm thử tên dài", idNumber: "079198000002",
  status: "confirmed", checkedIn: false, checkedInAtUtc: null,
  distanceLabel: "5KM · Giải kiểm thử", distanceKm: 5,
};
let backend: Server;
test.beforeAll(async () => {
  backend = createServer((request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify(request.url === "/api/v1/iam/me" ? user : {}));
  });
  await new Promise<void>((resolve) => backend.listen(5105, "127.0.0.1", resolve));
});
test.afterAll(async () => {
  await new Promise<void>((resolve, reject) => backend?.close((error) => error ? reject(error) : resolve()));
});

for (const app of [
  { name: "AdminWeb", origin: process.env.E2E_ORIGIN || "http://localhost:3101", route: "/race-staff/scanner", cookie: "raceday_ops_session" },
]) {
  test.describe(app.name, () => {

    async function setup(page: Page, options: { checkedIn?: boolean; failPreview?: boolean; outside?: boolean } = {}) {
      const writes: Record<string, unknown>[] = [];
      let previews = 0, kits = 0;
      await page.context().addCookies([{ name: app.cookie, value: "isolated-checkin-fixture", url: app.origin!, httpOnly: true }]);
      await page.route("**/api/backend/**", async (route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname.replace("/api/backend", "");
        let body: unknown = [], status = 200;
        if (path.endsWith("/iam/me")) body = user;
        else if (path.endsWith("/staff/me")) body = [{ eventId, eventName: "Giải kiểm thử", role: "race-staff", status: "active" }];
        else if (path.endsWith("/kit-pickup")) body = {};
        else if (path.endsWith("/check-in/preview")) {
          previews++;
          status = options.failPreview ? 400 : 200;
          body = options.failPreview ? { error: "Không tìm thấy runner." } : { ...runner, checkedIn: !!options.checkedIn };
        } else if (path.endsWith("/check-in") && request.method() === "POST") {
          const payload = request.postDataJSON();
          writes.push(payload);
          status = options.outside && !payload.outsideWindowReason ? 400 : 200;
          body = status === 400
            ? { code: "KIT_OUTSIDE_WINDOW", error: "Ngoài giờ nhận kit, cần nhập lý do." }
            : { ...runner, checkedInAtUtc: new Date().toISOString(), alreadyCheckedIn: false };
        } else if (path.includes("/check-in/") && path.endsWith("/kit")) {
          kits++;
          body = { ...runner, kitCollectedAtUtc: new Date().toISOString() };
        }
        await route.fulfill({ status, json: body });
      });
      await page.goto(app.origin! + app.route);
      await page.getByRole("tab", { name: "Ghi thủ công", exact: true }).click();
      const lookup = async () => {
        const input = page.getByPlaceholder("Số CCCD VĐV khai khi đăng ký (12 số)");
        await expect(input).toBeEnabled();
        await input.fill(runner.idNumber);
        await page.getByRole("button", { name: "Tra cứu CCCD", exact: true }).click();
      };
      return { writes, lookup, get previews() { return previews; }, get kits() { return kits; } };
    }

    test("preview is read-only, cancellable and responsive; Verify commits once", async ({ page }) => {
      const state = await setup(page);
      await state.lookup();
      const preview = page.getByRole("region", { name: "Xác minh thông tin runner" });
      await expect(preview).toContainText(runner.idNumber);
      await expect(preview).toContainText(runner.bibNumber);
      expect(state.previews).toBe(1);
      expect(state.writes).toHaveLength(0);
      expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(runner.idNumber);
      for (const width of [375, 768, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await preview.scrollIntoViewIfNeeded();
        await expect(preview.getByRole("button", { name: "Verify check-in" })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.screenshot({ path: `test-results/check-in-${app.name}-${width}.png`, fullPage: true });
      }
      await page.getByRole("button", { name: "Chuyển sang chế độ sáng", exact: true }).click();
      await preview.scrollIntoViewIfNeeded();
      await page.screenshot({ path: "test-results/check-in-AdminWeb-light.png", fullPage: true });
      await page.getByRole("button", { name: "Chuyển sang chế độ tối", exact: true }).click();
      await preview.getByRole("button", { name: "Huỷ", exact: true }).click();
      await expect(preview).toHaveCount(0);
      expect(state.writes).toHaveLength(0);
      await expect.poll(async () => page.getByRole("button", { name: "Tra cứu CCCD", exact: true }).isEnabled()).toBe(true);
      await state.lookup();
      await expect(preview).toBeVisible();
      await preview.getByRole("button", { name: "Verify check-in" }).dblclick();
      await expect(preview).toHaveCount(0);
      expect(state.writes).toHaveLength(1);
      await expect(page.getByText(/Check-in thành công/)).toBeVisible();
      expect(state.kits).toBe(0);
      await page.getByRole("button", { name: "Xác nhận đã nhận kit", exact: true }).click();
      await expect(page.getByText(/Đã nhận kit/).first()).toBeVisible();
      expect(state.kits).toBe(1);
    });

    test("already checked-in runner cannot be verified again", async ({ page }) => {
      const state = await setup(page, { checkedIn: true });
      await state.lookup();
      const preview = page.getByRole("region", { name: "Xác minh thông tin runner" });
      await expect(preview).toContainText("Đã check-in trước đó");
      await expect(preview.getByRole("button", { name: "Verify check-in" })).toHaveCount(0);
      expect(state.writes).toHaveLength(0);
      await preview.getByRole("button", { name: "Đóng", exact: true }).click();
      await expect(preview).toHaveCount(0);
    });

    test("failed lookup never commits or opens Verify", async ({ page }) => {
      const state = await setup(page, { failPreview: true });
      await state.lookup();
      await expect(page.getByText("Không tìm thấy runner.", { exact: true }).first()).toBeVisible();
      await expect(page.getByRole("region", { name: "Xác minh thông tin runner" })).toHaveCount(0);
      expect(state.writes).toHaveLength(0);
    });

    test("outside-window reason is requested after Verify and kit remains separate", async ({ page }) => {
      const state = await setup(page, { outside: true });
      await state.lookup();
      expect(state.writes).toHaveLength(0);
      await page.getByRole("button", { name: "Verify check-in" }).click();
      const dialog = page.getByRole("alertdialog", { name: "Phát kit ngoài giờ" });
      await expect(dialog).toBeVisible();
      await dialog.getByRole("textbox", { name: "Lý do phát kit ngoài giờ" }).fill("BTC đồng ý phát sớm");
      await dialog.getByRole("button", { name: "Vẫn phát kit" }).click();
      await expect(dialog).toHaveCount(0);
      expect(state.writes).toHaveLength(2);
      expect(state.writes[1].outsideWindowReason).toBe("BTC đồng ý phát sớm");
      expect(state.kits).toBe(0);
    });
  });
}
