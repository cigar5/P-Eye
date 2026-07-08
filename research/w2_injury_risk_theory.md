# W2: 少年野球投手の傷害リスク＆効率スコア理論（2D単眼カメラ前提）

作成日: 2026-07-04 / 対象: 少年〜アマチュア投手（肘・肩の傷害予防が主眼の一つ）
計測前提: スマホ横向き単眼2D・MediaPipe Pose 30fps

---

## 1. 要約

投球の傷害リスクと効率は本質的に「3D の関節トルク（elbow varus/valgus torque, shoulder internal rotation torque）」で定義されるが、**2D 単眼カメラでは直接は測れない**。ただし文献は、これらのトルクと相関する **観測可能な運動学（kinematic）指標** を多数示している。特に (a) 骨盤→体幹→腕の運動連鎖（kinematic sequence）の順序とタイミング、(b) 早期体幹回転（early trunk rotation, ETR）、(c) arm slot と対側体幹傾斜（contralateral trunk tilt）、(d) 踏み出し足接地時（foot contact, FC）の腕位置、(e) ストライド長は、いずれも横向き2D映像でスクリーニング可能な代理指標として妥当性がある。実際に **ACES（Assessment of biomeChanical Efficiency System）は2D映像だけで採点する20項目の観察ツールとして信頼性検証済み**（inter-rater ICC 0.91）。一方、疲労は「一律にフォームが崩れる」わけではなく（訓練された投手ほど崩れにくい）、**リリースポイント／速度のばらつき増大**が実務的な兆候。youth 特有の最大リスクは overuse・fatigue で投球（フォーム）そのものより **投球数と疲労下での登板**が支配的。よってスコアは「フォーム指標（傾向）＋ワークロード指標（投球数・疲労申告）」の二層で設計するのが妥当。

---

## 2. リスク指標別テーブル

確信度: ◎=複数の権威研究で一致 / ○=査読研究あり / △=間接・単一研究・要注意

