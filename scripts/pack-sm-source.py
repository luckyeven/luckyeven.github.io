"""Copy selected unchanged lines of the B93 learners to the offline reader."""
import json
from pathlib import Path
import sys

out = Path(__file__).resolve().parents[1] / "docs" / "sm-snippets.json"
src = Path(sys.argv[1]) / "src/supermimic/learners"
selection = {
    "wm_learner": [(101, 106), (123, 136), (163, 167), (181, 191)],
    "policy_learner": [(83, 88), (105, 120), (168, 171), (176, 198)],
    "learner_utils": [(47, 57)]
}
snips = {}
for name, spans in selection.items():
    lines = (src / (name + ".py")).read_text().splitlines()
    snips[name] = {str(i): lines[i-1] for a, b in spans for i in range(a, b+1) if lines[i-1].strip()}
data = json.dumps(snips, ensure_ascii=False, indent=2) + "\n"
if "--check" in sys.argv:
    assert data == out.read_text()
else:
    out.write_text(data)
