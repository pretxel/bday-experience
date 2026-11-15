import { describe, expect, it } from "vitest";

import { activeLineIndex, parseLrc } from "@/lib/lyrics/lrc";

describe("parseLrc", () => {
  it("parses timestamped lines and ignores metadata tags", () => {
    const lines = parseLrc(
      ["[ar:Someone]", "[ti:Something]", "[00:01.50] first line", "[00:04.25]second line"].join("\n"),
    );

    expect(lines).toEqual([
      { time: 1.5, text: "first line" },
      { time: 4.25, text: "second line" },
    ]);
  });

  it("supports minutes, milliseconds and no fraction", () => {
    const lines = parseLrc("[01:02.345] a\n[02:03] b");

    expect(lines).toEqual([
      { time: 62.35, text: "a" },
      { time: 123, text: "b" },
    ]);
  });

  it("expands lines with several timestamps and sorts them", () => {
    const lines = parseLrc("[00:10.00][00:02.00] chorus\n[00:05.00] verse");

    expect(lines.map((line) => line.time)).toEqual([2, 5, 10]);
    expect(lines.map((line) => line.text)).toEqual(["chorus", "verse", "chorus"]);
  });

  it("keeps empty lines as instrumental breaks", () => {
    expect(parseLrc("[00:03.00]")).toEqual([{ time: 3, text: "" }]);
  });

  it("applies the offset and clamps at zero", () => {
    expect(parseLrc("[00:00.50] a\n[00:02.00] b", -0.92)).toEqual([
      { time: 0, text: "a" },
      { time: 1.08, text: "b" },
    ]);
  });

  it("handles Windows line endings and empty input", () => {
    expect(parseLrc("[00:01.00] a\r\n[00:02.00] b")).toHaveLength(2);
    expect(parseLrc("")).toEqual([]);
  });
});

describe("activeLineIndex", () => {
  const lines = parseLrc("[00:01.00] a\n[00:03.00] b\n[00:05.00] c");

  it("is -1 before the first line", () => {
    expect(activeLineIndex(lines, 0.5)).toBe(-1);
  });

  it("is the last line that has started", () => {
    expect(activeLineIndex(lines, 1)).toBe(0);
    expect(activeLineIndex(lines, 4.9)).toBe(1);
    expect(activeLineIndex(lines, 100)).toBe(2);
  });

  it("is -1 when there are no lines", () => {
    expect(activeLineIndex([], 10)).toBe(-1);
  });
});
