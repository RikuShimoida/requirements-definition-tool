/**
 * 進捗の集計。「N 問中 M 問回答済み」を出すための材料を返す。
 *
 * 分母は「現時点でアクティブな質問」。条件で除外された質問や、
 * 依存未解決で出題可否が未確定の質問は数えない。よって回答が進むと分母が動きうる。
 */
import type { ProjectData } from "../schema/project.js";
import type { Category } from "../schema/question.js";
import { activeQuestions, nextQuestion } from "./planner.js";

export interface Progress {
  /** 現時点でアクティブな質問数。 */
  readonly total: number;
  /** 回答済み（value あり）の数。 */
  readonly answered: number;
  /** 「わからない」で保留した数。 */
  readonly skipped: number;
  /** まだ手をつけていない数。 */
  readonly remaining: number;
  /** これ以上出題すべき質問が無いか。 */
  readonly complete: boolean;
}

export function computeProgress(categories: readonly Category[], project: ProjectData): Progress {
  const active = activeQuestions(categories, project);

  let answered = 0;
  let skipped = 0;
  for (const question of active) {
    const record = project.answers[question.id];
    if (record?.status === "answered") answered += 1;
    else if (record?.status === "skipped") skipped += 1;
  }

  const total = active.length;
  const resolved = answered + skipped;
  return {
    total,
    answered,
    skipped,
    remaining: total - resolved,
    complete: nextQuestion(categories, project) === null,
  };
}
