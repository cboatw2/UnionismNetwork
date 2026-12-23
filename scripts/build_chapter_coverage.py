"""Build a standalone HTML page showing what unionism.db currently holds for each dissertation section.

Sections follow the handwritten outline (DissertationStructure.pdf):
  Ch 1  Formation/change within SC; foundation of parties   -> through 1823
  Ch 2  Formation of networks (civic, social, religious, familial) -> all dates, split by mechanism
  Ch 3  The Tariffs                                          -> 1824-1828
  Ch 4  The Network Becomes a Political Party                -> 1832-1833
  Coda  Perpetuation of a "failed" party (Perry, Petigru)    -> 1834 onward

Auto-generated 'co_mentioned' relationships are excluded everywhere (they are stamped 1817-1865
and say nothing about a period). A record is in a period if its date span overlaps it; records
with no date are counted separately and never placed in a period. A record with a start date but
no end date is placed only in its start year's period.

Usage:  .venv/bin/python scripts/build_chapter_coverage.py
Output: data/chapter_coverage.html  (open in any browser; no external dependencies)
"""
import sqlite3
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB = ROOT / "unionism.db"
OUT = ROOT / "data" / "chapter_coverage.html"

PERRY_ID, PETIGRU_ID = 2, 685
LO, HI = 0, 9999

db = sqlite3.connect(DB)
db.row_factory = sqlite3.Row


def yr(expr):
    return f"CAST(substr({expr}, 1, 4) AS INTEGER)"


def overlap(start, end, lo, hi):
    """SQL predicate: the [start, end] span overlaps lo..hi. A missing end counts as the start year only."""
    return (f"({start} IS NOT NULL AND {yr(start)} <= {hi} "
            f"AND {yr(f'COALESCE({end}, {start})')} >= {lo})")


def q(sql, *args):
    return db.execute(sql, args).fetchall()


def span(a, b):
    if a and b and a != b:
        return f"{a}\u2013{b}"
    return a or ""


def table(headers, rows, empty="Nothing in the database for this period."):
    if not rows:
        return f'<p class="empty">{escape(empty)}</p>'
    head = "".join(f"<th>{escape(h)}</th>" for h in headers)
    body = "".join("<tr>" + "".join(f"<td>{escape(str(c if c is not None else ''))}</td>" for c in r) + "</tr>"
                   for r in rows)
    return f"<table><tr>{head}</tr>{body}</table>"


def stats(items):
    cells = "".join(
        f'<div class="stat {"zero" if n == 0 else ""}"><div class="n">{n}</div><div class="l">{escape(l)}</div></div>'
        for l, n in items)
    return f'<div class="stats">{cells}</div>'


def bars(rows, color="#2f6f8f"):
    """rows: [(label, count)] -> horizontal bar list."""
    top = max([n for _, n in rows] + [1])
    out = []
    for label, n in rows:
        w = 100 * n / top
        out.append(f'<div class="bar"><span class="bl">{escape(label)}</span>'
                   f'<span class="bt"><i style="width:{w:.1f}%;background:{color}"></i></span>'
                   f'<span class="bn">{n}</span></div>')
    return "".join(out)


def period_data(lo, hi):
    """Everything dated inside lo..hi (years)."""
    d = {}
    d["positions"] = q(f"""
        SELECT p.display_name AS who, ps.date_start, ps.date_end, ps.issue_category_code AS issue,
               ps.position_label_code AS label, ps.stance_code AS stance
        FROM positions ps JOIN people p ON p.person_id = ps.person_id
        WHERE {overlap('ps.date_start', 'ps.date_end', lo, hi)}
        ORDER BY ps.date_start, p.display_name""")
    d["ties"] = q(f"""
        SELECT a.display_name AS a, b.display_name AS b, r.relationship_type_code AS type,
               r.start_date, r.end_date, r.alignment_status_code AS align
        FROM relationships r
        JOIN people a ON a.person_id = r.person_low_id
        JOIN people b ON b.person_id = r.person_high_id
        WHERE r.relationship_type_code <> 'co_mentioned'
          AND {overlap('r.start_date', 'r.end_date', lo, hi)}
        ORDER BY r.start_date, a.display_name""")
    d["relchars"] = q(f"""
        SELECT a.display_name AS a, b.display_name AS b, rc.issue_category_code AS issue,
               rc.alignment_status_code AS align, rc.date_start, rc.date_end
        FROM relationship_characterizations rc
        JOIN relationships r ON r.relationship_id = rc.relationship_id
        JOIN people a ON a.person_id = r.person_low_id
        JOIN people b ON b.person_id = r.person_high_id
        WHERE {overlap('rc.date_start', 'rc.date_end', lo, hi)}
        ORDER BY rc.date_start""")
    d["events"] = q(f"""
        SELECT event_name, start_date, end_date FROM events
        WHERE {overlap('start_date', 'end_date', lo, hi)} OR ({yr('start_date')} BETWEEN {lo} AND {hi})
        ORDER BY start_date""")
    d["orgs"] = q(f"""
        SELECT o.name, o.org_type_code AS type, o.start_date, o.end_date,
               (SELECT COUNT(*) FROM person_organization po WHERE po.organization_id = o.organization_id) AS members
        FROM organizations o
        WHERE {overlap('o.start_date', 'o.end_date', lo, hi)}
        ORDER BY o.start_date""")
    d["residences"] = q(f"""
        SELECT COUNT(*) AS n FROM person_place_residence
        WHERE {overlap('date_start', 'date_end', lo, hi)}""")[0]["n"]
    return d


