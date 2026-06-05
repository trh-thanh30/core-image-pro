#!/usr/bin/env python3
"""
Continuous Evaluation — chạy evaluation định kỳ và ghi log trend.
Chạy: python eval/watch_eval.py --interval 60   (chạy mỗi 60 giây)
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import time
from pathlib import Path

EVAL_SCRIPT = Path(__file__).parent / "run_eval.py"
TREND_LOG = Path(__file__).parent / "results" / "trend.jsonl"


def run_once(api: str) -> int:
    """Chạy evaluation, trả về exit code."""
    result = subprocess.run(
        [sys.executable, str(EVAL_SCRIPT), "--api", api],
        capture_output=False,
    )
    return result.returncode


def main():
    parser = argparse.ArgumentParser(description="Continuous evaluation watcher")
    parser.add_argument("--api", default="http://localhost:8000")
    parser.add_argument("--interval", type=int, default=120, help="Interval in seconds")
    parser.add_argument("--rounds", type=int, default=0, help="0 = vô hạn")
    args = parser.parse_args()

    TREND_LOG.parent.mkdir(parents=True, exist_ok=True)
    count = 0

    print(f"👁️  Watch mode: chạy eval mỗi {args.interval}s | API: {args.api}")
    print("    Ctrl+C để dừng.\n")

    try:
        while True:
            count += 1
            print(f"\n{'─'*50}")
            print(f"  🔄 Round #{count} — {time.strftime('%H:%M:%S')}")
            print(f"{'─'*50}")
            exit_code = run_once(args.api)
            status = "✅ PASS" if exit_code == 0 else "❌ FAIL"
            print(f"  Kết quả round #{count}: {status}")

            if args.rounds > 0 and count >= args.rounds:
                break

            print(f"  ⏳ Chờ {args.interval}s...\n")
            time.sleep(args.interval)

    except KeyboardInterrupt:
        print("\n\nĐã dừng watch mode.")


if __name__ == "__main__":
    main()
