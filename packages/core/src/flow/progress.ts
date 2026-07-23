/**
 * 進捗の集計。「N 問中 M 問回答済み」を出すための材料を返す。
 */
import { isResolved } from "../project/model.js";
import type { ProjectData } from "../schema/project.js";
import type { Category } from "../schema/question.js";
import { plannedQuestions } from "./planner.js";

export interface Progress {
  /** 現在のプロファイルで出題される質問数。 */
  readonly total: number;
  /** 回答済み（value あり）の数。 */
  readonly answered: number;
  /** 「わからない」で保留した数。 */
  readonly skipped: number;
  /** まだ手をつけていない数。 */
  readonly remaining: number;
  /** answered + skipped が total に達したか。 */
  readonly complete: boolean;
}

export function computeProgress(categories: readonly Category[], project: ProjectData): Progress {
  const questions = plannedQuestions(categories, project.meta.profile);
  const total = questions.length;

  let answered = 0;
  let skipped = 0;
  for (const question of questions) {
    const record = project.answers[question.id];
    if (record?.status === "answered") answered += 1;
    else if (record?.status === "skipped") skipped += 1;
  }

  const resolved = questions.filter((q) => isResolved(project, q.id)).length;
  return {
    total,
    answered,
    skipped,
    remaining: total - resolved,
    complete: total > 0 && resolved === total,
  };
}
