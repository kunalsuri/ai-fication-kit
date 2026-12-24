# Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
"""Random cases for the programs of starter.md, in one process. For test/python-properties.test.mjs.

Usage, in a project that has the programs: python properties.py <plans|gate|loop> <seed> <count>
Exit codes: 0 all cases hold. 1 a case fails: the smallest failing case and its seed are printed. This seed
with count 1 repeats it.
Limits: the tests, Git and the record of passed checks are stubs. Plans and rows have the forms that are made here.
"""
import contextlib
import io
import random
import shutil
import subprocess
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(".agents/tools").resolve()))
import check  # noqa: E402
import loop  # noqa: E402
import wiki  # noqa: E402

NAMES = ["t0", "t1", "t2", "a (b) c", "é test"]
WORDS = ["It works", "a `b` c", "x (y)", "é ü 中", "- [ ] z", "pipe | x", "``` in a line"]


def expect(true, what: str) -> None:
    if not true:
        raise AssertionError(what)


# Plans: the case knows what each line must be after "spec --write".

def criterion(r):
    """Lines of one criterion, each as (line, name of its test or None, is it the line with the box)."""
    indent, mark = r.choice(["", "  ", "\t"]), r.choice(" xX")
    name = r.choice([None, None, *NAMES, *NAMES])
    tail = r.choice(["", " (owner reads)"]) if name is None else f" (test: {r.choice([name, f'`{name}`'])})"
    lines = [f"{indent}- [{mark}] {r.choice(WORDS)}"]
    if r.random() < 0.25:
        lines += [f"{indent}  more words"] * r.randrange(2) + [f"{indent}  and more{tail}"]
    else:
        lines[0] += tail
    return [(line, name, i == 0) for i, line in enumerate(lines)]


def code_block(r):
    char, size, indent = r.choice("`~"), r.choice([3, 3, 4, 5]), r.choice(["", "  "])
    fence, other = char * size, ("~" if char == "`" else "`") * size
    inner = [other, fence + "js", "text", "", "    (test: t0)", "Review: passed"] + ([char * (size - 1)] if size > 3 else [])
    lines = [indent + fence + r.choice(["", "markdown"])]
    for _ in range(r.randrange(1, 5)):
        lines += [c[0] for c in criterion(r)] if r.random() < 0.5 else [indent + r.choice(inner)]
    lines.append(indent + char * (size + r.randrange(2)) + r.choice(["", "  "]))
    return [(line, None, False) for line in lines]


def plans_case(r):
    lines = []
    for _ in range(r.randrange(1, 8)):
        kind = r.choice(["criterion"] * 4 + ["code", "code", "other"])
        if kind == "criterion":
            lines += criterion(r)
        elif kind == "code":
            lines += code_block(r)
        else:
            lines.append((r.choice(["", "text", "## Head", "<!-- - [ ] x (test: t0) -->", "Status: approved",
                                    "Status:  Weird, é", "Review: passed", "``` a `b` ```"]), None, False))
    if r.random() < 0.15:  # a code block that never closes holds all that follows
        lines += [("````", None, False)] + [(c[0], None, False) for c in criterion(r)]
    results = {name: r.choice(["pass", "pass", "FAIL", "did not run"]) for name in NAMES}
    return r.choice(["\n", "\r\n"]), r.random() < 0.5, lines, results


def plans_check(case):
    eol, last_end, lines, results = case
    wanted = []
    for line, name, box in lines:
        if box and name:
            at = line.index("- [") + 3
            line = line[:at] + ("x" if results[name] == "pass" else " ") + line[at + 1:]
        wanted.append(line)
    before = (eol.join(line for line, _, _ in lines) + (eol if last_end else "")).encode("utf-8")
    after = (eol.join(wanted) + (eol if last_end else "")).encode("utf-8")
    path = wiki.ROOT / "docs/dev/specs/a.md"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(before)
    wiki.run_test = lambda name: (results[name], "")
    for turn in ("the first run", "a second run"):
        wiki.check_spec(path, write=True)
        got = path.read_bytes()
        expect(got == after, f"after {turn}: {got!r}, not {after!r}")


# Gate: a made-up history, and a second program of the rules.

MAIN = "refs/heads/main"


