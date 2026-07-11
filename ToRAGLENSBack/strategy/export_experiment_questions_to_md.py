"""
从实验结果 JSON 导出：用户总问题（root_goal）+ 每轮各策略检索问题（args.query_intent 等）到 Markdown。
用法（在 ToRAGLENSBack 目录下）:
  python strategy/export_experiment_questions_to_md.py
  python strategy/export_experiment_questions_to_md.py experiment_data/foo.json
默认读取 experiment_data/experiment_results_20260510_143645.json，输出到 strategy/ 下同 stem 的 .md
"""
from __future__ import annotations

import json
import os
import re
import sys
from typing import Any, Dict, List, Optional


HERE = os.path.dirname(os.path.abspath(__file__))
BACK_ROOT = os.path.dirname(HERE)
DEFAULT_JSON = os.path.join(BACK_ROOT, "experiment_data", "experiment_results_20260514_173448.json")


def _is_tombstone(qr: Dict[str, Any]) -> bool:
    op = qr.get("orchestrator_plan") if isinstance(qr, dict) else None
    if not isinstance(op, dict):
        return False
    gp = op.get("grid_pos")
    if not isinstance(gp, list) or len(gp) < 2:
        return False
    try:
        return int(gp[0]) == 0 and int(gp[1]) == 0
    except (TypeError, ValueError):
        return False


def _strategy_question_from_plan(op: Dict[str, Any]) -> str:
    """与前端策略卡展示类似：语义/精确检索取 query_intent 等；metadata 取 paper_id 或 keywords。"""
    if not isinstance(op, dict):
        return ""
    args = op.get("args") if isinstance(op.get("args"), dict) else {}
    tool = str(op.get("tool_name") or "").strip()

    if tool == "strategy_metadata_search":
        pid = args.get("paper_id")
        if pid is not None and str(pid).strip():
            return f"paper_id: {str(pid).strip()}"
        kw = args.get("keywords")
        if isinstance(kw, list) and kw:
            return ", ".join(str(x).strip() for x in kw if x is not None and str(x).strip())
        if kw is not None and str(kw).strip():
            return str(kw).strip()

    for key in ("query_intent", "query", "user_question", "userQuery", "search_query"):
        v = args.get(key)
        if v is not None and str(v).strip():
            return str(v).strip()
    return ""


def _iter_sessions(doc: Dict[str, Any]) -> List[Dict[str, Any]]:
    if isinstance(doc.get("sessions"), list):
        return [s for s in doc["sessions"] if isinstance(s, dict)]
    return [doc]


def export_to_markdown(doc: Dict[str, Any]) -> str:
    lines: List[str] = []
    sessions = _iter_sessions(doc)
    for si, sess in enumerate(sessions):
        sid = str(sess.get("session_id") or "").strip() or "(no session_id)"
        goal = str(sess.get("root_goal") or "").strip() or "(no root_goal)"
        lines.append(f"## Session {si + 1}")
        lines.append("")
        lines.append(f"- **session_id**: `{sid}`")
        lines.append("")
        lines.append("### 用户问题（root_goal）")
        lines.append("")
        lines.append(goal)
        lines.append("")

        iterations = sess.get("iterations") if isinstance(sess.get("iterations"), list) else []
        for it in sorted(
            iterations,
            key=lambda x: (int(x.get("round_number") or 0) if isinstance(x, dict) else 0),
        ):
            if not isinstance(it, dict):
                continue
            rn = it.get("round_number")
            lines.append(f"### Round {rn}")
            lines.append("")
            qrs = it.get("query_results") if isinstance(it.get("query_results"), list) else []
            for qi, qr in enumerate(qrs):
                if not isinstance(qr, dict) or _is_tombstone(qr):
                    continue
                op = qr.get("orchestrator_plan")
                if not isinstance(op, dict):
                    continue
                tool = str(op.get("tool_name") or "").strip() or "(unknown tool)"
                qtext = _strategy_question_from_plan(op)
                gp = op.get("grid_pos")
                gp_s = ""
                if isinstance(gp, list) and len(gp) >= 2:
                    gp_s = f", grid_pos [{gp[0]}, {gp[1]}]"
                lines.append(f"#### 策略 {qi + 1} — `{tool}`{gp_s}")
                lines.append("")
                lines.append(qtext if qtext else "_(无检索问句 / 空 args)_")
                lines.append("")
        lines.append("---")
        lines.append("")
    while lines and lines[-1] in ("", "---"):
        lines.pop()
    if lines and lines[-1] == "---":
        lines.pop()
    return "\n".join(lines) + "\n"


def main() -> None:
    in_path = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else DEFAULT_JSON)
    if not os.path.isfile(in_path):
        print(f"找不到文件: {in_path}", file=sys.stderr)
        sys.exit(1)

    with open(in_path, "r", encoding="utf-8") as f:
        doc = json.load(f)
    if not isinstance(doc, dict):
        print("JSON 根节点不是对象", file=sys.stderr)
        sys.exit(1)

    md = export_to_markdown(doc)
    base = os.path.splitext(os.path.basename(in_path))[0]
    safe = re.sub(r"[^\w\-.]+", "_", base).strip("_") or "experiment"
    out_path = os.path.join(HERE, f"{safe}_questions.md")

    with open(out_path, "w", encoding="utf-8") as f:
        f.write(f"# 实验问题导出\n\n来源: `{os.path.basename(in_path)}`\n\n")
        f.write(md)
    print(f"已写入: {out_path}")


if __name__ == "__main__":
    main()
