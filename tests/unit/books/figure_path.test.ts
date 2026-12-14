import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveWithin } from "../../../src/books";

const root = join("/data", "extracted", "book");

describe("resolveWithin", () => {
  it("resolves a path inside the root", () => {
    expect(resolveWithin(root, "figures/f1.png")).toBe(join(root, "figures", "f1.png"));
  });
  it.each(["../other/secret.png", "figures/../../x", "/etc/passwd", "..", "figures/../.."])("rejects %s", (rel) => {
    expect(resolveWithin(root, rel)).toBeNull();
  });
  it("accepts a file whose name merely starts with two dots", () => {
    expect(resolveWithin(root, "..foo.png")).toBe(join(root, "..foo.png"));
  });
  it("rejects a sibling directory that shares the root's prefix", () => {
    expect(resolveWithin(root, "../book-evil/x.png")).toBeNull();
  });
});
