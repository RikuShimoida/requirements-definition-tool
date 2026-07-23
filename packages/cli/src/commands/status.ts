/**
 * rdt status — 進捗と未決事項を表示する。
 */
import { resolve } from "node:path";
import { computeProgress } from "@rdt/core";
import { loadTemplatesFrom, resolveTemplatesDir } from "../io/templates.js";
import { loadProject } from "../io/workspace.js";
import { dim, failure, heading, info, success, warn } from "../ui/report.js";

export interface StatusOptions {
  readonly dir?: string;
}

export function runStatus(options: StatusOptions): number {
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

  heading(`${project.meta.name}`);
  info(`プロファイル: ${project.meta.profile}`);
  info(`状態: ${project.meta.status}`);
  info(
    `進捗: ${progress.answered + progress.skipped}/${progress.total} 問` +
      `（回答 ${progress.answered} / 保留 ${progress.skipped} / 残り ${progress.remaining}）`,
  );

  if (progress.complete) {
    success("すべての質問に応答済みです。");
  } else {
    dim(`残り ${progress.remaining} 問。rdt continue で続けられます。`);
  }

  if (project.openIssues.length > 0) {
    heading(`未決事項（${project.openIssues.length} 件）`);
    for (const issue of project.openIssues) {
      warn(`${issue.question}  — ${issue.reason}`);
    }
  }

  return 0;
}
