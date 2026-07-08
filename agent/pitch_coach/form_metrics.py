"""Tier A フォーム指標（2Dで数値信頼できる、矢状面）— core の Python 移植。

移植元（TS 正本、parity test で数値一致を担保）:
  - core/metrics/geometry.ts   … 幾何ヘルパー（角度・ランドマーク選択・身長プロキシ）
  - core/metrics/tierA.ts      … Tier A 指標算出 + 理想レンジ判定
  - core/data/idealRanges.ts   … 文献値の理想レンジ（youth/adult 切替）

⚠️ 設計原則（design.md v2）:
  - 2Dで測れないもの・イベント欠落は value=null（測れたフリをしない）
  - youth/adult でストライド等の理想レンジを切り替える
  - 角度定義は UI ツールチップ/W1 §3 と一致（下記 docstring 参照）

MediaPipe 座標系: (0,0) は左上、y は下方向が正 → 小さい y = 画面上方。
ランドマークは [x, y, z?, visibility?] の数値配列。Tier A では x, y のみ使用。
"""

from __future__ import annotations

import math
from typing import Any, Literal, Optional

Handedness = Literal["right", "left"]
AgeCategory = Literal["youth", "adult"]
Landmark = dict[str, float]

# ── MediaPipe ランドマーク index（geometry.ts LM と一致） ──
LM = {
    "NOSE": 0,
    "LEFT_SHOULDER": 11,
    "RIGHT_SHOULDER": 12,
    "LEFT_ELBOW": 13,
    "RIGHT_ELBOW": 14,
    "LEFT_WRIST": 15,
    "RIGHT_WRIST": 16,
    "LEFT_HIP": 23,
    "RIGHT_HIP": 24,
    "LEFT_KNEE": 25,
    "RIGHT_KNEE": 26,
    "LEFT_ANKLE": 27,
    "RIGHT_ANKLE": 28,
}


# ── 幾何ヘルパー（geometry.ts） ──

def _get(lms: Optional[list[Optional[Landmark]]], i: int) -> Optional[Landmark]:
    """ランドマーク安全アクセス。範囲外・欠落は None。"""
    if lms is None or i < 0 or i >= len(lms):
        return None
    return lms[i]


def angle3(a: Landmark, b: Landmark, c: Landmark) -> float:
    """頂点 b における a-b-c のなす角（度）。0〜180。"""
    dx1 = a["x"] - b["x"]
    dy1 = a["y"] - b["y"]
    dx2 = c["x"] - b["x"]
    dy2 = c["y"] - b["y"]
    dot = dx1 * dx2 + dy1 * dy2
    mag = math.sqrt(dx1 * dx1 + dy1 * dy1) * math.sqrt(dx2 * dx2 + dy2 * dy2)
    if mag == 0:
        return 0.0
    return math.acos(max(-1.0, min(1.0, dot / mag))) * (180.0 / math.pi)


def midpoint(a: Landmark, b: Landmark) -> Landmark:
    return {
        "x": (a["x"] + b["x"]) / 2,
        "y": (a["y"] + b["y"]) / 2,
        "z": (a.get("z", 0.0) + b.get("z", 0.0)) / 2,
    }


def angle_from_vertical(frm: Landmark, to: Landmark) -> float:
    """ベクトル（frm→to）が鉛直上方向となす角（度）。0=真上、90=水平。"""
    up: Landmark = {"x": frm["x"], "y": frm["y"] - 0.5, "z": frm.get("z", 0.0)}
    return angle3(up, frm, to)


def side_indices(handedness: Handedness) -> dict[str, int]:
    """利き手別の身体パーツ index（右投げ: 軸足=右, 踏み出し脚=左）。"""
    is_right = handedness == "right"
    return {
        "throwShoulder": LM["RIGHT_SHOULDER"] if is_right else LM["LEFT_SHOULDER"],
        "throwElbow": LM["RIGHT_ELBOW"] if is_right else LM["LEFT_ELBOW"],
        "throwWrist": LM["RIGHT_WRIST"] if is_right else LM["LEFT_WRIST"],
        "strideHip": LM["LEFT_HIP"] if is_right else LM["RIGHT_HIP"],
        "strideKnee": LM["LEFT_KNEE"] if is_right else LM["RIGHT_KNEE"],
        "strideAnkle": LM["LEFT_ANKLE"] if is_right else LM["RIGHT_ANKLE"],
        "pivotAnkle": LM["RIGHT_ANKLE"] if is_right else LM["LEFT_ANKLE"],
    }


