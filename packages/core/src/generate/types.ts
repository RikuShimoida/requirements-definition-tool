/**
 * 生成層が必要とする最小限の型の再輸出。
 *
 * 生成器は「質問のラベルと選択肢が引ければよい」だけなので、
 * QuestionCatalog 全体ではなく必要な形だけを要求する。
 */
export type { Question } from "../schema/question.js";
export { RECOMMEND_ANSWER, UNDECIDED_ANSWER } from "../schema/question.js";

import type { Question } from "../schema/question.js";

/** 質問 ID から質問を引ければよい、という最小の要件。 */
export interface QuestionCatalogLike {
  readonly questionsById: ReadonlyMap<string, Question>;
}
