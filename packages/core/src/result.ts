/**
 * 成功・失敗を表す型。
 *
 * core では例外で制御フローを作らない（設計方針 W6）。
 * 検証エラーは「起きうる結果」であり異常事態ではないため、値として返す。
 */

export interface Ok<T> {
  readonly ok: true;
  readonly value: T;
}

export interface Err<E> {
  readonly ok: false;
  /** 見つかった問題をすべて返す。最初の1件で打ち切らない。 */
  readonly errors: readonly E[];
}

export type Result<T, E> = Ok<T> | Err<E>;

export function ok<T>(value: T): Ok<T> {
  return { ok: true, value };
}

export function err<E>(errors: readonly E[]): Err<E> {
  return { ok: false, errors };
}