def undated_counts():
    return {
        "positions": q("SELECT COUNT(*) n FROM positions WHERE date_start IS NULL")[0]["n"],
        "ties": q("SELECT COUNT(*) n FROM relationships WHERE relationship_type_code <> 'co_mentioned' "
                  "AND start_date IS NULL")[0]["n"],
        "relchars": q("SELECT COUNT(*) n FROM relationship_characterizations WHERE date_start IS NULL")[0]["n"],
        "orgs": q("SELECT COUNT(*) n FROM organizations WHERE start_date IS NULL")[0]["n"],
    }


def header_stats(d):
    return stats([("positions", len(d["positions"])), ("curated ties", len(d["ties"])),
                  ("tie characterizations", len(d["relchars"])), ("events", len(d["events"])),
                  ("organizations", len(d["orgs"])), ("residence rows", d["residences"])])


def positions_table(rows, limit=40):
    shown = [(r["who"], span(r["date_start"], r["date_end"]), r["issue"], r["label"], r["stance"])
             for r in rows[:limit]]
    html = table(["Person", "Dates", "Issue", "Label", "Stance"], shown)
    if len(rows) > limit:
        html += f'<p class="note">Showing first {limit} of {len(rows)}.</p>'
    return html


def ties_table(rows, limit=40):
    shown = [(f'{r["a"]} \u2194 {r["b"]}', r["type"], span(r["start_date"], r["end_date"]), r["align"])
             for r in rows[:limit]]
    html = table(["Pair", "Type", "Dates", "Alignment"], shown)
    if len(rows) > limit:
        html += f'<p class="note">Showing first {limit} of {len(rows)}.</p>'
    return html


def counts_by(rows, key):
    tally = {}
    for r in rows:
        tally[r[key] or "(none)"] = tally.get(r[key] or "(none)", 0) + 1
    return sorted(tally.items(), key=lambda kv: -kv[1])


def events_table(rows):
    return table(["Event", "Dates"], [(r["event_name"], span(r["start_date"], r["end_date"])) for r in rows])


def orgs_table(rows):
    return table(["Organization", "Type", "Dates", "People"],
                 [(r["name"], r["type"], span(r["start_date"], r["end_date"]), r["members"]) for r in rows])


def section(title, subtitle, need, body):
    return (f'<section><h2>{escape(title)}</h2><div class="sub">{escape(subtitle)}</div>'
            f'<div class="need"><b>Outline asks for:</b> {escape(need)}</div>{body}</section>')


undated = undated_counts()
co_n = q("SELECT COUNT(*) n FROM relationships WHERE relationship_type_code = 'co_mentioned'")[0]["n"]

# Chapter 1: through 1823
d1 = period_data(LO, 1823)
ch1 = section(
    "Chapter 1 \u2014 Formation and change within SC; foundation of parties",
    "Through 1823",
    "SC's conditions before the tariffs, how they reflected and diverged from national politics, and how parties formed.",
    header_stats(d1)
    + "<h3>Positions</h3>" + positions_table(d1["positions"])
    + "<h3>Curated ties active by 1823</h3>" + ties_table(d1["ties"])
    + "<h3>Events</h3>" + events_table(d1["events"])
    + "<h3>Organizations</h3>" + orgs_table(d1["orgs"]))

