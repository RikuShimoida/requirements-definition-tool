/**
 * @rdt/core の公開 API。
 *
 * 【重要】このファイル以外を外部から import させない（設計方針 W7）。
 * core は「誰が呼ぶか」を知らない。ターミナル・プロンプト・HTTP・
 * ファイルパスに関する知識を持ち込まないこと。
 * 参照: docs/mvp-plan.md §7.2
 */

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
  type Clock,
  type CreateProjectInput,
  createProject,
  isResolved,
  recordAnswer,
  skipAnswer,
  toSlug,
} from "./project/model.js";
export {
  deserializeProject,
  type LoadError,
  type LoadErrorKind,
  serializeProject,
} from "./project/store.js";
export { type Err, err, type Ok, ok, type Result } from "./result.js";
export {
  type AnswerRecord,
  type AnswerStatus,
  type AnswerValue,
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
  SIBLINGS_REF,
  type ValidateRules,
} from "./schema/question.js";
export {
  loadQuestionTemplates,
  type QuestionCatalog,
  type TemplateFile,
  type TemplateIssue,
} from "./template/loader.js";
export { CORE_VERSION } from "./version.js";
