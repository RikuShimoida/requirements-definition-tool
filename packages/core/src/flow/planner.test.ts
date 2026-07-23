import { describe, expect, it } from "vitest";
import { createProject, recordAnswer, skipAnswer } from "../project/model.js";
import type { Category } from "../schema/question.js";
import { loadQuestionTemplates } from "../template/loader.js";
import { isInProfile, nextQuestion, plannedQuestions } from "./planner.js";
import { computeProgress } from "./progress.js";

const clock = () => new Date("2026-07-24T00:00:00.000Z");

/** テスト用カテゴリ。プロファイルと型を混ぜてある。 */
function categories(): Category[] {
  const yaml = `
id: demo
version: 1
order: 1
title: デモ
questions:
  - id: demo.a
    type: text
    label: A（全プロファイル）
    profiles: [quick, standard, full]
    mapsTo: demo.a
  - id: demo.b
    type: text
    label: B（standard 以上）
    profiles: [standard, full]
    mapsTo: demo.b
  - id: demo.c
    type: repeat
    label: C（repeat なので P2 では出題しない）
    itemLabel: 項目
    profiles: [quick, standard, full]
    mapsTo: demo.c
    fields:
      - { id: name, type: text, label: 名前 }
`;
  const result = loadQuestionTemplates([{ name: "demo.yaml", content: yaml }]);
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
  return [...result.value.categories];
}

describe("isInProfile", () => {
  it("profiles 未指定は full のみ対象", () => {
    const question = { id: "x", type: "text", label: "x" } as never;
    expect(isInProfile(question, "full")).toBe(true);
    expect(isInProfile(question, "quick")).toBe(false);
  });
});

describe("plannedQuestions", () => {
  it("プロファイルで絞り込み、repeat を除外する", () => {
    const cats = categories();
    expect(plannedQuestions(cats, "quick").map((q) => q.id)).toEqual(["demo.a"]);
    expect(plannedQuestions(cats, "standard").map((q) => q.id)).toEqual(["demo.a", "demo.b"]);
  });
});

describe("nextQuestion", () => {
  it("未応答の先頭を返し、応答済みは飛ばす", () => {
    const cats = categories();
    let project = createProject({ name: "Demo", profile: "standard" }, clock);

    expect(nextQuestion(cats, project)?.id).toBe("demo.a");

    project = recordAnswer(project, "demo.a", "回答", clock);
    expect(nextQuestion(cats, project)?.id).toBe("demo.b");

    // スキップも「応答済み」として飛ばす
    project = skipAnswer(
      project,
      { questionId: "demo.b", category: "demo", question: "B", reason: "未定" },
      clock,
    );
    expect(nextQuestion(cats, project)).toBeNull();
  });
});

describe("computeProgress", () => {
  it("回答・スキップ・残りを数える", () => {
    const cats = categories();
    let project = createProject({ name: "Demo", profile: "standard" }, clock);
    expect(computeProgress(cats, project)).toMatchObject({
      total: 2,
      answered: 0,
      skipped: 0,
      remaining: 2,
      complete: false,
    });

    project = recordAnswer(project, "demo.a", "x", clock);
    project = skipAnswer(
      project,
      { questionId: "demo.b", category: "demo", question: "B", reason: "未定" },
      clock,
    );

    expect(computeProgress(cats, project)).toMatchObject({
      total: 2,
      answered: 1,
      skipped: 1,
      remaining: 0,
      complete: true,
    });
  });
});
