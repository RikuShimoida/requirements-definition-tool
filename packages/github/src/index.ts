/**
 * @rdt/github の公開 API。
 *
 * このパッケージは gh / git を実行するだけで、要件定義の中身（質問・回答）は知らない。
 * ProjectData → 実行内容への変換は cli 側が行う。core には依存しない（GH1）。
 */

export { execRunner } from "./exec-runner.js";
export {
  type AuthStatus,
  type CreateRepoInput,
  GhClient,
  type GhOutcome,
  type IssueInput,
  type Visibility,
} from "./gh.js";
export { GitOps, type GitOutcome } from "./git.js";
export type { CommandResult, CommandRunner, RunOptions } from "./runner.js";
