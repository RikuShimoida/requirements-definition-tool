import { describe, expect, it } from "vitest";
import { createProject } from "../project/model.js";
import { diffTemplates, withKnownQuestionIds } from "./template-diff.js";

const clock = () => new Date("2026-07-24T00:00:00.000Z");

describe("diffTemplates", () => {
  it("記録が無ければ baseline を返す（差分なし）", () => {
    const project = createProject({ name: "D", profile: "full" }, clock);
    expect(diffTemplates(project, ["a", "b"])).toEqual({ added: [], removed: [], baseline: true });
  });

  it("追加・削除を検出する", () => {
    const base = withKnownQuestionIds(createProject({ name: "D", profile: "full" }, clock), [
      "a",
      "b",
      "c",
    ]);
    expect(diffTemplates(base, ["a", "c", "d"])).toEqual({
      added: ["d"],
      removed: ["b"],
      baseline: false,
    });
  });

  it("変化が無ければ空の差分", () => {
    const base = withKnownQuestionIds(createProject({ name: "D", profile: "full" }, clock), ["a"]);
    expect(diffTemplates(base, ["a"])).toEqual({ added: [], removed: [], baseline: false });
  });
});
