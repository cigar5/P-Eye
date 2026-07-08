/**
 * MLB Pitch Smart — 年齢別 投球数上限 & 休養日ガイドライン
 *
 * ⚠️ 安全機能のデータ。推測禁止・公式値のみ。
 * 出典: https://www.mlb.com/pitch-smart/pitching-guidelines
 * 取得日: 2026-07-05（WebFetch で公式ページから検証）
 * 監修: American Sports Medicine Institute (ASMI) 承認、USA Baseball 共同運営
 *
 * 追加ルール（全年齢共通）:
 *   - 3 暦日連続での登板禁止（投球数に関わらず）
 *   - 休養日は「暦日」でカウント（試合数ではない）
 */

export interface RestThreshold {
  /** この投球数以下なら */
  maxPitches: number;
  /** 必要休養日数 */
  restDays: number;
}

export interface PitchSmartGuideline {
  /** 年齢下限（この年齢以上、次の区分未満） */
  ageMin: number;
  ageMax: number;
  /** 1試合あたり投球数上限 */
  dailyMax: number;
  /** 休養日しきい値（昇順） */
  restThresholds: RestThreshold[];
}

/**
 * 年齢区分別ガイドライン。restThresholds は昇順で、
 * 投球数が maxPitches 以下になる最初の区分の restDays を採用する。
 */
export const PITCH_SMART_GUIDELINES: PitchSmartGuideline[] = [
  {
    ageMin: 7,
    ageMax: 8,
    dailyMax: 50,
    restThresholds: [
      { maxPitches: 20, restDays: 0 },
      { maxPitches: 35, restDays: 1 },
      { maxPitches: 50, restDays: 2 },
    ],
  },
  {
    ageMin: 9,
    ageMax: 10,
    dailyMax: 75,
    restThresholds: [
      { maxPitches: 20, restDays: 0 },
      { maxPitches: 35, restDays: 1 },
      { maxPitches: 50, restDays: 2 },
      { maxPitches: 65, restDays: 3 },
      { maxPitches: Infinity, restDays: 4 },
    ],
  },
  {
    ageMin: 11,
    ageMax: 12,
    dailyMax: 85,
    restThresholds: [
      { maxPitches: 20, restDays: 0 },
      { maxPitches: 35, restDays: 1 },
      { maxPitches: 50, restDays: 2 },
      { maxPitches: 65, restDays: 3 },
      { maxPitches: Infinity, restDays: 4 },
    ],
  },
  {
    ageMin: 13,
    ageMax: 14,
    dailyMax: 95,
    restThresholds: [
      { maxPitches: 20, restDays: 0 },
      { maxPitches: 35, restDays: 1 },
      { maxPitches: 50, restDays: 2 },
      { maxPitches: 65, restDays: 3 },
      { maxPitches: Infinity, restDays: 4 },
    ],
  },
  {
    ageMin: 15,
    ageMax: 16,
    dailyMax: 95,
    restThresholds: [
      { maxPitches: 30, restDays: 0 },
      { maxPitches: 45, restDays: 1 },
      { maxPitches: 60, restDays: 2 },
      { maxPitches: 75, restDays: 3 },
      { maxPitches: Infinity, restDays: 4 },
    ],
  },
  {
    ageMin: 17,
    ageMax: 18,
    dailyMax: 105,
    restThresholds: [
      { maxPitches: 30, restDays: 0 },
      { maxPitches: 45, restDays: 1 },
      { maxPitches: 60, restDays: 2 },
      { maxPitches: 80, restDays: 3 },
      { maxPitches: Infinity, restDays: 4 },
    ],
  },
  {
    ageMin: 19,
    ageMax: 22,
    dailyMax: 120,
    restThresholds: [
      { maxPitches: 30, restDays: 0 },
      { maxPitches: 45, restDays: 1 },
      { maxPitches: 60, restDays: 2 },
      { maxPitches: 80, restDays: 3 },
      { maxPitches: 105, restDays: 4 },
      { maxPitches: Infinity, restDays: 5 },
    ],
  },
];

/** 年齢に対応するガイドラインを返す。範囲外は最も近い区分にクランプ */
export function guidelineForAge(ageYears: number): PitchSmartGuideline {
  const first = PITCH_SMART_GUIDELINES[0]!;
  const last = PITCH_SMART_GUIDELINES[PITCH_SMART_GUIDELINES.length - 1]!;
  if (ageYears < first.ageMin) return first;
  if (ageYears > last.ageMax) return last;
  for (const g of PITCH_SMART_GUIDELINES) {
    if (ageYears >= g.ageMin && ageYears <= g.ageMax) return g;
  }
  return last;
}
