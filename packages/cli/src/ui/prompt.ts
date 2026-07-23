/**
 * 質問オブジェクト → inquirer プロンプトの対応。
 *
 * 「わからない / 未定」でのスキップを全質問で選べるようにする（F-03）。
 * スキップの実現方法は型ごとに自然な形を選ぶ:
 *   - 選択系は末尾に「わからない」の選択肢を足す
 *   - confirm は 3 択（はい/いいえ/わからない）にする
 *   - 入力系は空欄 Enter で保留にする
 */
import { checkbox, confirm as confirmPrompt, editor, input, select } from "@inquirer/prompts";
import type { AnswerValue, Choice, Question } from "@rdt/core";
import pc from "picocolors";

/** スキップ選択肢を表す内部センチネル。ユーザーの回答値とは衝突しない。 */
const SKIP = Symbol("skip");

export type AskResult =
  | { readonly kind: "answer"; readonly value: AnswerValue }
  | { readonly kind: "skip"; readonly reason: string };

function isSkippable(question: Question): boolean {
  return question.allowSkip !== false;
}

/** 質問文に添える補足（help / example）。 */
function describe(question: Question): string {
  const lines: string[] = [];
  if (question.help) lines.push(pc.dim(question.help));
  if (question.example) lines.push(pc.dim(`例: ${question.example}`));
  return lines.length > 0 ? `\n${lines.join("\n")}` : "";
}

/** 選択肢に、必要なら「未定」「おすすめしてほしい」を足す。「わからない」は呼び出し側で付ける。 */
function buildChoices(question: Question): Array<{ name: string; value: string }> {
  const base = (question.choices ?? []).map((choice: Choice) => ({
    name: choice.description ? `${choice.label} — ${pc.dim(choice.description)}` : choice.label,
    value: choice.value as string,
  }));
  if (question.allowUndecided) base.push({ name: "未定（あとで決める）", value: "__undecided__" });
  if (question.allowRecommend) {
    base.push({ name: "おすすめしてほしい", value: "__recommend__" });
  }
  return base;
}

async function askReason(): Promise<string> {
  const reason = await input({
    message: "保留する理由（任意。未決事項に記録されます）:",
    default: "未定",
  });
  return reason.trim() === "" ? "未定" : reason;
}

/** テキスト系（text / longtext / list）の入力を得る。空欄はスキップ扱い。 */
async function askText(question: Question): Promise<AskResult> {
  const isList = question.type === "list";
  const skippable = isSkippable(question);

  const message = `${question.label}${describe(question)}${
    isList ? pc.dim("\n（カンマ区切りで複数入力できます）") : ""
  }${skippable && !question.required ? pc.dim("\n（空欄 Enter で「未定」として保留）") : ""}`;

  // multiline は外部エディタを開くが、これは TTY が要る。
  // 非 TTY（パイプ・CI）では通常の 1 行入力にフォールバックする（NF-X3）。
  const useEditor =
    question.type === "longtext" && question.multiline === true && process.stdin.isTTY === true;

  const raw = useEditor
    ? await editor({ message: question.label, waitForUserInput: false })
    : await input({
        message,
        validate: (value) => validateText(question, value),
      });

  const trimmed = raw.trim();
  if (trimmed === "" && skippable) return { kind: "skip", reason: await askReason() };

  if (isList) {
    const items = trimmed
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s !== "");
    return { kind: "answer", value: items };
  }
  return { kind: "answer", value: raw };
}

function validateText(question: Question, value: string): string | true {
  const trimmed = value.trim();
  if (trimmed === "") {
    if (question.required) return "この質問は必須です。";
    return true; // 空欄はスキップ経路へ回す
  }
  const rules = question.validate;
  if (rules?.minLength !== undefined && trimmed.length < rules.minLength) {
    return `${rules.minLength} 文字以上で入力してください。`;
  }
  if (rules?.maxLength !== undefined && trimmed.length > rules.maxLength) {
    return `${rules.maxLength} 文字以内で入力してください。`;
  }
  if (rules?.pattern !== undefined && !new RegExp(rules.pattern).test(trimmed)) {
    return "形式が正しくありません。";
  }
  return true;
}

async function askNumber(question: Question): Promise<AskResult> {
  const skippable = isSkippable(question);
  const raw = await input({
    message: `${question.label}${describe(question)}${
      skippable && !question.required ? pc.dim("\n（空欄 Enter で「未定」として保留）") : ""
    }`,
    validate: (value) => {
      const t = value.trim();
      if (t === "") return question.required ? "この質問は必須です。" : true;
      if (!/^-?\d+(\.\d+)?$/.test(t)) return "数値を入力してください。";
      const n = Number(t);
      const rules = question.validate;
      if (rules?.min !== undefined && n < rules.min) return `${rules.min} 以上で入力してください。`;
      if (rules?.max !== undefined && n > rules.max) return `${rules.max} 以下で入力してください。`;
      return true;
    },
  });
  if (raw.trim() === "" && skippable) return { kind: "skip", reason: await askReason() };
  return { kind: "answer", value: Number(raw) };
}

async function askSelect(question: Question): Promise<AskResult> {
  const choices = buildChoices(question);
  const withSkip: Array<{ name: string; value: string | typeof SKIP }> = isSkippable(question)
    ? [...choices, { name: pc.dim("わからない / 未定"), value: SKIP }]
    : choices;

  const value = await select({
    message: `${question.label}${describe(question)}`,
    choices: withSkip,
  });
  if (value === SKIP) return { kind: "skip", reason: await askReason() };
  return { kind: "answer", value };
}

async function askMultiselect(question: Question): Promise<AskResult> {
  const choices = buildChoices(question);
  const selected = await checkbox({
    message: `${question.label}${describe(question)}${pc.dim("\n（スペースで選択、Enter で確定）")}`,
    choices,
    required: question.required ?? false,
  });
  if (selected.length === 0 && isSkippable(question)) {
    return { kind: "skip", reason: await askReason() };
  }
  return { kind: "answer", value: selected };
}

async function askConfirm(question: Question): Promise<AskResult> {
  // スキップ可能なら 3 択にして「わからない」を選べるようにする。
  if (isSkippable(question)) {
    const value = await select<boolean | typeof SKIP>({
      message: `${question.label}${describe(question)}`,
      choices: [
        { name: "はい", value: true },
        { name: "いいえ", value: false },
        { name: pc.dim("わからない / 未定"), value: SKIP },
      ],
    });
    if (value === SKIP) return { kind: "skip", reason: await askReason() };
    return { kind: "answer", value };
  }
  const value = await confirmPrompt({ message: `${question.label}${describe(question)}` });
  return { kind: "answer", value };
}

/**
 * 質問を提示して結果を得る。
 * Ctrl+C 等の中断は @inquirer が例外を投げるので、呼び出し側で捕捉する。
 */
export function askQuestion(question: Question): Promise<AskResult> {
  switch (question.type) {
    case "text":
    case "longtext":
    case "list":
      return askText(question);
    case "number":
      return askNumber(question);
    case "select":
      return askSelect(question);
    case "multiselect":
      return askMultiselect(question);
    case "confirm":
      return askConfirm(question);
    case "repeat":
      // repeat は P3 で対応する。P2 の planner が出題対象から除外しているため到達しない。
      throw new Error(`repeat 型の質問は未対応です: ${question.id}`);
    default: {
      const exhaustive: never = question.type;
      throw new Error(`未知の質問型: ${String(exhaustive)}`);
    }
  }
}
