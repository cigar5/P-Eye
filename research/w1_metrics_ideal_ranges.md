# W1: 投球フォーム指標＆理想レンジ（2D単眼計測前提）

> 対象: 少年野球〜アマチュア投手（甥っ子想定）／単眼2Dカメラ（スマホ・横向き・MediaPipe Pose 33ランドマーク・30fps）
> 用途: プロとの比較ではなく「理論的な理想レンジと自分の値の差」を見せる
> 作成日: 2026-07-04

---

## 1. 要約

- 投球バイオメカニクスの権威ソース（ASMI/Fleisig、Driveline、Clinician's Guide、youth特化の2D研究）から、8指標の理想レンジ実測値を収集した。**体幹前傾・ストライド長・踏み出し膝・アームスロット・体幹側屈**は文献の数値が明確で、2Dでも比較的計測しやすい。
- 一方 **hip-shoulder separation・リリースポイント一貫性・脚上げ高さ** は、値は存在するが**2D単眼では原理的に精度が出にくい**（回旋・奥行き・3D座標が必要）。これらは「参考」または「相対トレンド」に留めるのが誠実。
- **重要な注意**: 文献の多くは3Dモーションキャプチャ由来で、成人〜プロが母集団。youth（少年）は成人と数値が有意に異なる指標がある（特にストライド長）。少年に成人norm をそのまま当てると過剰に「短い」と誤判定するリスクがある。
- 数値はすべて「事象（リリース時／踏み出し接地時）」とセットで意味を持つ。角度の定義（どの2セグメント間か）が研究間でズレるため、アプリ側の角度定義を文献に合わせて固定する必要がある。

---

## 2. 指標別・理想レンジ表

| # | 指標 | 理想レンジ（実測値） | youth差 | 主な出典 | 確信度 |
|---|------|--------------------|---------|---------|--------|
| 1 | **体幹前傾角**（trunk forward tilt at release） | **32〜36°**（ASMI: 36±7°、研究により30〜33°）。28°を超えると1個の球速微増と引き換えに肘varus負荷が増える | 明確なyouth別値は未確認。若年ほど前傾が浅い傾向の言及あり | ASMI/Solomito 2018; Clinician's Guide | 高 |
| 1b | **体幹側屈角**（trunk lateral tilt at release） | **21〜29°**（ASMI: 23±10°） | youth別値は文献で明確レンジ未確認 | ASMI; Clinician's Guide | 中〜高 |
| 2 | **ストライド長**（% 身長、接地時） | 成人〜プロ: **77〜90%**（ASMI代表値 83±4%）。**youth（10.4歳平均）は 66.0±7.1%**（2Dビデオ実測） | **大きく差あり**。少年は約66%が正常値。成人normをそのまま当ててはいけない | Clinician's Guide; Sgroi/youth 2D研究(PMC5435147) | 高 |
| 3 | **踏み出し膝屈曲・接地時**（lead knee flexion at foot contact） | **43〜50°**（ASMI: 43±10°）。youth(12.4歳)で49±12° | youthも同レンジ内（43〜50°） | Clinician's Guide; youth研究(PMC6026789) | 高 |
| 3b | **踏み出し膝屈曲・リリース時**（at ball release） | **約30〜35°**（Clinician's Guide: 35±13°）。**速い投手ほど伸展**（速球群32±9° vs 遅球群48±14°）＝リリース時に膝が伸びる方が球速と相関 | 接地時より、リリース時の伸展方向が球速と相関（youthでも確認） | Collegiate研究(PMC/tandfonline); youth研究 | 高 |
| 4 | **hip-shoulder separation**（骨盤-肩分離角） | **40〜60°**（Driveline: ~48°でelite）。最大値は接地(foot plant)前後で発生し、その後リリースに向け急速に「閉じる」（elite例: ピーク67°→リリース時4°） | youth別の明確レンジは未確認 | Driveline; RPP Baseball; PMC7727427 | 中（**2D計測は困難**） |
| 5 | **アームスロット**（shoulder abduction at release） | **約90°**（ASMI: 94±8°、Fleisig推奨~90°）。オーバーハンド94° / サイドハンド81°。※abduction角は投球スタイルで大きく変わらず、90°付近が肩の安定に最適 | youth別値は未確認。abduction自体は年齢差小 | Fleisig/ASMI; Tread Athletics; PMC10601404 | 中〜高 |
| 6 | **リリースポイント一貫性**（release point consistency） | 標準偏差 **1〜2インチ（約2.5〜5cm）以内**が目安（MLB: 1.12〜2.08インチ）。水平方向のばらつきの小ささが奪三振能力と最も相関 | youth基準値は未確認（MLBデータ） | Baseball Prospectus; Frontiers/PMC11608975 | 中（**絶対値の2D計測は困難、相対比較向き**） |
| 7 | **脚上げ高さ（balance point）** | **明確な理想%は文献で未確認**。「最大膝高＝balance point」と定義されるが、高さは投手の好み（preference）とされ標準%なし | youth別値なし | Clinician's Guide; Physiopedia; Wikipedia | 低（**理想レンジ未確立**） |
| 8 | **フェーズ時間配分**（stride→cocking→release） | 6フェーズ（wind-up/stride/late cocking/acceleration/deceleration/follow-through）。**cocking phaseはacceleration phaseより相対的に長い**。accelerationはfoot contact〜リリースで約数十ms。※各フェーズの秒数の確立したnormは文献で明確レンジ未確認 | youth別の時間配分値は未確認 | Clinician's Guide; Physiopedia | 低〜中（相対順序は確実、絶対秒数は未確立） |

