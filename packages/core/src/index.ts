/**
 * @rdt/core の公開 API。
 *
 * 【重要】このファイル以外を外部から import させない（設計方針 W7）。
 * core は「誰が呼ぶか」を知らない。ターミナル・プロンプト・HTTP・
 * ファイルパスに関する知識を持ち込まないこと。
 * 参照: docs/mvp-plan.md §7.2
 */

export {
  buildEnrichmentInput,
  type Enricher,
  type EnrichmentInput,
  NullEnricher,
  type Suggestion,
} from "./ai/enricher.js";
export {
  type QuestionLookup,
  resolveChoices,
  siblingChoices,
} from "./flow/choices.js";
export { evaluateCondition } from "./flow/condition.js";
export {
  activeQuestions,
  allQuestionIds,
  buildCategoryIndex,
  isInProfile,
  nextQuestion,
} from "./flow/planner.js";
export { computeProgress, type Progress } from "./flow/progress.js";
export {
  diffTemplates,
  type TemplateDiff,
  withKnownQuestionIds,
} from "./flow/template-diff.js";
export {
  renderArchitecture,
  renderErDiagram,
  renderScreenFlow,
  sanitizeLabel,
} from "./generate/mermaid.js";
export {
  type DocTemplate,
  type GeneratedFile,
  type GenerationFailure,
  type GenerationResult,
  generateDocuments,
  type RenderContext,
} from "./generate/registry.js";
export {
  fillLicense,
  generateGitignore,
  type LicenseId,
  SUPPORTED_LICENSES,
  selectedLicense,
} from "./generate/repo-files.js";
export { buildView, type DocView, UNANSWERED, UNDECIDED } from "./generate/view.js";
export {
  type Clock,
  type CreateProjectInput,
  createProject,
  isResolved,
  recordAnswer,
  recordDecision,
  skipAnswer,
  toSlug,
} from "./project/model.js";
export {
  deserializeProject,
  type LoadError,
  type LoadErrorKind,
  serializeProject,
} from "./project/store.js";
export {
  questionsAwaitingRecommendation,
  type Recommendation,
  type RecommendationResult,
  recommendFor,
} from "./recommend/engine.js";
export { type Err, err, type Ok, ok, type Result } from "./result.js";
export {
  type CheckCondition,
  type CheckRule,
  SEVERITIES,
  type Severity,
} from "./schema/check.js";
export {
  type AnswerRecord,
  type AnswerStatus,
  type AnswerValue,
  DECISION_SOURCES,
  type Decision,
  type DecisionSource,
  type OpenIssue,
  PROJECT_SCHEMA_VERSION,
  PROJECT_STATUSES,
  type ProjectData,
  type ProjectMeta,
  type ProjectStatus,
  type RepeatRow,
  type ScalarAnswer,
} from "./schema/project.js";
export {
  type Category,
  type Choice,
  CONDITION_OPERATORS,
  type Condition,
  collectReferencedQuestionIds,
  isLeafCondition,
  type LeafCondition,
  PROFILES,
  type Profile,
  QUESTION_TYPES,
  type Question,
  type QuestionType,
  RECOMMEND_ANSWER,
  SIBLINGS_REF,
  UNDECIDED_ANSWER,
  type ValidateRules,
} from "./schema/question.js";
export type {
  RecommendationEntry,
  RecommendRule,
} from "./schema/recommend.js";
export {
  loadQuestionTemplates,
  type QuestionCatalog,
  type TemplateFile,
  type TemplateIssue,
} from "./template/loader.js";
export { loadCheckRules, loadRecommendRules } from "./template/rule-loader.js";
export {
  evaluateCheckCondition,
  type Finding,
  hasBlockingFindings,
  runChecks,
} from "./validate/runner.js";
export { CORE_VERSION } from "./version.js";
