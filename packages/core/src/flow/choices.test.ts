import { describe, expect, it } from "vitest";
import { createProject, recordAnswer } from "../project/model.js";
import type { Question } from "../schema/question.js";
import { resolveChoices, siblingChoices } from "./choices.js";

const clock = () => new Date("2026-07-24T00:00:00.000Z");

const source: Question = {
  id: "medium.types",
  type: "multiselect",
  label: "媒体",
  mapsTo: "medium.types",
  choices: [
    { value: "web", label: "Web" },
    { value: "cli", label: "CLI" },
    { value: "api", label: "API" },
  ],
};

const lookup = (id: string): Question | undefined => (id === source.id ? source : undefined);

describe("resolveChoices", () => {
  it("静的な choices はそのまま返す", () => {
    const q: Question = {
      id: "x",
      type: "select",
      label: "x",
      mapsTo: "x",
      choices: [{ value: "a", label: "A" }],
    };
    const project = createProject({ name: "D", profile: "full" }, clock);
    expect(resolveChoices(q, project, lookup)).toEqual([{ value: "a", label: "A" }]);
  });

  it("choicesFrom は参照先で選ばれた値だけをラベル付きで返す", () => {
    const q: Question = {
      id: "medium.primary",
      type: "select",
      label: "主媒体",
      mapsTo: "medium.primary",
      choicesFrom: "medium.types",
    };
    let project = createProject({ name: "D", profile: "full" }, clock);
    project = recordAnswer(project, "medium.types", ["web", "api"], clock);

    expect(resolveChoices(q, project, lookup)).toEqual([
      { value: "web", label: "Web" },
      { value: "api", label: "API" },
    ]);
  });

  it("参照先が未回答なら空", () => {
    const q: Question = {
      id: "medium.primary",
      type: "select",
      label: "主媒体",
      mapsTo: "medium.primary",
      choicesFrom: "medium.types",
    };
    const project = createProject({ name: "D", profile: "full" }, clock);
    expect(resolveChoices(q, project, lookup)).toEqual([]);
  });

  it("@siblings はここでは空（repeat 側で解決する）", () => {
    const q: Question = {
      id: "dep",
      type: "multiselect",
      label: "依存",
      choicesFrom: "@siblings",
    };
    const project = createProject({ name: "D", profile: "full" }, clock);
    expect(resolveChoices(q, project, lookup)).toEqual([]);
  });
});

describe("siblingChoices", () => {
  it("既存行の指定フィールド値を選択肢にする", () => {
    const rows = [{ name: "ログイン" }, { name: "登録" }, { name: "" }];
    expect(siblingChoices(rows, "name")).toEqual([
      { value: "ログイン", label: "ログイン" },
      { value: "登録", label: "登録" },
    ]);
  });
});
