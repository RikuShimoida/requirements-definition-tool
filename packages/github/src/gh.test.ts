import { describe, expect, it } from "vitest";
import { GhClient } from "./gh.js";
import type { CommandResult, CommandRunner } from "./runner.js";

/** 呼ばれたコマンドを記録し、あらかじめ決めた結果を返す偽ランナー。 */
function fakeRunner(
  responder: (command: string, args: readonly string[]) => Partial<CommandResult>,
): { runner: CommandRunner; calls: Array<{ command: string; args: readonly string[] }> } {
  const calls: Array<{ command: string; args: readonly string[] }> = [];
  const runner: CommandRunner = async (command, args) => {
    calls.push({ command, args });
    return { code: 0, stdout: "", stderr: "", ...responder(command, args) };
  };
  return { runner, calls };
}

describe("GhClient.checkAuth", () => {
  it("code 0 なら認証済み", async () => {
    const { runner } = fakeRunner(() => ({ code: 0, stderr: "Logged in" }));
    const status = await new GhClient(runner).checkAuth();
    expect(status.authenticated).toBe(true);
    expect(status.message).toContain("Logged in");
  });

  it("code 1 なら未認証", async () => {
    const { runner } = fakeRunner(() => ({ code: 1, stderr: "not logged in" }));
    const status = await new GhClient(runner).checkAuth();
    expect(status.authenticated).toBe(false);
  });
});

describe("GhClient.repoExists", () => {
  it("gh repo view が成功すれば true", async () => {
    const { runner, calls } = fakeRunner(() => ({ code: 0 }));
    expect(await new GhClient(runner).repoExists("me/app")).toBe(true);
    expect(calls[0]?.args).toEqual(["repo", "view", "me/app", "--json", "name"]);
  });

  it("失敗すれば false", async () => {
    const { runner } = fakeRunner(() => ({ code: 1 }));
    expect(await new GhClient(runner).repoExists("me/none")).toBe(false);
  });
});

describe("GhClient.createRepo", () => {
  it("private・説明・push つきで正しい引数を組み立てる", async () => {
    const { runner, calls } = fakeRunner(() => ({ code: 0, stdout: "https://github.com/me/app" }));
    const outcome = await new GhClient(runner).createRepo({
      name: "app",
      description: "説明文",
      visibility: "private",
      push: true,
      sourceDir: "/tmp/app",
    });

    expect(outcome.ok).toBe(true);
    expect(outcome.url).toBe("https://github.com/me/app");
    expect(calls[0]?.args).toEqual([
      "repo",
      "create",
      "app",
      "--private",
      "--description",
      "説明文",
      "--source",
      "/tmp/app",
      "--remote",
      "origin",
      "--push",
    ]);
  });

  it("push しない場合はリモート作成のみ", async () => {
    const { runner, calls } = fakeRunner(() => ({ code: 0 }));
    await new GhClient(runner).createRepo({
      name: "app",
      description: "",
      visibility: "public",
      push: false,
      sourceDir: "/tmp/app",
    });
    expect(calls[0]?.args).toEqual(["repo", "create", "app", "--public"]);
  });

  it("失敗を stderr つきで返す", async () => {
    const { runner } = fakeRunner(() => ({ code: 1, stderr: "name already exists" }));
    const outcome = await new GhClient(runner).createRepo({
      name: "app",
      description: "",
      visibility: "private",
      push: false,
      sourceDir: "/tmp/app",
    });
    expect(outcome.ok).toBe(false);
    expect(outcome.message).toContain("name already exists");
  });
});

describe("GhClient.createIssue", () => {
  it("ラベルとマイルストーンを引数へ展開する", async () => {
    const { runner, calls } = fakeRunner(() => ({
      code: 0,
      stdout: "https://github.com/me/app/issues/1",
    }));
    const outcome = await new GhClient(runner).createIssue("me/app", {
      title: "ログイン機能",
      body: "本文",
      labels: ["priority:high", "mvp"],
      milestone: "MVP公開",
    });

    expect(outcome.ok).toBe(true);
    expect(calls[0]?.args).toEqual([
      "issue",
      "create",
      "--repo",
      "me/app",
      "--title",
      "ログイン機能",
      "--body",
      "本文",
      "--label",
      "priority:high",
      "--label",
      "mvp",
      "--milestone",
      "MVP公開",
    ]);
  });
});

describe("GhClient.ensureMilestone", () => {
  it("既存があればその番号を返す（作成しない）", async () => {
    const { runner, calls } = fakeRunner((_c, args) =>
      args.includes("--jq") && args.some((a) => a.includes("select")) ? { stdout: "3\n" } : {},
    );
    const number = await new GhClient(runner).ensureMilestone("me/app", "MVP公開");
    expect(number).toBe(3);
    // 既存があれば作成 API は呼ばない
    expect(calls.length).toBe(1);
  });

  it("無ければ作成して番号を返す", async () => {
    let first = true;
    const runner: CommandRunner = async () => {
      if (first) {
        first = false;
        return { code: 0, stdout: "", stderr: "" }; // 既存なし
      }
      return { code: 0, stdout: "5", stderr: "" }; // 作成結果
    };
    expect(await new GhClient(runner).ensureMilestone("me/app", "新規")).toBe(5);
  });
});
