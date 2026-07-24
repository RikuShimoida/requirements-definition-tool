/**
 * 技術推奨エンジン（ルールベース）。
 *
 * 「おすすめしてほしい」（RECOMMEND_ANSWER）が選ばれた質問について、
 * 決定表から候補を探す。
 *
 * 【重要】該当するルールが無い場合、それらしい候補を作らない。
 * 「提示できません」と正直に返す（F-09 異常系）。推測でスタックを勧めると、
 * 利用者はその根拠を検証できないまま従ってしまうため。
 */
import type { ProjectData } from "../schema/project.js";
import { RECOMMEND_ANSWER } from "../schema/question.js";
import type { RecommendRule } from "../schema/recommend.js";
import { evaluateCheckCondition } from "../validate/runner.js";

export interface Recommendation {
  readonly questionId: string;
  readonly value: string;
  readonly reason: string;
  readonly alternatives: readonly string[];
  /** どのルールから出たか（説明・デバッグ用）。 */
  readonly ruleId: string;
}

export interface RecommendationResult {
  /** 候補を出せたもの。 */
  readonly recommendations: readonly Recommendation[];
  /** 「おすすめしてほしい」と言われたが候補を出せなかった質問 ID。 */
  readonly unresolved: readonly string[];
}

/** 「おすすめしてほしい」が選ばれている質問 ID を集める。 */
export function questionsAwaitingRecommendation(project: ProjectData): string[] {
  return Object.entries(project.answers)
    .filter(([, record]) => record.status === "answered" && record.value === RECOMMEND_ANSWER)
    .map(([questionId]) => questionId);
}

/**
 * 推奨を求められている質問に対して候補を返す。
 * 最初に条件が一致したルールを採用する（決定表は上から順に評価する）。
 */
export function recommendFor(
  rules: readonly RecommendRule[],
  project: ProjectData,
): RecommendationResult {
  const targets = questionsAwaitingRecommendation(project);
  const recommendations: Recommendation[] = [];
  const unresolved: string[] = [];

  for (const questionId of targets) {
    let found: Recommendation | null = null;

    for (const rule of rules) {
      const entry = rule.recommend[questionId];
      if (entry === undefined) continue;
      if (!evaluateCheckCondition(rule.when, project)) continue;

      found = {
        questionId,
        value: entry.value,
        reason: entry.reason,
        alternatives: entry.alternatives ?? [],
        ruleId: rule.id,
      };
      break;
    }

    if (found) recommendations.push(found);
    else unresolved.push(questionId);
  }

  return { recommendations, unresolved };
}
