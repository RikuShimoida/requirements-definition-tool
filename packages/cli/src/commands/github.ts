/**
 * rdt github create / issues — GitHub 連携（gh CLI へ委譲）。
 *
 * 守ること:
 *  - 実行前に必ず内容を提示して承認を得る（GH3）
 *  - 公開範囲の既定は private（GH4）
 *  - 既存リポジトリを壊さない。force push・削除はしない（GH5）
 *  - --dry-run で「何をするか」だけ見せる（GH6）
 *  - トークンは扱わない。認証は gh に委ねる（GH2）
 */
import { resolve } from "node:path";
import { confirm } from "@inquirer/prompts";
import { execRunner, GhClient, GitOps } from "@rdt/github";
import pc from "picocolors";
import { buildIssues, buildMilestones, buildRepoPlan } from "../github/plan.js";
import { loadTemplatesFrom, resolveTemplatesDir } from "../io/templates.js";
import { loadProject } from "../io/workspace.js";
import { dim, failure, heading, info, success, warn } from "../ui/report.js";

export interface GithubOptions {
  readonly dir?: string;
  readonly dryRun?: boolean;
  readonly yes?: boolean;
}

/** gh の存在と認証を確認する。問題があれば案内して false を返す。 */
async function ensureReady(gh: GhClient): Promise<boolean> {
  if (!(await gh.isInstalled())) {
    failure(
      "gh コマンドが見つかりません。GitHub CLI をインストールしてください: https://cli.github.com/",
    );
    return false;
  }
  const auth = await gh.checkAuth();
  if (!auth.authenticated) {
    failure("GitHub CLI が未認証です。次を実行してください: gh auth login");
    if (auth.message) dim(auth.message);
    return false;
  }
  return true;
}

async function loadProjectAndCatalog(outputDir: string) {
  const loaded = loadProject(outputDir);
  if (!loaded.ok) {
    failure(loaded.errors[0]?.message ?? "プロジェクトを読み込めませんでした。");
    return null;
  }
  const catalog = loadTemplatesFrom(resolveTemplatesDir());
  if (!catalog.ok) {
    failure("質問テンプレートの読み込みに失敗しました。");
    return null;
  }
  return { project: loaded.value, catalog: catalog.value };
}

// ---------------------------------------------------------------------------
// rdt github create
// ---------------------------------------------------------------------------

export async function runGithubCreate(options: GithubOptions): Promise<number> {
  const outputDir = resolve(options.dir ?? ".");
  const loaded = await loadProjectAndCatalog(outputDir);
  if (!loaded) return 1;

  const gh = new GhClient(execRunner);
  if (!(await ensureReady(gh))) return 1;

  const user = await gh.currentUser();
  if (!user) {
    failure("GitHub ユーザー名を取得できませんでした。");
    return 1;
  }

  const plan = buildRepoPlan(loaded.project, loaded.catalog);
  const nameWithOwner = `${user}/${plan.name}`;

  // 既存リポジトリを壊さない（GH5）
  if (await gh.repoExists(nameWithOwner)) {
    failure(`リポジトリ ${nameWithOwner} は既に存在します。上書きはしません。`);
    return 1;
  }

  // 実行内容の提示（GH3）
  heading("実行内容の確認");
  info(`  リポジトリ: ${pc.bold(nameWithOwner)}`);
  info(
    `  公開範囲  : ${plan.visibility === "private" ? "Private（非公開）" : pc.yellow("Public（公開）")}`,
  );
  info(`  説明      : ${plan.description || "（なし）"}`);
  info(`  作業内容  : このディレクトリを git 初期化・コミットし、作成したリポジトリへ push します`);
  dim(`  対象      : ${outputDir}`);

  if (options.dryRun) {
    info("");
    dim("--dry-run のため、ここまでで終了します。実行はしていません。");
    return 0;
  }

  if (!options.yes) {
    info("");
    const proceed = await confirm({ message: "この内容で作成しますか？", default: false }).catch(
      () => false,
    );
    if (!proceed) {
      dim("中止しました。");
      return 0;
    }
  }

  // ローカル git の準備
  const git = new GitOps(execRunner, outputDir);
  const init = await git.ensureRepo();
  info(init.message);
  if (!init.ok) {
    failure(init.message);
    return 1;
  }
  const commit = await git.stageAndCommit("Initial commit: 要件定義ドキュメント一式");
  info(commit.message);
  if (!commit.ok) {
    failure(commit.message);
    return 1;
  }

  // リポジトリ作成 + push
  const result = await gh.createRepo({
    name: plan.name,
    description: plan.description,
    visibility: plan.visibility,
    push: true,
    sourceDir: outputDir,
  });
  if (!result.ok) {
    failure(result.message);
    return 1;
  }

  success("リポジトリを作成し、push しました。");
  if (result.url) info(`  ${result.url}`);
  dim("開発タスクを Issue 登録するには rdt github issues を実行してください。");
  return 0;
}

