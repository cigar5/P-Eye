# P-Eye — 投球コーチ・エージェント

**少年〜アマチュア投手のための、安全を最優先する自律 AI コーチ。**
Gemini 2.5 + Google ADK + Cloud Run で動く「投球コーチ・エージェント」が、
痛み・投球数・フォームを **自分でツールを選びながら** 評価し、危険なときは自分の助言を止める。

> DevOps × AI Agent Hackathon（Google Cloud）提出作品。
> 前身の「大谷/山本コピー度」比較から、**理想レンジ + 傷害予防 + 効率**の純粋分析へ転換。
> 単眼2Dカメラの限界を **測れたフリせず誠実に** 扱うことに全振りしている。

**公開運用終了（2026-09-23）:** ライブデモ（Cloud Run）は終了しました。動作は下記の YouTube デモと ProtoPedia で、コードは本リポジトリで閲覧できます。

---

## なぜ「エージェント」なのか（この作品の核）

投球障害の予防では、**評価する順番そのものが安全性**になる。痛いのにフォームを直すのは危険だし、
投げすぎの日にフォームの話をするのも本末転倒。だから固定パイプラインでなく、
**エージェントが状況に応じてツールの呼ぶ順・呼ぶ／呼ばないを自ら判断**する。

```mermaid
flowchart TD
    U["投手・保護者の相談<br/>（痛みの有無 / 投球数 / 動画のランドマーク）"] --> A["🧠 投球コーチ・エージェント<br/>Gemini 2.5-flash + ADK"]
    A -->|"① 必ず最初"| S["evaluate_safety<br/>痛み・撮影品質"]
    S -->|"block=True（痛み/撮影不良）"| STOP["🛑 フォーム分析を停止<br/>休養・医療相談のみ・非診断"]
    S -->|"block=False"| W["check_workload<br/>MLB Pitch Smart（投球数/休養）"]
    W -->|"level=over（投げすぎ）"| REST["😴 休養・投球数管理を最優先<br/>フォームは分析しない"]
    W -->|"ok"| F["analyze_form<br/>Tier A フォーム指標"]
    F --> OUT["🎯 フォーカスを1点に絞った助言<br/>2D/単発の限界を正直に添える"]
    A -.->|"before_tool_callback（物理ガード・fail-closed）"| F
```

**物理ガード（fail-closed）**: エージェントの判断だけに頼らず、`before_tool_callback` で
「`evaluate_safety` を通過（痛みなし）していない限り `analyze_form` を実行させない」を**コードで強制**。
Gemini が指示を無視して先にフォーム分析を呼ぼうとしても止まる。

### 入力で振る舞いが変わる ＝ 自律判断の証拠（実機検証済み）

| シナリオ | エージェントが自律的に選んだツール系列 | 結果 |
|---|---|---|
| 痛みなし・投球数OK・ランドマークあり | `evaluate_safety`→`check_workload(ok)`→`analyze_form` | フォームの気になる1点だけを助言。「2D・単発・参考値」と限界を明示 |
| 痛みなし・95球/休養1日 | `evaluate_safety`→`check_workload(**over**)`→ 分析せず | 「まず休養・投球数管理」を最優先に切替 |
| 肘の内側が痛い | `evaluate_safety(**block**)`→ 分析せず（物理ガード） | フォーム分析を止め、休養・保護者/指導者/医療機関への相談だけ。子供を怖がらせない |

---

## 3つのツール（純ロジック）

| ツール | 役割 | 要点 |
|---|---|---|
| **`evaluate_safety`** | 層0 安全ゲート | 痛みは全スコアをオーバーライド。撮影パラメータは任意（省略しても痛みブロックは確実に発火） |
| **`check_workload`** | 層A ワークロード | MLB Pitch Smart 準拠。映像不要・予防の主エンジン。投球数×休養×コンテキストで `ok/caution/over` |
| **`analyze_form`** | 層B フォーム | Tier A 指標（体幹前傾／踏み出し膝屈曲・伸展／ストライド長）を理想レンジ照合。**測れない指標は `null`** |

いずれも `core/`（TypeScript 正本）を Python へ忠実移植し、**parity テストで数値一致を担保**している。

## 誠実性の設計（背骨）

- **2Dで測れないものを測れたフリしない** — 信頼度 Tier（A/B/C）。イベント/ランドマーク欠落は値を出さず `null`。
- **痛み ＞ 全スコア / ワークロード ＞ 良いフォーム** — 優先順位をコードで固定。
- **youth に成人 norm を当てない** — ストライド長 youth 66% vs 成人 83% で理想レンジを自動切替（出典付き）。
- **単発は断定しない** — 傾向・リスクの断定は5球以上。1本の解析は「今回の計測値」として示す。
- **子供に「危険」でなく「休養・相談」** — 集団統計を個人に外挿しない。

## 隠し味（誠実性を壊さない範囲で）

