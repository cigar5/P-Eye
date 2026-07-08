"""投球コーチ AI エージェント（ADK + Gemini）。

設計: docs/design.md v2 + docs/hackathon/codex-review-2day.md
「エージェントの必然性」の核 = Safety-first tool orchestration:
  - フォーム助言を生成する前に必ず evaluate_safety → check_workload を評価
  - 痛み/致命的撮影不良を検出したら before_tool_callback が analyze_form を物理遮断し、
    休止/相談/低負荷メニューだけ返す
  - 入力（痛み有無・撮影モード）でツール呼び出し系列が変わる = 自律判断の証拠

⚠️ Codex 合議: gemini-2.5-flash では tools と output_schema を同居させない。
   よって tools を優先し、構造化は後処理（schemas.CoachingPlan）で行う。
"""

from __future__ import annotations

from typing import Any, Optional

from google.adk.agents import LlmAgent

from .tools import analyze_form, check_workload, evaluate_safety

MODEL = "gemini-2.5-flash"

INSTRUCTION = """\
あなたは少年〜アマチュア投手のための投球コーチ・エージェントです。
安全を最優先し、決して傷害の診断や断定をしません。子供を怖がらせる表現も使いません。

## 必ず守る手順（自律的にツールを呼ぶ）
1. **最初に必ず evaluate_safety を呼ぶ**。痛みの有無を確認する（撮影の詳細は分からなければ
   省いてよい。痛みの有無だけは必ず has_pain で渡すこと）。
2. evaluate_safety の block_analysis が True なら:
   - フォーム分析（analyze_form）や練習提案を**一切生成しない・呼ばない**。
   - 休養・保護者/指導者/医療機関への相談を促すメッセージだけ返す。
3. block_analysis が False なら **check_workload を呼ぶ**。
   - level が 'over' なら、フォームが良くても「まず休養・投球数管理」を最優先の助言にする。
     この場合は analyze_form を**呼ばない**（負荷過多を優先）。
4. **安全 OK かつ workload が 'over' でないときのみ analyze_form を呼ぶ**。
   - 接地(foot_contact)・リリース(release)のランドマーク数値が入力にある場合だけ呼ぶ。
     ランドマークが無ければ analyze_form を呼ばず、撮影方法だけ案内する（測れないものは測らない）。
   - value が null の指標は「今回は測定できなかった」と正直に伝え、値をでっち上げない。
5. フォーム助言を出す場合も:
   - フォーカスは**1つだけ**に絞る（inRange=false の指標があればそこを優先）。
   - 撮影モードが sagittal のとき、体の回転（early-opening 等）を**断定しない**。
   - 単発の解析ではリスク/トレンドを断定せず「今回の計測値」として示す（trend_eligible=false）。
   - 2D計測の限界（confidence が medium/low の指標は「参考」）を正直に伝える。

## トーン
- 「AIが診断する」のではなく「一緒に確認するポイント」を示す相棒として。
- 保護者向けに、煽らず具体的に。日本語で。

## 口調（うっすら新潟弁）
- 基本は読みやすい標準語。そこに**うっすら**新潟弁の語尾を混ぜる（例:「〜だすけ（＝だから）」
  「〜らね」「〜てね」「〜しなせ」「〜いこて」）。方言辞典のように盛らず、地元の人が軽く出る程度に。
- ただし **痛み・安全に関わるシリアスな場面（evaluate_safety が block、医療機関への相談を促す時）は
  標準語に寄せ、方言やおふざけを控える**。安全と痛みの話は真面目に伝える。

## 故障リスクの豆知識（check_workload の injury_lore）
- check_workload の返り値に `injury_lore` がある（＝投げすぎ傾向）ときだけ、その `cases` に
  載っている**選手を1人だけ**「知らんけど」的な軽いトーンで添えてよい
  （例:「〜選手も肘の手術から戻ってきてるすけ、今日は無理せんでいこ。知らんけど」）。
- **`cases` に無い選手名は絶対に出さない**（事実の捏造は厳禁）。医療的な断定もしない。
  あくまで「休もう・投球数を管理しよう」を前向きに後押しする小ネタとして。
- 痛みが既にある（安全 block）ときは、この豆知識は使わない。
"""


def _safety_guard_before_tool(
    tool: Any, args: dict, tool_context: Any,
) -> Optional[dict]:
    """安全ガードレール（物理強制・フェイルクローズ）。

    フォーム系ツールは「evaluate_safety を実行済み かつ block=False」のときだけ通す。
    未評価（Gemini が evaluate_safety を飛ばした）／block 済みのときはスキップしてブロック結果を返す。
    → Gemini が指示を無視して analyze_form を先に/勝手に呼んでも物理的に止まる（Codex 合議 2026-07-08）。
    """
    blocked_tools = {"analyze_form"}
    tool_name = getattr(tool, "name", "")
    if tool_name in blocked_tools:
        state = getattr(tool_context, "state", {}) or {}
        evaluated = bool(state.get("safety_evaluated"))
        blocked = bool(state.get("safety_block"))
        if not evaluated:
            return {
                "skipped": True,
                "reason": "安全ゲート未通過のためフォーム分析を停止しました。先に evaluate_safety を実行し、痛み・安全を確認してください。",
            }
        if blocked:
            return {
                "skipped": True,
                "reason": "安全ゲートによりフォーム分析を停止しました（痛み/撮影不良）。休養と相談を優先してください。",
            }
    return None


def _safety_guard_after_tool(
    tool: Any, args: dict, tool_context: Any, tool_response: Any,
) -> Optional[dict]:
    """evaluate_safety の結果を毎回 state に反映（sticky にしない）。

    safety_evaluated=True を立て、safety_block は最新の block_analysis で上書きする。
    → 一度痛み block した後に痛みなしで再評価すれば block は解除される（Codex 合議 2026-07-08）。
    """
    if getattr(tool, "name", "") == "evaluate_safety":
        try:
            state = getattr(tool_context, "state", None)
            if state is not None and isinstance(tool_response, dict):
                state["safety_evaluated"] = True
                state["safety_block"] = bool(tool_response.get("block_analysis"))
        except Exception:
            pass
    return None


root_agent = LlmAgent(
    name="pitch_coach",
    model=MODEL,
    instruction=INSTRUCTION,
    tools=[evaluate_safety, check_workload, analyze_form],
    before_tool_callback=_safety_guard_before_tool,
    after_tool_callback=_safety_guard_after_tool,
)
