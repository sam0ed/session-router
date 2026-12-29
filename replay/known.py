import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import replay

SCRATCH = json.load(open(sys.argv[1], encoding="utf-8"))
HOOKS = replay.ROOT / "plugin/hooks"
WORKERS = 14
OFFERED = 2
OWN = "a7842b84"


def everything_typed():
    command = f"/opt/homebrew/bin/rg --json --max-depth 2 -g '*.jsonl' '\"kind\":\"human\"|\"promptSource\":\"sdk\"' {replay.TRANSCRIPTS}"
    said = []
    for line in subprocess.run(command, shell=True, capture_output=True, text=True).stdout.splitlines():
        match = json.loads(line)
        if match["type"] != "match":
            continue
        event = json.loads(match["data"]["lines"]["text"])
        text = replay.text_of(event)
        if event["type"] == "user" and text and not event.get("isMeta"):
            said.append((match["data"]["path"]["text"].split("/")[-1].removesuffix(".jsonl"), event["timestamp"][:10], text))
    return said


def find(question, said, names):
    prompt = f"SESSION TOPIC\n(the session is empty)\n\n{replay.routing_prompt([], question['q'])}"
    checked = replay.ask("sonnet", replay.system_prompt("CHECK_SYSTEM"), prompt)
    if checked["place"] != "matter":
        return question, checked["place"], []
    pattern = re.compile("|".join(map(re.escape, checked["words"])), re.I)
    found = {}
    for session, day, text in said:
        if pattern.search(text) and not session.startswith(OWN):
            found.setdefault(session, []).append(f"- [{day}] {text}")
    listing = "\n\n".join("\n".join([f"## {key} | {names.get(key, '')}", *rows]) for key, rows in found.items())
    wanted = f"THE PERSON IS AFTER:\n{checked['name']}\n{question['q']}\n\nCANDIDATES:\n{listing}"
    sessions = replay.ask("sonnet", replay.system_prompt("FIND_SYSTEM"), wanted)["sessions"] if found else []
    return question, "matter" if any(key.startswith(question["sid"]) for key in found) else "no such words", [one["id"][:8] for one in sessions]


def attempt(question, said, names):
    try:
        return find(question, said, names)
    except Exception as error:
        return question, repr(error)[:80], []


def main():
    said, names = everything_typed(), replay.titles()
    with ThreadPoolExecutor(WORKERS) as pool:
        results = list(pool.map(lambda question: attempt(question, said, names), SCRATCH))
    hits = [question["sid"] in ids[:OFFERED] for question, _, ids in results]
    print("first", sum(ids[:1] == [question["sid"]] for question, _, ids in results), "offered", sum(hits), "of", len(results))
    for (question, state, ids), hit in zip(results, hits):
        if not hit:
            print(question["sid"], "|", state, "|", ids[:4], "|", question["q"][:100])


if __name__ == "__main__":
    main()