| # | 指標 | リスク／効率機序 | 2D観測可否（横向き） | 主な出典 | 確信度 |
|---|------|-----------------|---------------------|---------|--------|
| 1 | **kinematic sequence の順序**（骨盤→体幹→上腕→前腕→手の peak角速度が近位→遠位順） | 近位→遠位の順で運動量を受け渡すのが最効率。順序が崩れると同じ球速に対し腕の負荷が増える（=非効率＝傷害寄り） | △〜○ 順序の「向き」は各セグメントの回転タイミングとして粗く観測可。ただし peak角速度の精密タイミングは30fpsでは分解能が粗い | Association of Delivery & Kinematic Sequence (PMC7919348); Clinician's Guide (PMC6542879) | ◎ |
| 2 | **pelvis–trunk 分離タイミング（hip-shoulder separation）** | 骨盤が先行して体幹との分離角を作ると弾性エネルギーを蓄積→効率的に球速へ。分離タイミング不良は腕への負荷増と関連 | △ 分離「角度」の絶対値は体の回旋を含むため単眼2Dで誤差大。ただし「骨盤が先に開くか／体幹と同時か」の**順序**は横向きで粗く判定可 | Stride & Pelvic-Trunk Separation (PMC12471593); RPP hip-shoulder separation | ○ |
| 3 | **early trunk rotation（早期体幹回転, ETR）** | 体幹回転が早すぎると「horizontal adduction lag（腕が水平内転で遅れる）」「dropped elbow（肘下がり）」が生じ、肩の後方力+13.6%・水平外転モーメント+21.3%・垂直内転モーメント+24.3%。手術リスク HR≈1.69（手術率 33% vs 23%）。球速も低下（120 vs 127 km/h） | ◎ **2D映像で判定可能・検証済み**。ETRの独立レビューで**投手の97%で評価者間一致**。「FC 前に胸/肩ラインが打者へ開き始めるか」を FC フレーム基準で見る | Is early trunk rotation hazardous (S1058-2746(22)00186-0 / ScienceDirect S1058274622001860); Correlation of Throwing Mechanics (PubMed 19633230) | ◎ |
| 4 | **trunk rotation timing（FC 前 vs 後に回転開始）** | FC 前に体幹回転を始めた投手は elbow valgus torque が有意に高い。「late trunk rotation + 十分な肩外旋 + 適切な肘屈曲」の方が負荷低い | ○ FC を基準フレームに、体幹回転の開始が FC より前か後かは横向き2Dで観測しやすい | Correlation of Throwing Mechanics with Elbow Valgus Load (PubMed 19633230 / motusspt PDF) | ◎ |
| 5 | **arm slot（腕の振り角度）／sidearm 傾向** | サイドハンド投手はオーバーハンドより elbow valgus torque が有意に高い。arm slot は肩位置より**体幹傾斜の量と向き**で決まる部分が大きい | ○ 上腕—前腕のなす見かけの角度・水平からの腕の角度は横向き/やや斜めで観測可。ただし真の slot は体の向きに依存し2Dは近似 | Arm slot angles affect elbow/shoulder torque (RG 387672934); Arm Slot HS vs Pro (PMC10601404) | ○ |
| 6 | **contralateral trunk tilt（対側＝踏み出し脚側への体幹傾斜）** | 球速が速い投球ほど対側傾斜が大きく arm slot が高い。傾斜そのものは球速に寄与するが、傾斜過多は肩負荷とトレードオフの議論あり | ○ 横向き2Dで体幹の左右傾斜角は比較的観測しやすい（前額面成分が正面に出る向きが必要） | Contralateral Trunk Tilt & Elbow Varus (Humankinetics JSR 30-8); Kinematic Parameters & Elbow Varus (PMC11789100) | ○ |
| 7 | **arm position / arm lag at foot contact（FC時の腕位置）** | FC 時に肩は外旋 約56±22°・肘屈曲 約90±15° が標準。踏み出し足が閉じ過ぎ／開き過ぎると腕が体に対して**遅れ（lag）**、加速〜リリースで肩・肘へ負荷集中 | ○ FC フレームで「肘が肩の高さまで上がっているか（肘下がりの有無）」「前腕が立っているか」は横向き2Dで観測可。ただし外旋角の絶対値は3D計測が必要 | Clinician's Guide (PMC6542879); Biomechanics of Throwing (Physiopedia); ShoulderSphere | ○ |
| 8 | **forearm pronation at foot contact（FC時の前腕回内）** | 高校/プロ 237名で **回内は肘 varus torque と有意な相関なし**。回外がHS投手で弱い正の関連のみ。=強いリスク因子ではない | ✗ **2Dでは信頼して測れない**（回旋角は3Dモーションキャプチャ必須）。かつリスク寄与も弱い→スコアから除外推奨 | Forearm Pronation at FC (PMC10134138) | ○（＝「使わない」根拠として） |
| 9 | **stride length（ストライド長, ≒身長比）** | 概ね身長の 約85% が目安。長すぎると pivot→stride 脚のエネルギー伝達が乱れ、短すぎると分離不足。ACES で誤り検出率が高い項目（43%） | ◎ 横向き2Dで踏み出し距離/身長比は**最も測りやすい指標のひとつ** | Stride Length & Ball Velocity (PMC7509165); ACES (PMC8637241); Energy flows (Frontiers 1534596) | ◎ |
| 10 | **front side / front-foot position（踏み出し足の向き・位置）** | ACES で最頻の誤り項目（70%）。閉じ過ぎ/開き過ぎが arm lag と timing error を誘発 | ○ FC フレームで踏み出し足の接地位置・つま先向きは横向き/やや斜めで観測可 | ACES (PMC8637241); Fleisig 修正率データ | ○ |
| 11 | **lead knee flexion / leg block（踏み出し脚の伸展＝ブロック）** | FC 後に踏み出し脚が伸展してブロックを作ると、下肢の運動量が体幹へ効率伝達（distal→proximal）。膝が沈み続けると伝達損失＝非効率 | ○ 横向き2Dで踏み出し膝角の推移（FC→リリースで伸びるか）は観測しやすい | Energy flow lower extremities (Tandf 2129430); Lower body energy (PubMed 36213448) | ○ |
| 12 | **リリースポイント／球速のばらつき（疲労・傷害の兆候）** | 傷害投手はベースラインで**球速と水平リリース位置のばらつきが大きい**。疲労は「一律に崩れる」より**再現性の低下**として出やすい。腕の運動量が増えても球速が伴わない=非効率＝負荷増 | ○ 複数球を撮ればリリース位置の分散・球ごとのフォーム分散は2Dで算出可。ただし基準となる本人ベースラインが必要 | Injured pitchers variability (Marygrove/Driveline biomechanics); Fatigue simulated game (PubMed 16973902) | ○ |
| 13 | **疲労時の体幹より垂直化（trunk more vertical）** | Escamilla らの模擬試合研究：疲労接近で**球速低下＋体幹がより垂直**へ。ただし訓練された大学投手では他の大きな崩れは出にくかった（過大評価しない） | △ 体幹前傾角の変化は横向き2Dで観測可だが、少年での再現性は未確認。単一研究＋対象が大学生 | Pitching biomechanics approaching fatigue (PubMed 16973902) | △ |
| 14 | **投球数・疲労下登板（ワークロード, youth 最大因子）** | 少年/思春期で **overuse と fatigue が最強のリスク**。疲労下で常習的に投げる投手は手術リスク約36倍。成長期は骨端線（growth plate）が靭帯より弱く Little League elbow 等の overuse 障害が出やすい。高球速・showcase も因子 | ✗ フォームからは測れない（**投球数カウント・登板間隔・本人の疲労申告で別管理**） | Risk factors adolescent pitchers (PubMed 16452269); Pitch Smart Risk Factors (MLB); Growth plate (Driveline); Limiting pitch count (PMC7983445) | ◎ |

