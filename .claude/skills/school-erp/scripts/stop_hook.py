#!/usr/bin/env python3
"""Claude Code Stop hook: before a turn ends, make sure the School ERP skill is updated.

Read-only. Asks once per turn (stop_hook_active prevents loops) and never blocks on errors.
"""
import json, os, sys

sys.dont_write_bytecode = True


def main():
    try:
        if json.load(sys.stdin).get("stop_hook_active"):
            return
        import sync
        if sync.recorded() == sync.fingerprint():
            return
    except Exception:
        return
    print(json.dumps({"decision": "block", "reason": (
        "Project code changed but the School ERP skill was not updated. Follow 'After every task' in "
        ".claude/skills/school-erp/SKILL.md: update any affected reference, then run "
        + ("python" if os.name == "nt" else "python3") + " .claude/skills/school-erp/scripts/sync.py --log \"what was done\" --pending \"what is left\" "
        "--tests \"what ran\". Report only what really happened.")}))


if __name__ == "__main__":
    main()
