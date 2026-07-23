/**
 * アーキテクチャ境界のテスト。
 *
 * core が UI・ファイルI/O へ依存し始めていないことを機械的に検査する。
 * これが壊れると将来の Web UI 追加時に core の書き直しが必要になる。
 * 参照: docs/mvp-plan.md §7.2（設計方針 W1〜W7）
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC_DIR = fileURLToPath(new URL(".", import.meta.url));
const PACKAGE_JSON = fileURLToPath(new URL("../package.json", import.meta.url));

/** core の package.json に入っていてはいけない依存（UI・対話・プロセス制御） */
const FORBIDDEN_DEPENDENCIES = [
  "@inquirer/prompts",
  "inquirer",
  "prompts",
  "commander",
  "yargs",
  "chalk",
  "picocolors",
  "ora",
  "@rdt/cli",
  "@rdt/github",
];

/** core のソースで import してはいけないモジュール（W1・W3） */
const FORBIDDEN_IMPORTS = [
  "node:fs",
  "node:fs/promises",
  "node:readline",
  "node:readline/promises",
  "node:child_process",
  "node:tty",
];

function collectSourceFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...collectSourceFiles(path));
    } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
      found.push(path);
    }
  }
  return found;
}

describe("core のアーキテクチャ境界", () => {
  it("package.json に UI・対話系の依存を持たない", () => {
    const pkg = JSON.parse(readFileSync(PACKAGE_JSON, "utf8")) as {
      dependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };
    const declared = Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies });
    const violations = declared.filter((name) => FORBIDDEN_DEPENDENCIES.includes(name));

    expect(violations, `core に UI 依存が混入しています: ${violations.join(", ")}`).toEqual([]);
  });

  it("ソースがファイルI/O・対話系モジュールを import しない", () => {
    const violations: string[] = [];

    for (const file of collectSourceFiles(SRC_DIR)) {
      const source = readFileSync(file, "utf8");
      for (const moduleName of FORBIDDEN_IMPORTS) {
        if (source.includes(`"${moduleName}"`) || source.includes(`'${moduleName}'`)) {
          violations.push(`${file} → ${moduleName}`);
        }
      }
    }

    expect(violations, `core が禁止モジュールを参照しています:\n${violations.join("\n")}`).toEqual(
      [],
    );
  });

  it("ソースが console へ直接出力しない", () => {
    const violations = collectSourceFiles(SRC_DIR).filter((file) =>
      /\bconsole\.(log|info|warn|error|debug)\s*\(/.test(readFileSync(file, "utf8")),
    );

    expect(
      violations,
      `core は結果を戻り値で返すこと（W2）。console 出力: ${violations.join(", ")}`,
    ).toEqual([]);
  });
});
