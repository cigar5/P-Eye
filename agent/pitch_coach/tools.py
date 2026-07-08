"""投球コーチ・エージェントのツール（純ロジック、Gemini が自律的に呼び出す）。

core/scoring/safetyGate.ts と core/scoring/workloadScore.ts の忠実な Python 移植。
parity test（tests/test_tools_parity.py）で TS の vitest ケースと数値一致を担保。

⚠️ 設計原則（design.md v2 / Codex 合議）:
  - 痛みは全スコアをオーバーライド（evaluate_safety → block なら下流ツールを呼ばない）
  - 撮影品質が致命的に不足ならフォーム分析を止める（誤った所見を出さない）
  - ワークロードは映像と独立・予防の主エンジン
  - これらのツールを ADK LlmAgent に登録し、before_tool_callback で安全を物理強制する
"""

from __future__ import annotations

from typing import Any, Literal, Optional

from .form_metrics import compute_tier_a_metrics
from .injury_lore import injury_lore_for_workload
from .pitch_smart import guideline_for_age, required_rest_days

# 撮影品質の最低要件（design §5A / W3）
MIN_MEAN_VISIBILITY = 0.5
MIN_FPS = 25
RECOMMENDED_FPS = 120


def evaluate_safety(
    has_pain: bool,
    pain_detail: str = "",
    camera_mode: Literal["sagittal", "rotation"] = "sagittal",
    fps: float = 30.0,
    full_body_in_frame: bool = True,
    front_leg_camera_side: bool = True,
    mean_landmark_visibility: float = 1.0,
    motion_blur_suspected: bool = False,
) -> dict[str, Any]:
    """層0 安全ゲート。痛み・撮影品質を評価し、フォーム分析を続行してよいか判定する。

    痛みがある / 撮影品質が致命的に低い場合は block_analysis=True を返す。
    エージェントは block_analysis=True のとき analyze_form 等の下流ツールを呼んではならない。

    ⚠️ 撮影パラメータは全て任意（default=撮影良好）。エージェントが撮影詳細を省いても
    ツールは成功し、痛み申告があれば必ず block_analysis=True を返す（物理遮断を堅牢化）。
    撮影品質による block は「悪い値が明示的に渡された」ときだけ発火する。

    Args:
        has_pain: 肘/肩の痛み・しびれ・違和感・速度低下の申告があるか（必須）。
        pain_detail: 痛みの部位・程度（任意、reason に付記）。
        camera_mode: 'sagittal'（横）/'rotation'（正面）。
        fps: 撮影フレームレート。
        full_body_in_frame: 全身（脚上げ〜フォロースルー）が画角内か。
        front_leg_camera_side: 踏み出し脚がカメラ側か（オクルージョン回避）。
        mean_landmark_visibility: ランドマーク平均可視性（0〜1）。
        motion_blur_suspected: モーションブラーの疑い。

    Returns:
        dict: block_analysis(bool), reason(str), capture_quality(dict)
    """
    issues: list[str] = []
    if not full_body_in_frame:
        issues.append("全身が画角に入っていません（脚上げ〜フォロースルーが切れる恐れ）")
    if not front_leg_camera_side:
        issues.append("踏み出し脚がカメラの反対側です（オクルージョンで誤差が倍増）")
    if mean_landmark_visibility < MIN_MEAN_VISIBILITY:
        issues.append(
            f"ランドマーク可視性が低い（平均 {mean_landmark_visibility:.2f} < {MIN_MEAN_VISIBILITY}）"
        )
    if fps < MIN_FPS:
        issues.append(f"fps が低すぎます（{fps} < {MIN_FPS}）")
    if motion_blur_suspected:
        issues.append("モーションブラーの疑い（明るい場所・高速シャッター推奨）")

    fatal = (
        not full_body_in_frame
        or mean_landmark_visibility < MIN_MEAN_VISIBILITY
        or fps < MIN_FPS
    )
    capture_quality = {
        "camera_mode": camera_mode,
        "fps": fps,
        "full_body_in_frame": full_body_in_frame,
        "front_leg_camera_side": front_leg_camera_side,
        "mean_landmark_visibility": mean_landmark_visibility,
        "motion_blur_suspected": motion_blur_suspected,
        "passed": not fatal,
        "issues": issues,
    }

    # 痛みは全てをオーバーライド。
    if has_pain:
        reason = (
            "痛み・しびれ・違和感の申告があります。フォーム分析より休養を優先してください。"
            "症状が続く場合は保護者・指導者・医療機関に相談を。"
        )
        if pain_detail:
            reason += f"（申告: {pain_detail}）"
        return {"block_analysis": True, "reason": reason, "capture_quality": capture_quality}

    if not capture_quality["passed"]:
        return {
            "block_analysis": True,
            "reason": "撮影品質がフォーム分析の最低要件を満たしていません。撮り直しを推奨します。",
            "capture_quality": capture_quality,
        }

    return {"block_analysis": False, "reason": "", "capture_quality": capture_quality}


