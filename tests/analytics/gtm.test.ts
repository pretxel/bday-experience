import { describe, expect, it } from "vitest";

import { parseGtmId } from "@/lib/analytics/gtm";

describe("parseGtmId", () => {
  it("returns a well-formed container ID", () => {
    expect(parseGtmId("GTM-5N4JCLL7")).toBe("GTM-5N4JCLL7");
  });

  it("trims surrounding whitespace", () => {
    expect(parseGtmId("  GTM-5N4JCLL7\n")).toBe("GTM-5N4JCLL7");
  });

  it.each([undefined, "", "   "])("returns null for a missing value (%j)", (value) => {
    expect(parseGtmId(value)).toBeNull();
  });

  it.each(["UA-123456", "G-ABC123", "gtm-5n4jcll7", "<script>", "GTM-", "GTM-ABC\"onload=x"])(
    "returns null for a malformed value (%j)",
    (value) => {
      expect(parseGtmId(value)).toBeNull();
    },
  );
});
