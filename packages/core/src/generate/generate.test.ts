import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createProject, recordAnswer, recordDecision } from "../project/model.js";
import type { AnswerValue, ProjectData } from "../schema/project.js";
import { loadQuestionTemplates } from "../template/loader.js";
import { type DocTemplate, generateDocuments } from "./registry.js";

const TEMPLATES = fileURLToPath(new URL("../../../../templates", import.meta.url));
const FIXED = { generatedAt: "2026-07-29T00:00:00.000Z", toolVersion: "0.1.0" };

function loadCatalog() {
  const dir = join(TEMPLATES, "questions");
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".yaml"))
    .map((n) => ({ name: n, content: readFileSync(join(dir, n), "utf8") }));
  const result = loadQuestionTemplates(files);
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("\n"));
  return result.value;
}

function loadDocTemplates(): DocTemplate[] {
  const dir = join(TEMPLATES, "docs");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".eta"))
    .sort()
    .map((name) => ({
      name,
      outputPath: `out/${name.replace(".eta", ".md")}`,
      content: readFileSync(join(dir, name), "utf8"),
    }));
}

const clock = () => new Date("2026-07-29T00:00:00.000Z");

function project(answers: Record<string, AnswerValue>): ProjectData {
  let p = createProject({ name: "テストプロジェクト", profile: "standard" }, clock);
  for (const [id, value] of Object.entries(answers)) p = recordAnswer(p, id, value, clock);
  return p;
}

/** 全項目をひととおり埋めたプロジェクト。 */
function fullProject(): ProjectData {
  let p = project({
    "overview.what": "日報を集めて週次サマリーを作るツール",
    "overview.oneLiner": "日報から週次サマリーを生成する",
    "overview.decided": ["社内利用"],
    "overview.undecided": ["課金"],
    "medium.types": ["web", "cli"],
    "medium.primary": "web",
    "why.motivation": "集計が手作業で重いから",
    "why.problems": ["時間がかかる"],
    "why.successCriteria": ["集計時間が半減する"],
    "users.targets": ["開発メンバー"],
    "users.primaryUser": "開発メンバー",
    "users.usageMode": "multi",
    "users.itLiteracy": "high",
    "what.capabilities": "日報を投稿しサマリーを見る",
    "what.mustHave": ["日報投稿"],
    "what.storesData": true,
    "what.externalServices": ["Slack"],
    "what.needsAuth": true,
    "functional.features": [
      {
        name: "日報投稿",
        purpose: "記録する",
        actors: ["メンバー"],
        input: "テキスト",
        process: "保存する",
        output: "完了",
        happyPath: "保存される",
        errorCases: ["空投稿"],
        priority: "P0",
        isMvp: true,
        dependsOn: [],
        acceptance: ["空では投稿できない"],
      },
      {
        name: "サマリー生成",
        purpose: "要約する",
        actors: ["マネージャー"],
        input: "対象週",
        process: "集計する",
        output: "サマリー",
        happyPath: "表示される",
        errorCases: [],
        priority: "P0",
        isMvp: true,
        dependsOn: ["日報投稿"],
        acceptance: [],
      },
    ],
    "screens.responsive": "both",
    "screens.list": [
      {
        name: "ダッシュボード",
        purpose: "一覧",
        components: ["一覧"],
        isAdmin: false,
        transitionsTo: ["日報作成"],
      },
      {
        name: "日報作成",
        purpose: "書く",
        components: ["入力欄"],
        isAdmin: false,
        transitionsTo: [],
      },
    ],
    "data.entities": [
      {
        name: "ユーザー",
        description: "利用者",
        attributes: ["email: 文字列, 必須, 一意"],
        relations: ["1人のユーザーは複数の日報を持つ"],
        hasHistory: false,
        softDelete: true,
        containsPii: true,
      },
      {
        name: "日報",
        description: "記録",
        attributes: ["body: テキスト, 必須"],
        relations: ["日報はユーザーに属する"],
        hasHistory: true,
        softDelete: false,
        containsPii: false,
      },
    ],
    "how.language": "typescript",
    "how.frontend": "react",
    "how.backend": "node",
    "how.database": "postgres",
    "how.auth": "managed",
    "how.deployTarget": "vercel",
    "nfr.security": ["パスワードはハッシュ化する"],
    "dev.milestones": ["MVP公開"],
  });
  // 推奨を採用した記録（理由が生成物に載ることの確認）
  p = recordDecision(p, "how.database", {
    source: "recommended",
    reason: "複数人が同時に読み書きするため確実なリレーショナルDBが向く",
    alternatives: ["MySQL"],
  });
  return p;
}

describe("generateDocuments — スナップショット", () => {
  const catalog = loadCatalog();
  const templates = loadDocTemplates();

  it("11 ファイルを生成する", () => {
    const result = generateDocuments(templates, fullProject(), catalog, FIXED);
    expect(result.files.length).toBe(11);
    expect(result.failures).toEqual([]);
  });

  it("全項目を埋めたプロジェクトの生成物", () => {
    const result = generateDocuments(templates, fullProject(), catalog, FIXED);
    for (const file of result.files) {
      expect(file.content).toMatchSnapshot(file.path);
    }
  });

  it("ほぼ未回答のプロジェクトの生成物", () => {
    const sparse = project({ "overview.what": "何か作る" });
    const result = generateDocuments(templates, sparse, catalog, FIXED);
    expect(result.failures).toEqual([]);
    for (const file of result.files) {
      expect(file.content).toMatchSnapshot(file.path);
    }
  });
});

describe("generateDocuments — 頑健性", () => {
  const catalog = loadCatalog();

  it("1 つのテンプレートが壊れても他は生成する（6-10）", () => {
    const templates: DocTemplate[] = [
      { name: "ok.eta", outputPath: "ok.md", content: "# <%= it.meta.name %>" },
      { name: "broken.eta", outputPath: "broken.md", content: "<%= it.notAFunction() %>" },
    ];
    const result = generateDocuments(templates, fullProject(), catalog, FIXED);
    expect(result.files.map((f) => f.path)).toEqual(["ok.md"]);
    expect(result.failures.map((f) => f.path)).toEqual(["broken.md"]);
  });

  it("生成物は末尾が改行 1 つで終わる", () => {
    const templates: DocTemplate[] = [
      { name: "t.eta", outputPath: "t.md", content: "# タイトル\n\n\n\n本文" },
    ];
    const result = generateDocuments(templates, fullProject(), catalog, FIXED);
    expect(result.files[0]?.content.endsWith("\n")).toBe(true);
    expect(result.files[0]?.content.endsWith("\n\n")).toBe(false);
  });

  it("Markdown テーブルの行間に空行を残さない", () => {
    const templates: DocTemplate[] = [
      {
        name: "t.eta",
        outputPath: "t.md",
        content:
          "| A | B |\n|---|---|\n<% it.mvpFeatures.forEach(function(f){ %>\n| <%= f.id %> | <%= f.name %> |\n<% }) %>",
      },
    ];
    const result = generateDocuments(templates, fullProject(), catalog, FIXED);
    // テーブル行が空行で分断されていないこと
    expect(result.files[0]?.content).not.toMatch(/\|.*\|\n\n\|/);
  });
});
