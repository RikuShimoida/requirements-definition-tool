import { describe, expect, it } from "vitest";
import { CORE_VERSION } from "./index.js";

describe("CORE_VERSION", () => {
  it("semver 形式である", () => {
    expect(CORE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
