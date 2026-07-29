/**
 * GitHub 操作（gh CLI へ委譲）。
 *
 * 【トークンを持たない】認証は gh CLI が保持する。このパッケージは
 * トークンを読まない・保存しない・環境変数へも入れない（GH2 / NF-S1）。
 *
 * 【破壊的操作をしない】既存リポジトリの削除・force push は実装しない（GH5）。
 */
import type { CommandRunner } from "./runner.js";

export interface AuthStatus {
  readonly authenticated: boolean;
  /** gh の出力（案内表示に使う）。 */
  readonly message: string;
}

export interface GhOutcome {
  readonly ok: boolean;
  readonly message: string;
  /** 参照 URL などの補足。 */
  readonly url?: string;
}

export type Visibility = "public" | "private";

export interface CreateRepoInput {
  readonly name: string;
  readonly description: string;
  readonly visibility: Visibility;
  /** ローカルの内容を push するか。false ならリモートを作るだけ。 */
  readonly push: boolean;
  /** --source に渡すローカルディレクトリ。 */
  readonly sourceDir: string;
}

export interface IssueInput {
  readonly title: string;
  readonly body: string;
  readonly labels: readonly string[];
  /** マイルストーンのタイトル（存在すれば紐づける）。 */
  readonly milestone?: string;
}

export class GhClient {
  constructor(private readonly run: CommandRunner) {}

  private gh(args: readonly string[], cwd?: string) {
    return this.run("gh", args, cwd ? { cwd } : undefined);
  }

  /** gh がインストールされているか。 */
  async isInstalled(): Promise<boolean> {
    const result = await this.gh(["--version"]);
    return result.code === 0;
  }

  /** 認証状態を確認する。gh auth status は結果を stderr に出す。 */
  async checkAuth(): Promise<AuthStatus> {
    const result = await this.gh(["auth", "status"]);
    return {
      authenticated: result.code === 0,
      message: (result.stderr || result.stdout).trim(),
    };
  }

  /** 現在のユーザー名。取得できなければ null。 */
  async currentUser(): Promise<string | null> {
    const result = await this.gh(["api", "user", "--jq", ".login"]);
    return result.code === 0 ? result.stdout.trim() || null : null;
  }

  /** リポジトリが既に存在するか（owner/name または name）。 */
  async repoExists(nameWithOwner: string): Promise<boolean> {
    const result = await this.gh(["repo", "view", nameWithOwner, "--json", "name"]);
    return result.code === 0;
  }

  /** リポジトリを作成する。push が true ならローカル内容を送る。 */
  async createRepo(input: CreateRepoInput): Promise<GhOutcome> {
    const args = ["repo", "create", input.name, `--${input.visibility}`];
    if (input.description.trim() !== "") args.push("--description", input.description);
    if (input.push) args.push("--source", input.sourceDir, "--remote", "origin", "--push");

    const result = await this.gh(args, input.sourceDir);
    if (result.code !== 0) {
      return { ok: false, message: `リポジトリ作成に失敗しました: ${result.stderr.trim()}` };
    }
    return { ok: true, message: "リポジトリを作成しました。", url: result.stdout.trim() };
  }

  /**
   * マイルストーンを用意し、その番号を返す。既にあれば既存のものを使う。
   * gh に専用コマンドが無いので REST API を叩く。失敗しても致命ではない。
   */
  async ensureMilestone(nameWithOwner: string, title: string): Promise<number | null> {
    const list = await this.gh([
      "api",
      `repos/${nameWithOwner}/milestones`,
      "--jq",
      `.[] | select(.title == "${title}") | .number`,
    ]);
    const existing = list.stdout.trim().split("\n")[0];
    if (list.code === 0 && existing) return Number(existing);

    const created = await this.gh([
      "api",
      `repos/${nameWithOwner}/milestones`,
      "-f",
      `title=${title}`,
      "--jq",
      ".number",
    ]);
    return created.code === 0 && created.stdout.trim() ? Number(created.stdout.trim()) : null;
  }

  /** Issue を 1 件作成する。 */
  async createIssue(nameWithOwner: string, issue: IssueInput): Promise<GhOutcome> {
    const args = [
      "issue",
      "create",
      "--repo",
      nameWithOwner,
      "--title",
      issue.title,
      "--body",
      issue.body,
    ];
    for (const label of issue.labels) args.push("--label", label);
    if (issue.milestone !== undefined) args.push("--milestone", issue.milestone);

    const result = await this.gh(args);
    if (result.code !== 0) {
      return { ok: false, message: `Issue 作成に失敗しました: ${result.stderr.trim()}` };
    }
    return { ok: true, message: `Issue を作成しました: ${issue.title}`, url: result.stdout.trim() };
  }
}
