import { describe, it, expect } from "vitest";
import { sanitizeM3uAttribute, sanitizeM3uText, validateStreamUrl, validateHttpUrl, sanitizeFilename, isSafeRepoPath } from "@/utils/sanitize";
import { slugify, uniqueSlug } from "@/utils/slug";

describe("sanitizeM3uAttribute", () => {
  it("strips quotes, newlines, angle brackets and backticks", () => {
    expect(sanitizeM3uAttribute('a"b\nc<d>`e`')).toBe("abcde");
  });
  it("strips double quotes for attr safety", () => {
    expect(sanitizeM3uAttribute('he said "hi"')).toBe("he said hi");
  });
  it("truncates at 256 chars", () => {
    expect(sanitizeM3uAttribute("x".repeat(500)).length).toBe(256);
  });
});

describe("sanitizeM3uText", () => {
  it("replaces newlines and commas", () => {
    expect(sanitizeM3uText("Name, Part\nTwo")).toBe("Name‚ Part Two");
  });
});

describe("validateStreamUrl", () => {
  it("accepts https and http", () => {
    expect(validateStreamUrl("https://example.com/a.m3u8").ok).toBe(true);
    expect(validateStreamUrl("http://example.com/a.m3u8").ok).toBe(true);
  });
  it("accepts rtmp/rtsp", () => {
    expect(validateStreamUrl("rtmp://example.com/live").ok).toBe(true);
    expect(validateStreamUrl("rtsp://example.com/live").ok).toBe(true);
  });
  it("rejects newline injection", () => {
    expect(validateStreamUrl("https://a.com/x.m3u8\n#EXTINF:-1,evil").ok).toBe(false);
  });
  it("rejects javascript/file/data schemes", () => {
    expect(validateStreamUrl("javascript:alert(1)").ok).toBe(false);
    expect(validateStreamUrl("file:///etc/passwd").ok).toBe(false);
    expect(validateStreamUrl("data:text/html,<script>").ok).toBe(false);
  });
  it("rejects embedded credentials", () => {
    expect(validateStreamUrl("https://user:pass@example.com/x").ok).toBe(false);
  });
  it("rejects empty and garbage", () => {
    expect(validateStreamUrl("").ok).toBe(false);
    expect(validateStreamUrl("not a url").ok).toBe(false);
  });
});

describe("validateHttpUrl", () => {
  it("requires https by default", () => {
    expect(validateHttpUrl("http://example.com/x.xml").ok).toBe(false);
    expect(validateHttpUrl("https://example.com/x.xml").ok).toBe(true);
  });
});

describe("sanitizeFilename", () => {
  it("removes traversal and unsafe chars", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFilename("My Logo (v2).PNG")).toBe("my-logo-v2.png");
    expect(sanitizeFilename("..\\..\\win.ini")).toBe("win.ini");
  });
  it("returns 'file' for empty results", () => {
    expect(sanitizeFilename("...")).toBe("file");
  });
});

describe("isSafeRepoPath", () => {
  it("allows normal paths", () => {
    expect(isSafeRepoPath("public/data/channels.json")).toBe(true);
    expect(isSafeRepoPath("public/logos/a-b1c2.webp")).toBe(true);
  });
  it("rejects traversal and absolute paths", () => {
    expect(isSafeRepoPath("../secrets.txt")).toBe(false);
    expect(isSafeRepoPath("/etc/passwd")).toBe(false);
    expect(isSafeRepoPath("public/../x")).toBe(false);
    expect(isSafeRepoPath("a//b")).toBe(false);
  });
});

describe("slugify", () => {
  it("produces safe slugs", () => {
    expect(slugify("News & Updates!")).toBe("news-updates");
    expect(slugify("Hindi Movies 24/7")).toBe("hindi-movies-24-7");
    expect(slugify("")).toBe("item");
    expect(slugify("---")).toBe("item");
  });
});

describe("uniqueSlug", () => {
  it("dedupes with numeric suffix", () => {
    expect(uniqueSlug("news", ["news", "news-2"])).toBe("news-3");
    expect(uniqueSlug("sports", [])).toBe("sports");
  });
});
