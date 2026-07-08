"""MLB Pitch Smart — 年齢別 投球数上限 & 休養日ガイドライン。

⚠️ 安全機能のデータ。推測禁止・公式値のみ。
出典: https://www.mlb.com/pitch-smart/pitching-guidelines
取得日: 2026-07-05（WebFetch で公式ページから検証）

core/data/pitchSmart.ts の忠実な Python 移植（parity test で数値一致を担保）。

追加ルール（全年齢共通）:
  - 3 暦日連続での登板禁止（投球数に関わらず）
  - 休養日は「暦日」でカウント（試合数ではない）
"""

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class RestThreshold:
    max_pitches: float  # この投球数以下なら
    rest_days: int      # 必要休養日数


@dataclass(frozen=True)
class PitchSmartGuideline:
    age_min: int
    age_max: int
    daily_max: int
    rest_thresholds: tuple[RestThreshold, ...]


# 年齢区分別ガイドライン。rest_thresholds は昇順。
PITCH_SMART_GUIDELINES: tuple[PitchSmartGuideline, ...] = (
    PitchSmartGuideline(7, 8, 50, (
        RestThreshold(20, 0), RestThreshold(35, 1), RestThreshold(50, 2),
    )),
    PitchSmartGuideline(9, 10, 75, (
        RestThreshold(20, 0), RestThreshold(35, 1), RestThreshold(50, 2),
        RestThreshold(65, 3), RestThreshold(math.inf, 4),
    )),
    PitchSmartGuideline(11, 12, 85, (
        RestThreshold(20, 0), RestThreshold(35, 1), RestThreshold(50, 2),
        RestThreshold(65, 3), RestThreshold(math.inf, 4),
    )),
    PitchSmartGuideline(13, 14, 95, (
        RestThreshold(20, 0), RestThreshold(35, 1), RestThreshold(50, 2),
        RestThreshold(65, 3), RestThreshold(math.inf, 4),
    )),
    PitchSmartGuideline(15, 16, 95, (
        RestThreshold(30, 0), RestThreshold(45, 1), RestThreshold(60, 2),
        RestThreshold(75, 3), RestThreshold(math.inf, 4),
    )),
    PitchSmartGuideline(17, 18, 105, (
        RestThreshold(30, 0), RestThreshold(45, 1), RestThreshold(60, 2),
        RestThreshold(80, 3), RestThreshold(math.inf, 4),
    )),
    PitchSmartGuideline(19, 22, 120, (
        RestThreshold(30, 0), RestThreshold(45, 1), RestThreshold(60, 2),
        RestThreshold(80, 3), RestThreshold(105, 4), RestThreshold(math.inf, 5),
    )),
)


def guideline_for_age(age_years: float) -> PitchSmartGuideline:
    """年齢に対応するガイドライン。範囲外は最も近い区分にクランプ。"""
    first = PITCH_SMART_GUIDELINES[0]
    last = PITCH_SMART_GUIDELINES[-1]
    if age_years < first.age_min:
        return first
    if age_years > last.age_max:
        return last
    for g in PITCH_SMART_GUIDELINES:
        if g.age_min <= age_years <= g.age_max:
            return g
    return last


def required_rest_days(guideline: PitchSmartGuideline, pitch_count: int) -> int:
    """ある投球数に対して Pitch Smart が要求する休養日数。"""
    if pitch_count <= 0:
        return 0
    for t in guideline.rest_thresholds:
        if pitch_count <= t.max_pitches:
            return t.rest_days
    return guideline.rest_thresholds[-1].rest_days
