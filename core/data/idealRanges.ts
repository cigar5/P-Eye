/**
 * 理想レンジ・データ（design §2.2, research/w1）
 *
 * ⚠️ 文献値。推測禁止・出典必須。youth/成人でレンジが異なる指標がある。
 * 本ファイルは Tier A（2Dで数値信頼できる）指標のみを扱う。
 * Tier B/C は定性・相対表示のため数値レンジを持たない（displayNote で扱う）。
 *
 * 主要出典（research/w1_metrics_ideal_ranges.md 参照）:
 *   - ASMI/Solomito 2018 trunk tilt: journals.sagepub.com/doi/10.1177/2325967118800240
 *   - Clinician's Guide (PMC6542879)
 *   - Youth stride 2D normative 66.0±7.1% (PMC5435147)
 *   - Lead knee flexion youth 43-50° (PMC6026789)
 *   - Lead knee extension / velocity (PMC11329978)
 */

import type { AgeCategory, IdealRange, MetricKey } from '../types.js';

/** youth/成人で切り替わる指標のレンジ定義 */
type RangeByAge = {
  youth: IdealRange;
  adult: IdealRange;
};

/** 年齢非依存（両カテゴリ共通）の指標 */
type RangeShared = {
  shared: IdealRange;
};

type IdealRangeDef = RangeByAge | RangeShared;

/**
 * Tier A 指標の理想レンジ。
 * value の定義（どの2セグメントの角度か等）は各 metric 実装の doc に明記。
 */
const IDEAL_RANGES: Partial<Record<MetricKey, IdealRangeDef>> = {
  // 体幹前傾角（リリース時、上体と鉛直線のなす角）。ASMI 36±7°、研究により30-33°
  // → 健全レンジを 30〜40° に設定（±7 の下側28°は肘varus負荷増の閾値なので下限は30°寄り）
  trunkForwardTilt: {
    shared: {
      min: 30,
      max: 40,
      unit: '°',
      source: 'ASMI/Solomito 2018 (36±7°); Clinician\'s Guide PMC6542879',
    },
  },

  // 踏み出し膝屈曲（接地時、大腿と下腿のなす屈曲角）。ASMI 43±10°、youth 49±12°
  leadKneeFlexionFC: {
    youth: {
      min: 37,
      max: 61,
      unit: '°',
      source: 'youth 49±12° (PMC6026789)',
    },
    adult: {
      min: 33,
      max: 53,
      unit: '°',
      source: 'ASMI 43±10° (PMC6542879)',
    },
  },

  // 踏み出し膝伸展（リリース時）。速球群32±9° / 遅球群48±14°。伸展方向（小さい角）が球速と相関
  // → 健全レンジ 23〜41°（速球群 32±9）。※接地より伸びているのが良い
  leadKneeExtensionRelease: {
    shared: {
      min: 23,
      max: 41,
      unit: '°',
      source: '速球群 32±9° (PMC11329978, tandfonline collegiate)',
    },
  },

  // ストライド長（%身長、接地時）。youth 66±7% / 成人 83±4%
  strideLength: {
    youth: {
      min: 59,
      max: 73,
      unit: '%身長',
      source: 'youth 2D実測 66.0±7.1% (PMC5435147)',
    },
    adult: {
      min: 79,
      max: 87,
      unit: '%身長',
      source: 'ASMI 83±4% (PMC6542879)',
    },
  },
};

/** 指標・年齢カテゴリに対応する理想レンジを返す。定義がなければ null */
export function idealRangeFor(key: MetricKey, age: AgeCategory): IdealRange | null {
  const def = IDEAL_RANGES[key];
  if (!def) return null;
  if ('shared' in def) return def.shared;
  return def[age];
}

/** その指標が Tier A（数値レンジを持つ）か */
export function hasIdealRange(key: MetricKey): boolean {
  return key in IDEAL_RANGES;
}
