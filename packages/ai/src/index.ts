/**
 * @rdt/ai の公開 API。
 *
 * core が定義した Enricher の Claude 実装。core（生成・検証）には手を入れず、
 * cli が API キーの有無でこの実装か NullEnricher かを選ぶ。
 */
export { ClaudeEnricher, type Complete, createClaudeEnricher, parseSuggestions } from "./claude.js";