# Chapter 2: mechanisms (all dates, with pre-1824 split)
mech_rel = {
    "Familial": ("kinship", "kinship_spouse", "kinship_sibling", "kinship_parent_child", "kinship_extended"),
    "Social": ("friendship", "academic"),
    "Political / legal / professional": ("political_alliance", "ideological_conflict", "legal_connection",
                                         "professional", "correspondence", "other"),
}
mech_org = {
    "Civic": ("civic_society", "fraternal_order", "benevolent", "literary_society", "political_club", "association"),
    "Religious": ("church",),
}


def rel_count(types, pre1824=False):
    marks = ",".join("?" * len(types))
    extra = f"AND {overlap('start_date', 'end_date', LO, 1823)}" if pre1824 else ""
    return q(f"SELECT COUNT(*) n FROM relationships WHERE relationship_type_code IN ({marks}) {extra}", *types)[0]["n"]


def org_count(types):
    marks = ",".join("?" * len(types))
    n = q(f"SELECT COUNT(*) n FROM organizations WHERE org_type_code IN ({marks})", *types)[0]["n"]
    m = q(f"""SELECT COUNT(*) n FROM person_organization po JOIN organizations o
              ON o.organization_id = po.organization_id WHERE o.org_type_code IN ({marks})""", *types)[0]["n"]
    return n, m


mech_rows = []
for name, types in mech_rel.items():
    mech_rows.append((name, rel_count(types), rel_count(types, True), "ties"))
for name, types in mech_org.items():
    n, m = org_count(types)
    mech_rows.append((name, n, 0, f"organizations ({m} memberships)"))
mech_rows.append(("Educational (school ties)",) + (org_count(("educational",))[0], 0,
                                                    f"organizations ({org_count(('educational',))[1]} memberships)"))

ch2 = section(
    "Chapter 2 \u2014 Formation of networks",
    "All dates, grouped by mechanism",
    "Civic, social, religious and familial mechanisms by which the network formed.",
    table(["Mechanism", "Records (any date)", "Ties active by 1823", "Counted as"], mech_rows)
    + "<h3>Curated ties by type</h3>"
    + bars(sorted(((r["t"], r["n"]) for r in q(
        "SELECT relationship_type_code t, COUNT(*) n FROM relationships "
        "WHERE relationship_type_code <> 'co_mentioned' GROUP BY 1")), key=lambda x: -x[1]))
    + "<h3>Organizations by type</h3>"
    + bars(sorted(((r["t"] or "(none)", r["n"]) for r in q(
        "SELECT org_type_code t, COUNT(*) n FROM organizations GROUP BY 1")), key=lambda x: -x[1]), "#7a8ca5")
    + '<p class="note">Civic and religious organizations are defined as types but have no rows, '
      'so those mechanisms cannot yet be shown.</p>')

# Chapter 3: 1824-1828
d3 = period_data(1824, 1828)
ch3 = section(
    "Chapter 3 \u2014 The Tariffs",
    "1824\u20131828",
    "Evidence that something changed in SC, and that it did not respond \u201ctypically\u201d to the tariffs.",
    header_stats(d3)
    + "<h3>Positions</h3>" + positions_table(d3["positions"])
    + "<h3>Curated ties active</h3>" + ties_table(d3["ties"])
    + "<h3>Events</h3>" + events_table(d3["events"])
    + "<h3>Organizations</h3>" + orgs_table(d3["orgs"]))

# Chapter 4: 1832-1833
d4 = period_data(1832, 1833)
ch4 = section(
    "Chapter 4 \u2014 The Network Becomes a Political Party",
    "1832\u20131833",
    "The 1832 and 1833 conventions, and the extremity of the Nullifiers driving polarized parties.",
    header_stats(d4)
    + "<h3>Positions by stance label</h3>" + bars(counts_by(d4["positions"], "label"), "#3a8f5c")
    + "<h3>Tie characterizations by alignment</h3>" + bars(counts_by(d4["relchars"], "align"), "#b5483a")
    + "<h3>Events</h3>" + events_table(d4["events"])
    + "<h3>Organizations</h3>" + orgs_table(d4["orgs"])
    + "<h3>Curated ties active</h3>" + ties_table(d4["ties"]))

# Coda: 1834 onward, with Perry and Petigru
d5 = period_data(1834, HI)


