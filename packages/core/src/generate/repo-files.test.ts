import { describe, expect, it } from "vitest";
import { createProject, recordAnswer } from "../project/model.js";
import type { AnswerValue, ProjectData } from "../schema/project.js";
import { fillLicense, generateGitignore, selectedLicense } from "./repo-files.js";

const clock = () => new Date("2026-07-29T00:00:00.000Z");

function project(answers: Record<string, AnswerValue>): ProjectData {
  let p = createProject({ name: "Demo", profile: "full" }, clock);
  for (const [id, value] of Object.entries(answers)) p = recordAnswer(p, id, value, clock);
  return p;
}

describe("generateGitignore", () => {
  it("スタック未選択でも .env 系を必ず含める（NF-S2）", () => {
    const out = generateGitignore(project({}));
    expect(out).toMatch(/^\.env$/m);
    expect(out).toMatch(/^\.env\.\*$/m);
    expect(out).toMatch(/^\*\.key$/m);
  });

  it("選んだスタックのスニペットを足す", () => {
    const out = generateGitignore(project({ "dev.repoGitignore": ["node", "python"] }));
    expect(out).toContain("node_modules/");
    expect(out).toContain("__pycache__/");
  });

  it("未知のスタックは無視する", () => {
    const out = generateGitignore(project({ "dev.repoGitignore": ["node", "unknown-stack"] }));
    expect(out).toContain("node_modules/");
    expect(out).not.toContain("unknown-stack");
  });

  it("末尾は改行 1 つ", () => {
    const out = generateGitignore(project({}));
    expect(out.endsWith("\n")).toBe(true);
    expect(out.endsWith("\n\n")).toBe(false);
  });
});

describe("selectedLicense", () => {
  it("有効なライセンスを返す", () => {
    expect(selectedLicense(project({ "dev.repoLicense": "MIT" }))).toBe("MIT");
  });

  it("none は null", () => {
    expect(selectedLicense(project({ "dev.repoLicense": "none" }))).toBeNull();
  });

  it("未回答は null", () => {
    expect(selectedLicense(project({}))).toBeNull();
  });
});

describe("fillLicense", () => {
  it("年と著作者を差し込む", () => {
    const out = fillLicense("Copyright (c) {{year}} {{holder}}", {
      year: "2026",
      holder: "山田太郎",
    });
    expect(out).toBe("Copyright (c) 2026 山田太郎");
  });
});
