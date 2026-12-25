import { describe, expect, it } from "vitest";
import { allowsFraming, isPublicAddress, openPage, parsePublicUrl, readPage } from "./pageReader.js";

describe("page reader network guard", () => {
  it("accepts public addresses and refuses private or reserved ones", () => {
    expect(isPublicAddress("1.1.1.1")).toBe(true);
    expect(isPublicAddress("2606:4700:4700::1111")).toBe(true);
    for (const address of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::", "nonsense"]) {
      expect(isPublicAddress(address), address).toBe(false);
    }
  });

  it("refuses addresses that point inside the server's network", () => {
    for (const url of ["http://localhost/", "http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://[::ffff:10.0.0.1]/", "file:///etc/passwd", "https://example.com:8080/", "https://user:pw@example.com/"]) {
      expect(() => parsePublicUrl(url), url).toThrow();
    }
    expect(parsePublicUrl("https://example.com/a").hostname).toBe("example.com");
  });

  it("checks what a hostname resolves to, not just its name", async () => {
    // "localhost." contains a dot, so only the lookup can catch it.
    await expect(openPage("http://localhost./")).rejects.toThrow(/public internet|could not be reached|No site/);
  });
});

describe("page reader content", () => {
  it("follows the browser's framing rules", () => {
    expect(allowsFraming(undefined, undefined)).toBe(true);
    expect(allowsFraming("SAMEORIGIN", undefined)).toBe(false);
    expect(allowsFraming("DENY", "default-src 'self'; frame-ancestors *")).toBe(true);
    expect(allowsFraming(undefined, "frame-ancestors 'self' *.example.com")).toBe(false);
  });

  it("keeps text and links but no scripts, handlers or unsafe targets", () => {
    const { title, content } = readPage(
      `<html><head><title>Hi</title></head><body><h1 onclick="x()">Head</h1><script>steal()</script>
       <p>See <a href="/next">next</a> <a href="javascript:alert(1)">bad</a><img src="data:x" onerror="x()"></p></body></html>`,
      new URL("https://example.com/a/")
    );
    const text = JSON.stringify(content);
    expect(title).toBe("Hi");
    expect(text).toContain("https://example.com/next");
    expect(text).toContain("bad");
    expect(text).not.toMatch(/javascript:|steal|onclick|onerror|data:x/);
  });
});