def person_block(pid, name):
    pos = q(f"""SELECT date_start, date_end, issue_category_code AS issue, position_label_code AS label,
                       stance_code AS stance FROM positions WHERE person_id = ? AND {yr('date_start')} >= 1834
                ORDER BY date_start""", pid)
    ties = q(f"""SELECT o.display_name AS other, r.relationship_type_code AS type, r.start_date, r.end_date
                 FROM relationships r
                 JOIN people o ON o.person_id = CASE WHEN r.person_low_id = ? THEN r.person_high_id
                                                     ELSE r.person_low_id END
                 WHERE (r.person_low_id = ? OR r.person_high_id = ?) AND r.relationship_type_code <> 'co_mentioned'
                   AND {overlap('r.start_date', 'r.end_date', 1834, HI)}
                 ORDER BY r.start_date""", pid, pid, pid)
    return (f"<h3>{escape(name)}</h3>"
            + stats([("positions after 1833", len(pos)), ("curated ties after 1833", len(ties))])
            + table(["Dates", "Issue", "Label", "Stance"],
                    [(span(r["date_start"], r["date_end"]), r["issue"], r["label"], r["stance"]) for r in pos],
                    "No positions dated after 1833.")
            + table(["Tie with", "Type", "Dates"],
                    [(r["other"], r["type"], span(r["start_date"], r["end_date"])) for r in ties],
                    "No curated ties dated after 1833."))


coda = section(
    "Coda \u2014 Perpetuation of a \u201cfailed\u201d party",
    "1834 onward; Perry and Petigru",
    "How the Unionist party/network reproduced itself after its defeat, traced through Perry and Petigru.",
    header_stats(d5)
    + person_block(PERRY_ID, "Benjamin Franklin Perry") + person_block(PETIGRU_ID, "James Louis Petigru")
    + "<h3>Events</h3>" + events_table(d5["events"])
    + "<h3>Organizations</h3>" + orgs_table(d5["orgs"])
    + "<h3>Party-affiliation characterizations by alignment</h3>"
    + bars(counts_by([r for r in d5["relchars"] if r["issue"] == "party_affiliation"], "align"), "#7a5aa6"))

html = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>What the database holds, by dissertation section</title>
<style>
 body {{ font-family: -apple-system, Helvetica, Arial, sans-serif; margin: 32px auto; max-width: 960px; color: #222; padding: 0 16px; }}
 h1 {{ font-size: 22px; margin-bottom: 4px; }}
 h2 {{ font-size: 18px; margin: 0 0 2px; }}
 h3 {{ font-size: 13px; margin: 18px 0 4px; color: #444; text-transform: uppercase; letter-spacing: .04em; }}
 section {{ border-top: 2px solid #ccd; margin-top: 34px; padding-top: 14px; }}
 .sub {{ color: #666; font-size: 13px; }}
 .need {{ font-size: 13px; color: #444; background: #f4f5f8; padding: 8px 10px; border-radius: 4px; margin: 10px 0; }}
 .stats {{ display: flex; gap: 10px; flex-wrap: wrap; margin: 8px 0; }}
 .stat {{ background: #eef3f7; border-radius: 4px; padding: 8px 14px; min-width: 96px; }}
 .stat.zero {{ background: #f6e8e5; }}
 .stat .n {{ font-size: 22px; font-weight: 600; }}
 .stat .l {{ font-size: 11.5px; color: #555; }}
 table {{ border-collapse: collapse; font-size: 13px; width: 100%; margin-top: 4px; }}
 th, td {{ text-align: left; padding: 3px 10px; border-bottom: 1px solid #e4e4e4; }}
 th {{ color: #555; font-weight: 600; }}
 .bar {{ display: flex; align-items: center; font-size: 13px; margin: 2px 0; }}
 .bl {{ width: 230px; text-align: right; padding-right: 10px; }}
 .bt {{ flex: 1; background: #f0f0f0; height: 14px; border-radius: 2px; }}
 .bt i {{ display: block; height: 100%; border-radius: 2px; }}
 .bn {{ width: 40px; padding-left: 8px; font-weight: 600; }}
 .empty {{ color: #a33; font-size: 13px; font-style: italic; }}
 .note {{ font-size: 12.5px; color: #555; }}
</style></head><body>
<h1>What the database holds, by dissertation section</h1>
<div class="sub">Built from unionism.db following the handwritten outline. Red tiles are zero.</div>
<p class="note">Excluded: {co_n:,} auto-generated &ldquo;co-mentioned&rdquo; relationships (stamped 1817&ndash;1865).
Records with a start date but no end date appear only in their start year&rsquo;s period. Undated records are not placed in any period: {undated['positions']} positions, {undated['ties']} curated ties,
{undated['relchars']} tie characterizations, {undated['orgs']} organizations.</p>
{ch1}
{ch2}
{ch3}
{ch4}
{coda}
</body></html>
"""
OUT.write_text(html, encoding="utf-8")
print(f"Wrote {OUT}")
