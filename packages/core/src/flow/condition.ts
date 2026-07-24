/**
 * 条件式（when）の評価。
 *
 * 【重要・セキュリティ】ここでは eval / new Function / 式パーサを一切使わない。
 * 演算子は question.ts の CONDITION_OPERATORS に列挙したものだけ。
 * 任意コード実行を構造的に排除している（NF-S3）。
 */
import type { AnswerValue, ProjectData } from "../schema/project.js";
import { type Condition, isLeafCondition, type LeafCondition } from "../schema/question.js";

/** answered の回答値を取り出す。skipped / 未回答は undefined。 */
function answeredValue(project: ProjectData, questionId: string): AnswerValue | undefined {
  const record = project.answers[questionId];
  return record?.status === "answered" ? record.value : undefined;
}

function isEmptyValue(value: AnswerValue | undefined): boolean {
  if (value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/** 配列回答（multiselect / list）に限定して取り出す。 */
function asStringArray(value: AnswerValue | undefined): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function evaluateLeaf(leaf: LeafCondition, project: ProjectData): boolean {
  const value = answeredValue(project, leaf.question);

  if (leaf.isAnswered !== undefined) {
    // 「実際に値を答えたか」。スキップ（値なし）は未回答として扱う。
    // ※ 依存の解決判定（planner の isResolved）とは別概念。
    return (value !== undefined) === leaf.isAnswered;
  }
  if (leaf.isEmpty !== undefined) {
    return isEmptyValue(value) === leaf.isEmpty;
  }
  if (leaf.equals !== undefined) return value === leaf.equals;
  if (leaf.notEquals !== undefined) return value !== leaf.notEquals;
  if (leaf.includes !== undefined) return asStringArray(value).includes(leaf.includes);
  if (leaf.includesAny !== undefined) {
    const selected = asStringArray(value);
    return leaf.includesAny.some((v) => selected.includes(v));
  }
  if (leaf.minSelected !== undefined) return asStringArray(value).length >= leaf.minSelected;

  // 数値比較。回答が数値でないときは常に false（不明な比較で真にしない）。
  if (typeof value === "number") {
    if (leaf.gt !== undefined) return value > leaf.gt;
    if (leaf.gte !== undefined) return value >= leaf.gte;
    if (leaf.lt !== undefined) return value < leaf.lt;
    if (leaf.lte !== undefined) return value <= leaf.lte;
  } else if (
    leaf.gt !== undefined ||
    leaf.gte !== undefined ||
    leaf.lt !== undefined ||
    leaf.lte !== undefined
  ) {
    return false;
  }

  // ここには来ない（スキーマが演算子ちょうど 1 つを保証する）。
  return false;
}

/** 条件式を現在の回答に対して評価する。 */
export function evaluateCondition(condition: Condition, project: ProjectData): boolean {
  if (isLeafCondition(condition)) return evaluateLeaf(condition, project);
  if ("allOf" in condition) {
    return condition.allOf.every((sub) => evaluateCondition(sub, project));
  }
  if ("anyOf" in condition) {
    return condition.anyOf.some((sub) => evaluateCondition(sub, project));
  }
  return !evaluateCondition(condition.not, project);
}
