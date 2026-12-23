"""Parse the Carolana roster of the 18th SC General Assembly (1808-1809) into a review CSV.

Source page (saved locally; fetch it first):
  https://www.carolana.com/SC/1800s/antebellum/sc_antebellum_18th_general_assembly_members.html
  -> data/staging/ga18/ga18_carolana.html

Writes data/staging/ga18/ga18_members_staging.csv: one row per person named on the page, with
footnotes resolved and candidate matches against unionism.db. Read-only on the database; nothing
is inserted. Match methods:
  exact_name   normalized full_name/display_name/alias equals the listed name (needs review: the
               DB has same-name relatives and OCR-damaged names)
  surname_first same surname and the same first-name initial (candidate only)
  none         no candidate

Usage:  .venv/bin/python scripts/build_ga18_staging.py
"""
import csv
import html
import re
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB = ROOT / "unionism.db"
SRC = ROOT / "data" / "staging" / "ga18" / "ga18_carolana.html"
OUT = ROOT / "data" / "staging" / "ga18" / "ga18_members_staging.csv"

page = SRC.read_text(encoding="latin-1")


def clean(s):
    s = re.sub(r"<BR\s*/?>", " | ", s, flags=re.I)
    s = html.unescape(re.sub(r"<[^>]+>", " ", s))
    return re.sub(r"\s+", " ", s).strip()


# Footnotes (numbered) and symbol notes (*, **, ***) from the end of the page.
notes_block = page[page.find("Declined to serve"):]
symbol_notes = {"*": "Declined to serve."}
numbered = {}
for m in re.finditer(r"(\*{2,3}|\((\d+)\))\s+(.*?)(?=\s*(?:\*{2,3}\s|\(\d+\)\s|<<|$))", clean(notes_block), flags=re.S):
    key = m.group(2) or m.group(1)
    (numbered if m.group(2) else symbol_notes)[key] = m.group(3).strip()

rows = []
chamber = None
district = ""
for tr in re.findall(r"<TR>(.*?)</TR>", page, flags=re.S | re.I):
    cells = [clean(c) for c in re.findall(r"<TD[^>]*>(.*?)</TD>", tr, flags=re.S | re.I)]
    if len(cells) == 1 and cells[0] in ("House of Representatives", "Senate"):
        chamber = cells[0]
        continue
    if not chamber or not cells or cells[0] in ("Election District", "Delegates") or "\xa0" in tr and not cells[0]:
        continue
    if len(cells) == 2:
        district = cells[0].split(" | ")[0].strip()
        delegates = cells[1]
        also_in = cells[0].split(" | ")[1].strip("() ") if " | " in cells[0] else ""
    elif len(cells) == 1:
        delegates = cells[0]
        also_in = ""
    else:
        continue
    if (delegates in ("Delegates",) or not delegates or delegates.startswith("This General Assembly")
            or re.match(r"^(\*|\(\d+\)|<<)", delegates)):
        continue
    if len(cells) == 2 and cells[0] == "Election District":
        continue
    # A cell can hold several seats (separated by <BR>) and each seat can list a replacement after " / ".
    seats = [seat for seat in delegates.split(" | ") if seat]
    for seat in seats:
        slot = 0
        for part in seat.split(" / "):
            m = re.match(r"^(.*?)\s*((?:\*+)?)\s*((?:\(\d+\)\s*)*)$", part.strip())
            name = m.group(1).strip()
            symbols = m.group(2)
            nums = re.findall(r"\d+", m.group(3))
            slot += 1
            text = [symbol_notes[symbols]] if symbols in symbol_notes else []
            text += [f"({n}) {numbered.get(n, '?')}" for n in nums]
            rows.append({
                "chamber": chamber, "district": district, "district_note": also_in,
                "name_as_listed": name, "is_replacement_name": 1 if slot > 1 else 0,
                "footnote_refs": ",".join(nums) + (("," if nums else "") + symbols if symbols else ""),
                "footnote_text": " ".join(text),
            })

# Officers named only in the notes
for chamber_, name_, role_ in (("House of Representatives", "Richard Gantt", "Clerk"),
                               ("Senate", "Benjamin H. Saxon", "Clerk")):
    rows.append({"chamber": chamber_, "district": "(officer)", "district_note": "", "name_as_listed": name_,
                 "is_replacement_name": 0, "footnote_refs": "", "footnote_text": "", "role_note": role_})
ROLE_BY_NAME = {"Theodore Gaillard": "Speaker of the House 1808", "Joseph Alston": "Speaker of the House from 28 Nov 1809",
                "Samuel Warren": "President of the Senate"}
