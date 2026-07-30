/**
 * rdt check — 不足・矛盾の確認だけを行う。ドキュメントは生成しない。
 */
import { resolve } from "node:path";
import { hasBlockingFindings, runChecks } from "@rdt/core";
import { loadChecks } from "../io/templates.js";
import { loadProject } from "../io/workspace.js";
import { reportFindings } from "../ui/findings.js";
import { dim, failure } from "../ui/report.js";

export interface CheckOptions {
  readonly dir?: string;
}

export function runCheck(options: CheckOptions): number {
  const outputDir = resolve(options.dir ?? ".");

  const loaded = loadProject(outputDir);
  if (!loaded.ok) {
    failure(loaded.errors[0]?.message ?? "プロジェクトを読み込めませんでした。");
    return 1;
  }

  const rules = loadChecks();
  if (!rules.ok) {
    failure("検証ルールの読み込みに失敗しました:");
    for (const issue of rules.errors) dim(`  ${issue.file} ${issue.path}: ${issue.message}`);
    return 1;
  }

  const findings = runChecks(rules.value, loaded.value);
  reportFindings(findings);

  if (hasBlockingFindings(findings)) {
    dim("\nエラーがあります。rdt continue や rdt edit で回答を見直してください。");
    // スクリプトから使えるよう、エラーがあるときは終了コードを 1 にする
    return 1;
  }
  return 0;
}