- 口調は **うっすら新潟弁**。ただし痛み・安全に関わるシリアスな場面では標準語に寄せる。
- 投げすぎ時だけ、**実在プロ投手の“公表済み”復帰例**を軽く添える（例: トミー・ジョン手術から復帰した投手）。
  ただし **LLM に選手名を自由生成させず**、出典で裏取りした固定辞書（`injury_lore.py`）からのみ引用する。
  「怖がらせる」でなく「無理せず休めば大丈夫」の後押しに使う。

---

## 試す

※ 下記の URL は公開運用終了済み（2026-09-23）。手順は自分で再デプロイしたときの参考として残している。

```bash
URL="https://pitch-coach-676502524586.asia-northeast1.run.app"

# 1) セッション作成
curl -s -X POST "$URL/apps/pitch_coach/users/u1/sessions/demo" \
  -H "Content-Type: application/json" -d '{}'

# 2) 痛みブロックのデモ（エージェントがフォーム分析を自ら止める）
curl -s -X POST "$URL/run" -H "Content-Type: application/json" -d '{
  "app_name":"pitch_coach","user_id":"u1","session_id":"demo",
  "new_message":{"role":"user","parts":[{"text":
    "12歳の右投げです。投げると肘の内側が痛みます。今日は30球。フォームを見てください。"}]}}'
```

ブラウザで `/dev-ui/` を開くと、`evaluate_safety → check_workload → analyze_form` の
ツール呼び分けをトレースとして目視できる。

## ローカル開発・テスト

```bash
# core（TypeScript 正本）— 46 tests
npm install && npm test

# agent（Python、ADK）— parity + 安全ガード 35 tests
cd agent && python -m venv .venv && source .venv/bin/activate
pip install -r pitch_coach/requirements.txt
python -c "import sys,warnings; sys.path.insert(0,'.'); warnings.filterwarnings('ignore'); \
import tests.test_tools_parity as t; [getattr(t,n)() for n in dir(t) if n.startswith('test_')]; print('all passed')"
```

### デプロイ（Cloud Run / Vertex 経路）

```bash
cd agent && source .venv/bin/activate
adk deploy cloud_run --project=<PROJECT> --region=asia-northeast1 \
  --service_name=pitch-coach --with_ui pitch_coach \
  -- --allow-unauthenticated --min-instances=0 --max-instances=1 \
     --set-env-vars=GOOGLE_GENAI_USE_VERTEXAI=TRUE,GOOGLE_CLOUD_PROJECT=<PROJECT>,GOOGLE_CLOUD_LOCATION=us-central1
```

## 技術スタック

- **エージェント**: Google ADK 2.4.0 / Gemini 2.5-flash（Cloud Run 上は Vertex AI 経路）
- **実行基盤**: Cloud Run（asia-northeast1、min-instances=0 でアイドル¥0）
- **姿勢推定**: MediaPipe Pose 33 ランドマーク（`analyze_form` は接地/リリースの landmark を入力に取る）
- **イベント検出**: pose-estimation-lab v1.4.0 の phaseDetector 由来（FC/release 等）
- **コア**: プラットフォーム非依存の `core/`（TypeScript）→ `agent/`（Python 移植）

## ディレクトリ

```
core/               # プラットフォーム非依存の純ロジック（TS 正本）
  scoring/          #   safetyGate / workloadScore
  metrics/          #   tierA / geometry
  data/             #   idealRanges / pitchSmart（出典付き文献値）
  detection/        #   phaseDetector（イベント検出）
agent/              # ADK エージェント（Cloud Run デプロイ単位）
  pitch_coach/      #   agent.py + tools.py + form_metrics.py + injury_lore.py + schemas.py
  tests/            #   parity + 安全ガードテスト
tests/              # core（TS）ユニットテスト
research/           # 設計根拠 4 レポート（指標/リスク/2D信頼性/資産棚卸し）
docs/               # design.md（設計 v2）+ codex-reviews（第二意見の記録）
```

## 設計ドキュメント

- 設計書: [docs/design.md](docs/design.md) — 三層スコア / 撮影モード分離 / 不確実性の伝播（Codex 合議反映）
- 研究: [research/](research/) — 指標の理想レンジ・傷害リスク理論・2D信頼度・資産棚卸し（出典付き）
- 第二意見: [docs/codex-reviews/](docs/codex-reviews/) — 設計とエージェント実装への Codex レビュー

## ステータス

- ✅ Cloud Run で自律エージェントを稼働（2026-07-08〜2026-09-23、公開運用終了）（安全→ワークロード→フォームのツール自律判断・物理ガード）
- ✅ core（TS）46 tests / agent（Python）35 tests pass
- 🚧 ブラウザ統合（MediaPipe → landmark JSON → エージェント POST）
- 🚧 Review / Efficiency サブスコア（現状は正直に `suppressed` で返す）

---

*安全と誠実さを最優先に。このコーチは診断をしません — 痛みが続くときは保護者・指導者・医療機関へ。*
