import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createProject, recordAnswer } from "../project/model.js";
import type { AnswerValue, ProjectData } from "../schema/project.js";
import { loadCheckRules } from "../template/rule-loader.js";
import { hasBlockingFindings, runChecks } from "./runner.js";

const clock = () => new Date("2026-07-24T00:00:00.000Z");

const RULES_PATH = fileURLToPath(
  new URL("../../../../templates/checks/rules.yaml", import.meta.url),
);

function loadRealRules() {
  const result = loadCheckRules({
    name: "rules.yaml",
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

const ruleIds = (findings: readonly { ruleId: string }[]) => findings.map((f) => f.ruleId);

describe("実際の templates/checks/rules.yaml", () => {
  it("読み込みと検証を通過する", () => {
    expect(loadRealRules().length).toBeGreaterThan(0);
  });
});

describe("mvp-has-features", () => {
  const rules = loadRealRules();

  it("MVP 対象の機能が 0 件なら error で発火する", () => {
    const findings = runChecks(
      rules,
      project({ "functional.features": [{ name: "A", isMvp: false, priority: "P1" }] }),
    );
    expect(ruleIds(findings)).toContain("mvp-has-features");
    expect(hasBlockingFindings(findings)).toBe(true);
  });

  it("MVP 対象が 1 件でもあれば発火しない", () => {
    const findings = runChecks(
      rules,
      project({ "functional.features": [{ name: "A", isMvp: true, priority: "P0" }] }),
    );
    expect(ruleIds(findings)).not.toContain("mvp-has-features");
  });
});

describe("high-priority-not-in-mvp", () => {
  const rules = loadRealRules();

  it("優先度 P0 かつ MVP 外があれば warn で発火する", () => {
    const findings = runChecks(
      rules,
      project({
        "functional.features": [
          { name: "A", isMvp: true, priority: "P0" },
          { name: "B", isMvp: false, priority: "P0" },
        ],
      }),
    );
    const finding = findings.find((f) => f.ruleId === "high-priority-not-in-mvp");
    expect(finding?.severity).toBe("warn");
  });

  it("P0 がすべて MVP に入っていれば発火しない", () => {
    const findings = runChecks(
      rules,
      project({
        "functional.features": [
          { name: "A", isMvp: true, priority: "P0" },
          { name: "B", isMvp: false, priority: "P2" },
        ],
      }),
    );
    expect(ruleIds(findings)).not.toContain("high-priority-not-in-mvp");
  });
});

describe("mvp-depends-on-non-mvp", () => {
  const rules = loadRealRules();

  it("MVP 機能が MVP 外の機能に依存していたら error で発火する", () => {
    const findings = runChecks(
      rules,
      project({
        "functional.features": [
          { name: "ログイン", isMvp: true, priority: "P0", dependsOn: ["通知"] },
          { name: "通知", isMvp: false, priority: "P2" },
        ],
      }),
    );
    const finding = findings.find((f) => f.ruleId === "mvp-depends-on-non-mvp");
    expect(finding?.severity).toBe("error");
  });

  it("依存先も MVP なら発火しない", () => {
    const findings = runChecks(
      rules,
      project({
        "functional.features": [
          { name: "ログイン", isMvp: true, priority: "P0", dependsOn: ["登録"] },
          { name: "登録", isMvp: true, priority: "P0" },
        ],
      }),
    );
    expect(ruleIds(findings)).not.toContain("mvp-depends-on-non-mvp");
  });
});

describe("ui-without-screens", () => {
  const rules = loadRealRules();

  it("Web を選んで画面 0 件なら発火する", () => {
    const findings = runChecks(rules, project({ "medium.types": ["web"] }));
    expect(ruleIds(findings)).toContain("ui-without-screens");
  });

  it("CLI のみなら発火しない", () => {
    const findings = runChecks(rules, project({ "medium.types": ["cli"] }));
    expect(ruleIds(findings)).not.toContain("ui-without-screens");
  });

  it("画面が登録されていれば発火しない", () => {
    const findings = runChecks(
      rules,
      project({ "medium.types": ["web"], "screens.list": [{ name: "トップ" }] }),
    );
    expect(ruleIds(findings)).not.toContain("ui-without-screens");
  });
});

describe("storage / auth / pii のルール", () => {
  const rules = loadRealRules();

  it("保存ありでエンティティ 0 件なら発火する", () => {
    const findings = runChecks(rules, project({ "what.storesData": true }));
    expect(ruleIds(findings)).toContain("storage-without-entities");
  });

  it("保存なしなら発火しない", () => {
    const findings = runChecks(rules, project({ "what.storesData": false }));
    expect(ruleIds(findings)).not.toContain("storage-without-entities");
  });

  it("認証必要なのに方式が未回答なら発火する", () => {
    const findings = runChecks(rules, project({ "what.needsAuth": true }));
    expect(ruleIds(findings)).toContain("auth-required-but-undecided");
  });

  it("認証方式が答えられていれば発火しない", () => {
    const findings = runChecks(rules, project({ "what.needsAuth": true, "how.auth": "oauth" }));
    expect(ruleIds(findings)).not.toContain("auth-required-but-undecided");
  });

  it("個人情報ありでセキュリティ未回答なら error で発火する", () => {
    const findings = runChecks(
      rules,
      project({ "data.entities": [{ name: "ユーザー", containsPii: true }] }),
    );
    const finding = findings.find((f) => f.ruleId === "pii-without-security");
    expect(finding?.severity).toBe("error");
  });

  it("個人情報ありでもセキュリティが書かれていれば発火しない", () => {
    const findings = runChecks(
      rules,
      project({
        "data.entities": [{ name: "ユーザー", containsPii: true }],
        "nfr.security": ["パスワードはハッシュ化する"],
      }),
    );
    expect(ruleIds(findings)).not.toContain("pii-without-security");
  });
});

describe("runChecks の並び順と指摘内容", () => {
  const rules = loadRealRules();

  it("error を先頭に並べる", () => {
    const findings = runChecks(
      rules,
      project({
        "medium.types": ["web"],
        "functional.features": [{ name: "A", isMvp: false, priority: "P0" }],
      }),
    );
    const severities = findings.map((f) => f.severity);
    expect(severities.indexOf("error")).toBeLessThan(severities.lastIndexOf("warn"));
  });

  it("指摘は関連質問を持ち、修正へ誘導できる", () => {
    const findings = runChecks(rules, project({ "what.storesData": true }));
    const finding = findings.find((f) => f.ruleId === "storage-without-entities");
    expect(finding?.relatedQuestions).toContain("data.entities");
    expect(finding?.hint).toBeTruthy();
  });
});
