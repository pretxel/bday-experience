import { describe, expect, it } from "vitest";

import { frontmatterSchema } from "@/lib/content/schema";

describe("frontmatterSchema", () => {
  it("accepts a complete frontmatter", () => {
    const result = frontmatterSchema.safeParse({
      title: "Una sorpresa para ti",
      recipient: "Ana",
      dateLabel: "Tu día especial",
    });

    expect(result.success).toBe(true);
  });

  it("accepts the optional fields", () => {
    const result = frontmatterSchema.safeParse({
      title: "Una sorpresa",
      recipient: "Ana",
      dateLabel: "Tu día",
      subtitle: "Con cariño",
      spotifyUrl: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M",
      playlistId: "37i9dQZF1DXcBWIGoYBM5M",
    });

    expect(result.success).toBe(true);
  });

  it("rejects a missing title", () => {
    const result = frontmatterSchema.safeParse({
      recipient: "Ana",
      dateLabel: "Tu día",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a missing recipient", () => {
    const result = frontmatterSchema.safeParse({
      title: "Una sorpresa",
      dateLabel: "Tu día",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a missing dateLabel", () => {
    const result = frontmatterSchema.safeParse({
      title: "Una sorpresa",
      recipient: "Ana",
    });

    expect(result.success).toBe(false);
  });

  it("rejects an empty required value", () => {
    const result = frontmatterSchema.safeParse({
      title: "   ",
      recipient: "Ana",
      dateLabel: "Tu día",
    });

    expect(result.success).toBe(false);
  });

  it("strips unknown keys", () => {
    const result = frontmatterSchema.parse({
      title: "Una sorpresa",
      recipient: "Ana",
      dateLabel: "Tu día",
      somethingElse: "ignored",
    });

    expect(result).not.toHaveProperty("somethingElse");
  });

  it("accepts a list of tracks", () => {
    const result = frontmatterSchema.safeParse({
      title: "Una sorpresa",
      recipient: "Ana",
      dateLabel: "Tu día",
      tracks: [
        { title: "Ven", artist: "Elefante", file: "ven.mp3" },
        { title: "San Lucas", artist: "Kevin Kaarl", file: "san-lucas.mp3" },
      ],
    });

    expect(result.success).toBe(true);
  });

  it.each([
    "../secret.mp3",
    "playlist/ven.mp3",
    "Ven.mp3",
    "ven.wav",
    "ven",
    "-ven.mp3",
    "ven--uno.mp3",
  ])("rejects the track file name %j", (file) => {
    const result = frontmatterSchema.safeParse({
      title: "Una sorpresa",
      recipient: "Ana",
      dateLabel: "Tu día",
      tracks: [{ title: "Ven", artist: "Elefante", file }],
    });

    expect(result.success).toBe(false);
  });

  it("rejects a track without an artist", () => {
    const result = frontmatterSchema.safeParse({
      title: "Una sorpresa",
      recipient: "Ana",
      dateLabel: "Tu día",
      tracks: [{ title: "Ven", artist: " ", file: "ven.mp3" }],
    });

    expect(result.success).toBe(false);
  });

  it("accepts lyrics ids and offsets on tracks", () => {
    const result = frontmatterSchema.safeParse({
      title: "Una sorpresa",
      recipient: "Ana",
      dateLabel: "Tu día",
      tracks: [
        { title: "Ven", artist: "Elefante", file: "ven.mp3", lyricsId: 123, lyricsOffset: -0.92 },
      ],
    });

    expect(result.success).toBe(true);
  });

  it.each([0, -1, 1.5, "123"])("rejects the lyrics id %j", (lyricsId) => {
    const result = frontmatterSchema.safeParse({
      title: "Una sorpresa",
      recipient: "Ana",
      dateLabel: "Tu día",
      tracks: [{ title: "Ven", artist: "Elefante", file: "ven.mp3", lyricsId }],
    });

    expect(result.success).toBe(false);
  });
});
