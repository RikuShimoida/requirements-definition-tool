/**
 * リポジトリ初期ファイル（.gitignore / LICENSE）の生成。
 *
 * 【方針】文字列を返すだけ。書き込みは cli（W4）。
 * .gitignore は選ばれた技術のスニペットを組み合わせるが、
 * **技術が未選択でも .env 系は必ず含める**（NF-S2 / セキュリティ禁止事項 3）。
 */
import type { ProjectData } from "../schema/project.js";

/** すべての .gitignore に必ず入れる共通部分。秘密情報と OS/エディタの雑多物。 */
const COMMON_GITIGNORE = `# 秘密情報（絶対にコミットしない）
.env
.env.*
!.env.example
*.pem
*.key

# OS / エディタ
.DS_Store
Thumbs.db
*.swp
.vscode/
.idea/

# ログ
*.log
`;

/** 技術スタック別のスニペット。repo.gitignoreStacks の値に対応。 */
const STACK_SNIPPETS: Record<string, string> = {
  node: `# Node.js
node_modules/
dist/
build/
*.tsbuildinfo
coverage/
.next/
`,
  python: `# Python
__pycache__/
*.py[cod]
.venv/
venv/
.pytest_cache/
*.egg-info/
dist/
build/
`,
  go: `# Go
/bin/
*.exe
*.test
*.out
vendor/
`,
  rust: `# Rust
/target/
Cargo.lock
`,
  java: `# Java
*.class
target/
build/
.gradle/
*.jar
`,
};

/** 回答から .gitignore 対象スタックを取り出す。 */
function selectedStacks(project: ProjectData): string[] {
  const record = project.answers["dev.repoGitignore"];
  if (record?.status !== "answered" || !Array.isArray(record.value)) return [];
  return record.value.filter((v): v is string => typeof v === "string");
}

/** .gitignore を生成する。 */
export function generateGitignore(project: ProjectData): string {
  const parts = [COMMON_GITIGNORE];
  for (const stack of selectedStacks(project)) {
    const snippet = STACK_SNIPPETS[stack];
    if (snippet) parts.push(snippet);
  }
  return `${parts.join("\n").trimEnd()}\n`;
}

// ---------------------------------------------------------------------------
// LICENSE
// ---------------------------------------------------------------------------

export const SUPPORTED_LICENSES = ["MIT", "Apache-2.0", "GPL-3.0", "none"] as const;
export type LicenseId = (typeof SUPPORTED_LICENSES)[number];

/** 選ばれたライセンス。未選択・none は null。 */
export function selectedLicense(project: ProjectData): LicenseId | null {
  const record = project.answers["dev.repoLicense"];
  if (record?.status !== "answered" || typeof record.value !== "string") return null;
  const value = record.value;
  if (value === "none") return null;
  return (SUPPORTED_LICENSES as readonly string[]).includes(value) ? (value as LicenseId) : null;
}

/**
 * LICENSE 本文を生成する。
 *
 * 全文は長いので、著作権表示の行だけを差し込む雛形をテンプレート側から受け取り、
 * ここでは年と著作者名を埋める。テンプレート本文をコードに埋め込まない方針に沿う。
 */
export function fillLicense(
  templateBody: string,
  options: { readonly year: string; readonly holder: string },
): string {
  return templateBody.replaceAll("{{year}}", options.year).replaceAll("{{holder}}", options.holder);
}