**凡例（確信度）**: 高＝複数の権威ソースで数値一致 ／ 中＝ソースはあるが範囲広い or 単一ソース ／ 低＝理想レンジが文献で確立していない

---

## 3. 「2Dで計測しやすい / しにくい」所感

横向き（一塁側または三塁側）1台のスマホ・矢状面撮影を前提とした評価。

### ◎ 2Dで計測しやすい（矢状面に投影される角度）
- **体幹前傾角（#1）**: 矢状面での上体の傾き。肩-腰-垂直線の角度で直接取れる。MediaPipeの肩・腰ランドマークで算出可。**最優先で実装推奨**。
- **踏み出し膝屈曲（#3, #3b）**: 大腿-下腿の角度。膝・股関節・足首の3点で算出でき、矢状面に素直に乗る。**実装容易**。
- **ストライド長（#2）**: 軸足（ラバー）と踏み出し足の水平距離。身長で正規化。youth正常値66%が2Dビデオ実測由来なので**2Dとの相性が最良**。ピクセル→実長換算に身長キャリブレーションが要る点だけ注意。

### △ 2Dで条件付き（撮影方向とタイミングに依存）
- **体幹側屈角（#1b）**: 側屈は本来「捕手方向から見た」冠状面の傾き。横向き撮影だと前傾と混ざるため、**背面/正面からの2台目**があると精度が上がる。1台なら参考値。
- **アームスロット（#5）**: 肩-肘のなす角。横向きなら腕の上下角度は近似できるが、abductionは肩関節の3D角度なので厳密には誤差が出る。**「見かけのアームアングル」として相対表示**が現実的。
- **脚上げ高さ（#7）**: 膝の最高到達点の高さ（身長比）は2Dで測れるが、**理想レンジが文献に無い**ので「自分の平均からのブレ」を見せる用途に限定。

### ✕ 2D単眼では原理的に困難（回旋・奥行き・3D座標が必須）
- **hip-shoulder separation（#4）**: 骨盤と肩の**水平面回旋差**。奥行き方向の回旋なので単眼2Dでは分離角そのものが取れない。上半身/下半身の見かけの向きから**代理指標（proxy）**を作るのが限界。数値の絶対比較は避ける。
- **リリースポイント一貫性（#6）**: 3D空間のリリース点ばらつき。2Dなら「画面上のリリース手位置の試投間ばらつき（相対）」は取れるが、インチ単位の絶対norm比較は不可。**相対の再現性スコア**として使うのが誠実。
- **フェーズ絶対秒数（#8）**: 30fps（1フレーム≒33ms）ではacceleration phase（数十ms）の分解能が不足。**相対順序・相対長さ**は取れるが絶対秒数の精密比較は苦しい。

---

## 4. 設計への提言

1. **指標を3層に格付けして表示する**
   - **Tier A（自信を持って数値比較）**: 体幹前傾角・踏み出し膝屈曲（接地/リリース）・ストライド長。理想レンジと自分の値を数値＋バーで並べる。
   - **Tier B（相対・参考表示）**: 体幹側屈・アームスロット・脚上げ高さ。「参考値」ラベルを付ける。
   - **Tier C（再現性スコアのみ）**: hip-shoulder separation proxy・リリース点ばらつき・フェーズ相対タイミング。絶対norm比較は出さず「自分の試投間のブレ」を見せる。
   - こうすると「2Dで測れないものを測れたフリ」をしない＝ユーザーの信頼を損なわない。

2. **youth/成人の切替を必ず入れる**
   - 特にストライド長は**youth 66% vs 成人 83%**と大差。生年月日 or 身長 or カテゴリ選択で理想レンジを切り替える。成人normを少年に当てると全員「ストライドが短い」と誤判定する。