// ---------------------------------------------------------------------------
// rdt github issues
// ---------------------------------------------------------------------------

export async function runGithubIssues(options: GithubOptions): Promise<number> {
  const outputDir = resolve(options.dir ?? ".");
  const loaded = await loadProjectAndCatalog(outputDir);
  if (!loaded) return 1;

  const gh = new GhClient(execRunner);
  if (!(await ensureReady(gh))) return 1;

  const user = await gh.currentUser();
  if (!user) {
    failure("GitHub ユーザー名を取得できませんでした。");
    return 1;
  }

  const plan = buildRepoPlan(loaded.project, loaded.catalog);
  const nameWithOwner = `${user}/${plan.name}`;

  const issues = buildIssues(loaded.project, loaded.catalog);
  const milestones = buildMilestones(loaded.project, loaded.catalog);

  if (issues.length === 0) {
    warn("登録する機能がありません。先に機能を登録してください。");
    return 0;
  }

  // 実行内容の提示（GH3）
  heading("実行内容の確認");
  info(`  リポジトリ    : ${pc.bold(nameWithOwner)}`);
  info(`  作成する Issue: ${issues.length} 件`);
  for (const issue of issues) dim(`    - ${issue.title} [${issue.labels.join(", ")}]`);
  if (milestones.length > 0) info(`  マイルストーン: ${milestones.join(" / ")}`);

  // --dry-run は「何をするか」を見せるだけ。前提（リポジトリの存在）は問わない（GH6）。
  if (options.dryRun) {
    info("");
    dim("--dry-run のため、ここまでで終了します。実行はしていません。");
    return 0;
  }

  // 実行前にリポジトリの存在を確認する（無ければ Issue は作れない）
  if (!(await gh.repoExists(nameWithOwner))) {
    failure(
      `リポジトリ ${nameWithOwner} が見つかりません。先に rdt github create を実行してください。`,
    );
    return 1;
  }

  if (!options.yes) {
    info("");
    const proceed = await confirm({
      message: `${issues.length} 件の Issue を作成しますか？`,
      default: false,
    }).catch(() => false);
    if (!proceed) {
      dim("中止しました。");
      return 0;
    }
  }

  // マイルストーンを用意（最初のものを MVP 機能に紐づける）
  let mvpMilestone: string | undefined;
  for (const title of milestones) {
    const number = await gh.ensureMilestone(nameWithOwner, title);
    if (number === null) warn(`マイルストーン「${title}」の作成に失敗しました（続行します）。`);
    else if (mvpMilestone === undefined) mvpMilestone = title;
  }

  let created = 0;
  let failed = 0;
  for (const issue of issues) {
    const withMilestone =
      mvpMilestone && issue.labels.includes("mvp") ? { ...issue, milestone: mvpMilestone } : issue;
    const result = await gh.createIssue(nameWithOwner, withMilestone);
    if (result.ok) {
      created += 1;
      if (result.url) dim(`  ✓ ${result.url}`);
    } else {
      failed += 1;
      failure(result.message);
    }
  }

  info("");
  if (created > 0) success(`${created} 件の Issue を作成しました。`);
  if (failed > 0) warn(`${failed} 件の Issue 作成に失敗しました。`);
  return failed > 0 ? 1 : 0;
}