for r in rows:
    r.setdefault("role_note", ROLE_BY_NAME.get(r["name_as_listed"], ""))

# Candidate matches
db = sqlite3.connect(DB)
people = db.execute("SELECT person_id, COALESCE(display_name, full_name), full_name FROM people").fetchall()
aliases = db.execute("SELECT person_id, alias_name FROM person_aliases").fetchall()
by_id = {pid: (disp or full) for pid, disp, full in people}


def norm(s):
    s = re.sub(r"\b(jr|sr|esq|hon|dr|col|gen|capt|mr|mrs)\b\.?", "", (s or "").lower())
    return re.sub(r"[^a-z ]", "", s).split()


names = {}
for pid, disp, full in people:
    for n in (disp, full):
        if n:
            names.setdefault(" ".join(norm(n)), set()).add(pid)
for pid, a in aliases:
    names.setdefault(" ".join(norm(a)), set()).add(pid)

# Reviewer overrides: these DB people are NOT the 1808 member (kept separate by the historian).
FORCE_NEW = {
    1430: "Thomas Bennett (DB) kept separate from 'Thomas Bennett, Jr.' by the historian",
    1122: "Philip J. Porcher (DB) kept separate from 'Philip Porcher, Jr.' by the historian",
    1260: "DB William Robertson is the Beaufort attorney; the 1808 member sat for Edgefield",
}
# Elected, but the page says the seat was never filled by this person.
NOT_SERVED = {"Thomas Fearwell", "Richard Cole", "William Pettus"}


def consistent(listed, dbn):
    """DB name is the listed name with middle names abbreviated or omitted (first names must be equal)."""
    if not listed or not dbn or listed[0] != dbn[0]:
        return False
    if not (listed[-1].startswith(dbn[-1]) or dbn[-1].startswith(listed[-1])):
        return False
    mid_l, mid_d = listed[1:-1], dbn[1:-1]
    return all(any(m.startswith(d) or d.startswith(m) for m in mid_l) for d in mid_d) if mid_l else True


def decide(r, toks, hits, method):
    r["proposed_action"] = "exclude: elected but did not serve" if r["name_as_listed"] in NOT_SERVED else "load"
    hits = {h for h in hits}
    forced = [h for h in hits if h in FORCE_NEW]
    if forced:
        r["person_id_decision"], r["decision_basis"] = "NEW", FORCE_NEW[forced[0]]
        return
    if method == "exact_name" and len(hits) == 1:
        r["person_id_decision"], r["decision_basis"] = str(next(iter(hits))), "exact name, single candidate (name-match only)"
        return
    if method == "surname_first":
        ok = [h for h in hits if consistent(toks, norm(by_id[h]))]
        if len(ok) == 1:
            r["person_id_decision"] = str(ok[0])
            r["decision_basis"] = "DB name is an abbreviation of the listed name (name-match only)"
            return
    r["person_id_decision"] = "NEW"
    r["decision_basis"] = ("no candidate" if not hits else
                           "candidate(s) not clearly the same person; kept separate (merge later if confirmed)")


for r in rows:
    toks = norm(r["name_as_listed"])
    key = " ".join(toks)
    hits = names.get(key, set())
    method = "exact_name" if hits else "none"
    if not hits and len(toks) >= 2:
        sur, first = toks[-1], toks[0]
        for k, ids in names.items():
            kt = k.split()
            if len(kt) >= 2 and kt[-1] == sur and (kt[0].startswith(first) or first.startswith(kt[0])) and min(len(kt[0]), len(first)) >= 2:
                hits |= ids
        if hits:
            method = "surname_first"
    r["match_method"] = method
    r["candidate_person_ids"] = ";".join(str(i) for i in sorted(hits))
    r["candidate_names"] = " ; ".join(by_id[i] for i in sorted(hits))
    decide(r, toks, hits, method)

fields = ["chamber", "district", "district_note", "name_as_listed", "is_replacement_name", "footnote_refs",
          "footnote_text", "role_note", "match_method", "candidate_person_ids", "candidate_names",
          "person_id_decision", "decision_basis", "proposed_action"]
OUT.parent.mkdir(parents=True, exist_ok=True)
with open(OUT, "w", encoding="utf-8", newline="") as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    w.writerows(rows)

from collections import Counter
print(f"Wrote {OUT}: {len(rows)} rows")
print(Counter(r["chamber"] for r in rows), Counter(r["match_method"] for r in rows))
