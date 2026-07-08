# Codex Design Review (2026-07-04)

**Model**: gpt-5.x via codex CLI（自分でコード/リサーチを Read + web検索して検証）
**Verdict**: `revise-design`（哲学は強いが ETR のカメラアングル欠陥を実装前に修正すべき）

## Top 3 strengths
1. 二層モデル（workload + form 分離）は科学的・倫理的に正しい
2. Tier システムは方向性優秀（単眼2Dで3Dを測れるフリを防ぐ）
3. プロ比較からの脱却は正しい（特に子供向け）

## Top 3 issues (ranked)
1. **ETR が矢状面撮影で Tier A は誤分類**（中核欠陥）
2. **ETR 0.30 + rotation timing 0.20 = 二重カウント**（同じ機序、合わせて 0.30 に）
3. **30fps で sequence 順序すら過大主張**（骨盤/体幹/腕が1-2フレームに潰れ、ノイズで順序逆転）

## Q7: ETR カメラアングル矛盾 = 真の中核欠陥（YES）
- ETR は横断面（transverse）の体幹回転＝「胸/肩が打者へ開く」
- 矢状面（横）カメラは stride/膝/前傾/leg block には最適だが、回転判定には不向き
- 横から回転は間接的（肩ランドマーク分離・foreshortening・遠い肩の推測）にしか見えない
- **「97%一致」は人間が特定カメラ設定で2D映像レビューした話であり、横向き MediaPipe 30fps に当てはまる保証はない** ← Claude が W2 を無条件に当てはめた誤り
- **修正**: 撮影モードを分離
  - Sagittal mode: stride/膝/前傾/leg block を Tier A。ETR は Tier B/C「早期開きの可能性シグナル」
  - Rotation/ETR mode: 斜め/正面 or 2台目を要求。その時のみ ETR を高信頼に昇格

## What the design missed
- **痛み/疲労ゲート**: 痛み・速度低下・しびれの申告があれば分析を止め休養/医療評価を促す（スコアリング続行しない）
- **成熟度/骨端線コンテキスト**: 年齢だけでなく思春期段階・急成長・既往・通年投球・捕手兼任・showcase
- **撮影品質スコア**: バイオメカ出力前にアングル/fps/可視性/画角/前脚の向き/信頼度/ブラー/オクルージョンを採点
- **不確実性の伝播**: 信頼度が低いとき、バッジを付けるだけでなく**スコア自体を抑制/変更**
- **マルチピッチ要件**: 単発フォームリスクは弱い。5-10球トレンドが誠実
- **単一の赤い傷害リスク判定を出さない**: 「レビューポイント」「メカニクスフラグ」に

## Ethical/harm assessment（ハード安全ルール）
- 痛みは全スコアをオーバーライド
- ワークロードは良いメカニクスをオーバーライド
- 低信頼度映像はリスク結論を抑制
- フォームスコアを傷害確率として提示しない
- 子供に「危険なメカニクス」言語を使わない → 「コーチと確認する価値あり」
- 保護者向けコンテキスト、子供向けアラームでない

## Recommended changes before implementation
1. ETR を矢状面では Tier A から降格（条件付き Tier B or 専用カメラモード）
2. ETR と rotation timing を1つの複合指標に統合（合計 0.30）
3. kinematic sequence を高fps専用に。30fps では粗いフェーズ順序（FC→MER→release）のみ
4. workload を最初の画面・主リスク層に
5. 撮影妥当性ゲートを追加
6. スコア名称変更（injury-risk → Workload Status / Mechanics Review Points / Efficiency Indicators）
7. トレンド主張にはマルチピッチ必須

## Claude の同調バイアスチェック（memory 2026-05-30 準拠）
Codex の指摘は科学的・技術的に正しく、実際の設計欠陥を突いている（① 事実の相違）:
- ETR カメラアングルは W3 の「1台では全指標高信頼にできない」原則を Claude が ETR に適用し損ねた真の欠陥
- 二重カウント・30fps過大主張・安全ゲート欠落 も事実として正しい
→ **全採用**。design v2 に反映。過剰防御でなく evidence-based の受け入れ。
