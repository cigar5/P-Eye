"""TS→Python 移植の parity テスト。

TS 側 (tests/workloadScore.test.ts, tests/safetyGate.test.ts) と同じケースを再現し、
移植 drift（数値の食い違い）を防ぐ。pytest で実行。
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pitch_coach.form_metrics import (  # noqa: E402
    LM,
    compute_tier_a_metrics,
    lead_knee_flexion,
    stride_length_percent,
    trunk_forward_tilt,
)
from pitch_coach.pitch_smart import guideline_for_age, required_rest_days  # noqa: E402
from pitch_coach.tools import analyze_form, check_workload, evaluate_safety  # noqa: E402


# ── Pitch Smart マトリクス（TS: workloadScore.test.ts と一致） ──

def test_guideline_for_age():
    assert guideline_for_age(10).daily_max == 75
    assert guideline_for_age(12).daily_max == 85
    assert guideline_for_age(5).daily_max == 50   # 範囲外年少→最小
    assert guideline_for_age(30).daily_max == 120  # 範囲外年長→最大


def test_required_rest_days():
    g10 = guideline_for_age(10)
    assert required_rest_days(g10, 20) == 0
    assert required_rest_days(g10, 21) == 1   # 境界
    assert required_rest_days(g10, 66) == 4   # 最大
    g18 = guideline_for_age(18)
    assert required_rest_days(g18, 30) == 0
    assert required_rest_days(g18, 31) == 1
    assert required_rest_days(guideline_for_age(20), 106) == 5  # 最上位
    assert required_rest_days(g10, 0) == 0


# ── ワークロード level 判定（TS と一致） ──

def _wl(**kw):
    base = dict(age_years=10, pitch_count_today=0, rest_days_since_last=7)
    base.update(kw)
    return check_workload(**base)


def test_workload_levels():
    assert _wl(pitch_count_today=30, rest_days_since_last=7)["level"] == "ok"
    assert _wl(age_years=10, pitch_count_today=80)["level"] == "over"       # 上限超過
    r = _wl(pitch_count_today=60, rest_days_since_last=1)                    # 休養不足
    assert r["required_rest_days"] == 3
    assert r["rest_sufficient"] is False
    assert r["level"] == "over"
    assert _wl(pitch_count_today=62, rest_days_since_last=7)["level"] == "caution"  # 80%以上
    assert _wl(pitch_count_today=10, fatigue_self_report="high")["level"] == "over"  # 強疲労


def test_workload_context_flags():
    r = _wl(pitch_count_today=20, throws_year_round=True, prior_injury=True)
    assert len(r["context_flags"]) >= 2
    assert r["level"] != "ok"


def test_workload_ratio():
    r = check_workload(age_years=12, pitch_count_today=85, rest_days_since_last=7)
    assert r["daily_limit"] == 85
    assert abs(r["pitch_count_ratio"] - 1.0) < 1e-9


# ── 故障リスク豆知識（injury_lore、検証済み辞書のみ・over/caution 限定） ──

def test_workload_injury_lore_attached_on_over():
    r = check_workload(age_years=12, pitch_count_today=95, rest_days_since_last=1)  # over
    assert r["level"] == "over"
    assert "injury_lore" in r
    players = [c["player"] for c in r["injury_lore"]["cases"]]
    assert "大谷翔平" in players  # 辞書からの公表済みケース


def test_workload_injury_lore_attached_on_caution():
    r = _wl(pitch_count_today=62, rest_days_since_last=7)  # caution（80%以上）
    assert r["level"] == "caution"
    assert "injury_lore" in r


def test_workload_no_lore_when_ok():
    r = _wl(pitch_count_today=30, rest_days_since_last=7)  # ok
    assert r["level"] == "ok"
    assert "injury_lore" not in r


# ── 安全ゲート（TS: safetyGate.test.ts と一致） ──

def _good_capture(**kw):
    base = dict(
        camera_mode="sagittal", fps=120, full_body_in_frame=True,
        front_leg_camera_side=True, mean_landmark_visibility=0.9,
        motion_blur_suspected=False,
    )
    base.update(kw)
    return base


def test_capture_quality():
    assert evaluate_safety(has_pain=False, **_good_capture())["capture_quality"]["passed"] is True
    assert evaluate_safety(has_pain=False, **_good_capture(full_body_in_frame=False))["capture_quality"]["passed"] is False
    assert evaluate_safety(has_pain=False, **_good_capture(mean_landmark_visibility=0.4))["capture_quality"]["passed"] is False
    assert evaluate_safety(has_pain=False, **_good_capture(fps=15))["capture_quality"]["passed"] is False
    # 踏み出し脚反対側 / ブラーは警告だが致命でない
    assert evaluate_safety(has_pain=False, **_good_capture(front_leg_camera_side=False))["capture_quality"]["passed"] is True
    assert evaluate_safety(has_pain=False, **_good_capture(motion_blur_suspected=True))["capture_quality"]["passed"] is True


def test_safety_gate_pain_overrides():
    # 痛みなし・良好 → block しない
    assert evaluate_safety(has_pain=False, **_good_capture())["block_analysis"] is False
    # 痛みあり → block（撮影良好でもオーバーライド）
    r = evaluate_safety(has_pain=True, pain_detail="肘の内側", **_good_capture())
    assert r["block_analysis"] is True
    assert "休養" in r["reason"]
    assert "肘の内側" in r["reason"]
    # 痛みは撮影品質より優先
    r2 = evaluate_safety(has_pain=True, **_good_capture(fps=10))
    assert r2["block_analysis"] is True
    assert "痛み" in r2["reason"]
    # 痛みなし・品質不合格 → block
    r3 = evaluate_safety(has_pain=False, **_good_capture(full_body_in_frame=False))
    assert r3["block_analysis"] is True
    assert "撮影品質" in r3["reason"]


def test_safety_no_medical_alarm_language():
    r = evaluate_safety(has_pain=True, **_good_capture())
    assert ("相談" in r["reason"]) or ("休養" in r["reason"])
    assert "診断" not in r["reason"]


# ── 撮影パラメータ任意化（Day2、痛み block の堅牢化） ──

def test_evaluate_safety_minimal_pain_blocks():
    # 撮影パラメータを全省略・痛みのみ渡す最小形 → 確実に block
    r = evaluate_safety(has_pain=True)
    assert r["block_analysis"] is True
    assert "休養" in r["reason"]


def test_evaluate_safety_minimal_pain_detail():
    r = evaluate_safety(has_pain=True, pain_detail="肩の後ろ")
    assert r["block_analysis"] is True
    assert "肩の後ろ" in r["reason"]


def test_evaluate_safety_minimal_no_pain_ok():
    # 撮影パラメータ全省略・痛みなし → block しない（default=撮影良好）
    r = evaluate_safety(has_pain=False)
    assert r["block_analysis"] is False
    assert r["capture_quality"]["passed"] is True


def test_evaluate_safety_explicit_bad_capture_blocks():
    # 悪い撮影値が明示された時だけ撮影 block が発火する
    r = evaluate_safety(has_pain=False, full_body_in_frame=False)
    assert r["block_analysis"] is True
    assert "撮影品質" in r["reason"]


# ── Tier A 幾何（TS: tierA.test.ts の合成フレームと一致） ──

def _lm(overrides, n=33):
    """dict ランドマーク列（form_metrics 直接テスト用）。"""
    lms = [{"x": 0.5, "y": 0.5, "z": 0.0} for _ in range(n)]
    for idx, (x, y) in overrides.items():
        lms[idx] = {"x": x, "y": y, "z": 0.0}
    return lms


def _arr(overrides, n=33):
    """[x,y,z] 配列列（analyze_form 統合テスト用）。"""
    lms = [[0.5, 0.5, 0.0] for _ in range(n)]
    for idx, (x, y) in overrides.items():
        lms[idx] = [x, y, 0.0]
    return lms


def test_trunk_forward_tilt_upright():
    lms = _lm({
        LM["LEFT_HIP"]: (0.45, 0.6), LM["RIGHT_HIP"]: (0.55, 0.6),
        LM["LEFT_SHOULDER"]: (0.45, 0.3), LM["RIGHT_SHOULDER"]: (0.55, 0.3),
    })
    assert trunk_forward_tilt(lms) < 5


def test_trunk_forward_tilt_45deg():
    lms = _lm({
        LM["LEFT_HIP"]: (0.45, 0.6), LM["RIGHT_HIP"]: (0.55, 0.6),
        LM["LEFT_SHOULDER"]: (0.65, 0.4), LM["RIGHT_SHOULDER"]: (0.75, 0.4),
    })
    t = trunk_forward_tilt(lms)
    assert 40 < t < 50


def test_trunk_forward_tilt_missing():
    lms = _lm({})
    lms[LM["LEFT_HIP"]] = None
    assert trunk_forward_tilt(lms) is None


def test_lead_knee_flexion_extended():
    lms = _lm({LM["LEFT_HIP"]: (0.5, 0.4), LM["LEFT_KNEE"]: (0.5, 0.6), LM["LEFT_ANKLE"]: (0.5, 0.8)})
    assert lead_knee_flexion(lms, "right") < 5


def test_lead_knee_flexion_90deg():
    lms = _lm({LM["LEFT_HIP"]: (0.5, 0.4), LM["LEFT_KNEE"]: (0.5, 0.6), LM["LEFT_ANKLE"]: (0.7, 0.6)})
    f = lead_knee_flexion(lms, "right")
    assert 85 < f < 95


def test_stride_length_percent():
    lms = _lm({LM["LEFT_ANKLE"]: (0.2, 0.8), LM["RIGHT_ANKLE"]: (0.7, 0.8)})
    assert abs(stride_length_percent(lms, "right", 1.0) - 50) < 0.5


def test_stride_length_zero_height():
    lms = _lm({LM["LEFT_ANKLE"]: (0.2, 0.8), LM["RIGHT_ANKLE"]: (0.7, 0.8)})
    assert stride_length_percent(lms, "right", 0) is None


# ── computeTierAMetrics 統合（TS: tierA.test.ts describe と一致） ──

_FC = _lm({
    LM["LEFT_HIP"]: (0.45, 0.5), LM["RIGHT_HIP"]: (0.55, 0.5),
    LM["LEFT_KNEE"]: (0.45, 0.68), LM["LEFT_ANKLE"]: (0.55, 0.85),
    LM["RIGHT_ANKLE"]: (0.75, 0.85), LM["NOSE"]: (0.5, 0.2),
})
_REL = _lm({
    LM["LEFT_HIP"]: (0.45, 0.55), LM["RIGHT_HIP"]: (0.55, 0.55),
    LM["LEFT_SHOULDER"]: (0.6, 0.35), LM["RIGHT_SHOULDER"]: (0.7, 0.35),
    LM["LEFT_KNEE"]: (0.5, 0.72), LM["LEFT_ANKLE"]: (0.5, 0.9),
})


def test_compute_tier_a_all_events():
    r = compute_tier_a_metrics(_FC, _REL, "right", "youth")
    assert len(r) == 4
    tilt = next(m for m in r if m["key"] == "trunkForwardTilt")
    assert tilt["confidence"] == "high"
    assert tilt["value"] is not None


def test_compute_tier_a_missing_event_suppressed():
    r = compute_tier_a_metrics(None, _REL, "right", "youth")
    knee = next(m for m in r if m["key"] == "leadKneeFlexionFC")
    assert knee["value"] is None
    assert knee["confidence"] == "suppressed"


def test_compute_tier_a_stride_estimate_medium():
    r = compute_tier_a_metrics(_FC, _REL, "right", "youth")
    stride = next(m for m in r if m["key"] == "strideLength")
    assert stride["confidence"] == "medium"
    assert "キャリブレーション" in stride.get("display_note", "")


def test_compute_tier_a_youth_adult_range_switch():
    y = next(m for m in compute_tier_a_metrics(_FC, _REL, "right", "youth") if m["key"] == "strideLength")
    a = next(m for m in compute_tier_a_metrics(_FC, _REL, "right", "adult") if m["key"] == "strideLength")
    assert y["ideal_range"]["min"] < a["ideal_range"]["min"]
    assert "youth" in y["ideal_range"]["source"]


def test_compute_tier_a_body_height_given_high():
    # 身長プロキシを明示 → confidence=high（推定でない）
    r = compute_tier_a_metrics(_FC, _REL, "right", "youth", body_height_normalized=0.65)
    stride = next(m for m in r if m["key"] == "strideLength")
    assert stride["confidence"] == "high"
    assert "display_note" not in stride


# ── analyze_form ツール（数値配列入力 → age 切替・null 正直化） ──

def _fc_arr():
    return _arr({
        LM["LEFT_HIP"]: (0.45, 0.5), LM["RIGHT_HIP"]: (0.55, 0.5),
        LM["LEFT_KNEE"]: (0.45, 0.68), LM["LEFT_ANKLE"]: (0.55, 0.85),
        LM["RIGHT_ANKLE"]: (0.75, 0.85), LM["NOSE"]: (0.5, 0.2),
    })


def _rel_arr():
    return _arr({
        LM["LEFT_HIP"]: (0.45, 0.55), LM["RIGHT_HIP"]: (0.55, 0.55),
        LM["LEFT_SHOULDER"]: (0.6, 0.35), LM["RIGHT_SHOULDER"]: (0.7, 0.35),
        LM["LEFT_KNEE"]: (0.5, 0.72), LM["LEFT_ANKLE"]: (0.5, 0.9),
    })


def test_analyze_form_good_youth():
    out = analyze_form(
        handedness="right", age_years=12,
        foot_contact_landmarks=_fc_arr(), release_landmarks=_rel_arr(),
    )
    assert out["age_category"] == "youth"
    assert out["total_metrics"] == 4
    assert out["measurable_count"] == 4
    assert out["trend_eligible"] is False


def test_analyze_form_age_category_adult():
    out = analyze_form(handedness="right", age_years=16, foot_contact_landmarks=_fc_arr(), release_landmarks=_rel_arr())
    assert out["age_category"] == "adult"


def test_analyze_form_no_landmarks_all_null():
    # ランドマーク無し → 全指標 null（測れたフリをしない）
    out = analyze_form(handedness="right", age_years=12)
    assert out["measurable_count"] == 0
    assert all(m["value"] is None for m in out["metrics"])
    assert any("測れた" in n for n in out["notes"])


def test_analyze_form_rotation_note():
    out = analyze_form(handedness="right", age_years=12, capture_mode="rotation",
                       foot_contact_landmarks=_fc_arr(), release_landmarks=_rel_arr())
    assert any("矢状面" in n for n in out["notes"])


# ── 安全ガード callback（フェイルクローズ + 非 sticky、Codex 合議 2026-07-08） ──

from types import SimpleNamespace  # noqa: E402

from pitch_coach.agent import (  # noqa: E402
    _safety_guard_after_tool,
    _safety_guard_before_tool,
)


def _tool(name):
    return SimpleNamespace(name=name)


def _ctx(state):
    return SimpleNamespace(state=state)


def test_guard_blocks_analyze_form_when_not_evaluated():
    # 安全ゲート未評価で analyze_form → フェイルクローズで遮断
    r = _safety_guard_before_tool(_tool("analyze_form"), {}, _ctx({}))
    assert r is not None and r["skipped"] is True
    assert "未通過" in r["reason"]


def test_guard_allows_analyze_form_after_safe_pass():
    st: dict = {}
    _safety_guard_after_tool(_tool("evaluate_safety"), {}, _ctx(st), {"block_analysis": False})
    assert st["safety_evaluated"] is True
    assert st["safety_block"] is False
    assert _safety_guard_before_tool(_tool("analyze_form"), {}, _ctx(st)) is None  # 通過


def test_guard_blocks_analyze_form_after_pain_block():
    st: dict = {}
    _safety_guard_after_tool(_tool("evaluate_safety"), {}, _ctx(st), {"block_analysis": True})
    assert st["safety_block"] is True
    r = _safety_guard_before_tool(_tool("analyze_form"), {}, _ctx(st))
    assert r is not None and r["skipped"] is True


def test_guard_flag_not_sticky_across_reevaluation():
    st: dict = {}
    _safety_guard_after_tool(_tool("evaluate_safety"), {}, _ctx(st), {"block_analysis": True})
    assert st["safety_block"] is True
    # 再評価で痛みなし → block 解除（sticky でない）
    _safety_guard_after_tool(_tool("evaluate_safety"), {}, _ctx(st), {"block_analysis": False})
    assert st["safety_block"] is False
    assert _safety_guard_before_tool(_tool("analyze_form"), {}, _ctx(st)) is None
