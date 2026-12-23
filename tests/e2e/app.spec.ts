import { test, expect } from "@playwright/test";

/** All e2e runs against the built app; GitHub API is mocked via route interception. */

async function mockGitHub(page: import("@playwright/test").Page) {
  const files: Record<string, unknown> = {
    "public/data/channels.json": { schemaVersion: 1, updatedAt: "t", channels: [] },
    "public/data/categories.json": { schemaVersion: 1, updatedAt: "t", categories: [{ id: "cat-general", name: "General", slug: "general", sortOrder: 0, enabled: true, createdAt: "t", updatedAt: "t" }] },
    "public/data/settings.json": { schemaVersion: 1, repository: { owner: "shihan84", repo: "indplaylist", branch: "main", pagesBaseUrl: "https://shihan84.github.io/indplaylist" }, playlist: { sortBy: "sortOrder", includeChannelNumbers: true, includeTvgId: true, includeLogos: true, epgUrl: "", generateCategoryPlaylists: true, generateLanguagePlaylists: true, generateCountryPlaylists: true }, images: { maxDimension: 512, quality: 0.85, maxUploadBytes: 5242880, defaultFormat: "webp" }, preferences: { theme: "dark", channelView: "table", pageSize: 50, defaultCountry: "India", defaultLanguage: "Hindi", sessionTimeoutMinutes: 60 } },
    "public/data/epg-sources.json": { schemaVersion: 1, updatedAt: "t", sources: [] },
    "public/data/playlists.json": { schemaVersion: 1, updatedAt: "t", customPlaylists: [] },
  };
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64");
  await page.route("https://api.github.com/**", (route) => {
    const url = route.request().url();
    const json = (o: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(o) });
    if (url.endsWith("/user")) return json({ login: "shihan84", name: "Shihan", avatar_url: "" });
    if (url.includes("/branches/")) return json({ name: "main" });
    if (url.includes("/git/ref/heads/")) return json({ object: { sha: "deadbeef0000" } });
    if (url.includes("/contents/public/logos")) return json([]);
    if (url.includes("/contents/")) {
      const path = decodeURIComponent(url.split("/contents/")[1].split("?")[0]);
      if (files[path]) return json({ sha: "x", content: b64(files[path]), encoding: "base64" });
      return json({ message: "Not Found" }, 404);
    }
    if (url.includes("/pages/builds/") || url.includes("/actions/runs")) return json({ message: "Not Found" }, 404);
    if (url.endsWith("/repos/shihan84/indplaylist")) {
      return json({ permissions: { push: true, pull: true }, default_branch: "main" });
    }
    return json({ message: "Not mocked" }, 404);
  });
}

test.describe("public app", () => {
  test("loads dashboard shell with navigation", async ({ page, isMobile }) => {
    await page.goto("/#/");
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    if (isMobile) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await expect(page.getByRole("link", { name: "Channels" }).first()).toBeVisible();
      await page.getByRole("button", { name: "Close menu" }).click();
    } else {
      await expect(page.getByRole("link", { name: "Channels" }).first()).toBeVisible();
    }
  });

  test("login page renders token form", async ({ page }) => {
    await page.goto("/#/login");
    await expect(page.getByLabel("GitHub personal access token")).toBeVisible();
    await expect(page.getByRole("button", { name: /Validate & sign in/i })).toBeDisabled();
  });

  test("read-only browse works without token", async ({ page }) => {
    await page.goto("/#/login");
    await page.getByRole("button", { name: /Browse read-only/i }).click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    // Save & Publish must not be available read-only
    await expect(page.getByRole("button", { name: /Save & Publish/i })).toHaveCount(0);
  });

  test("channels page renders and filters", async ({ page }) => {
    await page.goto("/#/channels");
    await expect(page.getByRole("heading", { name: "Channels" })).toBeVisible();
    await expect(page.getByPlaceholder(/Search name, TVG ID or URL/i)).toBeVisible();
  });

  test("categories page renders seeded categories", async ({ page }) => {
    await page.goto("/#/categories");
    await expect(page.getByText("News").first()).toBeVisible();
    await expect(page.getByText("Sports").first()).toBeVisible();
  });

  test("mobile navigation drawer opens", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile only");
    await page.goto("/#/");
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("link", { name: "Stream Monitor" })).toBeVisible();
    await page.getByRole("button", { name: "Close menu" }).click();
  });
});

