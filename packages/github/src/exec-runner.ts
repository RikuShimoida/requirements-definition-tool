/**
 * CommandRunner の実装。node:child_process でコマンドを実行する。
 *
 * execFile を使い、引数は配列で渡す（シェルを経由しない）。
 * これによりコマンドインジェクションを構造的に防ぐ。
 */
import { execFile } from "node:child_process";
import type { CommandResult, CommandRunner } from "./runner.js";

export const execRunner: CommandRunner = (command, args, options) =>
  new Promise<CommandResult>((resolve) => {
    execFile(
      command,
      [...args],
      { cwd: options?.cwd, maxBuffer: 16 * 1024 * 1024, encoding: "utf8" },
      (error, stdout, stderr) => {
        // execFile は 0 以外の終了コードでも error を渡す。code を取り出す。
        const code =
          error && typeof (error as { code?: unknown }).code === "number"
            ? (error as { code: number }).code
            : error
              ? 1
              : 0;
        resolve({ code, stdout: stdout.toString(), stderr: stderr.toString() });
      },
    );
  });
