/**
 * rdt continue — 中断した質問セッションを再開する。
 */
import { resolve } from "node:path";
import { computeProgress } from "@rdt/core";
import { loadTemplatesFrom, resolveTemplatesDir } from "../io/templates.js";
import { loadProject } from "../io/workspace.js";
import { dim, failure, info, success } from "../ui/report.js";
import { reportSessionEnd, runQuestionLoop } from "../ui/session.js";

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
  const progress = computeProgress(catalog.value.categories, project);

  if (progress.complete) {
    success("すべての質問に回答済みです。");
    dim("回答を修正するには（P7 で追加予定の）rdt edit を使います。");
    return 0;
  }

  info(
    `${project.meta.name}（${project.meta.profile}）を再開します: ` +
      `${progress.answered + progress.skipped}/${progress.total} 問 回答済み`,
  );

  const result = await runQuestionLoop(catalog.value, project, outputDir);
  reportSessionEnd(result, catalog.value);
  return 0;
}
