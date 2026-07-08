"""投球障害の豆知識（検証済み・公表済みケースのみ）。

⚠️ 誠実性ガード（design.md v2 と整合）:
  - LLM に選手名を**自由生成させない**。ここに載る「本人/球団が公式発表し広く報道された
    公知ケース」だけをエージェントが引用してよい。実在人物の医療情報を扱うため、記憶で
    書かず必ず出典で裏取りしたもののみを収録する。
  - トーンは非医療断定・ポジティブ（多くが手術から復帰）。子供を怖がらせない。
  - 出す文脈は「投げすぎ傾向（workload=over/caution）」に限定。痛みが既にある安全 block 時は使わない。

肘UCL（トミー・ジョン手術）に絞る理由: 「受けて復帰した投手が多い」ことで有名で、
恐怖でなく「無理せず休めば大丈夫」という前向きな後押しに使える題材だから。

出典（2026-07-08 裏取り、複数の権威ソースで一致）:
  - 大谷翔平 2018/2023 トミー・ジョン手術: nippon.com/ja/in-depth/d00936, toyokeizai.net/articles/-/715974,
    olympics.com（2023 UCL 損傷）
  - ダルビッシュ有 2015 トミー・ジョン手術 → 2016 復帰: full-count.jp/2015/03/19/post8714, toyokeizai.net/articles/-/63255
  - 松坂大輔 2011 トミー・ジョン手術 → 2012 復帰: nikkei DGXNSSXKG0170, number.bunshun.jp/articles/-/850856
"""

from __future__ import annotations

from typing import Any, Optional

# 肘UCL（トミー・ジョン手術）を乗り越えて復帰した公表済みケース。
_ELBOW_UCL_CASES: list[dict[str, Any]] = [
    {"player": "大谷翔平", "year": 2018, "note": "トミー・ジョン手術を受けて復帰し、二刀流で活躍"},
    {"player": "ダルビッシュ有", "year": 2015, "note": "トミー・ジョン手術から翌年復帰"},
    {"player": "松坂大輔", "year": 2011, "note": "トミー・ジョン手術から約1年で復帰"},
]


def injury_lore_for_workload(level: str) -> Optional[dict[str, Any]]:
    """ワークロード過多（over/caution）のとき、肘の負担に関する公表済みケースを返す。

    それ以外（ok）の文脈では None（豆知識を出さない）。エージェントは返り値の cases に
    載っている選手だけを引用してよい（自由生成禁止）。
    """
    if level not in ("over", "caution"):
        return None
    return {
        "body_area": "肘（内側側副靭帯 / トミー・ジョン手術）",
        "framing": (
            "投げすぎは肘の靭帯に負担がかかりやすい。ただし手術から復帰したプロ投手も多く、"
            "悲観するより休養と投球数管理が大事。"
        ),
        "cases": _ELBOW_UCL_CASES,
        "usage": (
            "この cases に載っている選手だけを『知らんけど』的な軽いトーンで1人添えてよい。"
            "ここに無い選手名は絶対に出さない。医療的な断定もしない。痛みが既にある時は使わない。"
        ),
    }
