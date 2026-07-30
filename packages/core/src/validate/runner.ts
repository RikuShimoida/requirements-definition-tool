/**
 * 検証ルールの評価。
 *
 * ルールの when が真になったら「問題あり」として指摘（Finding）を返す。
 * 例外は投げず、見つかった指摘をすべて返す（W6）。
 */
import { evaluateCondition } from "../flow/condition.js";
import type { CheckCondition, CheckRule, Severity } from "../schema/check.js";
import type { ProjectData, RepeatRow, ScalarAnswer } from "../schema/project.js";
import type { LeafCondition } from "../schema/question.js";

/** 検証で見つかった指摘。 */
export interface Finding {
  readonly ruleId: string;
  readonly severity: Severity;
  readonly message: string;
  readonly hint?: string;
  /** 修正のために答え直すとよい質問 ID。 */
  readonly relatedQuestions: readonly string[];
}

/** repeat の回答（行の配列）を取り出す。無ければ空配列。 */
function rowsOf(project: ProjectData, collection: string): RepeatRow[] {
  const record = project.answers[collection];
  if (record?.status !== "answered") return [];
  const value = record.value;
  if (!Array.isArray(value)) return [];
  // string[] ではなく行オブジェクトの配列のときだけ採用する
  return value.filter((item): item is RepeatRow => typeof item === "object" && item !== null);
}

function fieldEquals(row: RepeatRow, field: string, expected: ScalarAnswer): boolean {
  const actual = row[field];
  if (Array.isArray(actual) || Array.isArray(expected)) return false;
  return actual === expected;
}

function compareCount(
  count: number,
  spec: {
    eq?: number | undefined;
    lt?: number | undefined;
    lte?: number | undefined;
    gt?: number | undefined;
    gte?: number | undefined;
  },
): boolean {
  if (spec.eq !== undefined) return count === spec.eq;
  if (spec.lt !== undefined) return count < spec.lt;
  if (spec.lte !== undefined) return count <= spec.lte;
  if (spec.gt !== undefined) return count > spec.gt;
  if (spec.gte !== undefined) return count >= spec.gte;
  return false;
}

/** 行のキー（識別子）を取り出す。 */
function keyOf(row: RepeatRow, keyField: string): string | undefined {
  const value = row[keyField];
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/** 依存先のキー配列を取り出す。 */
function depsOf(row: RepeatRow, depsField: string): string[] {
  const value = row[depsField];
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export function evaluateCheckCondition(condition: CheckCondition, project: ProjectData): boolean {
  if ("question" in condition) {
    // 質問への条件は既存の評価器に委ねる（同じ演算子を二重に実装しない）
    return evaluateCondition(condition as LeafCondition, project);
  }

  if ("countWhere" in condition) {
    const spec = condition.countWhere;
    const rows = rowsOf(project, spec.collection);
    const matched =
      spec.field !== undefined && spec.equals !== undefined
        ? rows.filter((row) => fieldEquals(row, spec.field as string, spec.equals as ScalarAnswer))
        : rows;
    return compareCount(matched.length, spec);
  }

  if ("existsWhere" in condition) {
    const spec = condition.existsWhere;
    return rowsOf(project, spec.collection).some((row) =>
      spec.allOf.every((c) => fieldEquals(row, c.field, c.equals)),
    );
  }

  if ("dependencyViolation" in condition) {
    const spec = condition.dependencyViolation;
    const keyField = spec.keyField ?? "name";
    const rows = rowsOf(project, spec.collection);

    // flag が false の行のキー集合（依存してはいけない相手）
    const excluded = new Set<string>();
    for (const row of rows) {
      if (row[spec.flag] === false) {
        const key = keyOf(row, keyField);
        if (key !== undefined) excluded.add(key);
      }
    }
    if (excluded.size === 0) return false;

    return rows.some(
      (row) => row[spec.flag] === true && depsOf(row, spec.deps).some((dep) => excluded.has(dep)),
    );
  }

  if ("allOf" in condition) {
    return condition.allOf.every((sub) => evaluateCheckCondition(sub, project));
  }
  if ("anyOf" in condition) {
    return condition.anyOf.some((sub) => evaluateCheckCondition(sub, project));
  }
  return !evaluateCheckCondition(condition.not, project);
}

/** 重い順に並べるための序列。 */
const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warn: 1, info: 2 };

/** すべてのルールを評価し、発火した指摘を重い順に返す。 */
export function runChecks(rules: readonly CheckRule[], project: ProjectData): Finding[] {
  const findings: Finding[] = [];
  for (const rule of rules) {
    if (!evaluateCheckCondition(rule.when, project)) continue;
    findings.push({
      ruleId: rule.id,
      severity: rule.severity,
      message: rule.message,
      ...(rule.hint !== undefined ? { hint: rule.hint } : {}),
      relatedQuestions: rule.relatedQuestions ?? [],
    });
  }
  return findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

/** error が 1 件でもあるか。生成に進んでよいかの判断に使う。 */
export function hasBlockingFindings(findings: readonly Finding[]): boolean {
  return findings.some((finding) => finding.severity === "error");
}
