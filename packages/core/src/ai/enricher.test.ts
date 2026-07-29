import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createProject, recordAnswer } from "../project/model.js";
import { loadQuestionTemplates } from "../template/loader.js";
import { buildEnrichmentInput, NullEnricher } from "./enricher.js";

const TEMPLATES = fileURLToPath(new URL("../../../../templates/questions", import.meta.url));
const clock = () => new Date("2026-07-29T00:00:00.000Z");

function loadCatalog() {
  const files = readdirSync(TEMPLATES)
    .filter((f) => f.endsWith(".yaml"))
    .map((n) => ({ name: n, content: readFileSync(join(TEMPLATES, n), "utf8") }));
  const result = loadQuestionTemplates(files);
  if (!result.ok) throw new Error("template load failed");
  return result.value;
}

describe("NullEnricher", () => {
  it("無効で、常に空を返す（AI 無しでも動く保証 / 9-4）", async () => {
    expect(NullEnricher.enabled).toBe(false);
    expect(await NullEnricher.suggest({ summary: "何か" })).toEqual([]);
  });
});

describe("buildEnrichmentInput", () => {
  it("回答から要約テキストを組み立てる", () => {
    const catalog = loadCatalog();
    let project = createProject({ name: "日報ツール", profile: "standard" }, clock);
    project = recordAnswer(project, "overview.oneLiner", "日報から週次サマリー", clock);
    project = recordAnswer(project, "what.mustHave", ["投稿", "集計"], clock);

    const input = buildEnrichmentInput(project, catalog);
    expect(input.summary).toContain("日報ツール");
    expect(input.summary).toContain("日報から週次サマリー");
    expect(input.summary).toContain("投稿 / 集計");
  });

  it("未回答でも壊れずに要約を返す", () => {
    const catalog = loadCatalog();
    const project = createProject({ name: "空", profile: "quick" }, clock);
    const input = buildEnrichmentInput(project, catalog);
    expect(input.summary).toContain("（未回答）");
  });
});
