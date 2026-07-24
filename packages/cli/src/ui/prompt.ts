/**
 * 質問オブジェクト → inquirer プロンプトの対応。
 *
 * 「わからない / 未定」でのスキップを全質問で選べるようにする（F-03）。
 * 選択肢の解決（choicesFrom）と繰り返し入力（repeat）は core の関数に委ね、
 * ここは描画と入力収集に徹する。
 */
import { checkbox, confirm as confirmPrompt, editor, input, select } from "@inquirer/prompts";
import {
  type AnswerValue,
  type Choice,
  type ProjectData,
  type Question,
  type QuestionLookup,
  type RepeatRow,
  resolveChoices,
  type ScalarAnswer,
  siblingChoices,
} from "@rdt/core";
import pc from "picocolors";

/** スキップ選択肢を表す内部センチネル。ユーザーの回答値とは衝突しない。 */
const SKIP = Symbol("skip");

export type AskResult =
  | { readonly kind: "answer"; readonly value: AnswerValue }
  | { readonly kind: "skip"; readonly reason: string };

/** プロンプトが選択肢解決に必要とする文脈。 */
export interface PromptContext {
  readonly project: ProjectData;
  readonly lookup: QuestionLookup;
}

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

async function askReason(): Promise<string> {
  const reason = await input({
    message: "保留する理由（任意。未決事項に記録されます）:",
    default: "未定",
  });
  return reason.trim() === "" ? "未定" : reason;
}

/** 選択肢を inquirer 形式に整える。allowUndecided / allowRecommend を追加する。 */
function toMenuChoices(
  question: Question,
  choices: readonly Choice[],
): Array<{ name: string; value: string }> {
  const menu = choices.map((choice) => ({
    name: choice.description ? `${choice.label} — ${pc.dim(choice.description)}` : choice.label,
    value: choice.value,
  }));
  if (question.allowUndecided) menu.push({ name: "未定（あとで決める）", value: "__undecided__" });
  if (question.allowRecommend) menu.push({ name: "おすすめしてほしい", value: "__recommend__" });
  return menu;
}

// ---------------------------------------------------------------------------
// 型ごとの入力
// ---------------------------------------------------------------------------

