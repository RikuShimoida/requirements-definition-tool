/**
 * 質問テンプレート（YAML）をディスクから読み込む。
 *
 * ファイル I/O は CLI の責務。core には文字列だけを渡す（境界方針 W3）。
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  loadQuestionTemplates,
  type QuestionCatalog,
  type Result,
  type TemplateFile,
  type TemplateIssue,
} from "@rdt/core";

/**
 * 質問テンプレートの置き場所を決める。
 *
 * 環境変数 RDT_TEMPLATES_DIR があれば優先する（テスト・上書き用）。
 * 無ければパッケージからの相対で解決する。
 *
 * 【MVP の制約】現状は開発リポジトリ構成（packages/cli/dist → リポジトリ直下 templates/）
 * に依存している。npm 公開時にはテンプレートをパッケージ内へ同梱する必要がある（P7 で対応）。
 */
export function resolveTemplatesDir(): string {
  const override = process.env.RDT_TEMPLATES_DIR;
  if (override) return override;
  // dist/index.js から見て ../../../templates/questions = リポジトリ直下
  return fileURLToPath(new URL("../../../../templates/questions", import.meta.url));
}

export function loadTemplatesFrom(dir: string): Result<QuestionCatalog, TemplateIssue> {
  const files: TemplateFile[] = readdirSync(dir)
    .filter((name) => name.endsWith(".yaml") || name.endsWith(".yml"))
    .sort()
    .map((name) => ({ name, content: readFileSync(join(dir, name), "utf8") }));

  return loadQuestionTemplates(files);
}
