/**
 * 質問セッションの駆動。
 *
 * core の nextQuestion / recordAnswer / skipAnswer を呼び、1 問ごとに保存する。
 * 進行ロジック自体は core が持ち、ここは「聞いて・記録して・保存する」だけ（W5）。
 */
import {
  allQuestionIds,
  buildCategoryIndex,
  computeProgress,
  nextQuestion,
  type ProjectData,
  type QuestionCatalog,
  recordAnswer,
  skipAnswer,
  withKnownQuestionIds,
} from "@rdt/core";
import pc from "picocolors";
import { saveProject } from "../io/workspace.js";
import { askQuestion } from "./prompt.js";
import { dim, heading, info, success } from "./report.js";

/** @inquirer は Ctrl+C 等で ExitPromptError を投げる。それを判定する。 */
function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "ExitPromptError";
}

export interface SessionResult {
  readonly project: ProjectData;
  /** ユーザーが中断したか（全問完了なら false）。 */
  readonly aborted: boolean;
}

/**
 * 未応答の質問が尽きるまで対話を回す。
 * 現在時刻は new Date を渡す（core は時計を持たない）。
 */
export async function runQuestionLoop(
  catalog: QuestionCatalog,
  initial: ProjectData,
  outputDir: string,
): Promise<SessionResult> {
  const clock = () => new Date();
  const categoryIndex = buildCategoryIndex(catalog.categories);
  const lookup = (id: string): ReturnType<QuestionCatalog["questionsById"]["get"]> =>
    catalog.questionsById.get(id);
  // このセッション時点のテンプレート構成を記録しておく（次回再開時の差分検出用 / 3-6）。
  let project = withKnownQuestionIds(
    initial,
    allQuestionIds(catalog.categories, initial.meta.profile),
  );
  saveProject(outputDir, project);
  let lastCategoryId: string | null = null;

  for (;;) {
    const question = nextQuestion(catalog.categories, project);
    if (question === null) break;

    // カテゴリが変わったら見出しを出す
    const category = categoryIndex.get(question.id);
    if (category && category.id !== lastCategoryId) {
      heading(category.title);
      if (category.description) dim(category.description);
      lastCategoryId = category.id;
    }

    try {
      const result = await askQuestion(question, { project, lookup });
      project =
        result.kind === "answer"
          ? recordAnswer(project, question.id, result.value, clock)
          : skipAnswer(
              project,
              {
                questionId: question.id,
                category: category?.id ?? "unknown",
                question: question.label,
                reason: result.reason,
              },
              clock,
            );

      // 1 問ごとに保存する。ここで落ちても直前までは残る（NF-A2）。
      saveProject(outputDir, project);
    } catch (error) {
      if (isAbort(error)) {
        return { project, aborted: true };
      }
      throw error;
    }
  }

  // 全問完了。ステータスを answered に上げて保存する。
  if (project.meta.status === "draft") {
    project = { ...project, meta: { ...project.meta, status: "answered" } };
    saveProject(outputDir, project);
  }
  return { project, aborted: false };
}

/** セッション終了時のまとめを表示する。 */
export function reportSessionEnd(result: SessionResult, catalog: QuestionCatalog): void {
  const progress = computeProgress(catalog.categories, result.project);

  if (result.aborted) {
    info("");
    dim(
      `中断しました（${progress.answered + progress.skipped}/${progress.total} 問）。` +
        ` ${pc.bold("rdt continue")} で続きから再開できます。`,
    );
    return;
  }

  info("");
  success(`全 ${progress.total} 問に回答しました（保留 ${progress.skipped} 問）。`);
  if (progress.skipped > 0) {
    dim("保留した項目は、生成される要件定義書の「未決事項」に記載されます。");
  }
  dim(`次のステップ: ${pc.bold("rdt status")} で内容を確認できます。`);
}
