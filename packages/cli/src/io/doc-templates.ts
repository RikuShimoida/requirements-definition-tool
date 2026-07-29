/**
 * 出力ドキュメントのテンプレート（Eta）をディスクから読み込む。
 *
 * どのテンプレートがどこへ出るかの対応表もここに置く。
 * ファイル I/O は CLI の責務（W3）。
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { DocTemplate } from "@rdt/core";
import { resolveTemplatesRoot } from "./templates.js";

/** テンプレート名 → 出力先。生成するファイル一式の定義。 */
const DOC_MAP: ReadonlyArray<{ template: string; output: string }> = [
  { template: "readme.eta", output: "README.md" },
  { template: "claude.eta", output: "CLAUDE.md" },
  { template: "requirements.eta", output: "docs/requirements.md" },
  { template: "product-overview.eta", output: "docs/product-overview.md" },
  { template: "functional-requirements.eta", output: "docs/functional-requirements.md" },
  {
    template: "non-functional-requirements.eta",
    output: "docs/non-functional-requirements.md",
  },
  { template: "screen-design.eta", output: "docs/screen-design.md" },
  { template: "data-model.eta", output: "docs/data-model.md" },
  { template: "architecture.eta", output: "docs/architecture.md" },
  { template: "deployment.eta", output: "docs/deployment.md" },
  { template: "development-plan.eta", output: "docs/development-plan.md" },
];

export interface DocTemplateLoadResult {
  readonly templates: DocTemplate[];
  /** 見つからなかったテンプレート。生成は続行し、あとで報告する。 */
  readonly missing: string[];
}

export function loadDocTemplates(): DocTemplateLoadResult {
  const dir = join(resolveTemplatesRoot(), "docs");
  const templates: DocTemplate[] = [];
  const missing: string[] = [];

  for (const entry of DOC_MAP) {
    const path = join(dir, entry.template);
    if (!existsSync(path)) {
      missing.push(entry.template);
      continue;
    }
    templates.push({
      name: entry.template,
      outputPath: entry.output,
      content: readFileSync(path, "utf8"),
    });
  }

  return { templates, missing };
}