def gate_case(r):
    commits, trees = {}, []
    for i in range(r.randrange(1, 7)):
        ids = list(commits)
        parents = r.sample(ids, min(len(ids), r.choice([1, 1, 1, 2, 0]))) if ids else []
        trees.append(r.choice(trees) if trees and r.random() < 0.2 else f"{i + 1:040x}".replace("0", "e"))
        commits[f"{i + 1:040x}".replace("0", "c")] = (parents, trees[-1])
    recorded = sorted({t for t in trees if r.random() < 0.7})
    zero, unknown = "0" * 40, "d" * 40
    lines = []
    for _ in range(r.choice([0, 1, 1, 2, 2, 3, 4])):
        to = r.choice([MAIN, "refs/heads/work", "refs/heads/work", "refs/heads/mainx", "refs/heads/x/main", "refs/tags/v1"])
        new = r.choice([*commits, *commits, zero, unknown])
        parents = commits.get(new, ([], ""))[0]
        old = r.choice([zero, zero, zero, *parents, *parents, *commits, unknown])
        line = f"refs/heads/here {new} {to} {old}"
        if r.random() < 0.05:
            line = r.choice(["", "something", line.rsplit(" ", 1)[0], line + " more"])
        lines.append(line)
    return commits, recorded, lines, r.random() < 0.5


def before(commits, old: str, new: str) -> bool:
    """old is new, or one of the commits that new was built on."""
    todo = [new]
    while todo:
        at = todo.pop()
        if at == old:
            return at in commits
        todo += commits.get(at, ([], ""))[0]
    return False


def allowed(commits, recorded, line: str) -> bool:
    fields = line.split()
    if len(fields) != 4:
        return False
    _, new, to, old = fields
    nothing = "0" * 40
    if to == MAIN:
        return old == nothing  # only the first push of the default branch
    if new == nothing:
        return True
    if old != nothing and not before(commits, old, new):
        return False
    return new in commits and commits[new][1] in recorded


def gate_check(case):
    commits, recorded, lines, last_end = case

    def git(*args):
        if args[:2] == ("merge-base", "--is-ancestor"):
            if before(commits, args[2], args[3]):
                return ""
        elif args[:3] == ("rev-parse", "-q", "--verify") and args[3].endswith("^{tree}"):
            if args[3][:-7] in commits:
                return commits[args[3][:-7]][1]
        else:
            raise AssertionError(f"a Git command that the stub does not know: {args}")
        raise subprocess.CalledProcessError(1, args)

    wiki.git, wiki.config, check.passed = git, lambda: {"main": "main"}, lambda tree: tree in recorded
    data = ("\n".join(lines) + ("\n" if last_end and lines else "")).encode("utf-8")
    real, sys.stdin = sys.stdin, io.TextIOWrapper(io.BytesIO(data))
    try:
        with contextlib.redirect_stderr(io.StringIO()):
            got = check.gate()
    finally:
        sys.stdin = real
    # A push whose last line is empty and has no end of line is the same as one without that line.
    wanted = 0 if all(allowed(commits, recorded, line) for line in data.decode().splitlines()) else 1
    expect(got == wanted, f"the gate says {got}, the rules say {wanted}")


# Loop: random records, then good work for each step until the loop has no more work.

FEATURES = ["Export", "Tax", "Été 2", "A \\| B", "Log in"]
STEPS = ("BUILD", "REVIEW", "FINISH", "PLAN", "COMMIT", "DELIVER", "OWNER", "DONE")


def loop_case(r):
    files, number = {}, 0
    for i in range(r.randrange(4)):
        text = [r.choice(["# Spec", f"# Spec: {r.choice(FEATURES)}"]), ""]
        text.append(r.choice(["Status: approved", "Status: approved", "Status: done", "Status: draft",
                              "Status: blocked: which tax?", "Status: Approved, 2020-01-01", "Status: weird",
                              "Status:", "no status"]))
        for _ in range(r.randrange(5)):
            number += 1  # no two criteria are the same, so no two steps can be
            tail = r.choice([f" (test: t{number})", f" (test: t{number})", " (owner reads)", ""])
            text.append(f"- [{r.choice('  x')}] Work {number}{tail}")
        if r.random() < 0.3:
            text += ["```", "- [ ] An example (test: none)", "```"]
        if r.random() < 0.4:
            text.append(r.choice(["Review: passed", "Review: not passed", "review:  passed, 2020", "Review: not run"]))
        files[f"p{i}.md"] = r.choice(["\n", "\r\n"]).join(text) + r.choice(["", "\n"])
    rows = []
    for _ in range(r.randrange(5)):
        cell = r.choice(["-", "", "p0.md", "`p1`", "[plan](specs/p2.md)", "gone.md", "../x/gone"])
        status = r.choice(["approved", "approved", "approved, 2020", "done", "idea", "soon", ""])
        rows.append(r.choice([f"| {r.choice(FEATURES)} | a file | {status} | {cell} |"] * 5
                             + [f"| {r.choice(FEATURES)} | a file |", "|", "| --- |", "text"]))
    head = r.choice(["| Feature | What the user gets | Status | Plan |\n| --- | --- | --- | --- |"] * 6 + ["", "| x |"])
    road = "\n".join(["# Roadmap", "", head, *rows]) + "\n"
    return files, road, r.random() < 0.3, r.random() < 0.3


