import { describe, expect, it } from "vitest";
import { ProjectDataSchema } from "../schema/project.js";
import {
  type Clock,
  createProject,
  isResolved,
  recordAnswer,
  skipAnswer,
  toSlug,
} from "./model.js";

/** テスト用の固定時計。呼ぶたびに 1 秒進める。 */
function fixedClock(startIso = "2026-07-24T00:00:00.000Z"): Clock {
  let t = new Date(startIso).getTime();
  return () => {
    const now = new Date(t);
    t += 1000;
    return now;
  };
}

describe("toSlug", () => {
  it("英字を小文字ハイフンに正規化する", () => {
    expect(toSlug("My Cool App")).toBe("my-cool-app");
  });

  it("記号や連続空白を1つのハイフンにまとめる", () => {
    expect(toSlug("  a__b / c  ")).toBe("a-b-c");
  });

  it("英数字が残らない場合はフォールバックする", () => {
    expect(toSlug("日報ツール")).toBe("project");
  });
});

describe("createProject", () => {
  it("スキーマに適合するドラフトを作る", () => {
    const project = createProject({ name: "Demo", profile: "standard" }, fixedClock());
    expect(ProjectDataSchema.safeParse(project).success).toBe(true);
    expect(project.meta.status).toBe("draft");
    expect(project.meta.slug).toBe("demo");
    expect(project.answers).toEqual({});
    expect(project.openIssues).toEqual([]);
  });

  it("slug を明示できる", () => {
    const project = createProject({ name: "日報", profile: "quick", slug: "nippo" }, fixedClock());
    expect(project.meta.slug).toBe("nippo");
  });
});

describe("recordAnswer", () => {
  it("回答を記録し、入力を変更しない（純関数）", () => {
    const clock = fixedClock();
    const before = createProject({ name: "Demo", profile: "full" }, clock);
    const after = recordAnswer(before, "overview.what", "日報ツール", clock);

    expect(after.answers["overview.what"]).toMatchObject({
      status: "answered",
      value: "日報ツール",
    });
    // 元オブジェクトは不変
    expect(before.answers["overview.what"]).toBeUndefined();
  });

  it("updatedAt を進める", () => {
    const clock = fixedClock();
    const before = createProject({ name: "Demo", profile: "full" }, clock);
    const after = recordAnswer(before, "overview.what", "x", clock);
    expect(after.meta.updatedAt > before.meta.updatedAt).toBe(true);
  });

  it("再回答すると未決事項から取り除かれる", () => {
    const clock = fixedClock();
    let project = createProject({ name: "Demo", profile: "full" }, clock);
    project = skipAnswer(
      project,
      { questionId: "overview.what", category: "overview", question: "何を作る？", reason: "未定" },
      clock,
    );
    expect(project.openIssues).toHaveLength(1);

    project = recordAnswer(project, "overview.what", "決めた", clock);
    expect(project.openIssues).toHaveLength(0);
    expect(project.answers["overview.what"]?.status).toBe("answered");
  });
});

describe("skipAnswer", () => {
  it("スキップを記録し、未決事項に積む", () => {
    const clock = fixedClock();
    const project = skipAnswer(
      createProject({ name: "Demo", profile: "full" }, clock),
      { questionId: "overview.what", category: "overview", question: "何を作る？", reason: "未定" },
      clock,
    );

    expect(project.answers["overview.what"]?.status).toBe("skipped");
    expect(project.answers["overview.what"]?.value).toBeUndefined();
    expect(project.openIssues[0]?.questionId).toBe("overview.what");
  });

  it("同じ質問を二度スキップしても未決事項は重複しない", () => {
    const clock = fixedClock();
    const issue = {
      questionId: "overview.what",
      category: "overview",
      question: "何を作る？",
      reason: "未定",
    };
    let project = createProject({ name: "Demo", profile: "full" }, clock);
    project = skipAnswer(project, issue, clock);
    project = skipAnswer(project, issue, clock);
    expect(project.openIssues).toHaveLength(1);
  });
});

describe("isResolved", () => {
  it("回答済み・スキップ済みを解決済みとみなす", () => {
    const clock = fixedClock();
    let project = createProject({ name: "Demo", profile: "full" }, clock);
    expect(isResolved(project, "overview.what")).toBe(false);
    project = recordAnswer(project, "overview.what", "x", clock);
    expect(isResolved(project, "overview.what")).toBe(true);
  });
});