test.describe("authenticated flows (mocked GitHub)", () => {
  test("signs in with mocked token validation and adds a channel", async ({ page }) => {
    await mockGitHub(page);
    await page.goto("/#/login");
    await page.getByLabel("GitHub personal access token").fill("github_pat_mock");
    await page.getByRole("button", { name: /Validate & sign in/i }).click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible({ timeout: 15_000 });

    await page.getByRole("link", { name: "Add Channel" }).first().click();
    await page.getByLabel("Channel name *").fill("E2E Test Channel");
    await page.getByLabel("Stream URL *").fill("https://example.com/e2e/index.m3u8");
    await page.getByRole("button", { name: "Add channel" }).click();
    await expect(page).toHaveURL(/#\/channels/);
    await expect(page.getByText("E2E Test Channel").first()).toBeVisible();
    // unsaved-changes badge is hidden <sm; Save&Publish becomes enabled instead
    await expect(page.getByRole("button", { name: /Save & Publish/i })).toBeEnabled();
  });

  test("unsaved draft channels survive sign-in", async ({ page }) => {
    // Anonymous add → local draft only
    await page.goto("/#/channels/new");
    await page.getByLabel("Channel name *").fill("Draft Channel");
    await page.getByLabel("Stream URL *").fill("https://example.com/draft/index.m3u8");
    await page.getByRole("button", { name: "Add channel" }).click();
    await expect(page.getByText("Draft Channel").first()).toBeVisible();
    // Reload → draft restored from localStorage
    await page.goto("/#/channels");
    await expect(page.getByText("Draft Channel").first()).toBeVisible();
    // Sign in must NOT silently discard the draft
    await mockGitHub(page);
    await page.goto("/#/login");
    await page.getByLabel("GitHub personal access token").fill("github_pat_mock");
    await page.getByRole("button", { name: /Validate & sign in/i }).click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible({ timeout: 15_000 });
    await page.goto("/#/channels");
    await expect(page.getByText("Draft Channel").first()).toBeVisible();
    const draftCh = await page.evaluate(() => {
      const raw = localStorage.getItem("ind-iptv:draft:v1");
      return raw ? (JSON.parse(raw) as { channels: { name: string }[] }).channels.map((c) => c.name) : [];
    });
    expect(draftCh).toContain("Draft Channel");
  });

  test("anonymous publish via passphrase proxy", async ({ page }) => {
    const workerUrl = "https://indplaylist-publish.test.workers.dev";
    let seen: { files?: { path: string }[]; key?: string } = {};
    await page.route(`${workerUrl}/publish`, (route) => {
      const req = route.request();
      if (req.method() === "OPTIONS") {
        return route.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, X-Publish-Key" } });
      }
      const body = req.postDataJSON() as { files: { path: string }[] };
      seen = { files: body.files, key: req.headers()["x-publish-key"] };
      return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify({ commitSha: "abc123", headSha: "abc123" }) });
    });
    // Configure the endpoint as if entered once before (device-local setting).
    await page.addInitScript((u) => localStorage.setItem("ind-iptv:proxy-url", u), workerUrl);
    await page.goto("/#/channels/new");
    await page.getByLabel("Channel name *").fill("Proxy Channel");
    await page.getByLabel("Stream URL *").fill("https://example.com/proxy/index.m3u8");
    await page.getByRole("button", { name: "Add channel" }).click();
    await expect(page.getByText("Proxy Channel").first()).toBeVisible();
    await page.getByRole("button", { name: /Publish/i }).click();
    await page.getByLabel("Publish passphrase").fill("shresht-test");
    await page.getByRole("button", { name: /Publish via passphrase/i }).click();
    await expect(page.getByText("Published")).toBeVisible({ timeout: 15_000 });
    expect(seen.key).toBe("shresht-test");
    expect(seen.files!.some((f) => f.path === "public/data/channels.json")).toBeTruthy();
    expect(seen.files!.some((f) => f.path === "public/playlist.m3u")).toBeTruthy();
  });

  test("invalid token shows an auth error", async ({ page }) => {
    await page.route("https://api.github.com/user", (route) =>
      route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ message: "Bad credentials" }) }),
    );
    await page.goto("/#/login");
    await page.getByLabel("GitHub personal access token").fill("bad");
    await page.getByRole("button", { name: /Validate & sign in/i }).click();
    await expect(page.getByText(/invalid or expired/i)).toBeVisible();
  });
});