def loop_check(case):
    files, road, dirty, ahead = case
    specs = wiki.ROOT / "docs/dev/specs"
    shutil.rmtree(specs, ignore_errors=True)
    specs.mkdir(parents=True)
    for name, text in files.items():
        (specs / name).write_bytes(text.encode("utf-8"))
    (wiki.ROOT / "docs/dev/roadmap.md").write_bytes(road.encode("utf-8"))
    flags = {"COMMIT": dirty, "DELIVER": ahead}
    wiki.main_missing = lambda: ""
    loop.uncommitted, loop.to_deliver = lambda: flags["COMMIT"], lambda: flags["DELIVER"]

    # Each open box, then review and finish for each plan, four steps for each row, then commit and delivery.
    bound = sum(t.count("- [ ]") for t in files.values()) + 2 * len(files) + 4 * road.count("\n|") + 3
    given = []
    while len(given) <= bound:
        step = loop.next_line()
        expect(len(step.splitlines()) == 1 and step.split()[0] in STEPS, f"not a step: {step!r}")
        expect(step not in given, f"the same step two times: {step!r}, after {given}")
        given.append(step)
        kind, _, rest = step.partition(" ")
        if kind in ("DONE", "OWNER"):
            break
        if kind in flags:
            flags[kind] = False
        elif kind == "PLAN":
            (specs / f"new{len(given)}.md").write_text(
                f"# Spec: {rest}\n\nStatus: approved\n\n- [ ] New {len(given)} (test: n{len(given)})\n", encoding="utf-8")
        else:
            path = wiki.ROOT / rest.split(": ")[0]
            lines = path.read_text(encoding="utf-8").splitlines()
            if kind == "BUILD":
                for c in wiki.criteria("\n".join(lines)):
                    test = f" (test: {c['test']})" if c["test"] else ""
                    if not c["checked"] and rest.endswith(f": {c['text']}{test}"):
                        lines[c["line"]] = lines[c["line"]].replace("[ ]", "[x]", 1)
                        break
                else:
                    raise AssertionError(f"no open box for {step!r}")
            elif kind == "REVIEW":
                lines.append("Review: passed")
            else:
                lines = ["Status: done" if line.startswith("Status:") else line for line in lines]
            path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    expect(given[-1].split()[0] in ("DONE", "OWNER"), f"no end after {len(given)} steps: {given}")
    expect(not any(flags.values()), f"the loop ends with a commit or a delivery to do: {given}")
    for path in specs.glob("*.md"):
        text = path.read_text(encoding="utf-8")
        expect(not (wiki.plan_status(text)[0] == "approved" and wiki.criteria(text)),
               f"the loop ends, but {path.name} still has work: {given}")


PROPERTIES = {"plans": (plans_case, plans_check), "gate": (gate_case, gate_check), "loop": (loop_case, loop_check)}


def main(name: str, seed: str, count: str) -> int:
    wiki.utf8_output()
    make, holds = PROPERTIES[name]
    failed = []
    for number in range(int(count)):
        case = make(random.Random(int(seed) + number))  # each case has its own seed
        try:
            holds(case)
        except Exception as error:  # a crash of a program is a failure too
            failed.append((len(repr(case)), number, repr(case), f"{type(error).__name__}: {error}"))
            if len(failed) == 20:
                break
    if not failed:
        return 0
    _, number, case, error = min(failed)
    print(f"{name}: seed {int(seed) + number}\n{case}\n{error}")
    return 1


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
