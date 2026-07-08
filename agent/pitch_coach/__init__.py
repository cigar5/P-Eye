"""pitch_coach — ADK エージェントパッケージ。

ADK 規約: `adk run` / `adk deploy cloud_run` は root_agent を探す。
"""

from .agent import root_agent

__all__ = ["root_agent"]
