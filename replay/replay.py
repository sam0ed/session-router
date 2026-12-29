import glob
import json
import os
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROMPTS = (ROOT / "plugin/hooks/prompts.ts").read_text(encoding="utf-8")
TRANSCRIPTS = os.path.expanduser("~/.claude/projects")
METADATA = os.path.expanduser("~/Library/Application Support/Claude/claude-code-sessions")
WORKERS = 10
CALL_TIMEOUT = 60
CHANGED = {
    "9395f28b": [18, 94, 98, 112, 126, 130, 133, 149, 151, 154, 164, 166, 168, 182, 190],
    "cf1ca686": [96, 170, 172, 196, 202, 204],
    "5a15bcce": [10, 12],
}
SAME = {
    "9395f28b": [56, 72, 92],
    "cf1ca686": [33, 102, 194, 229],
    "bed611c4": [74, 158, 195, 220, 277, 283, 332, 405, 437, 559, 590, 763, 823, 845, 849, 898, 903, 907],
}
NOTICE = re.compile(r"(?s)<(system-reminder|ide_[a-z_]+|command-[a-z]+|local-command[a-z-]*|task-notification|ci-monitor-event)>.*?</\1>|<!--.*?-->")
SKIPPED_STARTS = ("This session is being continued", "Tool loaded", "[Request interrupted", "Caveat:")


def system_prompt(name):
    return re.search(rf"{name} = `(.*?)`", PROMPTS, re.S).group(1)


def text_of(event):
    content = (event.get("message") or {}).get("content")
    if isinstance(content, list):
        content = "\n".join(block.get("text", "") for block in content if block.get("type") == "text")
    return NOTICE.sub("", content or "").strip()


def load(session):
    rows = []
    for line in open(glob.glob(f"{TRANSCRIPTS}/*/{session}*.jsonl")[0], encoding="utf-8"):
        if '"tool_result"' in line or ('"type":"user"' not in line and '"type":"assistant"' not in line):
            continue
        event = json.loads(line)
        if event.get("isMeta") or event.get("isCompactSummary") or event.get("isSidechain"):
            continue
        text = text_of(event)
        if text and "[SYSTEM NOTIFICATION" not in text and not text.startswith(SKIPPED_STARTS):
            rows.append((event["type"], event.get("timestamp", ""), text))
    return rows


def titles():
    found = {}
    for path in glob.glob(f"{METADATA}/**/local_*.json", recursive=True):
        data = json.load(open(path, encoding="utf-8"))
        found[data.get("cliSessionId", "")] = data.get("title", "")
    return found


def ask(model, system, prompt):
    command = ["claude", "-p", "--model", model, "--no-session-persistence", "--strict-mcp-config", "--setting-sources", "", "--tools", "", "--system-prompt", system]
    reply = subprocess.run(command, input=prompt, capture_output=True, text=True, timeout=CALL_TIMEOUT)
    return json.loads(re.search(r"\{.*\}", reply.stdout, re.S).group(0))


def flat(text, limit):
    return " ".join(text.split())[:limit]


def routing_prompt(rows, text):
    typed = [body for role, _, body in rows if role == "user"]
    last = max((index for index, row in enumerate(rows) if row[0] == "user"), default=-1)
    reply = "\n\n".join(body for _, _, body in rows[last + 1:])
    history = "\n".join(f"- {body}" for body in typed) or "(none)"
    return (f"EVERYTHING THE PERSON WROTE IN THIS SESSION:\n{history}\n\nTHE ASSISTANT'S LATEST REPLY:\n{reply or '(none)'}"
            f"\n\nNEW MESSAGE:\n{text}")


def judge(job):
    session, index, rows, title = job
    opening = next(body for role, _, body in rows if role == "user")
    topic = f"SESSION TOPIC\ntitle: {title or '(none)'}\nopened with: {opening}\nkept here by the person: (none)"
    return session, index, rows[index][2], ask("sonnet", system_prompt("CHECK_SYSTEM"), f"{topic}\n\n{routing_prompt(rows[:index], rows[index][2])}")


def report(results):
    for session, index, text, checked in results:
        expected = index in CHANGED.get(session, [])
        offered = checked["place"] == "matter"
        print("OK " if expected == offered else "BAD", session, index, "|", checked["place"], checked["name"], "|", flat(text, 90))


def main():
    names = titles()
    rows = {session: load(session) for session in {**CHANGED, **SAME}}
    title_of = {session: next((title for key, title in names.items() if key.startswith(session)), "") for session in rows}
    jobs = [(session, index, rows[session], title_of[session]) for group in (CHANGED, SAME) for session, picks in group.items() for index in picks]
    with ThreadPoolExecutor(WORKERS) as pool:
        report(list(pool.map(judge, jobs)))


if __name__ == "__main__":
    sys.exit(main())
