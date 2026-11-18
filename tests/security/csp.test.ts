import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy } from "@/lib/security/csp";

function directives(policy: string): Map<string, string> {
  return new Map(
    policy.split("; ").map((entry) => {
      const [name, ...values] = entry.split(" ");
      return [name as string, values.join(" ")];
    }),
  );
}

const NONCE = "abc123";

describe("buildContentSecurityPolicy", () => {
  describe("with GTM disabled", () => {
    const policy = buildContentSecurityPolicy({
      nonce: NONCE,
      isDevelopment: false,
      gtmId: null,
    });

    it("adds no Google origin", () => {
      expect(policy).not.toContain("googletagmanager.com");
      expect(policy).not.toContain("google-analytics.com");
    });

    it("keeps the strict defaults", () => {
      const map = directives(policy);
      expect(map.get("script-src")).toBe(`'self' 'nonce-${NONCE}'`);
      expect(map.get("connect-src")).toBe("'self'");
      expect(map.get("frame-src")).toBe("https://open.spotify.com");
    });
  });

  describe("with GTM enabled", () => {
    const map = directives(
      buildContentSecurityPolicy({
        nonce: NONCE,
        isDevelopment: false,
        gtmId: "GTM-5N4JCLL7",
      }),
    );

    it("allows the GTM script origin and keeps the nonce", () => {
      const scriptSrc = map.get("script-src");
      expect(scriptSrc).toContain(`'nonce-${NONCE}'`);
      expect(scriptSrc).toContain("https://www.googletagmanager.com");
      expect(scriptSrc).not.toContain("'unsafe-inline'");
      expect(scriptSrc).not.toContain("'strict-dynamic'");
      expect(scriptSrc).not.toContain("'unsafe-eval'");
    });

    it("allows GA4 and GTM network requests", () => {
      const connectSrc = map.get("connect-src");
      expect(connectSrc).toContain("https://*.google-analytics.com");
      expect(connectSrc).toContain("https://*.analytics.google.com");
      expect(connectSrc).toContain("https://*.googletagmanager.com");
    });

    it("allows tracking pixels", () => {
      const imgSrc = map.get("img-src");
      expect(imgSrc).toContain("https://*.google-analytics.com");
      expect(imgSrc).toContain("https://*.googletagmanager.com");
    });

    it("keeps Spotify and adds the GTM frame", () => {
      expect(map.get("frame-src")).toBe(
        "https://open.spotify.com https://www.googletagmanager.com",
      );
    });

    it("does not loosen unrelated directives", () => {
      expect(map.get("frame-ancestors")).toBe("'none'");
      expect(map.get("object-src")).toBe("'none'");
      expect(map.get("default-src")).toBe("'self'");
    });
  });

  it("allows eval only in development", () => {
    const dev = directives(
      buildContentSecurityPolicy({ nonce: NONCE, isDevelopment: true, gtmId: null }),
    );
    expect(dev.get("script-src")).toContain("'unsafe-eval'");
  });
});
