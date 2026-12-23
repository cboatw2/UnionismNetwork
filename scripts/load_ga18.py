"""Load the reviewed 18th General Assembly (1808-1809) roster into unionism.db.

Reads data/staging/ga18/ga18_members_staging.csv (person_id_decision = person_id or NEW; rows whose
proposed_action starts with 'exclude' are skipped). Creates, if missing:
  - source: Carolana page (secondary)
  - organization: South Carolina Senate  (the House reuses the existing 'South Carolina House of Representatives')
Then adds one person_organization row per member (role = seat, dates from the page's footnotes) and one
person_sources link. Re-runnable: every insert checks for an existing row first.

Backs up unionism.db first. Usage:  .venv/bin/python scripts/load_ga18.py
"""
import csv
import re
import shutil
import sqlite3
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB = ROOT / "unionism.db"
CSV_PATH = ROOT / "data" / "staging" / "ga18" / "ga18_members_staging.csv"

URL = "https://www.carolana.com/SC/1800s/antebellum/sc_antebellum_18th_general_assembly_members.html"
SOURCE_TITLE = "Members of the 18th General Assembly, 1808 to 1809"
CITATION = ('Lewis, J. D. "Members of the 18th General Assembly, 1808 to 1809." Carolana: South Carolina During '
            f'the Antebellum Period, 1801 to 1860. \u00a9 2013. {URL}. Accessed December 21, 2026.')
SOURCE_NOTE = ("Web roster compiled by J. D. Lewis; the page cites no sources. Verify individual members against "
               "Bailey, Biographical Directory of the SC House of Representatives, vol. 4 (source 24). "
               "date_created left blank: 2013 is the page's copyright year, not a publication date.")

# Term end dates stated in the page's footnotes for members who left a seat early.
LEFT_EARLY = {
    "Theodore Gaillard": "1808-12-16", "Henry William DeSaussure": "1808-12-16", "Langdon Cheves": "1808-12-08",
    "Paul Hamilton": "1809-03-07", "James Miles": "1809-04-03", "Peter Freneau": "1808-12-17",
    "John Drayton": "1808-12-07",
}

stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
backup = ROOT / f"unionism.db.bak_pre_ga18_{stamp}"
shutil.copy2(DB, backup)
assert backup.exists() and backup.stat().st_size == DB.stat().st_size
print("Backup:", backup.name)

db = sqlite3.connect(DB)
db.execute("PRAGMA foreign_keys = ON")


def one(sql, *a):
    r = db.execute(sql, a).fetchone()
    return r[0] if r else None


source_id = one("SELECT source_id FROM sources WHERE url = ?", URL)
if source_id is None:
    source_id = db.execute(
        "INSERT INTO sources (source_type_code, title, creator, archive, url, citation_full, notes) "
        "VALUES ('secondary', ?, 'J. D. Lewis', 'Carolana.com', ?, ?, ?)",
        (SOURCE_TITLE, URL, CITATION, SOURCE_NOTE)).lastrowid

org_ids = {"House of Representatives": one("SELECT organization_id FROM organizations WHERE name = 'South Carolina House of Representatives'")}
assert org_ids["House of Representatives"], "House org missing"
senate = one("SELECT organization_id FROM organizations WHERE name = 'South Carolina Senate'")
if senate is None:
    senate = db.execute(
        "INSERT INTO organizations (name, org_type_code, notes) VALUES ('South Carolina Senate', 'other', "
        "'State legislative body (upper chamber). One standing organization; terms are recorded on membership rows.')"
    ).lastrowid
org_ids["Senate"] = senate

people_added = links = memberships = skipped = 0
with open(CSV_PATH, encoding="utf-8", newline="") as f:
    for r in csv.DictReader(f):
        if r["proposed_action"].startswith("exclude"):
            skipped += 1
            continue
        decision = r["person_id_decision"].strip()
        assert decision, f"undecided row: {r['name_as_listed']}"
        name = r["name_as_listed"]
        if decision == "NEW":
            note = "Added from the Carolana roster of the 18th General Assembly (1808\u201309)."
            if r["candidate_person_ids"]:
                note += f" Kept separate from existing person_id {r['candidate_person_ids']} ({r['candidate_names']})."
            pid = db.execute("INSERT INTO people (full_name, display_name, notes) VALUES (?, ?, ?)",
                             (name, name, note)).lastrowid
            people_added += 1
        else:
            pid = int(decision)

        chamber = "Senate" if r["chamber"] == "Senate" else "House of Representatives"
        org_id = org_ids[chamber]
        if r["district"] == "(officer)":
            role = f"Clerk of the {'Senate' if chamber == 'Senate' else 'House'}"
        else:
            seat = "Senator" if chamber == "Senate" else "Representative"
            role = f"{seat}, {r['district']}" + (f" ({r['district_note']})" if r["district_note"] else "")
        if r["role_note"] and r["district"] != "(officer)":
            role += f"; {r['role_note']}"

        start, end = "1808", "1809"
        if name in LEFT_EARLY:
            end = LEFT_EARLY[name]
        if r["is_replacement_name"] == "1":
            m = re.search(r"qualified on (\d+)/(\d+)/(\d{4})", r["footnote_text"])
            start = "1809"
            if m and m.group(3) in ("1808", "1809"):
                start = f"{m.group(3)}-{int(m.group(1)):02d}-{int(m.group(2)):02d}"
            end = "1809-12-19"  # last day of the 1809 session
        elif re.search(r"null and void|ineligible", r["footnote_text"]):
            # Seated only after a special election in 1809 (Johnston, Grice).
            q = re.findall(r"qualified on (\d+)/(\d+)/(1809)", r["footnote_text"])
            if q:
                start = f"{q[-1][2]}-{int(q[-1][0]):02d}-{int(q[-1][1]):02d}"
                end = "1809-12-19"
        notes = r["footnote_text"] or None

        exists = one("SELECT 1 FROM person_organization WHERE person_id=? AND organization_id=? AND date_start=? "
                     "AND source_id=?", pid, org_id, start, source_id)
        if not exists:
            db.execute("INSERT INTO person_organization (person_id, organization_id, role, date_start, date_end, "
                       "source_id, notes) VALUES (?,?,?,?,?,?,?)", (pid, org_id, role, start, end, source_id, notes))
            memberships += 1
        if not one("SELECT 1 FROM person_sources WHERE person_id=? AND source_id=?", pid, source_id):
            db.execute("INSERT INTO person_sources (person_id, source_id) VALUES (?,?)", (pid, source_id))
            links += 1

db.commit()
print(f"source_id={source_id}  senate_org_id={senate}  people_added={people_added}  "
      f"memberships_added={memberships}  person_sources_added={links}  excluded={skipped}")
