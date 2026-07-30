/**
 * rdt continue — 中断した質問セッションを再開する。
 */
import { resolve } from "node:path";
import { allQuestionIds, computeProgress, diffTemplates } from "@rdt/core";
import { loadTemplatesFrom, resolveTemplatesDir } from "../io/templates.js";
import { loadProject } from "../io/workspace.js";
import { failure, info, success, warn } from "../ui/report.js";
import { finalizeSession, reportSessionEnd, runQuestionLoop } from "../ui/session.js";

export interface ContinueOptions {
  readonly dir?: string;
}

export async function runContinue(options: ContinueOptions): Promise<number> {
  const outputDir = resolve(options.dir ?? ".");

  const loaded = loadProject(outputDir);
  if (!loaded.ok) {
    failure(loaded.errors[0]?.message ?? "プロジェクトを読み込めませんでした。");
    return 1;
  }

  const catalog = loadTemplatesFrom(resolveTemplatesDir());
  if (!catalog.ok) {
    failure("質問テンプレートの読み込みに失敗しました。");
    return 1;
  }

  const project = loaded.value;

  // テンプレートが前回から変わっていれば知らせる（3-6）。
  // 追加された質問は未応答なので、このあとのループで自然に出題される。
  const diff = diffTemplates(
    project,
    allQuestionIds(catalog.value.categories, project.meta.profile),
  );
  if (!diff.baseline && (diff.added.length > 0 || diff.removed.length > 0)) {
    warn("前回から質問テンプレートが変わっています:");
    if (diff.added.length > 0)
      info(`  追加された質問: ${diff.added.length} 件（このあと出題されます）`);
    if (diff.removed.length > 0) {
      info(`  削除された質問: ${diff.removed.length} 件（既存の回答は保持されます）`);
    }
  }

  const progress = computeProgress(catalog.value.categories, project);

  if (progress.complete) {
    success("すべての質問に回答済みです。");
    // 回答は済んでいても、推奨の採否やチェックが未実施のことがあるのでここで行う。
    await finalizeSession(catalog.value, project, outputDir);
    return 0;
  }

  info(
    `${project.meta.name}（${project.meta.profile}）を再開します: ` +
      `${progress.answered + progress.skipped}/${progress.total} 問 回答済み`,
  );

  const result = await runQuestionLoop(catalog.value, project, outputDir);
  reportSessionEnd(result, catalog.value);

  if (result.aborted) return 0;

  await finalizeSession(catalog.value, result.project, outputDir);
  return 0;
}
