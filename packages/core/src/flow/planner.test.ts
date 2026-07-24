import { describe, expect, it } from "vitest";
import { createProject, recordAnswer, skipAnswer } from "../project/model.js";
import type { Category } from "../schema/question.js";
import { loadQuestionTemplates } from "../template/loader.js";
import { activeQuestions, allQuestionIds, isInProfile, nextQuestion } from "./planner.js";
import { computeProgress } from "./progress.js";

const clock = () => new Date("2026-07-24T00:00:00.000Z");

function load(yaml: string): Category[] {
  const result = loadQuestionTemplates([{ name: "demo.yaml", content: yaml }]);
  if (!result.ok) throw new Error(result.errors.map((e) => `${e.path}: ${e.message}`).join("\n"));
  return [...result.value.categories];
}

/** プロファイルと型を混ぜたカテゴリ。 */
function mixed(): Category[] {
  return load(`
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
  - id: demo.features
    type: repeat
    label: 機能（repeat）
    itemLabel: 機能
    profiles: [quick, standard, full]
    mapsTo: features
    fields:
      - { id: name, type: text, label: 名前 }
`);
}

describe("isInProfile", () => {
  it("profiles 未指定は full のみ対象", () => {
    const question = { id: "x", type: "text", label: "x" } as never;
    expect(isInProfile(question, "full")).toBe(true);
    expect(isInProfile(question, "quick")).toBe(false);
  });
});

describe("nextQuestion — 基本", () => {
  it("プロファイルで絞り、repeat も出題対象に含める", () => {
    const cats = mixed();
    let project = createProject({ name: "Demo", profile: "quick" }, clock);

    expect(nextQuestion(cats, project)?.id).toBe("demo.a");
    project = recordAnswer(project, "demo.a", "x", clock);
    // quick では demo.b は対象外、repeat の demo.features が次に来る
    expect(nextQuestion(cats, project)?.id).toBe("demo.features");
  });

  it("応答済み・スキップは飛ばす", () => {
    const cats = mixed();
    let project = createProject({ name: "Demo", profile: "standard" }, clock);
    project = recordAnswer(project, "demo.a", "x", clock);
    project = skipAnswer(
      project,
      { questionId: "demo.b", category: "demo", question: "B", reason: "未定" },
      clock,
    );
    expect(nextQuestion(cats, project)?.id).toBe("demo.features");
  });
});

describe("nextQuestion — 条件分岐", () => {
  const cats = load(`
id: medium
version: 1
order: 1
title: 媒体
questions:
  - id: medium.types
    type: multiselect
    label: 媒体は？
    profiles: [quick, standard, full]
    mapsTo: medium.types
    choices:
      - { value: web, label: Web }
      - { value: cli, label: CLI }
  - id: medium.screen
    type: text
    label: 画面について
    profiles: [quick, standard, full]
    mapsTo: medium.screen
    when:
      question: medium.types
      includes: web
`);

  it("CLI のみ選ぶと画面の質問を出さない", () => {
    let project = createProject({ name: "Demo", profile: "quick" }, clock);
    project = recordAnswer(project, "medium.types", ["cli"], clock);
    expect(nextQuestion(cats, project)).toBeNull();
  });

  it("Web を選ぶと画面の質問を出す", () => {
    let project = createProject({ name: "Demo", profile: "quick" }, clock);
    project = recordAnswer(project, "medium.types", ["web"], clock);
    expect(nextQuestion(cats, project)?.id).toBe("medium.screen");
  });

  it("依存が未応答なら、条件付き質問より先に依存を出す（依存順の解決）", () => {
    // 宣言順で条件付き質問が依存より前にあるケース
    const reversed = load(`
id: demo
version: 1
order: 1
title: デモ
questions:
  - id: demo.gated
    type: text
    label: 条件付き（先に宣言）
    profiles: [quick, standard, full]
    mapsTo: demo.gated
    when:
      question: demo.flag
      equals: "yes"
  - id: demo.flag
    type: text
    label: フラグ（後に宣言）
    profiles: [quick, standard, full]
    mapsTo: demo.flag
`);
    let project = createProject({ name: "Demo", profile: "quick" }, clock);
    // demo.gated は依存 demo.flag が未応答なので保留され、先に demo.flag を出す
    expect(nextQuestion(reversed, project)?.id).toBe("demo.flag");
    project = recordAnswer(project, "demo.flag", "yes", clock);
    expect(nextQuestion(reversed, project)?.id).toBe("demo.gated");
  });
});

describe("activeQuestions / computeProgress — 除外を分母から外す", () => {
  const cats = load(`
id: medium
version: 1
order: 1
title: 媒体
questions:
  - id: medium.types
    type: multiselect
    label: 媒体は？
    profiles: [quick, standard, full]
    mapsTo: medium.types
    choices:
      - { value: web, label: Web }
      - { value: cli, label: CLI }
  - id: medium.screen
    type: text
    label: 画面について
    profiles: [quick, standard, full]
    mapsTo: medium.screen
    when:
      question: medium.types
      includes: web
`);

  it("除外された質問は分母に含めない", () => {
    let project = createProject({ name: "Demo", profile: "quick" }, clock);
    project = recordAnswer(project, "medium.types", ["cli"], clock);

    expect(activeQuestions(cats, project).map((q) => q.id)).toEqual(["medium.types"]);
    const progress = computeProgress(cats, project);
    expect(progress).toMatchObject({ total: 1, answered: 1, remaining: 0, complete: true });
  });

  it("Web を選ぶと分母が増える", () => {
    let project = createProject({ name: "Demo", profile: "quick" }, clock);
    project = recordAnswer(project, "medium.types", ["web"], clock);
    const progress = computeProgress(cats, project);
    expect(progress).toMatchObject({ total: 2, answered: 1, remaining: 1, complete: false });
  });
});

describe("allQuestionIds", () => {
  it("プロファイル該当の質問 ID を宣言順で返す", () => {
    expect(allQuestionIds(mixed(), "standard")).toEqual(["demo.a", "demo.b", "demo.features"]);
  });
});
