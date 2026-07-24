/**
 * 質問の進行制御。
 *
 * 「次にどの質問を出すか」を core が状態機械として持つ（W5）。
 * CLI も将来の Web もこの関数を呼ぶだけでよく、進行ロジックを UI 側に持たない。
 *
 * P3 で条件分岐（when）と繰り返し（repeat）に対応。
 * 条件が参照する質問が未応答なら、その質問を先に出す（依存順の解決）。
 */
import { isResolved } from "../project/model.js";
import type { ProjectData } from "../schema/project.js";
import {
  type Category,
  collectReferencedQuestionIds,
  type Profile,
  type Question,
} from "../schema/question.js";
import { evaluateCondition } from "./condition.js";

/** 質問がそのプロファイルで出題対象か。profiles 省略時は full のみ（スキーマの既定）。 */
export function isInProfile(question: Question, profile: Profile): boolean {
  const profiles = question.profiles ?? ["full"];
  return profiles.includes(profile);
}

/** プロファイルに該当する質問を、カテゴリ順・宣言順に平坦へ並べる。 */
function questionsForProfile(categories: readonly Category[], profile: Profile): Question[] {
  const result: Question[] = [];
  for (const category of categories) {
    for (const question of category.questions) {
      if (isInProfile(question, profile)) result.push(question);
    }
  }
  return result;
}

/** その質問が「いま出題できる状態か」の判定結果。 */
type Askability =
  | "ask" // 出題対象で未応答 → 出せる
  | "resolved" // 既に応答済み
  | "excluded" // 条件が偽で出題対象外
  | "pending"; // 条件が参照する質問がまだ未応答 → 保留（先に依存を出す）

function askability(question: Question, project: ProjectData): Askability {
  if (isResolved(project, question.id)) return "resolved";
  if (question.when) {
    const refs = collectReferencedQuestionIds(question.when);
    // 参照先が未応答なら判定できない。依存を先に出させるため保留する。
    if (refs.some((ref) => !isResolved(project, ref))) return "pending";
    if (!evaluateCondition(question.when, project)) return "excluded";
  }
  return "ask";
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
 * 次に出すべき質問を返す。
 *
 * 宣言順で最初の「出せる」質問。参照先が未応答（pending）の質問は飛ばし、
 * 依存が解決されてから戻ってくる。すべて応答済み・除外・解決なら null。
 */
export function nextQuestion(
  categories: readonly Category[],
  project: ProjectData,
): Question | null {
  for (const question of questionsForProfile(categories, project.meta.profile)) {
    if (askability(question, project) === "ask") return question;
  }
  return null;
}

/**
 * 現時点で「フロー上アクティブ」な質問。
 *
 * 応答済み・出題可能・（判定済みで真の）条件付き質問を含む。
 * 除外（条件が偽）と pending（依存が未解決で不明）は含めない。
 * 回答が進むにつれ pending が解決され、アクティブ集合が変化しうる。
 */
export function activeQuestions(categories: readonly Category[], project: ProjectData): Question[] {
  return questionsForProfile(categories, project.meta.profile).filter((question) => {
    const state = askability(question, project);
    return state === "ask" || state === "resolved";
  });
}

/** すべての出題対象（プロファイル該当）の質問 ID。テンプレート差分検出に使う。 */
export function allQuestionIds(categories: readonly Category[], profile: Profile): string[] {
  return questionsForProfile(categories, profile).map((question) => question.id);
}