def estimate_body_height_normalized(
    lms: Optional[list[Optional[Landmark]]],
) -> Optional[float]:
    """フレームから身体の縦方向スパン（正規化）を推定。身長キャリブレーションの簡易代替。

    鼻〜足首の y 差の最大を身長プロキシとする（直立に近いフレームで最も正確）。
    """
    nose = _get(lms, LM["NOSE"])
    l_ankle = _get(lms, LM["LEFT_ANKLE"])
    r_ankle = _get(lms, LM["RIGHT_ANKLE"])
    if nose is None or (l_ankle is None and r_ankle is None):
        return None
    ankle_y = max(
        l_ankle["y"] if l_ankle is not None else -math.inf,
        r_ankle["y"] if r_ankle is not None else -math.inf,
    )
    span = ankle_y - nose["y"]
    return span if span > 0 else None


# ── 個別指標（tierA.ts） ──

def trunk_forward_tilt(lms: Optional[list[Optional[Landmark]]]) -> Optional[float]:
    """体幹前傾角（度）。腰中心→肩中心が鉛直となす角。"""
    l_hip = _get(lms, LM["LEFT_HIP"])
    r_hip = _get(lms, LM["RIGHT_HIP"])
    l_sh = _get(lms, LM["LEFT_SHOULDER"])
    r_sh = _get(lms, LM["RIGHT_SHOULDER"])
    if l_hip is None or r_hip is None or l_sh is None or r_sh is None:
        return None
    mid_hip = midpoint(l_hip, r_hip)
    mid_shoulder = midpoint(l_sh, r_sh)
    return angle_from_vertical(mid_hip, mid_shoulder)


def lead_knee_flexion(
    lms: Optional[list[Optional[Landmark]]], handedness: Handedness
) -> Optional[float]:
    """踏み出し膝屈曲角（度）。180 − 内角。0=完全伸展、大きいほど深く曲げる。"""
    idx = side_indices(handedness)
    hip = _get(lms, idx["strideHip"])
    knee = _get(lms, idx["strideKnee"])
    ankle = _get(lms, idx["strideAnkle"])
    if hip is None or knee is None or ankle is None:
        return None
    interior = angle3(hip, knee, ankle)
    return 180.0 - interior


def stride_length_percent(
    lms: Optional[list[Optional[Landmark]]],
    handedness: Handedness,
    body_height_normalized: float,
) -> Optional[float]:
    """ストライド長（%身長）。軸足と踏み出し足の水平距離 / 身長プロキシ × 100。"""
    if body_height_normalized <= 0:
        return None
    idx = side_indices(handedness)
    stride_foot = _get(lms, idx["strideAnkle"])
    pivot_foot = _get(lms, idx["pivotAnkle"])
    if stride_foot is None or pivot_foot is None:
        return None
    horiz = abs(stride_foot["x"] - pivot_foot["x"])
    return (horiz / body_height_normalized) * 100.0


# ── 理想レンジ（idealRanges.ts） ──
# ⚠️ 文献値。推測禁止・出典必須。youth/成人でレンジが異なる指標がある。

