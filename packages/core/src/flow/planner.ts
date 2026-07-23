/**
 * 質問の進行制御。
 *
 * 「次にどの質問を出すか」を core が状態機械として持つ（W5）。
 * CLI も将来の Web もこの関数を呼ぶだけでよく、進行ロジックを UI 側に持たない。
 *
 * P2 の範囲: プロファイルで絞り込み、未回答の先頭から順に返す線形フロー。
 * 条件分岐（when）と繰り返し（repeat）の考慮は P3 で加える。
 */

import { isResolved } from "../project/model.js";
import type { ProjectData } from "../schema/project.js";
import type { Category, Profile, Question } from "../schema/question.js";

/** 質問がそのプロファイルで出題対象か。profiles 省略時は full のみ（スキーマの既定）。 */
export function isInProfile(question: Question, profile: Profile): boolean {
  const profiles = question.profiles ?? ["full"];
  return profiles.includes(profile);
}

/**
 * P2 で出題できる質問か。
 *
 * repeat はサブ質問の繰り返し入力が必要で P3 の担当。ここでは対象外にする。
 * （P3 で本関数を差し替え、条件分岐と repeat を組み込む予定。）
 */
function isAskableInP2(question: Question): boolean {
  return question.type !== "repeat";
}

/** カテゴリ順・質問順に、プロファイルへ該当する出題対象の質問を平坦に並べる。 */
export function plannedQuestions(categories: readonly Category[], profile: Profile): Question[] {
  const result: Question[] = [];
  for (const category of categories) {
    for (const question of category.questions) {
      if (isInProfile(question, profile) && isAskableInP2(question)) {
        result.push(question);
      }
    }
  }
  return result;
}

/** 質問がどのカテゴリに属するかを引くための索引。 */
export function buildCategoryIndex(categories: readonly Category[]): ReadonlyMap<string, Category> {
  const index = new Map<string, Category>();
  for (const category of categories) {
    for (const question of category.questions) {
      index.set(question.id, category);
    }
  }
  return index;
}

/**
 * 次に出すべき質問を返す。未回答（未スキップ）の先頭。
 * すべて応答済みなら null。
 */
export function nextQuestion(
  categories: readonly Category[],
  project: ProjectData,
): Question | null {
  for (const question of plannedQuestions(categories, project.meta.profile)) {
    if (!isResolved(project, question.id)) {
      return question;
    }
  }
  return null;
}
