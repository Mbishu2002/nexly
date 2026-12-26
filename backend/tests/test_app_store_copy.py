"""The app must not steer learners to buy outside it (plan section 6)."""

import re
from pathlib import Path

STRINGS = Path(__file__).parents[2] / "frontend" / "lib" / "i18n" / "strings.ts"
# Money paid OUT to teachers may name the operators.
TEACHER_SECTIONS = {"earnings", "apply", "teacherSchedule", "roster", "teacherProfile"}
BANNED = re.compile(
    r"momo|orange money|mobile money|top up|rechargez|fcfa|xaf"
    r"|(on|from|sur|depuis)[^\"]{0,30}(website|web app|site web|espace web)",
    re.I,
)


def test_learner_copy_never_points_to_a_purchase():
    section, bad = "", []
    for n, line in enumerate(STRINGS.read_text(encoding="utf-8").splitlines(), 1):
        if m := re.match(r"  (\w+): \{", line):
            section = m[1]
        elif section not in TEACHER_SECTIONS and BANNED.search(line):
            bad.append(f"{n} [{section}] {line.strip()}")
    assert not bad, "\n".join(bad)