_IDEAL_RANGES: dict[str, dict[str, dict[str, Any]]] = {
    # 体幹前傾角（リリース時）。ASMI/Solomito 36±7° → 健全レンジ 30〜40°
    "trunkForwardTilt": {
        "shared": {
            "min": 30,
            "max": 40,
            "unit": "°",
            "source": "ASMI/Solomito 2018 (36±7°); Clinician's Guide PMC6542879",
        },
    },
    # 踏み出し膝屈曲（接地時）。ASMI 43±10° / youth 49±12°
    "leadKneeFlexionFC": {
        "youth": {"min": 37, "max": 61, "unit": "°", "source": "youth 49±12° (PMC6026789)"},
        "adult": {"min": 33, "max": 53, "unit": "°", "source": "ASMI 43±10° (PMC6542879)"},
    },
    # 踏み出し膝伸展（リリース時）。速球群 32±9° → 健全レンジ 23〜41°（小さい角=伸展が良い）
    "leadKneeExtensionRelease": {
        "shared": {
            "min": 23,
            "max": 41,
            "unit": "°",
            "source": "速球群 32±9° (PMC11329978, tandfonline collegiate)",
        },
    },
    # ストライド長（%身長、接地時）。youth 66±7% / 成人 83±4%
    "strideLength": {
        "youth": {
            "min": 59,
            "max": 73,
            "unit": "%身長",
            "source": "youth 2D実測 66.0±7.1% (PMC5435147)",
        },
        "adult": {
            "min": 79,
            "max": 87,
            "unit": "%身長",
            "source": "ASMI 83±4% (PMC6542879)",
        },
    },
}


def ideal_range_for(key: str, age: AgeCategory) -> Optional[dict[str, Any]]:
    """指標・年齢カテゴリに対応する理想レンジを返す。定義がなければ None。"""
    d = _IDEAL_RANGES.get(key)
    if not d:
        return None
    if "shared" in d:
        return d["shared"]
    return d.get(age)


# ── 統合（computeTierAMetrics） ──

def _build_result(
    key: str,
    value: Optional[float],
    age: AgeCategory,
    confidence: str,
    display_note: Optional[str] = None,
) -> dict[str, Any]:
    ideal = ideal_range_for(key, age)
    in_range: Optional[bool] = None
    if value is not None and ideal and confidence != "suppressed":
        in_range = ideal["min"] <= value <= ideal["max"]
    result: dict[str, Any] = {
        "key": key,
        "tier": "A",
        "value": None if confidence == "suppressed" else value,
        "ideal_range": ideal,
        "in_range": in_range,
        "confidence": confidence,
    }
    if display_note:
        result["display_note"] = display_note
    return result


def compute_tier_a_metrics(
    foot_contact: Optional[list[Optional[Landmark]]],
    release: Optional[list[Optional[Landmark]]],
    handedness: Handedness,
    age_category: AgeCategory,
    body_height_normalized: Optional[float] = None,
) -> list[dict[str, Any]]:
    """Tier A 指標をイベントフレームから算出し、理想レンジ判定した結果配列を返す。

    イベント欠落・ランドマーク欠落時は value=null / confidence=suppressed（測れたフリをしない）。
    tierA.ts computeTierAMetrics の忠実移植。
    """
    results: list[dict[str, Any]] = []

    # 体幹前傾（release 基準）
    tilt = trunk_forward_tilt(release) if release else None
    results.append(
        _build_result(
            "trunkForwardTilt",
            tilt,
            age_category,
            "suppressed" if tilt is None else "high",
        )
    )

    # 踏み出し膝屈曲（FC 基準）
    knee_fc = lead_knee_flexion(foot_contact, handedness) if foot_contact else None
    results.append(
        _build_result(
            "leadKneeFlexionFC",
            knee_fc,
            age_category,
            "suppressed" if knee_fc is None else "high",
        )
    )

    # 膝伸展（release 基準）— 同じ屈曲式を release フレームで
    knee_rel = lead_knee_flexion(release, handedness) if release else None
    results.append(
        _build_result(
            "leadKneeExtensionRelease",
            knee_rel,
            age_category,
            "suppressed" if knee_rel is None else "high",
        )
    )

    # ストライド長（FC 基準、%身長）
    body_h = body_height_normalized
    if body_h is None and foot_contact:
        body_h = estimate_body_height_normalized(foot_contact)
    stride = (
        stride_length_percent(foot_contact, handedness, body_h)
        if (foot_contact and body_h)
        else None
    )
    used_estimate = body_height_normalized is None
    if stride is None:
        stride_conf = "suppressed"
    elif used_estimate:
        stride_conf = "medium"  # 身長キャリブレーション未実施
    else:
        stride_conf = "high"
    results.append(
        _build_result(
            "strideLength",
            stride,
            age_category,
            stride_conf,
            "身長キャリブレーション未実施（推定値。参考）" if used_estimate else None,
        )
    )

    return results
