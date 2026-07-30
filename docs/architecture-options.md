# 媒体・アーキテクチャ比較検討

> **ステータス**: ドラフト（未確定）
> **作成日**: 2026-07-23
> **位置づけ**: 実装方針の検討結果。**技術選定は提案であり確定ではない。**
> 「【仮定】」は未承認の前提を示す。

---

## 目次

1. [比較の前提](#1-比較の前提)
2. [案A: Web版](#2-案a-web版)
3. [案B: CLI版](#3-案b-cli版)
4. [案C: Web・CLI共通版（コア分離）](#4-案c-webcli共通版コア分離)
5. [比較表](#5-比較表)
6. [推奨案と推奨理由](#6-推奨案と推奨理由)
7. [推奨技術スタック](#7-推奨技術スタック)
8. [推奨ディレクトリ構成](#8-推奨ディレクトリ構成)
9. [データモデル案](#9-データモデル案)
10. [質問テンプレートのデータ構造案](#10-質問テンプレートのデータ構造案)
11. [要件定義書の出力形式](#11-要件定義書の出力形式)
12. [却下した選択肢](#12-却下した選択肢)

---

## 1. 比較の前提

### 1.1 比較観点（指定された8観点）

| # | 観点 | 評価の中身 |
|---|---|---|
| O1 | 実装コスト | MVP到達までの作業量 |
| O2 | 利用しやすさ | 起動・実行の手軽さ、環境構築の必要性 |
| O3 | 質問への回答のしやすさ | 長文入力、選択、一覧性、進捗把握 |
| O4 | 回答内容の修正のしやすさ | 特定項目のピンポイント修正 |
| O5 | GitHub連携のしやすさ | 認証・トークン管理の難易度 |
| O6 | 要件定義書のプレビュー | 生成物の確認しやすさ |
| O7 | 将来的なサービス化 | 有償公開・SaaS化への発展性 |
| O8 | 個人利用と複数人利用 | 単独/共同編集への対応 |

### 1.2 前提条件

- **「まず小さく作る」ことを最優先**する（ヒアリングでの明示）
- MVP の第一の利用者は作者自身【仮定】
- MVP で GitHub API 連携は必須ではない
- MVP で外部の生成AI API を必須にしない
- 設計原則: 質問テンプレートの外部化 / 中断再開 / 条件分岐 / 矛盾検出 / 生成とGitHub連携の分離 / シークレット非保持 / 破壊的操作の事前確認

---

## 2. 案A: Web版

**構成**: ブラウザ上のフォーム UI で回答 → サーバまたはブラウザ内でドキュメント生成 → GitHub OAuth 連携でリポジトリ作成。

```
┌─────────────┐     ┌──────────────┐     ┌──────────┐
│  ブラウザ    │────▶│  API サーバ   │────▶│  GitHub  │
│  (React)    │◀────│  + DB        │◀────│  OAuth   │
└─────────────┘     └──────────────┘     └──────────┘
```

### メリット

| # | 内容 |
|---|---|
| A+1 | **回答体験が最良。**長文入力・複数行編集・選択肢の一覧表示・進捗バーが自然に作れる |
| A+2 | **修正が容易。**任意の質問へ即座にジャンプできる。全回答を1画面で俯瞰できる |
| A+3 | **プレビューが即時。**Markdown も Mermaid もブラウザ上でその場でレンダリングできる |
| A+4 | **繰り返し入力に強い。**機能・画面・エンティティを表形式で追加・並べ替え・削除できる |
| A+5 | インストール不要。URL を開くだけ。**非エンジニアが使える唯一の案** |
| A+6 | サービス化への距離が最短。課金・共同編集・テンプレート共有へ自然に伸ばせる |
| A+7 | 複数人での共同編集に発展させやすい |

### デメリット

| # | 内容 |
|---|---|
| A−1 | **実装コストが突出して大きい。**UI・状態管理・永続化・API・認証・デプロイのすべてが必要。「小さく作る」に真っ向から反する |
| A−2 | **GitHub連携で OAuth とトークン保管が必須になる。**「APIキーやGitHubトークンをリポジトリへコミットしない」という原則の先にある、**サーバ側での秘密情報の安全な保管**という重い課題を最初から背負う |
| A−3 | 生成した**ファイル一式をユーザーのローカルに置く手段がない**（ZIPダウンロード等の追加実装が要る）。ローカル出力が主目的の MVP と相性が悪い |
| A−4 | デプロイ先・ドメイン・稼働監視という運用負担が MVP から発生する |
| A−5 | 作者自身が使うだけならブラウザを開く手間が CLI より重い |
| A−6 | オフラインで動かない（サーバ構成の場合） |
| A−7 | 生成物を Git 管理下に置くまでの経路が遠い |

### 総評

**回答体験は最良だが、MVP としては明確に過剰。**特に A−2（トークン保管）と A−3（ローカル出力手段の欠如）は、本ツールの価値の中心（ローカルにリポジトリの初期状態を作る）と構造的に衝突する。

---

## 3. 案B: CLI版

**構成**: ターミナル上の対話プロンプトで回答 → ローカルファイルへ保存 → ローカルにドキュメント生成 → `gh` CLI でリポジトリ作成。

```
┌──────────────┐     ┌────────────────┐     ┌──────────┐
│  ターミナル   │────▶│  ローカルFS     │────▶│ gh CLI   │
│  (inquirer)  │     │  .rdtool/ docs/│     │ (認証委譲)│
└──────────────┘     └────────────────┘     └──────────┘
```

### メリット

| # | 内容 |
|---|---|
| B+1 | **実装コストが最小。**UI フレームワーク・サーバ・DB・デプロイのすべてが不要 |
| B+2 | **GitHub連携が最も簡単かつ安全。**`gh` CLI にサブプロセスで委譲すれば、**ツール自身がトークンを一切保持しない**。NF-S1 を実装ではなく構造で満たせる |
| B+3 | **出力先がそのまま作業ディレクトリ。**生成した瞬間に `git init` できる状態になる |
| B+4 | 回答データがローカルの JSON。**エディタで直接編集できる**（緊急時の逃げ道として強力） |
| B+5 | 完全にオフラインで動く |
| B+6 | 配布が容易（`npx` 一発） |
| B+7 | AIエージェント（Claude Code 等）から呼び出せる。本ツールの想定文脈と親和的 |
| B+8 | 中断・再開がプロセス終了/再実行と自然に対応する |

### デメリット

| # | 内容 |
|---|---|
| B−1 | **長文入力が弱い。**「なぜこのプロダクトを作りますか？」のような自由記述はターミナルでは書きにくい（→ 外部エディタ起動で緩和可能） |
| B−2 | **一覧性が低い。**回答済み内容の俯瞰、質問の全体像の把握がしづらい |
| B−3 | **修正時のナビゲーションが弱い。**「あの質問に戻る」がフォームより手間 |
| B−4 | 繰り返し入力（機能N件）の編集・並べ替えが不得手 |
| B−5 | プレビューがその場でできない（別途エディタや GitHub で見る） |
| B−6 | **非エンジニアは使えない。**副次ユーザー層を取りこぼす |
| B−7 | サービス化・複数人利用への直接の道がない |

### 総評

**「小さく作る」観点では最良。**B−1〜B−5 は UX の劣化だが、いずれも致命的ではなく緩和策がある（外部エディタ起動、カテゴリ単位の再質問、生成物をエディタで確認）。B−6/B−7 は将来 Web UI を足せば解消する — **ただしその前提として、コアがCLIに癒着していないことが必要**。

---

## 4. 案C: Web・CLI共通版（コア分離）

**構成**: 「質問エンジン + ドキュメント生成エンジン」をUI非依存のコアとして切り出し、CLI をその最初の利用者とする。将来 Web UI をもう1つの利用者として追加する。

```
                  ┌──────────────────────────────────┐
                  │            core                  │
                  │  ・質問テンプレート読込/検証        │
                  │  ・回答の保持・検証・矛盾検出       │
                  │  ・条件分岐の評価                 │
                  │  ・技術推奨（決定表）              │
                  │  ・ドキュメント生成（Markdown/Mermaid）│
                  │  ※ 入出力手段を一切知らない        │
                  └──────────────────────────────────┘
                       ▲                        ▲
          ┌────────────┘                        └────────────┐
   ┌──────────────┐                                  ┌──────────────┐
   │     cli      │   ← MVPで作る                     │     web      │  ← 将来
   │ 対話・FS書込 │                                  │ フォーム・DB │
   └──────────────┘                                  └──────────────┘
                       ▲
              ┌────────────────┐
              │    github      │  ← P1で作る（生成とは独立）
              │  gh CLI 委譲    │
              └────────────────┘
```

**MVP時点で実際に作るのは `core` + `cli` のみ**であり、案B と実装量はほぼ同じ。差は「境界を最初から引くかどうか」だけ。

### メリット

| # | 内容 |
|---|---|
| C+1 | 案B の利点（B+1〜B+8）を**そのまま継承する** |
| C+2 | **Web UI 追加時にコアを書き直さなくて済む。**質問エンジンと生成エンジンが最も作り込む部分であり、ここを保護する価値が高い |
| C+3 | **テストしやすい。**コアが対話に依存しないため、回答データを直接入力してドキュメント生成を検証できる（スナップショットテストが成立する） |
| C+4 | GitHub連携・AI連携を独立モジュールとして後から差し込める（設計原則「生成処理とGitHub連携処理を分離する」を構造で満たす） |
| C+5 | 依存関係の境界が機械的に強制される（ワークスペース分割の場合）。対話ライブラリがコアに混入する事故を防げる |
| C+6 | コアを単体のライブラリとして公開する道も残る |

### デメリット

| # | 内容 |
|---|---|
| C−1 | **モノレポ設定の初期コストがかかる**（ワークスペース定義、ビルド順、パス解決） |
| C−2 | 変更時に2パッケージをまたぐことがあり、初期の開発速度がわずかに落ちる |
| C−3 | **抽象化を作りすぎるリスク。**「将来のWeb」を意識しすぎて不要なインターフェースを量産すると、YAGNI に反する |
| C−4 | MVP 時点では Web UI が存在しないため、分離の効果が**まだ現れない**（投資の回収が先送り） |

### 総評

**案B に対する追加コストは限定的で、守るものが大きい。**ただし C−3 への警戒は必要で、「分離するのはコア/UI/GitHub の3境界のみ、それ以外は抽象化しない」というルールを併記すべき。

---

## 5. 比較表

> 評価: ◎ 非常に良い / ○ 良い / △ 課題あり / × 不可・不適

| 観点 | A: Web版 | B: CLI版 | **C: 共通版（CLI先行）** |
|---|:---:|:---:|:---:|
| **O1 実装コスト** | ×<br>UI+API+DB+認証+デプロイ | ◎<br>対話とファイルI/Oのみ | **○**<br>B + ワークスペース設定 |
| **O2 利用しやすさ** | ◎（非エンジニア可）<br>△（エンジニアには手数増） | ○<br>Node必要だが `npx` 一発 | **○** |
| **O3 回答のしやすさ** | ◎<br>長文・一覧・進捗が自然 | △<br>長文が弱い（外部エディタで緩和） | **△ → 将来 ◎** |
| **O4 修正のしやすさ** | ◎<br>任意項目へ即ジャンプ | ○<br>カテゴリ再質問 + JSON直接編集 | **○ → 将来 ◎** |
| **O5 GitHub連携** | △<br>**OAuth・トークン保管が必要** | ◎<br>**`gh` CLI 委譲でトークンを持たない** | **◎** |
| **O6 プレビュー** | ◎<br>即時レンダリング | △<br>エディタ/GitHubで確認 | **△ → 将来 ◎** |
| **O7 サービス化** | ◎ | ×<br>作り直しが必要 | **◎<br>コア再利用で到達可能** |
| **O8 個人/複数人** | 個人◎ 複数人◎ | 個人◎ 複数人× | **個人◎ 複数人 × → 将来 ◎** |
| **「小さく作る」適性** | × | ◎ | **◎** |
| **設計原則の充足** | △<br>NF-S1 が難所 | ○ | **◎<br>分離要件を構造で満たす** |

### 観点別の決定的な差

- **O5（GitHub連携）が案A の最大の弱点。** Web でリポジトリを作るには OAuth トークンをサーバに保持する必要があり、「トークンを安全に扱う」課題を MVP から抱える。CLI なら `gh` CLI が認証を持ち、本ツールはトークンに触れない。これは実装の巧拙ではなく**構造の差**である。
- **O3/O4/O6 が案B/C の弱点**だが、いずれも「後から Web UI を足せば解消する」性質のもの。一方 O5 は後から Web を足しても解消しない（別経路が必要になるだけ）。
- **O1 の差が最も大きい。**「まず小さく作る」という最優先の前提に対し、案A は初手から矛盾する。

---

## 6. 推奨案と推奨理由

## ✅ 推奨: **案C（コアロジック分離 + CLI先行）**

### 推奨理由

| # | 理由 |
|---|---|
| R1 | **「まず小さく作る」に最も適合する。**MVP で実際に書くコードは案B とほぼ同量で、UI・サーバ・DB・デプロイがすべて不要 |
| R2 | **GitHub連携の安全性を構造で確保できる。**`gh` CLI へ委譲すれば、ツール自身がトークンを保持しない。設計原則「APIキーやGitHubトークンをリポジトリへコミットしない」を、実装努力ではなく**構造**で満たす |
| R3 | **出力の性質と媒体が一致する。**本ツールの成果物は「ローカルのファイル一式」。CLI は作業ディレクトリにそのまま書き出せる |
| R4 | **最も価値の高い資産（質問エンジンと生成エンジン）を将来の作り直しから守れる。**UI は後から差し替えられるが、コアの再実装は高コスト |
| R5 | **テスト容易性が段違い。**コアが対話に依存しないため、「回答JSON → 生成Markdown」をスナップショットで固定できる。生成物の品質担保が現実的になる |
| R6 | **設計原則の「ドキュメント生成処理とGitHub連携処理を分離する」「将来的に生成AIを利用できる設計にする」を、パッケージ境界としてそのまま表現できる** |
| R7 | **ドッグフーディングとの相性。**作者自身がターミナル中心の開発をしており、AIエージェントからも呼び出せる |

### ご提示の案からの修正点

ヒアリングでいただいた有力候補（CLI先行 + コア分離 + 将来Web）と結論は一致するが、**2点を修正して提案する**。

#### 修正1: 最初から npm workspaces で `core` / `cli` を**物理分割**する

- **理由**: 単一パッケージ内のディレクトリ分けでは、依存の向き（`cli → core` の一方向）を守るのは開発者の規律のみに依存する。対話ライブラリがコアに紛れ込んでも誰も気付かない。ワークスペースなら `package.json` の依存関係として境界が機械的に強制される。
- **コスト**: root の `package.json` に `workspaces` を書く程度。npm 10 標準機能で追加ツール不要。
- **判断**: この追加コストは、後から分離する作業量より明確に小さい。

#### 修正2: 質問プロファイル（`quick` / `standard` / `full`）を MVP に含める

- **理由**: 指定された質問を全問必須にすると 100 問超になり、完走できない（→ `initial-requirements.md` U-04）。「使われないツール」になるリスクは、機能不足より深刻。
- **コスト**: 各質問に `profiles` タグを付け、フィルタするだけ。

### 案C を採用する際の歯止め（C−3 への対策）

**抽象化していいのは次の3境界のみ。**それ以外は具象で書く。

1. `core` ↔ UI（CLI/Web）
2. `core`（生成） ↔ `github`（連携）
3. `core` ↔ AI補完（`Enricher` インターフェース。既定は無効実装）

DBアダプタ、ロガー抽象、プラグインシステムなどは**作らない**。必要になってから足す。

---

## 7. 推奨技術スタック

> **すべて提案であり確定ではない。**特に ⚠️ を付けた項目は代替案の検討余地が大きい。

### 7.1 基盤

| 領域 | 推奨 | 理由 | 代替案と却下理由 |
|---|---|---|---|
| 言語 | **TypeScript 7.x**（P0 実装時点の最新。導入実績 7.0.2） | 質問テンプレート・プロジェクトデータ・生成器の間で型を共有できる。データ構造が要の設計なので型の恩恵が大きい | JavaScript → データ構造の複雑さに対して型なしは危険 |
| 実行環境 | **Node.js 20+**（開発環境は v22.20.0 で確認済み） | `npx` による配布、将来の Web UI との言語統一、Markdown/Mermaid 周辺エコシステムの厚さ | **Python + Typer/Rich** → CLI体験は優秀だが、将来 Web UI を作る際にコアを共有できず、別途 API サーバが必要になる。**Go** → 単一バイナリ配布は魅力だがWeb共有不可、テンプレート/YAMLエコシステムが弱い |
| モノレポ | **npm workspaces** | npm 10 標準。追加ツール・追加学習ゼロ | pnpm/Turborepo → 2パッケージには過剰。Nx → 完全に過剰 |
| モジュール形式 | **ESM** | 現代の Node 標準。`@inquirer/prompts` 等が ESM 前提 | CJS → 新しい依存が使えなくなる |

### 7.2 CLI レイヤ

| 領域 | 推奨 | 理由 | 代替案と却下理由 |
|---|---|---|---|
| 引数パース | **commander** | 実績が厚く、サブコマンド構成が素直 | yargs → 機能過多。自前実装 → 車輪の再発明 |
| 対話プロンプト | **@inquirer/prompts** | `input`/`select`/`checkbox`/`confirm`/`editor` が揃う。**`editor` プロンプトで外部エディタを起動でき、案B の弱点 B−1（長文入力）を直接緩和できる**。型定義が良い | prompts → 軽量だがエディタ連携が弱い。**Ink（React for CLI）** → リッチUIは魅力だが実装コストが跳ね上がり「小さく作る」に反する |
| 出力装飾 | **picocolors** | 極小。`NO_COLOR` 対応（NF-X2） | chalk → 機能過多 |
| 差分表示 | **diff** | F-14 の差分提示に必要。依存が軽い | 自前実装 → 不要な労力 |

### 7.3 コアレイヤ

| 領域 | 推奨 | 理由 | 代替案と却下理由 |
|---|---|---|---|
| テンプレート定義形式 | ⚠️ **YAML** | コメントが書け、複数行文字列が読みやすい。非エンジニアが編集できる（NF-M1）。パーサは `yaml` パッケージ | JSON → コメント不可、長文が書きにくい。TOML → ネスト配列が書きにくい。Markdown → パースが曖昧になる |
| スキーマ検証 | **zod** | 質問テンプレート・回答・プロジェクトデータを同一手法で検証でき、型が自動導出される。F-01 のエラーメッセージ品質にも効く | JSON Schema (ajv) → 型導出が弱く TS と二重管理になる |
| ドキュメント生成 | ⚠️ **Eta** | Markdown 本文をコードから追い出せる（設計原則「ソースへ埋め込みすぎない」の生成側への適用）。TS 対応・依存ほぼゼロ・高速 | **テンプレートリテラルで直書き** → 最も単純だが、文章がコードに埋まり NF-M2 の保守性を損なう。Handlebars → 論理を書けなさすぎて条件付きセクションが辛い。EJS → 動くが Eta の方が軽量・現代的 |
| 図 | **Mermaid 記法のテキストを自前生成** | 描画ライブラリ不要。GitHub がそのまま描画する。ER図・フローチャートとも文法は単純 | mermaid パッケージ → 描画用でありテキスト生成には不要 |
| 条件式評価 | **自前の宣言的評価器**（`allOf`/`anyOf`/`not`/`equals`/`includes`/`isAnswered`） | **`eval` や式パーサを使わない**ことで任意コード実行を排除（NF-S3）。テストしやすい | JSONLogic → 高機能だが依存追加に見合わない。式文字列 + パーサ → セキュリティと実装コストの両面で不利 |

### 7.4 GitHub連携レイヤ（P1）

| 領域 | 推奨 | 理由 | 代替案と却下理由 |
|---|---|---|---|
| GitHub操作 | ⚠️ **`gh` CLI をサブプロセス実行**（開発環境に v2.83.1 導入済み） | **ツール自身がトークンを保持しない**（NF-S1 を構造で達成）。ユーザーの既存認証をそのまま使える。実装が極小 | **Octokit + PAT** → トークンの入力・保管・失効管理をこちらで背負う。`gh` 未導入環境向けのフォールバックとして P2 で検討する余地はある |
| 前提 | `gh auth status` で認証確認 | 未認証時は「`gh auth login` を実行してください」と案内して中断 | — |

### 7.5 品質・開発環境

| 領域 | 推奨 | 理由 |
|---|---|---|
| テスト | **Vitest** | TS/ESM をそのまま実行。**スナップショットテストが生成物検証に最適**（回答JSON → Markdown の固定） |
| Lint/Format | ⚠️ **Biome** | Lint と Format を1ツールで完結し、設定が軽い。ESLint+Prettier でも可（好みの範囲） |
| 実行（開発時） | **tsx** | ビルドなしで TS を直接実行でき、対話CLIの試行錯誤が速い |
| ビルド | **tsc** | 単純。バンドルは不要（Node が依存を解決する）。将来必要なら tsup へ |
| CI | **GitHub Actions** | 型チェック + Lint + テストのみ |

> **P0 実装時に判明した注意点**
> - TypeScript 7 で `baseUrl` が廃止された。`paths` は `./` 始まりの相対パスで書く必要がある。
> - `tsx` は P0 時点では未導入。ビルド済み `dist` と Vitest で足りているため、必要になった時点で追加する。

### 7.6 AI連携（P2、MVPでは無効）

| 領域 | 推奨 |
|---|---|
| 抽象 | `Enricher` インターフェース。既定は `NullEnricher`（何もせず入力をそのまま返す） |
| 実装（将来） | Anthropic Claude API。API キーは環境変数からのみ読む。**ファイルに保存しない** |
| 保証 | **`NullEnricher` で全機能が完結すること**をテストで担保する（外部API非必須の要件を構造で守る） |

---

## 8. 推奨ディレクトリ構成

### 8.1 本ツール自身のリポジトリ構成

```
requirements-definition-tool/
├── README.md
├── CLAUDE.md                          ← 本ツール自身の AI 向けドキュメント
├── package.json                       ← workspaces 定義のみ（root）
├── tsconfig.base.json
├── biome.json
├── .github/workflows/ci.yml
├── docs/                              ← 設計ドキュメント（今回作成）
│   ├── initial-requirements.md
│   ├── architecture-options.md
│   └── mvp-plan.md
│
├── packages/
│   ├── core/                          ← ★ UI に一切依存しない
│   │   ├── package.json
│   │   └── src/
│   │       ├── index.ts               ← 公開API（これ以外を外から import させない）
│   │       ├── schema/                ← zod スキーマ + 型定義
│   │       │   ├── question.ts        ・質問テンプレートの型
│   │       │   ├── project.ts         ・プロジェクトデータの型
│   │       │   └── check.ts           ・検証ルールの型
│   │       ├── template/              ← 質問テンプレート
│   │       │   ├── loader.ts          ・YAML 読込 + 検証（F-01）
│   │       │   └── registry.ts        ・カテゴリ順の整列・ID解決
│   │       ├── flow/                  ← 質問の進行制御
│   │       │   ├── condition.ts       ・宣言的条件式の評価（F-06）
│   │       │   ├── planner.ts         ・次に出す質問の決定・依存順の解決
│   │       │   └── progress.ts        ・進捗計算・再開位置（F-05）
│   │       ├── project/               ← プロジェクトデータ
│   │       │   ├── model.ts           ・データ構造
│   │       │   ├── store.ts           ・読込/原子的書込（F-04）
│   │       │   └── mapper.ts          ・回答 → 構造化データへの正規化
│   │       ├── validate/              ← 不足・矛盾検出（F-08）
│   │       │   ├── rules.ts
│   │       │   └── runner.ts
│   │       ├── recommend/             ← 技術推奨（F-09）
│   │       │   └── engine.ts          ・決定表の評価（ルールベース）
│   │       ├── generate/              ← ドキュメント生成（F-10）
│   │       │   ├── registry.ts        ・ジェネレータ一覧
│   │       │   ├── generators/        ・1ファイル = 1ジェネレータ
│   │       │   │   ├── readme.ts
│   │       │   │   ├── claude-md.ts
│   │       │   │   ├── requirements.ts
│   │       │   │   ├── product-overview.ts
│   │       │   │   ├── functional-requirements.ts
│   │       │   │   ├── non-functional-requirements.ts
│   │       │   │   ├── screen-design.ts
│   │       │   │   ├── data-model.ts
│   │       │   │   ├── architecture.ts
│   │       │   │   ├── deployment.ts
│   │       │   │   ├── development-plan.ts
│   │       │   │   ├── gitignore.ts
│   │       │   │   └── license.ts
│   │       │   └── mermaid/           ・図のテキスト生成（F-11）
│   │       │       ├── er.ts
│   │       │       ├── screen-flow.ts
│   │       │       └── architecture.ts
│   │       └── ai/
│   │           └── enricher.ts        ← インターフェース + NullEnricher（既定）
│   │
│   ├── cli/                           ← ★ core の利用者。MVPで作る
│   │   ├── package.json               ・bin: rdt
│   │   └── src/
│   │       ├── index.ts               ・エントリポイント
│   │       ├── commands/
│   │       │   ├── new.ts             ・rdt new       プロジェクト作成 + 質問開始
│   │       │   ├── continue.ts        ・rdt continue  中断からの再開
│   │       │   ├── edit.ts            ・rdt edit      回答の個別修正
│   │       │   ├── check.ts           ・rdt check     不足・矛盾の確認のみ
│   │       │   ├── generate.ts        ・rdt generate  ドキュメント生成
│   │       │   ├── status.ts          ・rdt status    進捗表示
│   │       │   └── github.ts          ・rdt github    P1で追加
│   │       └── ui/
│   │           ├── prompt.ts          ・質問型 → inquirer プロンプトの対応
│   │           ├── diff.ts            ・差分表示 + 上書き確認（F-14）
│   │           └── report.ts          ・検証結果の表示
│   │
│   └── github/                        ← ★ P1で作る。生成処理から完全に独立
│       └── src/
│           ├── client.ts              ・GitHubClient インターフェース
│           ├── gh-cli.ts              ・gh CLI 実装
│           └── plan.ts                ・実行内容の事前提示（NF-S5）
│
└── templates/                         ← ★ ソースコードではないデータ
    ├── questions/                     ← 質問テンプレート（YAML）
    │   ├── 01-overview.yaml
    │   ├── 02-medium.yaml
    │   ├── 03-why.yaml
    │   ├── 04-users.yaml
    │   ├── 05-what.yaml
    │   ├── 06-functional.yaml
    │   ├── 07-screens.yaml
    │   ├── 08-data-model.yaml
    │   ├── 09-how.yaml
    │   ├── 10-non-functional.yaml     ← 追加提案（U-01）
    │   └── 11-development.yaml        ← 追加提案（U-02）
    ├── checks/
    │   └── rules.yaml                 ← 不足・矛盾の検出ルール
    ├── recommend/
    │   └── stack-rules.yaml           ← 技術推奨の決定表
    ├── docs/                          ← 出力Markdownのテンプレート（Eta）
    │   ├── readme.eta
    │   ├── claude.eta
    │   ├── requirements.eta
    │   └── ... （生成ファイルごと）
    ├── gitignore/
    │   ├── node.txt / python.txt / go.txt / common.txt
    │   └── ...
    └── licenses/
        ├── MIT.txt / Apache-2.0.txt / GPL-3.0.txt
```

**この構成が守っていること**

- 依存の向きは `cli → core`、`cli → github` の一方向のみ。`core` は誰にも依存しない（NF-M3）
- 質問文・ドキュメント本文・検証ルール・推奨ルールがすべて `templates/` にあり、**ソースコードの外**にある（NF-M1、設計原則）
- ジェネレータが1ファイル1モジュールで、追加・削除が独立（NF-M2）
- GitHub 連携が別パッケージで、生成処理から完全に分離（NF-M4）
- Web UI は将来 `packages/web/` を足すだけで、`core` に変更が入らない

### 8.2 生成されるプロジェクト側の構成

→ `initial-requirements.md` §3.2 参照。

---

## 9. データモデル案

### 9.1 概念

```mermaid
erDiagram
    Project ||--|| Meta : has
    Project ||--|| Overview : has
    Project ||--|| Why : has
    Project ||--|| UserProfile : has
    Project ||--o{ Feature : contains
    Project ||--o{ Screen : contains
    Project ||--o{ Entity : contains
    Project ||--|| TechStack : has
    Project ||--|| NonFunctional : has
    Project ||--o{ Task : contains
    Project ||--|| RepoConfig : has
    Project ||--|| AnswerLog : has
    Project ||--o{ OpenIssue : records

    Entity ||--o{ Field : has
    Entity ||--o{ Relation : has
    Screen ||--o{ Transition : has
    Feature ||--o{ FeatureDep : depends
```

### 9.2 主要エンティティ

> `project.json` のトップレベル構造（**すべて仮案**）

| エンティティ | 主な属性 | 必須 | 備考 |
|---|---|---|---|
| **Meta** | `schemaVersion`, `toolVersion`, `projectId`, `name`, `slug`, `profile`(quick/standard/full), `createdAt`, `updatedAt`, `status`(draft/answered/generated) | ✅ | `schemaVersion` は将来の移行に必須（NF-M5） |
| **Overview** | `title`, `oneLiner`, `decided[]`, `undecided[]` | ✅ | カテゴリ1 |
| **Medium** | `types[]`(web/cli/mobile/desktop/api), `primary`, `combinationNote` | ✅ | カテゴリ2。条件分岐の主要な起点 |
| **Why** | `motivation`, `problems[]`, `currentSolutions[]`, `problemsWithCurrent[]`, `successCriteria[]` | ✅ | カテゴリ3 |
| **UserProfile** | `targets[]`, `primaryUser`, `needsAdmin`, `itLiteracy`(low/mid/high), `usageMode`(single/multi), `expectedUserCount` | ✅ | カテゴリ4 |
| **Feature** | `id`, `name`, `purpose`, `actors[]`, `input`, `process`, `output`, `happyPath`, `errorCases[]`, `priority`(P0/P1/P2), `isMvp`, `dependsOn[]`, `acceptanceCriteria[]` | ✅ | カテゴリ6。**繰り返し入力**。矛盾検出の主対象 |
| **Screen** | `id`, `name`, `purpose`, `components[]`, `isAdmin`, `responsive`(pc/sp/both) | — | カテゴリ7。**繰り返し**。媒体にUIがある場合のみ |
| **Transition** | `from`, `to`, `trigger` | — | 画面遷移図の元データ |
| **Entity** | `id`, `name`, `description`, `hasHistory`, `softDelete`, `containsPii` | — | カテゴリ8。**繰り返し** |
| **Field** | `name`, `type`, `required`, `unique`, `description` | — | Entity の属性 |
| **Relation** | `from`, `to`, `cardinality`(1-1/1-N/N-N), `label` | — | ER図の元データ |
| **TechStack** | `language`, `frontend`, `backend`, `database`, `infra`, `auth`, `externalApis[]`, `devEnv`, `testing`, `cicd`, `monitoring`, `logging`, `deployTarget`, `budget`, `opsTeam` | ✅ | カテゴリ9。**各項目は `{ value, source }` 形式**（後述） |
| **NonFunctional** | `security[]`, `performance[]`, `availability[]`, `maintainability[]`, `accessibility[]`, `backup[]` | — | カテゴリ10（追加提案） |
| **Task** | `id`, `title`, `description`, `phase`, `relatedFeatureIds[]`, `estimate` | — | カテゴリ11 + 機能要件から自動導出 |
| **Milestone** | `id`, `name`, `goal`, `taskIds[]` | — | カテゴリ11 |
| **RepoConfig** | `repoName`, `description`, `visibility`(public/private), `license`, `gitignoreStacks[]` | — | カテゴリ11。P1 のGitHub連携で使用 |
| **AnswerLog** | `answers`: `{ [questionId]: { value, answeredAt, status } }` | ✅ | **回答の生データ**。再開・再質問の起点 |
| **OpenIssue** | `id`, `category`, `question`, `reason` | — | 「わからない」と答えた項目。**生成物の「未決事項」に出力** |

### 9.3 技術選定項目の値の持ち方（重要）

「未定」「おすすめしてほしい」を扱うため、TechStack の各項目は単なる文字列にしない。

```jsonc
{
  "database": {
    "value": "PostgreSQL",
    "source": "recommended",     // "user" | "recommended" | "undecided" | "skipped"
    "reason": "複数人利用・リレーショナルな要件・無料枠のあるマネージド選択肢が豊富なため",
    "alternatives": ["SQLite", "MySQL"]
  },
  "monitoring": {
    "value": null,
    "source": "undecided",
    "reason": null
  }
}
```

**この形にする理由**

1. 生成物に「なぜこの技術を選んだか」を書ける（課題 C3 への直接の回答）
2. 「未定」を欠損値ではなく**明示的な状態**として扱える → 「未決事項」として出力できる
3. 推奨（`recommended`）とユーザー選択（`user`）を区別でき、後で見直すべき箇所が分かる

### 9.4 保存形式

| ファイル | 内容 | Git追跡 |
|---|---|---|
| `.rdtool/project.json` | 上記の構造化データ（正） | ✅ する【仮定】 |
| `.rdtool/session.json` | 現在位置・回答済み質問ID・テンプレートのハッシュ | ❌ しない【仮定】 |

> **未決（U-07）**: `project.json` を Git に含めるか。含めれば要件の変更履歴が追えるが、リポジトリにツール固有ファイルが混ざる。

---

## 10. 質問テンプレートのデータ構造案

### 10.1 設計方針

| # | 方針 | 対応する原則 |
|---|---|---|
| T1 | 1カテゴリ = 1 YAML ファイル | 追加・変更のしやすさ（NF-M1） |
| T2 | 質問文・選択肢・ヘルプをすべて YAML 側に置く | 「ソースコードへ直接埋め込みすぎない」 |
| T3 | 条件式は**宣言的な構造**のみ。式文字列も `eval` も使わない | NF-S3（任意コード実行の排除） |
| T4 | 回答の格納先（`mapsTo`）をテンプレート側に書く | コアがカテゴリを知らなくて済む |
| T5 | `repeat` 型でN件入力を表現 | F-07 |
| T6 | `profiles` でプロファイル別の出し分け | U-04 |

### 10.2 ファイル構造（カテゴリ単位）

```yaml
# templates/questions/02-medium.yaml
id: medium
version: 1
order: 2
title: 媒体
description: どのような形で提供するかを決めます。ここでの回答が後続の質問を大きく変えます。

questions:
  - id: medium.types
    type: multiselect
    label: どの形で提供しますか？（複数選択可）
    help: 迷ったら主要なもの1つで構いません。後から追加できます。
    required: true
    profiles: [quick, standard, full]
    mapsTo: medium.types
    choices:
      - value: web
        label: Webアプリ
        description: ブラウザで使うアプリケーション
      - value: cli
        label: CLIツール
        description: ターミナルで使うコマンド
      - value: mobile
        label: モバイルアプリ
      - value: desktop
        label: デスクトップアプリ
      - value: api
        label: API
        description: 他のプログラムから呼ばれるサーバ

  - id: medium.primary
    type: select
    label: そのうち、最初に作るのはどれですか？
    required: true
    profiles: [standard, full]
    mapsTo: medium.primary
    choicesFrom: medium.types        # 前問の選択結果を選択肢にする
    when:
      minSelected: { question: medium.types, count: 2 }
```

### 10.3 質問オブジェクトの定義

| フィールド | 型 | 必須 | 説明 |
|---|---|:---:|---|
| `id` | string | ✅ | 全体で一意。`<category>.<name>` 形式 |
| `type` | enum | ✅ | 下記 §10.4 |
| `label` | string | ✅ | 質問文 |
| `help` | string | — | 補足説明。回答に迷う人向け |
| `example` | string | — | 記入例 |
| `required` | boolean | — | 既定 `false` |
| `profiles` | string[] | — | 出現するプロファイル。既定は `[full]` |
| `mapsTo` | string | ✅ | プロジェクトデータ上の格納先パス |
| `choices` | Choice[] | 条件付 | `select`/`multiselect` で必須 |
| `choicesFrom` | string | — | 他の質問の回答を選択肢にする |
| `allowUndecided` | boolean | — | 「未定」を選択肢に足す |
| `allowRecommend` | boolean | — | 「おすすめしてほしい」を足す（How カテゴリ用） |
| `allowSkip` | boolean | — | 既定 `true`。「わからない」で OpenIssue に記録 |
| `when` | Condition | — | 表示条件（§10.5） |
| `validate` | object | — | `minLength` / `maxLength` / `pattern` / `min` / `max` |
| `multiline` | boolean | — | `true` で外部エディタ起動（B−1 の緩和） |
| `fields` | Question[] | 条件付 | `repeat` 型で必須。1件あたりのサブ質問 |
| `itemLabel` | string | — | `repeat` の件名（例: 「機能」） |
| `min` / `max` | number | — | `repeat` の件数制約 |

### 10.4 質問の型

| type | 説明 | 保存される値 |
|---|---|---|
| `text` | 1行テキスト | `string` |
| `longtext` | 複数行（`multiline: true` で外部エディタ） | `string` |
| `select` | 単一選択 | `string` |
| `multiselect` | 複数選択 | `string[]` |
| `confirm` | はい/いいえ | `boolean` |
| `number` | 数値 | `number` |
| `list` | 自由入力の繰り返し（1行1項目） | `string[]` |
| `repeat` | **サブ質問群の繰り返し** | `object[]` |

### 10.5 条件式（宣言的・コード実行なし）

```yaml
# 単一条件
when:
  question: medium.types
  includes: web

# 複合条件
when:
  allOf:
    - { question: what.needsAuth, equals: true }
    - anyOf:
        - { question: medium.types, includes: web }
        - { question: medium.types, includes: mobile }
    - not: { question: how.auth, equals: "none" }
```

**サポートする演算子（これのみ）**

| 演算子 | 意味 |
|---|---|
| `equals` | 値が等しい |
| `notEquals` | 値が異なる |
| `includes` | 配列が値を含む |
| `includesAny` | 配列がいずれかを含む |
| `isAnswered` | 回答済みである |
| `isEmpty` | 未回答または空 |
| `gt` / `gte` / `lt` / `lte` | 数値比較 |
| `minSelected` | 選択数が N 以上 |
| `allOf` / `anyOf` / `not` | 論理結合 |

> **意図的な制限**: 任意の式を書けるようにしない。これにより NF-S3（任意コード実行の排除）を満たし、条件の網羅テストも可能になる。表現力が足りない場面が出たら、演算子を1つ足して対応する。

### 10.6 繰り返し質問の例（機能要件）

```yaml
# templates/questions/06-functional.yaml（抜粋）
  - id: functional.features
    type: repeat
    label: 機能を1つずつ登録してください
    itemLabel: 機能
    min: 1
    max: 50
    required: true
    profiles: [standard, full]
    mapsTo: features
    when:
      isAnswered: { question: what.capabilities }
    fields:
      - { id: name,        type: text,     label: 機能名, required: true }
      - { id: purpose,     type: text,     label: この機能の目的は？, required: true }
      - { id: actors,      type: list,     label: 誰が使いますか？ }
      - { id: input,       type: text,     label: 入力は何ですか？ }
      - { id: process,     type: longtext, label: 何をしますか？ }
      - { id: output,      type: text,     label: 出力は何ですか？ }
      - { id: happyPath,   type: longtext, label: 正常に動いたとき、何が起こりますか？ }
      - { id: errorCases,  type: list,     label: 失敗しうるケースは？ }
      - { id: priority,    type: select,   label: 優先度, required: true,
          choices: [ {value: P0, label: 高（必須）}, {value: P1, label: 中}, {value: P2, label: 低（将来）} ] }
      - { id: isMvp,       type: confirm,  label: 最初のリリース（MVP）に含めますか？, required: true }
      - { id: dependsOn,   type: multiselect, label: どの機能に依存しますか？, choicesFrom: "@siblings" }
```

### 10.7 検証ルールの外部化

```yaml
# templates/checks/rules.yaml
rules:
  - id: mvp-has-features
    severity: error
    message: MVPに含める機能が1つもありません。最低1つは選んでください。
    hint: 「この機能がなければ成立しない」ものを1つ選んでください。
    when:
      countWhere: { collection: features, field: isMvp, equals: true, lte: 0 }

  - id: high-priority-not-in-mvp
    severity: warn
    message: 優先度「高」なのにMVP対象外の機能があります。意図的か確認してください。
    when:
      existsWhere:
        collection: features
        allOf:
          - { field: priority, equals: P0 }
          - { field: isMvp, equals: false }

  - id: mvp-depends-on-non-mvp
    severity: error
    message: MVP対象の機能が、MVP対象外の機能に依存しています。
    when:
      dependencyViolation: { collection: features, flag: isMvp, deps: dependsOn }

  - id: ui-without-screens
    severity: error
    message: 画面のある媒体を選んでいますが、画面が1つも登録されていません。
    when:
      allOf:
        - { question: medium.types, includesAny: [web, mobile, desktop] }
        - { countWhere: { collection: screens, lte: 0 } }

  - id: storage-without-entities
    severity: warn
    message: 保存する情報があると回答していますが、エンティティが登録されていません。
    when:
      allOf:
        - { question: what.storesData, equals: true }
        - { countWhere: { collection: entities, lte: 0 } }

  - id: auth-required-but-undecided
    severity: warn
    message: ログインが必要とのことですが、認証方式が未定です。
    when:
      allOf:
        - { question: what.needsAuth, equals: true }
        - { question: how.auth, isEmpty: true }

  - id: pii-without-security
    severity: error
    message: 個人情報を扱いますが、セキュリティ要件が未回答です。
    when:
      allOf:
        - { existsWhere: { collection: entities, field: containsPii, equals: true } }
        - { question: nfr.security, isEmpty: true }
```

> **未決**: ルールDSL の表現力をどこまで持たせるか。上記は必要最小限に絞った案であり、実装時に演算子が不足する可能性がある。**足りなければ演算子を足す方針**とし、汎用DSLを最初から作り込まない。

### 10.8 技術推奨の決定表

```yaml
# templates/recommend/stack-rules.yaml
rules:
  - id: web-solo-lowbudget
    target: [language, frontend, backend, database, infra, deployTarget]
    when:
      allOf:
        - { question: medium.types, includes: web }
        - { question: users.usageMode, equals: single }
        - { question: how.budget, includesAny: [none, low] }
    recommend:
      language:     { value: "TypeScript",  reason: "フロント・バックを1言語で書けて学習コストが低い" }
      frontend:     { value: "Next.js",     reason: "画面とAPIを1つの仕組みで作れる" }
      database:     { value: "SQLite",      reason: "単独利用かつ低予算なら運用不要のファイルDBで十分" }
      deployTarget: { value: "Vercel",      reason: "無料枠があり、Next.jsの設定がほぼ不要" }
    alternatives:
      database: ["PostgreSQL（将来の複数人利用に備えるなら）"]

  - id: cli-tool
    target: [language, deployTarget, cicd]
    when:
      - { question: medium.types, includes: cli }
    recommend:
      language:     { value: "TypeScript (Node.js)", reason: "npxで配布でき、導入の手間が少ない" }
      deployTarget: { value: "npm",                  reason: "CLIの標準的な配布経路" }
      cicd:         { value: "GitHub Actions",       reason: "リポジトリと同じ場所で完結する" }
```

**推奨できない場合の扱い**: 該当ルールがなければ「推奨を提示できません。未定として記録します」と返す。**推測でそれらしい候補を出さない**（F-09 異常系）。

---

## 11. 要件定義書の出力形式

### 11.1 基本方針

| # | 方針 | 理由 |
|---|---|---|
| G1 | **GitHub Flavored Markdown** | GitHub 上でそのまま読め、Mermaid も描画される |
| G2 | **図は Mermaid のコードブロック** | 画像ファイルを持たずに済む。差分が読める |
| G3 | **未回答は削除せず「未回答」と明示** | 決め忘れを可視化する（成功基準 S5） |
| G4 | **各ファイル冒頭にメタ情報** | 生成日時・ツールバージョン・プロジェクト名 |
| G5 | **相対リンクで相互参照** | GitHub 上でクリックできる |
| G6 | **生成物であることを明記** | 手編集との関係を読者に伝える |
| G7 | **決定の理由を残す** | 課題 C3 への直接の回答 |

### 11.2 共通ヘッダ

各生成ファイルの冒頭に置く（案）:

```markdown
> このドキュメントは requirements-definition-tool により生成されました。
> 生成日時: 2026-07-23 22:52 / ツール: v0.1.0
> 回答内容を変更して再生成する場合は `rdt edit` → `rdt generate` を実行してください。
```

> **未決（U-06）**: このヘッダは手編集された場合に不整合を起こす。手編集を許すなら文言を調整する必要がある。

### 11.3 ファイル別の出力構造

| ファイル | 見出し構成 | 主なデータ元 |
|---|---|---|
| `README.md` | 概要 / 解決する課題 / 主な機能 / 技術スタック / セットアップ / ドキュメント一覧 | Overview, Why, Feature(MVP), TechStack |
| `docs/requirements.md` | サマリー / Why / What / How / スコープ / MVPの定義 / **未決事項** | 全体 + OpenIssue |
| `docs/product-overview.md` | 背景 / 課題 / ターゲットユーザー / プロダクトの価値 | Why, UserProfile |
| `docs/functional-requirements.md` | 一覧表 / 機能別詳細 / 受け入れ条件 | Feature[] |
| `docs/non-functional-requirements.md` | セキュリティ / 性能 / 可用性 / 保守性 / アクセシビリティ / バックアップ | NonFunctional |
| `docs/screen-design.md` | 画面一覧表 / 画面別詳細 / **画面遷移図（Mermaid）** / レスポンシブ方針 | Screen[], Transition[] |
| `docs/data-model.md` | エンティティ一覧 / 項目定義表 / **ER図（Mermaid）** / 個人情報の扱い | Entity[], Field[], Relation[] |
| `docs/architecture.md` | 技術スタック表（**選定理由付き**） / **構成図（Mermaid）** / 外部サービス | TechStack, Medium |
| `docs/deployment.md` | デプロイ先 / 環境構成 / CI/CD / **環境変数一覧** | TechStack, RepoConfig |
| `docs/development-plan.md` | MVP開発順序 / タスク一覧 / マイルストーン / 今後の拡張 | Task[], Milestone[], Feature[] |
| `CLAUDE.md` | 目的 / ディレクトリ構成 / 使用技術 / コーディング規約 / 実行コマンド / テスト方針 / **AI作業時の注意** | 全体 |

### 11.4 表現の例

**機能要件一覧（functional-requirements.md）**

```markdown
## 機能一覧

| ID | 機能名 | 優先度 | MVP | 依存 |
|---|---|:---:|:---:|---|
| F-01 | ユーザー登録 | 高 | ✅ | — |
| F-02 | ログイン | 高 | ✅ | F-01 |
| F-03 | パスワードリセット | 中 | — | F-01 |

## F-01 ユーザー登録

**目的**: 利用者がサービスを使い始められるようにする
**利用者**: 未登録の訪問者

| 項目 | 内容 |
|---|---|
| 入力 | メールアドレス、パスワード |
| 処理 | 重複確認 → パスワードのハッシュ化 → 保存 → 確認メール送信 |
| 出力 | 登録完了画面 |

**正常系**: 確認メールが届き、リンクを踏むと利用開始できる
**異常系**:
- 既に登録済みのメールアドレス → エラー表示
- メール送信失敗 → 再送を案内

**受け入れ条件**:
- [ ] 有効なメールとパスワードで登録できる
- [ ] 重複メールでは登録できない
```

**ER図（data-model.md）**

````markdown
```mermaid
erDiagram
    User ||--o{ Post : writes
    Post ||--o{ Comment : has

    User {
        string id PK
        string email UK "必須・一意"
        string name
        datetime createdAt
    }
    Post {
        string id PK
        string userId FK
        string title "必須"
        text body
        datetime createdAt
    }
```
````

**画面遷移図（screen-design.md）**

````markdown
```mermaid
flowchart LR
    Top[トップ画面] -->|ログイン| Login[ログイン画面]
    Login -->|認証成功| Dashboard[ダッシュボード]
    Dashboard -->|新規作成| Editor[編集画面]
    Editor -->|保存| Dashboard
```
````

**未決事項（requirements.md）**

```markdown
## 未決事項

以下は回答時に「わからない」と保留された項目です。開発着手前に決定してください。

| 分類 | 内容 | 保留理由 |
|---|---|---|
| 技術 | 監視ツール | 未回答 |
| 機能 | 通知機能の配信手段 | 「後で決める」と回答 |
```

**技術スタック（architecture.md、選定理由付き）**

```markdown
## 技術スタック

| 領域 | 選定 | 決め方 | 理由 |
|---|---|---|---|
| 言語 | TypeScript | ユーザー指定 | — |
| DB | SQLite | **ツールの推奨** | 単独利用かつ低予算なら運用不要のファイルDBで十分 |
| 監視 | （未定） | 未回答 | — |

> 「ツールの推奨」の項目は自動提案です。必ず内容を確認してください。
> 候補: SQLite / PostgreSQL（将来の複数人利用に備えるなら）
```

---

## 12. 却下した選択肢

記録として残す。**後から蒸し返さないため。**

| 選択肢 | 却下理由 |
|---|---|
| Web版から作る | 実装コストが「小さく作る」と真っ向から矛盾。加えて GitHub 連携で OAuth トークン保管という重い課題を初手から背負う |
| Python + Typer/Rich | CLI 体験は優秀だが、将来 Web UI とコアを共有できず、別途 API サーバが必要になる。案C の主眼を失う |
| Go（単一バイナリ） | 配布は最良だが Web との共有不可。テンプレート/YAML/Markdown 周辺が Node ほど厚くない |
| Ink（React for CLI） | リッチな TUI は魅力だが、実装コストが跳ね上がる。MVP の目的（生成物の価値検証）に対して過剰 |
| pnpm / Turborepo / Nx | 2パッケージのモノレポには過剰。npm workspaces で足りる |
| Octokit + PAT 自前管理 | トークンの入力・保管・失効管理を背負う。`gh` CLI 委譲で回避できる。`gh` 未導入環境向けのフォールバックとして将来検討 |
| JSON Schema (ajv) | zod と比べて TS の型導出が弱く、型定義と二重管理になる |
| 質問テンプレートを JSON で管理 | コメントが書けず、長文の質問文・ヘルプが読みにくい。非エンジニアの編集にも不向き |
| 条件式を式文字列 + `eval` で評価 | 任意コード実行を招く（NF-S3 違反）。宣言的構造で必要十分 |
| Markdown をテンプレートリテラルで直書き | 最も単純だが、ドキュメント本文がコードに埋まり保守性を損なう（NF-M2） |
| MVP から生成AIを使う | 外部API必須にしない要件に反する。ルールベースで足りるか先に検証する |
| MVP でアプリのコード雛形まで生成 | スコープが際限なく膨らむ。既存スキャフォールドツールと役割が重複 |

---

## 関連ドキュメント

- [initial-requirements.md](initial-requirements.md) — 要件整理・機能要件・非機能要件・未決事項・MVPスコープ
- [mvp-plan.md](mvp-plan.md) — 実装フェーズ・完了条件・テスト方針
