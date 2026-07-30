/**
 * 外部コマンド（gh / git）を実行するための抽象。
 *
 * 実行を関数として注入できるようにすることで、テストでは gh を実際に
 * 呼ばずに「どんなコマンドが組み立てられたか」を検証できる。
 * 実装は exec-runner.ts。
 */
export interface CommandResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

export interface RunOptions {
  readonly cwd?: string;
}

/**
 * コマンドと引数の配列を受け取って実行する。
 *
 * 【重要】引数は配列で渡す。シェルを介さないことでコマンドインジェクションを防ぐ。
 * 文字列連結でシェルコマンドを組み立てない。
 */
export type CommandRunner = (
  command: string,
  args: readonly string[],
  options?: RunOptions,
) => Promise<CommandResult>;