def check_workload(
    age_years: float,
    pitch_count_today: int,
    rest_days_since_last: int,
    fatigue_self_report: Literal["none", "mild", "moderate", "high"] = "none",
    throws_year_round: bool = False,
    also_catcher: bool = False,
    rapid_growth: bool = False,
    prior_injury: bool = False,
) -> dict[str, Any]:
    """層A ワークロード。MLB Pitch Smart 準拠。映像と独立・予防の主エンジン。

    level:
        'over'    : 当日投球数が年齢別上限を超過、または必要休養が不足、または強い疲労
        'caution' : 上限の80%以上、またはコンテキストリスクあり
        'ok'      : それ以外

    Returns:
        dict: pitch_count_ratio, daily_limit, required_rest_days, rest_sufficient,
              context_flags(list), level
    """
    guideline = guideline_for_age(age_years)
    daily_limit = guideline.daily_max
    pitch_count_ratio = pitch_count_today / daily_limit if daily_limit > 0 else 0.0

    required_rest = required_rest_days(guideline, pitch_count_today)
    rest_sufficient = rest_days_since_last >= required_rest

    context_flags: list[str] = []
    if throws_year_round:
        context_flags.append("通年投球（休養期の確保を推奨）")
    if also_catcher:
        context_flags.append("捕手兼任（投球以外の送球負荷も加算）")
    if rapid_growth:
        context_flags.append("急成長期（骨端線が靭帯より弱い時期）")
    if prior_injury:
        context_flags.append("既往あり（再発リスク、専門家の確認を）")
    if fatigue_self_report == "high":
        context_flags.append("強い疲労の自己申告")
    elif fatigue_self_report == "moderate":
        context_flags.append("中程度の疲労の自己申告")

    over_limit = pitch_count_today > daily_limit
    rest_shortfall = not rest_sufficient
    high_fatigue = fatigue_self_report == "high"

    if over_limit or rest_shortfall or high_fatigue:
        level = "over"
    elif pitch_count_ratio >= 0.8 or context_flags:
        level = "caution"
    else:
        level = "ok"

    result = {
        "pitch_count_ratio": pitch_count_ratio,
        "daily_limit": daily_limit,
        "required_rest_days": required_rest,
        "rest_sufficient": rest_sufficient,
        "context_flags": context_flags,
        "level": level,
    }
    # 投げすぎ傾向（over/caution）のときだけ、公表済みの故障リスク豆知識を添える（検証済み辞書のみ）。
    lore = injury_lore_for_workload(level)
    if lore:
        result["injury_lore"] = lore
    return result


def _to_landmarks(raw: Optional[list]) -> Optional[list]:
    """[x,y,z?,visibility?] の数値配列列を内部ランドマーク（dict）列へ変換。

    未指定・空はイベント欠落（None）扱い。個々の欠損/不正要素は None（測れたフリをしない）。
    """
    if not raw:
        return None
    out: list = []
    for item in raw:
        if item is None or not isinstance(item, (list, tuple)) or len(item) < 2:
            out.append(None)
            continue
        try:
            x = float(item[0])
            y = float(item[1])
            z = float(item[2]) if len(item) > 2 else 0.0
        except (TypeError, ValueError):
            out.append(None)
            continue
        out.append({"x": x, "y": y, "z": z})
    return out


def analyze_form(
    handedness: Literal["right", "left"],
    age_years: float,
    capture_mode: Literal["sagittal", "rotation"] = "sagittal",
    foot_contact_landmarks: Optional[list] = None,
    release_landmarks: Optional[list] = None,
    body_height_normalized: Optional[float] = None,
) -> dict[str, Any]:
    """層B フォーム分析（Tier A 指標）。安全ゲート通過時のみエージェントが呼ぶ。

    接地(foot contact)・リリース(release)イベントのランドマークから、2Dで数値信頼できる
    Tier A 指標（体幹前傾/踏み出し膝屈曲FC/膝伸展release/ストライド長）を算出し、
    文献の理想レンジと照合する。測れない指標・イベント欠落は value=null（測れたフリをしない）。

    Args:
        handedness: 'right'（右投げ）/'left'（左投げ）。
        age_years: 年齢（歳）。15歳以上を adult norm、未満を youth norm に切替（理想レンジが変わる）。
        capture_mode: 'sagittal'（横）/'rotation'（正面）。Tier A は矢状面前提。
        foot_contact_landmarks: 接地フレームの [x,y,z?] 配列列（MediaPipe 33点、正規化 0〜1）。
        release_landmarks: リリースフレームの [x,y,z?] 配列列。
        body_height_normalized: 身長プロキシ（正規化）。未指定はフレームから推定（confidence=medium）。

    Returns:
        dict: metrics(list), age_category, capture_mode, handedness,
              measurable_count, total_metrics, trend_eligible(bool), notes(list)
    """
    age_category: Literal["youth", "adult"] = "adult" if age_years >= 15 else "youth"
    fc = _to_landmarks(foot_contact_landmarks)
    rel = _to_landmarks(release_landmarks)

    metrics = compute_tier_a_metrics(
        fc, rel, handedness, age_category, body_height_normalized
    )
    measurable = [m for m in metrics if m.get("value") is not None]

    notes: list[str] = []
    if capture_mode != "sagittal":
        notes.append(
            "Tier A 指標は矢状面（横）撮影前提です。rotation 映像では参考値として扱い、"
            "体の回転（早期開き等）は断定しないでください。"
        )
    if len(measurable) < len(metrics):
        notes.append(
            "一部の指標はイベント/ランドマーク欠落のため測定できませんでした"
            "（測れたフリはしません）。"
        )
    notes.append(
        "単発の計測値です。傾向やリスクの断定には5球以上の観察を推奨します。"
    )

    return {
        "metrics": metrics,
        "age_category": age_category,
        "capture_mode": capture_mode,
        "handedness": handedness,
        "measurable_count": len(measurable),
        "total_metrics": len(metrics),
        "trend_eligible": False,  # 単発解析。トレンド/リスク断定は5球以上（design §3.4）
        "notes": notes,
    }
