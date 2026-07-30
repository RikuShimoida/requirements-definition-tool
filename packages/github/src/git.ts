/**
 * ローカル git 操作（リポジトリ作成前の準備）。
 *
 * gh repo create --source . --push は「コミット済みのローカルリポジトリ」を要求するため、
 * その手前の init / add / commit をここで行う。
 * すべて注入された runner 経由なのでテストで検証できる。
 *
 * 【破壊的操作はしない】既存の履歴を書き換えるコマンド（reset --hard, push --force,
 * clean）は実装しない（GH5）。
 */
import type { CommandRunner } from "./runner.js";

export interface GitOutcome {
  readonly ok: boolean;
  readonly message: string;
}

export class GitOps {
  constructor(
    private readonly run: CommandRunner,
    private readonly cwd: string,
  ) {}

  private git(args: readonly string[]) {
    return this.run("git", args, { cwd: this.cwd });
  }

  /** そのディレクトリが git リポジトリか。 */
  async isRepo(): Promise<boolean> {
    const result = await this.git(["rev-parse", "--is-inside-work-tree"]);
    return result.code === 0 && result.stdout.trim() === "true";
  }

  /** コミットが 1 つ以上あるか。 */
  async hasCommits(): Promise<boolean> {
    const result = await this.git(["rev-parse", "--verify", "HEAD"]);
    return result.code === 0;
  }

  /** 未コミットの変更（未追跡含む）があるか。 */
  async hasChanges(): Promise<boolean> {
    const result = await this.git(["status", "--porcelain"]);
    return result.stdout.trim() !== "";
  }

  /** 既存リモート origin があるか。 */
  async hasRemoteOrigin(): Promise<boolean> {
    const result = await this.git(["remote", "get-url", "origin"]);
    return result.code === 0;
  }

  /** git リポジトリでなければ初期化する。 */
  async ensureRepo(): Promise<GitOutcome> {
    if (await this.isRepo()) return { ok: true, message: "既存の git リポジトリを使います。" };
    const result = await this.git(["init"]);
    return result.code === 0
      ? { ok: true, message: "git リポジトリを初期化しました。" }
      : { ok: false, message: `git init に失敗しました: ${result.stderr.trim()}` };
  }

  /** すべてをステージしてコミットする。変更が無ければ何もしない。 */
  async stageAndCommit(message: string): Promise<GitOutcome> {
    if (!(await this.hasChanges()) && (await this.hasCommits())) {
      return { ok: true, message: "コミットする変更はありません。" };
    }
    const add = await this.git(["add", "-A"]);
    if (add.code !== 0)
      return { ok: false, message: `git add に失敗しました: ${add.stderr.trim()}` };

    const commit = await this.git(["commit", "-m", message]);
    if (commit.code !== 0) {
      return { ok: false, message: `git commit に失敗しました: ${commit.stderr.trim()}` };
    }
    return { ok: true, message: "変更をコミットしました。" };
  }
}