3. **角度定義を文献に固定する**
   - 膝屈曲＝大腿と下腿のなす角（伸展180°基準か屈曲0°基準かを統一）。体幹前傾＝上体と鉛直線の角度。**アプリのUIツールチップに「この角度の定義」を明記**し、文献値と同じ土俵で比較する。

4. **計測イベント（キーフレーム）検出を先に作る**
   - すべての理想値は「踏み出し接地時」「リリース時」など事象とセット。まず **foot contact（踏み出し足接地）と ball release の2フレーム自動検出**を作れば、Tier A の3指標がその場で評価できる。foot contact＝踏み出し足首の垂直速度がゼロになる瞬間、release＝投球手が最も前方に来る付近、で近似可能。

5. **身長キャリブレーション**
   - ストライド長%・脚上げ高さ%・リリース点ばらつきは身長でピクセル正規化が必要。初回に身長入力 or 既知長の基準物撮影を挟む。

6. **リリース点一貫性は「複数球の重ね合わせ」で見せる**
   - 単発では意味が薄い。5〜10球のリリース手位置を散布させ、ばらつき（相対SD）を出す。絶対インチ比較はしない。

---

## 5. 出典URL一覧

- ASMI / Solomito trunk tilt: https://journals.sagepub.com/doi/10.1177/2325967118800240
- The Clinician's Guide to Analysis of the Pitching Motion (PMC): https://pmc.ncbi.nlm.nih.gov/articles/PMC6542879/
- The Clinician's Guide to Baseball Pitching Biomechanics (Fleisig et al., 2023): https://journals.sagepub.com/doi/abs/10.1177/19417381221078537
- Youth stride length 2D normative (66.0±7.1%): https://pmc.ncbi.nlm.nih.gov/articles/PMC5435147/
- Knee angle & stride length youth: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6026789/
- Lead knee flexion / ball velocity (collegiate): https://pubmed.ncbi.nlm.nih.gov/35289727/
- Lead knee extension pro/HS: https://pmc.ncbi.nlm.nih.gov/articles/PMC11329978/
- Stride length & max ball velocity (collegiate): https://pmc.ncbi.nlm.nih.gov/articles/PMC7509165/
- Hip-shoulder separation (Driveline biomechanics reports): https://www.drivelinebaseball.com/2019/03/interpret-biomechanics-reports/
- Hip-shoulder separation (RPP): https://rocklandpeakperformance.com/pitching-biomechanics-hip-shoulder-separation/
- ROM / hip-shoulder separation / kinematics (PMC): https://pmc.ncbi.nlm.nih.gov/articles/PMC7727427/
- Arm slot HS vs pro kinematics: https://pmc.ncbi.nlm.nih.gov/articles/PMC10601404/
- Arm slot differences (Tread Athletics): https://treadathletics.com/arm-slot-differences/
- Release point variability & performance (MLB, Frontiers/PMC): https://pmc.ncbi.nlm.nih.gov/articles/PMC11608975/
- Release point standard deviation (Baseball Prospectus): https://www.baseballprospectus.com/news/article/12432/spinning-yarn-pitcher-release-points/
- Driveline pitching biomechanics research hub: https://www.drivelinebaseball.com/pitching-research-biomechanics/
- Throwing Biomechanics (Physiopedia, phases): https://www.physio-pedia.com/Throwing_Biomechanics
- Biomechanics of baseball pitching (Wikipedia, balance point): https://en.wikipedia.org/wiki/Biomechanics_of_baseball_pitching

---

### 検証メモ（I/O/R）
- **I**nput: 単眼2D・30fps・MediaPipe前提を各指標の計測可否判定に反映済み。母集団（成人/youth・3D/2D由来）を出典ごとに区別。
- **O**bservation: 体幹前傾36±7°、側屈23±10°、ストライドyouth66%/成人83%、膝接地43±10°/リリース35±13°、abduction94±8°、separation40〜60°、リリースSD1〜2inch — 複数ソースで裏取り。
- **R**ebuttal（代替仮説の潰し込み）: 「2Dでも全指標測れる」仮説を、separation（水平回旋）・release consistency（3D）・abduction（肩3D角）で反証し、Tier分けで対処。「youthも成人normでよい」仮説をストライド長66% vs 83%の2D実測差で反証。
- **未確認**: 脚上げ高さの理想%、各フェーズの絶対秒数norm、体幹側屈/separation/arm slot の youth別レンジ — いずれも「文献で明確なレンジ未確認」。
