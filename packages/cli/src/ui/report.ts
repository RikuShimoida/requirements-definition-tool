/**
 * 端末への出力ヘルパ。
 *
 * ここは CLI（UI 層）なので console 出力・色付けを行ってよい。
 * 色は情報の唯一の手がかりにしない（記号を併記する / NF-X1）。
 * picocolors は NO_COLOR と非 TTY を自動で尊重する（NF-X2/X3）。
 */
import pc from "picocolors";

export function info(message: string): void {
  process.stdout.write(`${message}\n`);
}

export function heading(message: string): void {
  process.stdout.write(`\n${pc.bold(pc.cyan(`▍${message}`))}\n`);
}

export function success(message: string): void {
  process.stdout.write(`${pc.green("✓")} ${message}\n`);
}

export function warn(message: string): void {
  process.stdout.write(`${pc.yellow("!")} ${message}\n`);
}

export function failure(message: string): void {
  process.stderr.write(`${pc.red("✗")} ${message}\n`);
}

export function dim(message: string): void {
  process.stdout.write(`${pc.dim(message)}\n`);
}
