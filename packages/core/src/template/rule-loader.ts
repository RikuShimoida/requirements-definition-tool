/**
 * 検証ルール・推奨決定表（YAML）の読み込みと検証。
 *
 * 質問テンプレートと同じく、ここではファイルを読まない。文字列を受け取るだけ（W3）。
 */
import { parseDocument } from "yaml";
import type { ZodType } from "zod";
import { err, ok, type Result } from "../result.js";
import { type CheckRule, CheckRuleFileSchema } from "../schema/check.js";
import { type RecommendRule, RecommendRuleFileSchema } from "../schema/recommend.js";
import type { TemplateFile, TemplateIssue } from "./loader.js";

/** YAML をパースしてスキーマ検証する共通処理。 */
function loadRuleFile<T>(file: TemplateFile, schema: ZodType<T>): Result<T, TemplateIssue> {
  const document = parseDocument(file.content, { prettyErrors: true });

  if (document.errors.length > 0) {
    const first = document.errors[0];
    const position = first?.linePos?.[0];
    return err([
      {
        file: file.name,
        path: "",
        message: `YAML の構文エラー: ${first?.message ?? "不明なエラー"}`,
        ...(position ? { line: position.line, column: position.col } : {}),
      },
    ]);
  }

  const parsed = schema.safeParse(document.toJS());
  if (!parsed.success) {
    return err(
      parsed.error.issues.map((issue) => ({
        file: file.name,
        path: issue.path.map(String).join("."),
        message: issue.message,
      })),
    );
  }

  return ok(parsed.data);
}

/** ルール ID の重複を検出する。 */
function findDuplicateIds(file: string, ids: readonly string[]): TemplateIssue[] {
  const seen = new Set<string>();
  const issues: TemplateIssue[] = [];
  ids.forEach((id, index) => {
    if (seen.has(id)) {
      issues.push({
        file,
        path: `rules[${index}].id`,
        message: `ルール ID "${id}" が重複しています`,
      });
    }
    seen.add(id);
  });
  return issues;
}

export function loadCheckRules(file: TemplateFile): Result<CheckRule[], TemplateIssue> {
  const loaded = loadRuleFile(file, CheckRuleFileSchema);
  if (!loaded.ok) return loaded;

  const duplicates = findDuplicateIds(
    file.name,
    loaded.value.rules.map((rule) => rule.id),
  );
  if (duplicates.length > 0) return err(duplicates);

  return ok(loaded.value.rules);
}

export function loadRecommendRules(file: TemplateFile): Result<RecommendRule[], TemplateIssue> {
  const loaded = loadRuleFile(file, RecommendRuleFileSchema);
  if (!loaded.ok) return loaded;

  const duplicates = findDuplicateIds(
    file.name,
    loaded.value.rules.map((rule) => rule.id),
  );
  if (duplicates.length > 0) return err(duplicates);

  return ok(loaded.value.rules);
}
