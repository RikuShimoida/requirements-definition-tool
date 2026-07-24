import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createProject, recordAnswer } from "../project/model.js";
import type { AnswerValue, ProjectData } from "../schema/project.js";
import { RECOMMEND_ANSWER } from "../schema/question.js";
import { loadRecommendRules } from "../template/rule-loader.js";
import { questionsAwaitingRecommendation, recommendFor } from "./engine.js";

const clock = () => new Date("2026-07-24T00:00:00.000Z");

const RULES_PATH = fileURLToPath(
  new URL("../../../../templates/recommend/stack-rules.yaml", import.meta.url),
);

function loadRealRules() {
  const result = loadRecommendRules({
    name: "stack-rules.yaml",
    content: readFileSync(RULES_PATH, "utf8"),
  });
  if (!result.ok) {
    throw new Error(result.errors.map((e) => `${e.path}: ${e.message}`).join("\n"));
  }
  return result.value;
}

function project(answers: Record<string, AnswerValue>): ProjectData {
  let p = createProject({ name: "Demo", profile: "full" }, clock);
  for (const [id, value] of Object.entries(answers)) p = recordAnswer(p, id, value, clock);
  return p;
}

describe("実際の templates/recommend/stack-rules.yaml", () => {
  it("読み込みと検証を通過する", () => {
    expect(loadRealRules().length).toBeGreaterThan(0);
  });
});

describe("questionsAwaitingRecommendation", () => {
  it("「おすすめしてほしい」が選ばれた質問だけを集める", () => {
    const p = project({
      "how.language": RECOMMEND_ANSWER,
      "how.database": "postgres",
      "how.infra": RECOMMEND_ANSWER,
    });
    expect(questionsAwaitingRecommendation(p).sort()).toEqual(["how.infra", "how.language"]);
  });
});

describe("recommendFor", () => {
  const rules = loadRealRules();

  it("CLI ツールなら理由つきの候補を返す", () => {
    const result = recommendFor(
      rules,
      project({ "medium.types": ["cli"], "how.language": RECOMMEND_ANSWER }),
    );
    const rec = result.recommendations.find((r) => r.questionId === "how.language");
    expect(rec?.value).toContain("TypeScript");
    expect(rec?.reason.length).toBeGreaterThan(0);
    expect(result.unresolved).toEqual([]);
  });

  it("Web・個人・低予算ならデータベースに SQLite を勧め、代替案も添える", () => {
    const result = recommendFor(
      rules,
      project({
        "medium.types": ["web"],
        "users.usageMode": "single",
        "how.budget": "none",
        "how.database": RECOMMEND_ANSWER,
      }),
    );
    const rec = result.recommendations.find((r) => r.questionId === "how.database");
    expect(rec?.value).toBe("SQLite");
    expect(rec?.alternatives.length).toBeGreaterThan(0);
  });

  it("Web・複数人なら PostgreSQL を勧める（条件で結果が変わる）", () => {
    const result = recommendFor(
      rules,
      project({
        "medium.types": ["web"],
        "users.usageMode": "multi",
        "how.database": RECOMMEND_ANSWER,
      }),
    );
    expect(result.recommendations.find((r) => r.questionId === "how.database")?.value).toBe(
      "PostgreSQL",
    );
  });

  it("該当ルールが無ければ候補を作らず unresolved に入れる", () => {
    // どのルールにも当てはまらない媒体 + 推奨対象外の質問
    const result = recommendFor(
      rules,
      project({ "medium.types": ["desktop"], "how.monitoring": RECOMMEND_ANSWER }),
    );
    expect(result.recommendations).toEqual([]);
    expect(result.unresolved).toEqual(["how.monitoring"]);
  });

  it("「おすすめしてほしい」が無ければ何も返さない", () => {
    const result = recommendFor(rules, project({ "medium.types": ["cli"] }));
    expect(result.recommendations).toEqual([]);
    expect(result.unresolved).toEqual([]);
  });

  it("推奨には必ず理由が付く", () => {
    const result = recommendFor(
      rules,
      project({
        "medium.types": ["web"],
        "users.usageMode": "multi",
        "how.language": RECOMMEND_ANSWER,
        "how.auth": RECOMMEND_ANSWER,
      }),
    );
    expect(result.recommendations.length).toBeGreaterThan(0);
    for (const rec of result.recommendations) {
      expect(rec.reason.trim().length).toBeGreaterThan(0);
      expect(rec.ruleId.length).toBeGreaterThan(0);
    }
  });
});
