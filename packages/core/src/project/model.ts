/**
 * プロジェクトデータの生成・更新。
 *
 * すべて純関数。入力を変更せず、新しいオブジェクトを返す（W2/W6 の副作用回避）。
 * 現在時刻は引数で受け取る。core が時計に依存しないことでテストを固定できる。
 */

import {
  type AnswerValue,
  type Decision,
  type OpenIssue,
  PROJECT_SCHEMA_VERSION,
  type ProjectData,
} from "../schema/project.js";
import type { Profile } from "../schema/question.js";

/** ISO 8601（UTC）で時刻を表す。呼び出し側が new Date() を渡す。 */
export type Clock = () => Date;

function iso(clock: Clock): string {
  return clock().toISOString();
}

/** プロジェクト名を slug（英数字とハイフン）に落とす。 */
export function toSlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  // 日本語のみの名前などで空になる場合は、呼び出し側で別名を促す前提のフォールバック。
  return slug === "" ? "project" : slug;
}

export interface CreateProjectInput {
  readonly name: string;
  readonly profile: Profile;
  /** 省略時は name から生成する。 */
  readonly slug?: string;
}

export function createProject(input: CreateProjectInput, clock: Clock): ProjectData {
  const now = iso(clock);
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    meta: {
      name: input.name,
      slug: input.slug ?? toSlug(input.name),
      profile: input.profile,
      status: "draft",
      createdAt: now,
      updatedAt: now,
    },
    answers: {},
    openIssues: [],
  };
}

/** 回答を 1 件記録する。既存の回答は上書きする（修正フローで使う）。 */
export function recordAnswer(
  project: ProjectData,
  questionId: string,
  value: AnswerValue,
  clock: Clock,
): ProjectData {
  const now = iso(clock);
  return {
    ...project,
    meta: { ...project.meta, updatedAt: now },
    answers: {
      ...project.answers,
      [questionId]: { status: "answered", value, answeredAt: now },
    },
    // 一度スキップした質問に答え直したら、未決事項からは取り除く。
    openIssues: project.openIssues.filter((issue) => issue.questionId !== questionId),
  };
}

/** 質問を「わからない」で保留する。未決事項に積む。 */
export function skipAnswer(project: ProjectData, issue: OpenIssue, clock: Clock): ProjectData {
  const now = iso(clock);
  const openIssues = project.openIssues.filter((i) => i.questionId !== issue.questionId);
  openIssues.push(issue);
  return {
    ...project,
    meta: { ...project.meta, updatedAt: now },
    answers: {
      ...project.answers,
      [issue.questionId]: { status: "skipped", answeredAt: now },
    },
    openIssues,
  };
}

/**
 * 回答がどう決まったかを記録する。
 * 推奨を採用した場合の理由を生成物へ引き継ぐために使う。
 */
export function recordDecision(
  project: ProjectData,
  questionId: string,
  decision: Decision,
): ProjectData {
  return {
    ...project,
    decisions: { ...project.decisions, [questionId]: decision },
  };
}

/** 質問に対して何らかの応答（回答 or スキップ）が済んでいるか。 */
export function isResolved(project: ProjectData, questionId: string): boolean {
  return questionId in project.answers;
}
