import re
from pathlib import Path

ROOT = Path(__file__).parents[1]


def find(pattern: str, file: str) -> str:
    match = re.search(pattern, (ROOT / file).read_text(encoding="utf-8"), re.MULTILINE)
    assert match, f"{pattern} not found in {file}"
    return match[1]


def test_ci_starts_from_the_oldest_supported_python():
    declared = find(r'^requires-python = ">=(3\.\d+)', "pyproject.toml")
    tested = find(r"^  versions: \['(?:>=)?(3\.\d+)'", "gha.config.yaml")
    generated = find(r"uv sync --locked --python (3\.\d+)$", ".github/workflows/ci.yml")
    assert declared == tested == generated, "edit gha.config.yaml, then: npx gha-gen generate"
