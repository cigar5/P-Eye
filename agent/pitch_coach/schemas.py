"""コーチング出力の Pydantic スキーマ（構造化・後処理用）。

⚠️ Codex 合議（2026-07-08）: gemini-2.5-flash は tools と output_schema の同居が不安定。
よって root_agent には output_schema を付けず（tools を優先）、
必要に応じてこのスキーマで**後処理 validate/repair** する方針。
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class CoachingPlan(BaseModel):
    """エージェントの最終コーチング計画（安全優先・非医療・単発は断定しない）。"""

    safety_status: Literal["ok", "blocked"] = Field(
        description="安全ゲートの結果。blocked なら休養/相談を最優先し、フォーム助言は出さない",
    )
    workload_status: Literal["ok", "caution", "over", "unknown"] = Field(
        default="unknown",
        description="Pitch Smart ワークロード状態。over ならフォームが良くてもワークロードを最優先",
    )
    headline: str = Field(description="保護者/選手向けの一文メッセージ（煽らない・断定しない）")
    focus_cue: str | None = Field(
        default=None,
        description="今回のフォーカス（1つに絞る）。安全 block 時や測定不能時は None",
    )
    disclaimers: list[str] = Field(
        default_factory=list,
        description="限界の明示（単発計測/2D信頼度/fixture-calibrated 等）",
    )
