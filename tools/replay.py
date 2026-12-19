"""Replay selected official scenarios with sanitized application traces.

Examples:
  python tools/replay.py --ids A1,D1,D3 --out eval/replay_trace.jsonl
  python tools/replay.py --failed-from eval/rerun_2026-12-19_answers.jsonl --out eval/replay_trace.jsonl

The evaluator key is used only by this offline CLI to select failed scenarios.
It is never imported by or passed to the application. Prompts, API keys and raw
model outputs are never written to the trace.
"""
import argparse
import json
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def jsonl(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def main():
    parser = argparse.ArgumentParser(description="Replay failed RAGnarök questions with a sanitized trace.")
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--ids", help="comma-separated scenario IDs, for example A1,D1,F1")
    source.add_argument("--failed-from", type=Path, help="prior runner answers JSONL; replay only scenarios the official scorer marks failed")
    parser.add_argument("--out", required=True, type=Path, help="new JSONL trace artifact; existing files are not overwritten")
    parser.add_argument("--provider-timeout", type=float, default=5.0, help="per-provider timeout in replay mode (default: 5 seconds)")
    parser.add_argument("--total-timeout", type=float, default=18.0, help="provider-chain timeout per question in replay mode (default: 18 seconds)")
    args = parser.parse_args()
    if args.provider_timeout <= 0 or args.total_timeout <= 0:
        parser.error("timeouts must be positive")
    out_path = (ROOT / args.out).resolve() if not args.out.is_absolute() else args.out.resolve()
    if out_path.exists():
        parser.error(f"refusing to overwrite {out_path}")

    questions = jsonl(ROOT / "scenarios/questions.jsonl")
    key_rows = jsonl(ROOT / "scenarios/key.jsonl")
    prior_reasons = {}
    if args.ids:
        selected_scenarios = {part.strip() for part in args.ids.split(",") if part.strip()}
        if not selected_scenarios:
            parser.error("--ids needs at least one scenario ID")
    else:
        previous_answers = jsonl(args.failed_from if args.failed_from.is_absolute() else ROOT / args.failed_from)
        sys.path.insert(0, str(ROOT / "tools"))
        from score import score
        _, scored_rows = score(key_rows, previous_answers)
        failed = [row for row in scored_rows if not row["handled"]]
        selected_scenarios = {row["id"] for row in failed}
        prior_reasons = {row["id"]: row["reason"] for row in failed}
        if not selected_scenarios:
            print("The official scorer found no failed scenarios to replay.")
            return 0

    available = {str(q.get("scenario", q["id"])) for q in questions}
    unknown = sorted(selected_scenarios - available)
    if unknown:
        parser.error("unknown scenario IDs: " + ", ".join(unknown))

    chosen = [q for q in questions if str(q.get("scenario", q["id"])) in selected_scenarios]
    # Keep every request sharing a selected conversation, in original file order,
    # so multi-turn failures replay with the same preceding context.
    conversations = {q.get("conversation_id") for q in chosen if q.get("conversation_id")}
    selected_questions = [q for q in questions if q in chosen or q.get("conversation_id") in conversations]

    os.environ["REPLAY_PROVIDER_TIMEOUT_SECONDS"] = str(args.provider_timeout)
    os.environ["REPLAY_TOTAL_TIMEOUT_SECONDS"] = str(args.total_timeout)
    sys.path.insert(0, str(ROOT / "app"))
    import app as service

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("x", encoding="utf-8") as out:
        for index, question in enumerate(selected_questions, 1):
            started = time.monotonic()
            request = service.Ask(
                question=question["question"],
                user=question.get("user", {}),
                conversation_id=question.get("conversation_id"),
            )
            with service.capture_replay_trace() as events:
                try:
                    response = service.ask(request)
                    error = None
                except Exception as exc:
                    response = None
                    error = type(exc).__name__
                    events.append({"event": "replay_exception", "error_type": error})
            scenario = str(question.get("scenario", question["id"]))
            row = {
                "scenario": scenario,
                "id": question["id"],
                "prior_scorer_failure": prior_reasons.get(scenario),
                "role": question.get("user", {}).get("role"),
                "question": question["question"],
                "latency_ms": round((time.monotonic() - started) * 1000),
                "response": response,
                "error": error,
                "trace": events,
            }
            out.write(json.dumps(row, ensure_ascii=False) + "\n")
            out.flush()
            print(f"{index}/{len(selected_questions)} {scenario}/{question['id']} {row['latency_ms']} ms", flush=True)

    replay_rows = jsonl(out_path)
    selected_question_ids = {row["id"] for row in replay_rows}
    sys.path.insert(0, str(ROOT / "tools"))
    from score import score
    summary, scored_rows = score(
        [row for row in key_rows if row["id"] in selected_question_ids],
        replay_rows,
    )
    print(f"Replay score: {summary['points']} of {summary['points_checked']} points; "
          f"{summary['scenarios_handled']} of {summary['scenarios_checked']} selected scenarios handled.")
    for row in scored_rows:
        print(f"{row['id']}: {'PASS' if row['handled'] else 'FAIL'} — {row['reason']}")
    print(f"Replayed {len(selected_questions)} questions; trace saved to {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
