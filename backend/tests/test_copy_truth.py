"""What the apps say must be true, and never in the server's words."""

import re
from pathlib import Path

import pytest

ROOT = Path(__file__).parents[2]
COPY = [
    ROOT / "frontend/lib/i18n/strings.ts",
    ROOT / "web/src/lib/webStrings.ts",
    ROOT / "web/src/pass/strings.ts",
    ROOT / "backend/app/catalog.py",
    ROOT / "backend/app/db/seed.py",
    ROOT / "backend/app/db/seed_content.py",
]
# Counts nobody measured, promises nobody keeps, vendors and internal words.
BANNED = re.compile(
    r"1[ ,.]?420|\b240\b|#1|1ᵉʳ|\bDGI\b|\bSMS\b|end-to-end|bout en bout|24/7"
    r"|livekit|fapshi|escrow|every monday|chaque lundi|72 (working )?h|identité CNI"
    r"|[\U0001F1E6-\U0001F1FF]",
    re.I,
)


@pytest.mark.parametrize("path", COPY, ids=lambda p: p.name)
def test_no_invented_claims(path):
    # Only quoted text is copy; keys and imports may use internal names.
    bad = [
        f"{n}: {line.strip()}"
        for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1)
        # payNote names the payment page people are about to be sent to.
        if not re.match(r"\s*(from|import|#|payNote)", line)
        and any(BANNED.search(q) for q in re.findall(r'"([^"]*)"', line))
    ]
    assert not bad, "\n".join(bad)


def test_screens_never_show_raw_errors():
    bad = []
    for base in ("web/src/screens", "frontend/app"):
        for path in (ROOT / base).rglob("*.tsx"):
            text = path.read_text(encoding="utf-8")
            if re.search(r"\be\.message\b|String\(e\)|\{\w+\.error\.message\}", text):
                bad.append(str(path.relative_to(ROOT)))
    assert not bad, bad


def test_translated_reasons_match_the_server():
    """A reworded server message would silently lose its translation."""
    table = (ROOT / "frontend/lib/errors.ts").read_text(encoding="utf-8")
    reasons = re.findall(r'^  "([^"]+)": \{ fr:', table, re.M)
    server = "\n".join(
        p.read_text(encoding="utf-8") for p in (ROOT / "backend/app").rglob("*.py")
    )
    assert len(reasons) > 30
    assert [r for r in reasons if f'"{r}"' not in server] == []


def test_web_and_app_share_design_tokens():
    css = (ROOT / "web/src/styles.css").read_text(encoding="utf-8")
    theme = (ROOT / "frontend/lib/theme.ts").read_text(encoding="utf-8")
    base = css[: css.index("color-scheme: light;")]
    var = dict(re.findall(r"--([\w-]+): ([^;]+);", base))
    kebab = lambda s: re.sub(r"(?<!^)([A-Z])", r"-\1", s).lower()  # noqa: E731

    block = theme[theme.index("export const colors") : theme.index("export const stage")]
    colours = dict(re.findall(r'^  (\w+): "(#\w+)",', block, re.M))
    alias = {"surface-container-lowest": "surface-lowest", "surface-container-low": "surface-low",
             "surface-container-high": "surface-high", "surface-container-highest": "surface-highest"}
    for name, value in colours.items():
        key = alias.get(kebab(name), kebab(name))
        if key in var:
            assert var[key] == value, key

    ramp = re.findall(r"^  (\w+): \{ fontSize: (\d+), lineHeight: (\d+)", theme, re.M)
    assert len(ramp) == 8
    for name, size, line in ramp:
        assert (var[f"fs-{name}"], var[f"lh-{name}"]) == (f"{size}px", f"{line}px"), name

    roles = {"gutter": "gutter", "section": "section", "rowY": "row-y", "lead": "lead",
             "controlHeight": "control-h", "buttonHeight": "button-h", "hitTarget": "hit"}
    for name, key in roles.items():
        assert var[key].split("px")[0] == re.search(rf"^  {name}: (\d+),", theme, re.M)[1], name
