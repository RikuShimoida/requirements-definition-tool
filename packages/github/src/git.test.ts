import { describe, expect, it } from "vitest";
import { GitOps } from "./git.js";
import type { CommandResult, CommandRunner } from "./runner.js";

function runnerFor(responder: (args: readonly string[]) => Partial<CommandResult>): {
  runner: CommandRunner;
  calls: string[][];
} {
  const calls: string[][] = [];
  const runner: CommandRunner = async (_command, args) => {
    calls.push([...args]);
    return { code: 0, stdout: "", stderr: "", ...responder(args) };
  };
  return { runner, calls };
}

describe("GitOps.ensureRepo", () => {
  it("既に repo なら init しない", async () => {
    const { runner, calls } = runnerFor((args) =>
      args[0] === "rev-parse" ? { stdout: "true\n" } : {},
    );
    const outcome = await new GitOps(runner, "/tmp/x").ensureRepo();
    expect(outcome.ok).toBe(true);
    expect(calls.some((c) => c[0] === "init")).toBe(false);
  });

  it("repo でなければ init する", async () => {
    const { runner, calls } = runnerFor((args) => (args[0] === "rev-parse" ? { code: 1 } : {}));
    await new GitOps(runner, "/tmp/x").ensureRepo();
    expect(calls.some((c) => c[0] === "init")).toBe(true);
  });
});

describe("GitOps.stageAndCommit", () => {
  it("変更が無くコミット済みなら何もしない", async () => {
    const { runner, calls } = runnerFor((args) => {
      if (args[0] === "status") return { stdout: "" }; // 変更なし
      if (args[0] === "rev-parse") return { code: 0 }; // コミットあり
      return {};
    });
    const outcome = await new GitOps(runner, "/tmp/x").stageAndCommit("msg");
    expect(outcome.ok).toBe(true);
    expect(calls.some((c) => c[0] === "commit")).toBe(false);
  });

  it("変更があれば add して commit する", async () => {
    const { runner, calls } = runnerFor((args) => {
      if (args[0] === "status") return { stdout: " M file\n" };
      return {};
    });
    const outcome = await new GitOps(runner, "/tmp/x").stageAndCommit("初期コミット");
    expect(outcome.ok).toBe(true);
    expect(calls.some((c) => c[0] === "add" && c[1] === "-A")).toBe(true);
    const commit = calls.find((c) => c[0] === "commit");
    expect(commit).toEqual(["commit", "-m", "初期コミット"]);
  });

  it("commit 失敗を報告する", async () => {
    const { runner } = runnerFor((args) => {
      if (args[0] === "status") return { stdout: " M f\n" };
      if (args[0] === "commit") return { code: 1, stderr: "nothing to commit" };
      return {};
    });
    const outcome = await new GitOps(runner, "/tmp/x").stageAndCommit("msg");
    expect(outcome.ok).toBe(false);
    expect(outcome.message).toContain("nothing to commit");
  });
});