---

## 3. リスクスコア／効率スコアの設計提言

### 3.1 基本方針：二層スコア（フォーム層＋ワークロード層）
文献の含意は明確で、**youth の傷害は「フォームの質」より「投球数×疲労」が支配的**（#14, 確信度◎）。したがってアプリのスコアは：

- **層A：ワークロード・スコア**（Pitch Smart ベース、フォーム映像とは独立）
  - 当日投球数 / 年齢別上限（例：10歳=75球/日）に対する割合、必要休養日、疲労の自己申告。
  - これは映像がなくても算出でき、**傷害予防の主エンジン**にすべき。
- **層B：フォーム・スクリーニング・スコア**（2D映像から）
  - 傷害リスク傾向（Risk）と 効率（Efficiency）を分けて出す。

### 3.2 層B：2D フォーム指標の重み付け案

**基準フレームの確定が全ての土台。** まず foot contact (FC) フレームとリリースフレームを Pose 時系列（踏み出し足首の着地・手首の最遠）から自動検出する。多くの指標が FC 基準で定義される。

**リスク寄与スコア（傷害傾向）** — 2Dでの検出信頼度で重み付け:

| 指標 | 重み | 理由 |
|------|------|------|
| ETR（FC前の胸/肩の早期開き, #3) | **高（0.30）** | 2D検証済み・評価者間一致97%・手術HR/肩負荷/球速すべてに一貫 |
| trunk rotation timing FC前/後 (#4) | 高（0.20） | valgus torque と直結、FC基準で観測容易。#3と一部重複するので合算注意 |
| arm lag / 肘下がり at FC (#7) | 中（0.15） | dropped elbow は2D観測可、機序明確 |
| front-foot / front-side position (#10) | 中（0.15） | ACESで最頻誤り、timing error の上流 |
| arm slot / sidearm 傾向 (#5) | 中（0.10） | valgus と関連するが体の向き依存で2D近似 |
| stride 過長／過短 (#9) | 低（0.10） | 測りやすいが「長い=悪」ではなくU字。閾値レンジで評価 |

- forearm pronation (#8) は**スコアから除外**（2D不能＋リスク寄与弱、文献根拠あり）。
- contralateral trunk tilt (#6) は**効率側**へ回す（球速寄与が主、リスクはトレードオフで解釈が割れる）。

**効率スコア（エネルギー伝達）** — 「同じ努力でロスなく球へ」を評価:

| 指標 | 重み | 理由 |
|------|------|------|
| kinematic sequence の近位→遠位順序 (#1) | 高（0.30） | 効率の本丸。順序の向きのみ評価（タイミング精度は30fps限界を明記） |
| pelvis-trunk 分離の順序 (#2) | 中（0.20） | 弾性エネルギー蓄積、順序で評価 |
| lead knee 伸展ブロック (#11) | 中（0.20） | 下肢→体幹伝達、膝角推移で観測 |
| stride length 身長比≈85% (#9) | 中（0.15） | 効率の代表的観測量 |
| contralateral trunk tilt (#6) | 低（0.15） | 高slot/球速寄与 |

### 3.3 実装上の注意（2D固有の限界を明示）
- **30fps の時間分解能**：peak角速度の厳密なタイミング差（数十ms）は取りこぼす。sequence は「順序の向き」までを主張し、msオーダーのタイミング品質は「参考」に留める。
- **単眼2Dの面外運動**：回旋角（hip-shoulder separation の絶対値、外旋角、前腕回内）は面外成分を含み誤差大→**絶対角ではなく相対的順序・カテゴリ（早い/遅い、開いた/閉じた）**で扱う。
- **本人ベースライン**：疲労・ばらつき系（#12）は絶対閾値でなく本人の複数球分散で評価。
- **撮影ガイド必須**：スコアの妥当性はカメラ向き（できれば投球方向に対して直交する横向き＋やや斜め）と全身フレーム内に強く依存。撮影条件チェックを前段に置く。

---

## 4. 「煽らない見せ方」の注意点

1. **スクリーニングであって診断ではない** と常時明記。「傷害リスクが高い」ではなく「〇〇の傾向が見られます／確認してみましょう」の語調。リスク指標は相関であって因果・個人予測ではない（文献も母集団統計）。
2. **数値の断定を避ける**：HR や %（例 ETR 手術率33%）は集団の話。個人スコアに「あなたの手術確率」等へ外挿しない。
3. **フォームより投球数**：一番効く予防が overuse 管理であることを UI の先頭に置き、フォーム点が良くても投げ過ぎれば危険、と伝える（誤った安心を与えない）。
4. **良い点も同時に**：Risk と Efficiency を両輪で見せ、改善提案は「禁止」でなく「試すと良いかも」の指導的トーン。
5. **医療判断へ誘導しない／させない**：痛みがある場合は計測より受診、を明示。骨端線に触れる youth では特に。
6. **確信度を透明化**：各指標に本レポートの ◎/○/△ を UI にも反映し、△指標を強い根拠のように見せない。
7. **2Dの限界を隠さない**：回旋系は近似であることをツール内注記。過信による過剰修正（フォームいじり過ぎ）はそれ自体リスク。

---

## 出典URL一覧

- Kinematic sequence × stresses: https://pmc.ncbi.nlm.nih.gov/articles/PMC7919348/
- Clinician's Guide to Analysis of the Pitching Motion: https://pmc.ncbi.nlm.nih.gov/articles/PMC6542879/
- Early trunk rotation hazardous? (J Shoulder Elbow / ScienceDirect): https://www.sciencedirect.com/science/article/abs/pii/S1058274622001860
- Correlation of Throwing Mechanics with Elbow Valgus Load (PubMed 19633230): https://pubmed.ncbi.nlm.nih.gov/19633230/
- Correlation of Throwing Mechanics (full PDF): https://motusspt.com/wp-content/uploads/2023/02/Correlation-of-Throwing-Mechanics-With-Elbow-Valgus-Load-in-Adult-Baseball-Pitchers-2009.pdf
- Arm slot angles affect elbow/shoulder torque: https://www.researchgate.net/publication/387672934_Arm_slot_angles_affect_elbow_and_shoulder_joint_torque_in_elite_college_pitchers
- Arm Slot HS vs Pro (PMC10601404): https://pmc.ncbi.nlm.nih.gov/articles/PMC10601404/
- Contralateral Trunk Tilt & Elbow Varus (JSR): https://journals.humankinetics.com/view/journals/jsr/30/8/article-p1214.xml
- Kinematic Parameters & Elbow Varus Torque (PMC11789100): https://pmc.ncbi.nlm.nih.gov/articles/PMC11789100/
- Forearm Pronation at Foot Contact (PMC10134138): https://pmc.ncbi.nlm.nih.gov/articles/PMC10134138/
- ACES 2D observational tool reliability (PMC8637241): https://pmc.ncbi.nlm.nih.gov/articles/PMC8637241/
- Stride Length & Ball Velocity (PMC7509165): https://pmc.ncbi.nlm.nih.gov/articles/PMC7509165/
- Stride & Pelvic-Trunk Separation (PMC12471593): https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12471593/
- Energy flows with leg movements (Frontiers): https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2025.1534596/full
- Energy flow lower extremities HS (Tandf): https://www.tandfonline.com/doi/full/10.1080/14763141.2022.2129430
- Lower body energy generation youth (PubMed 36213448): https://pubmed.ncbi.nlm.nih.gov/36213448/
- Pitching biomechanics approaching fatigue (PubMed 16973902): https://pubmed.ncbi.nlm.nih.gov/16973902/
- Risk factors adolescent pitchers (PubMed 16452269): https://pubmed.ncbi.nlm.nih.gov/16452269/
- Pitch Smart Risk Factors (MLB): https://www.mlb.com/pitch-smart/risk-factors
- Limiting Pitch Count decreases elbow pain (PMC7983445): https://pmc.ncbi.nlm.nih.gov/articles/PMC7983445/
- Growth-Plate Injuries (Driveline): https://www.drivelinebaseball.com/2018/05/youth-injury-series-growth-plate-injuries/
- Throwing Injuries & Prevention Youth (PMC11299331): https://pmc.ncbi.nlm.nih.gov/articles/PMC11299331/

---

### 検証メモ（I/O/R）
- Input: 権威ソース（ASMI/Fleisig系、AJSM/JSES、JSAMS レビュー、Driveline、Pitch Smart）を横断。2D計測前提を各指標で明示。
- Observation: ETR は「2D検証済み・評価者間97%一致」、ACES は「2D映像のみで inter-rater ICC 0.91」と、2D観察妥当性を持つ一次情報で確認。
- Rebuttal（代替仮説の潰し）: 「疲労で必ずフォームが崩れる」仮説は Escamilla の模擬試合研究で**限定的にしか支持されない**（訓練投手は崩れにくい）と反証寄り→スコアでは疲労を「ばらつき増大＋投球数」で扱う設計に修正。「前腕回内が肘リスク」仮説も PMC10134138 で有意相関なしと反証→除外。
- 未検証/範囲限定: kinematic sequence の ms タイミング精度、hip-shoulder separation 絶対角、疲労時の少年での挙動は 30fps単眼 では近似/未確認。断定せずカテゴリ評価に留めた。
