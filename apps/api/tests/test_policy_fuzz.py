"""Seeded fuzz of policy.decide (engineering-practices 1.4). Stdlib only; the seed is in every failure message."""
import random
import string

from super_agent_voice import policy
from super_agent_voice.policy import DELEGATE_YES, Decision, Turn, _NEGATED, decide

SEED = 20261201
CASES = 4000
TOOLS = ["delegate_task", "remember_fact", "add_reminder", "forget", "calculate", "list_memory", "anything_else"]
PROBES = [
    "I'm so done with this week", "Can you look up flights to Rome", "Please summarize that file",
    "I can't find my keys", "hey jarvis, check my calendar", "I cannot find a way, can you help",
    "please, it wont work", "could you believe this day", "book club was awful", "yes please", "ok go ahead",
    "ok go ahead and cry", "ok so I'm exhausted", "ok, go ahead.", "yes", "Yeah, go ahead", "okay", "no, not now",
    "yes but not now", "don't do it", "yesterday was long", "sure", "do it", "please do", "YES", "Yep", "stop", "wait",
    "remember this", "forget it", "remind me at noon",
]
BAD = [None, 0, 1, 1.5, "x", b"yes", [], ["yes"], {}, {"a"}, object(), ("yes",), set(), True]


def _text(r):
    kind = r.randrange(4)
    if kind == 0:
        return "".join(r.choice(string.printable) for _ in range(r.randrange(40)))
    if kind == 1:
        return "".join(chr(r.choice([r.randrange(0x20, 0x2FF), r.randrange(0x2000, 0x2BFF), r.randrange(0x1F300, 0x1F64F)]))
                       for _ in range(r.randrange(20)))
    p = r.choice(PROBES)
    if kind == 2:  # case, punctuation, affixes
        p = r.choice([p, p.upper(), p.title(), p.casefold()])
        return r.choice(["", " ", "...", "ok ", "\n"]) + p + r.choice(["", ".", "!", " please", " but no", "\u200b", " not"])
    return p + r.choice([" ", ", ", " and "]) + r.choice(PROBES)  # joined pair


def _heard(r):
    return None if r.random() < 0.1 else _text(r)


def _enabled(r):
    return frozenset(t for t in TOOLS if r.random() < 0.8)


def test_decide_fuzz_invariants():
    r = random.Random(SEED)
    for i in range(CASES):
        tool = r.choice(TOOLS)
        turn = Turn(_heard(r), r.random() < 0.3, _enabled(r), r.random() < 0.6)
        bad = r.random() < 0.3
        if bad:  # wrong type in exactly one slot, or a non-Turn, or a non-str tool
            slot = r.choice(["tool", "heard", "read", "enabled", "pending", "notturn", "member"])
            junk = r.choice([x for x in BAD if x is not None or slot != "heard"])
            if slot == "tool":
                tool = junk
            elif slot == "notturn":
                turn = junk
            elif slot == "member":
                turn = Turn(turn.heard, turn.read_untrusted, frozenset({"delegate_task", r.choice([1, None, b"x", 2.5])}), turn.offer_pending)
            else:
                f = {"heard": "heard", "read": "read_untrusted", "enabled": "enabled", "pending": "offer_pending"}[slot]
                if f == "heard" and junk == "x":
                    junk = 7
                if f == "read_untrusted" and junk is True:
                    junk = 1
                if f == "offer_pending" and junk is True:
                    junk = 1
                turn = Turn(**{**turn.__dict__, f: junk})
        msg = f"seed={SEED} case={i} tool={tool!r} turn={turn!r}"
        d = decide(tool, turn)  # invariant 1: never raises
        assert isinstance(d, Decision) and d.verdict in {"allow", "deny", "confirm"}, msg
        if bad:
            assert d.verdict == "deny", msg
        if tool == "delegate_task" and isinstance(turn, Turn) and d.verdict == "allow":
            said = (turn.heard or "").casefold()
            assert turn.offer_pending is True and turn.read_untrusted is False, msg
            assert not _NEGATED.search(said) and DELEGATE_YES.search(said), msg
