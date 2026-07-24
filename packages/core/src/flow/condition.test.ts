import { describe, expect, it } from "vitest";
import { createProject, recordAnswer, skipAnswer } from "../project/model.js";
import type { AnswerValue, ProjectData } from "../schema/project.js";
import type { Condition } from "../schema/question.js";
import { evaluateCondition } from "./condition.js";

const clock = () => new Date("2026-07-24T00:00:00.000Z");

/** 指定の回答を持つプロジェクトを作る。 */
function withAnswers(answers: Record<string, AnswerValue>): ProjectData {
  let project = createProject({ name: "Demo", profile: "full" }, clock);
  for (const [id, value] of Object.entries(answers)) {
    project = recordAnswer(project, id, value, clock);
  }
  return project;
}

const evalOn = (condition: Condition, answers: Record<string, AnswerValue>): boolean =>
  evaluateCondition(condition, withAnswers(answers));

describe("evaluateCondition — 各演算子", () => {
  it("equals / notEquals", () => {
    expect(evalOn({ question: "q", equals: "a" }, { q: "a" })).toBe(true);
    expect(evalOn({ question: "q", equals: "a" }, { q: "b" })).toBe(false);
    expect(evalOn({ question: "q", notEquals: "a" }, { q: "b" })).toBe(true);
  });

  it("boolean 値の equals", () => {
    expect(evalOn({ question: "q", equals: true }, { q: true })).toBe(true);
    expect(evalOn({ question: "q", equals: false }, { q: true })).toBe(false);
  });

  it("includes / includesAny", () => {
    expect(evalOn({ question: "q", includes: "web" }, { q: ["web", "cli"] })).toBe(true);
    expect(evalOn({ question: "q", includes: "api" }, { q: ["web", "cli"] })).toBe(false);
    expect(evalOn({ question: "q", includesAny: ["api", "cli"] }, { q: ["web", "cli"] })).toBe(
      true,
    );
    expect(evalOn({ question: "q", includesAny: ["api", "x"] }, { q: ["web", "cli"] })).toBe(false);
  });

  it("minSelected", () => {
    expect(evalOn({ question: "q", minSelected: 2 }, { q: ["a", "b"] })).toBe(true);
    expect(evalOn({ question: "q", minSelected: 3 }, { q: ["a", "b"] })).toBe(false);
  });

  it("数値比較 gt/gte/lt/lte", () => {
    expect(evalOn({ question: "q", gt: 5 }, { q: 6 })).toBe(true);
    expect(evalOn({ question: "q", gte: 5 }, { q: 5 })).toBe(true);
    expect(evalOn({ question: "q", lt: 5 }, { q: 4 })).toBe(true);
    expect(evalOn({ question: "q", lte: 5 }, { q: 5 })).toBe(true);
    expect(evalOn({ question: "q", gt: 5 }, { q: 5 })).toBe(false);
  });

  it("数値でない回答への数値比較は false", () => {
    expect(evalOn({ question: "q", gt: 5 }, { q: "text" })).toBe(false);
  });
});

describe("evaluateCondition — 未回答・スキップの扱い", () => {
  it("isAnswered", () => {
    expect(evalOn({ question: "q", isAnswered: true }, { q: "x" })).toBe(true);
    expect(evalOn({ question: "q", isAnswered: true }, {})).toBe(false);
    expect(evalOn({ question: "q", isAnswered: false }, {})).toBe(true);
  });

  it("isEmpty は未回答・空文字・空配列を空とみなす", () => {
    expect(evalOn({ question: "q", isEmpty: true }, {})).toBe(true);
    expect(evalOn({ question: "q", isEmpty: true }, { q: "" })).toBe(true);
    expect(evalOn({ question: "q", isEmpty: true }, { q: [] })).toBe(true);
    expect(evalOn({ question: "q", isEmpty: true }, { q: "x" })).toBe(false);
    expect(evalOn({ question: "q", isEmpty: false }, { q: "x" })).toBe(true);
  });

  it("スキップした回答は値なし扱い（equals は false, isAnswered も false）", () => {
    let project = createProject({ name: "Demo", profile: "full" }, clock);
    project = skipAnswer(
      project,
      { questionId: "q", category: "c", question: "Q", reason: "未定" },
      clock,
    );
    expect(evaluateCondition({ question: "q", equals: "x" }, project)).toBe(false);
    expect(evaluateCondition({ question: "q", isAnswered: true }, project)).toBe(false);
  });

  it("未回答への equals は false", () => {
    expect(evalOn({ question: "q", equals: "x" }, {})).toBe(false);
  });
});

describe("evaluateCondition — 論理結合", () => {
  it("allOf は全て真で真", () => {
    const cond: Condition = {
      allOf: [
        { question: "a", equals: "1" },
        { question: "b", includes: "x" },
      ],
    };
    expect(evalOn(cond, { a: "1", b: ["x"] })).toBe(true);
    expect(evalOn(cond, { a: "1", b: ["y"] })).toBe(false);
  });

  it("anyOf はどれか真で真", () => {
    const cond: Condition = {
      anyOf: [
        { question: "a", equals: "1" },
        { question: "b", equals: "2" },
      ],
    };
    expect(evalOn(cond, { a: "9", b: "2" })).toBe(true);
    expect(evalOn(cond, { a: "9", b: "9" })).toBe(false);
  });

  it("not は反転する", () => {
    expect(evalOn({ not: { question: "a", equals: "1" } }, { a: "2" })).toBe(true);
    expect(evalOn({ not: { question: "a", equals: "1" } }, { a: "1" })).toBe(false);
  });

  it("ネストした結合", () => {
    const cond: Condition = {
      allOf: [
        { question: "auth", equals: true },
        {
          anyOf: [
            { question: "m", includes: "web" },
            { question: "m", includes: "mobile" },
          ],
        },
        { not: { question: "how", equals: "none" } },
      ],
    };
    expect(evalOn(cond, { auth: true, m: ["web"], how: "oauth" })).toBe(true);
    expect(evalOn(cond, { auth: true, m: ["cli"], how: "oauth" })).toBe(false);
    expect(evalOn(cond, { auth: true, m: ["web"], how: "none" })).toBe(false);
  });
});