async function askText(question: Question): Promise<AskResult> {
  const isList = question.type === "list";
  const skippable = isSkippable(question);

  const message = `${question.label}${describe(question)}${
    isList ? pc.dim("\n（カンマ区切りで複数入力できます）") : ""
  }${skippable && !question.required ? pc.dim("\n（空欄 Enter で「未定」として保留）") : ""}`;

  // multiline は外部エディタを開くが TTY が要る。非 TTY では通常入力にフォールバック（NF-X3）。
  const useEditor =
    question.type === "longtext" && question.multiline === true && process.stdin.isTTY === true;

  const raw = useEditor
    ? await editor({ message: question.label, waitForUserInput: false })
    : await input({ message, validate: (value) => validateText(question, value) });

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
  if (trimmed === "") return question.required ? "この質問は必須です。" : true;

  const rules = question.validate;
  if (rules?.minLength !== undefined && trimmed.length < rules.minLength) {
    return `${rules.minLength} 文字以上で入力してください。`;
  }
  if (rules?.maxLength !== undefined && trimmed.length > rules.maxLength) {
    return `${rules.maxLength} 文字以内で入力してください。`;
  }
  if (rules?.pattern !== undefined && !new RegExp(rules.pattern).test(trimmed)) {
    // テンプレートが説明文を持っていればそれを使う。正規表現を見せても伝わらないため。
    return rules.patternMessage ?? "形式が正しくありません。";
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

async function askSelect(question: Question, choices: readonly Choice[]): Promise<AskResult> {
  const menu = toMenuChoices(question, choices);
  if (menu.length === 0) {
    // choicesFrom の参照先が空などで選択肢が無い。保留として扱う。
    return { kind: "skip", reason: "選択肢がありませんでした" };
  }
  const withSkip: Array<{ name: string; value: string | typeof SKIP }> = isSkippable(question)
    ? [...menu, { name: pc.dim("わからない / 未定"), value: SKIP }]
    : menu;

  const value = await select({
    message: `${question.label}${describe(question)}`,
    choices: withSkip,
  });
  if (value === SKIP) return { kind: "skip", reason: await askReason() };
  return { kind: "answer", value };
}

async function askMultiselect(question: Question, choices: readonly Choice[]): Promise<AskResult> {
  const menu = toMenuChoices(question, choices);
  if (menu.length === 0) return { kind: "skip", reason: "選択肢がありませんでした" };

  const selected = await checkbox({
    message: `${question.label}${describe(question)}${pc.dim("\n（スペースで選択、Enter で確定）")}`,
    choices: menu,
    required: question.required ?? false,
  });
  if (selected.length === 0 && isSkippable(question)) {
    return { kind: "skip", reason: await askReason() };
  }
  return { kind: "answer", value: selected };
}

async function askConfirm(question: Question): Promise<AskResult> {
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

// ---------------------------------------------------------------------------
// repeat（サブ質問の繰り返し）
// ---------------------------------------------------------------------------

/** repeat の 1 件分（サブ質問群）を尋ねて行を作る。スキップした項目は省く。 */
async function askRow(
  fields: readonly Question[],
  rowsSoFar: readonly RepeatRow[],
  ctx: PromptContext,
): Promise<RepeatRow> {
  const keyField = fields[0]?.id ?? "";
  const row: RepeatRow = {};
  for (const field of fields) {
    const choices =
      field.choicesFrom === "@siblings"
        ? siblingChoices(rowsSoFar, keyField)
        : resolveChoices(field, ctx.project, ctx.lookup);
    const result = await askField(field, choices);
    if (result.kind === "answer") row[field.id] = result.value as ScalarAnswer;
    // skip の項目は行に含めない
  }
  return row;
}

function rowLabel(row: RepeatRow, keyField: string, index: number): string {
  const key = row[keyField];
  return typeof key === "string" && key.trim() !== "" ? key : `#${index + 1}`;
}

async function askRepeat(question: Question, ctx: PromptContext): Promise<AskResult> {
  const fields = question.fields ?? [];
  const keyField = fields[0]?.id ?? "";
  const itemLabel = question.itemLabel ?? "項目";
  const min = question.min ?? 0;
  const max = question.max ?? Number.POSITIVE_INFINITY;
  const rows: RepeatRow[] = [];

  for (;;) {
    const canFinish = rows.length >= min;
    const menu: Array<{ name: string; value: string }> = [];
    if (rows.length < max) menu.push({ name: `＋ ${itemLabel}を追加`, value: "add" });
    if (rows.length > 0) {
      menu.push({ name: "編集", value: "edit" });
      menu.push({ name: "削除", value: "delete" });
    }
    menu.push({
      name: canFinish ? "完了" : pc.dim(`完了（あと ${min - rows.length} 件必要）`),
      value: "done",
    });

    const action = await select({
      message: `${question.label}${describe(question)}${pc.dim(`\n現在 ${rows.length} 件`)}`,
      choices: menu,
    });

    if (action === "add") {
      rows.push(await askRow(fields, rows, ctx));
    } else if (action === "edit") {
      const index = await pickRow(rows, keyField, "編集する");
      if (index >= 0) rows[index] = await askRow(fields, rows, ctx);
    } else if (action === "delete") {
      const index = await pickRow(rows, keyField, "削除する");
      if (index >= 0) rows.splice(index, 1);
    } else {
      if (!canFinish) continue;
      break;
    }
  }

  if (rows.length === 0 && isSkippable(question)) {
    return { kind: "skip", reason: await askReason() };
  }
  return { kind: "answer", value: rows };
}

async function pickRow(
  rows: readonly RepeatRow[],
  keyField: string,
  verb: string,
): Promise<number> {
  return select<number>({
    message: `${verb}項目を選んでください`,
    choices: [
      ...rows.map((row, index) => ({ name: rowLabel(row, keyField, index), value: index })),
      { name: pc.dim("やめる"), value: -1 },
    ],
  });
}

// ---------------------------------------------------------------------------
// ディスパッチ
// ---------------------------------------------------------------------------

/** repeat のサブ質問（フィールド）を尋ねる。フィールド自身は repeat を持てない。 */
function askField(field: Question, choices: readonly Choice[]): Promise<AskResult> {
  switch (field.type) {
    case "text":
    case "longtext":
    case "list":
      return askText(field);
    case "number":
      return askNumber(field);
    case "select":
      return askSelect(field, choices);
    case "multiselect":
      return askMultiselect(field, choices);
    case "confirm":
      return askConfirm(field);
    default:
      throw new Error(`repeat のフィールドに使えない型です: ${field.type}`);
  }
}

/**
 * 質問を提示して結果を得る。
 * Ctrl+C 等の中断は @inquirer が例外を投げるので、呼び出し側で捕捉する。
 */
export function askQuestion(question: Question, ctx: PromptContext): Promise<AskResult> {
  switch (question.type) {
    case "text":
    case "longtext":
    case "list":
      return askText(question);
    case "number":
      return askNumber(question);
    case "select":
      return askSelect(question, resolveChoices(question, ctx.project, ctx.lookup));
    case "multiselect":
      return askMultiselect(question, resolveChoices(question, ctx.project, ctx.lookup));
    case "confirm":
      return askConfirm(question);
    case "repeat":
      return askRepeat(question, ctx);
    default: {
      const exhaustive: never = question.type;
      throw new Error(`未知の質問型: ${String(exhaustive)}`);
    }
  }
}
