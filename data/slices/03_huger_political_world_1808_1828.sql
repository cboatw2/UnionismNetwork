-- 03_huger_political_world_1808_1828.sql
-- Slice: Judge Daniel Elliott Huger (person_id 94) — biography, kinship, mentorships,
-- and the Huger/Hamilton mentor–pupil fracture, from the draft chapter
-- "Building the Political World, c. 1808–1828".
--
-- Conventions:
--  * Re-runnable: every INSERT is guarded (WHERE NOT EXISTS or INSERT OR IGNORE).
--  * No stance smoothing: Huger's nullification positions (position_ids 14, 113)
--    already exist and are NOT touched; this slice only adds a corroborating
--    position_sources row (Kibler).
--  * Source conflicts (Princeton vs. Harvard; bar 1798 vs. 1811; first Charleston
--    firm vs. Beaufort partnership) are recorded in notes, not resolved.
--  * Unsourced draft facts (Huger's parents, DeSaussure tutelage) carry
--    source_id NULL on baseline relationship rows plus a "citation pending" note;
--    no claims-table (positions / relationship_characterizations) rows are made
--    without a source.

PRAGMA foreign_keys = ON;

BEGIN TRANSACTION;

------------------------------------------------------------------
-- 1. SOURCES (user-cited in the draft chapter)
------------------------------------------------------------------
INSERT INTO sources (source_type_code, title, creator, citation_full, notes)
SELECT 'secondary',
       'Biographical Directory of the South Carolina House of Representatives, vol. 4, 1791-1815',
       'N. Louise Bailey (ed.)',
       'Bailey, N. Louise, ed. Biographical Directory of the South Carolina House of Representatives. Vol. 4, 1791-1815.',
       'Huger entry cited at p. 292 in draft chapter "Building the Political World". Publisher/year not supplied by author; complete citation before defense.'
WHERE NOT EXISTS (SELECT 1 FROM sources WHERE title LIKE 'Biographical Directory of the South Carolina House%');

INSERT INTO sources (source_type_code, title, creator, url, citation_full, notes)
SELECT 'secondary',
       'Biographical Directory of the United States Congress - Huger, Daniel Elliott (H000917)',
       'United States Congress',
       'https://bioguide.congress.gov/search/bio/H000917',
       'Biographical Directory of the United States Congress, s.v. "Huger, Daniel Elliott," bioguide H000917.',
       'Cited in draft chapter for Huger''s circuit judgeship, 1819-1830.'
WHERE NOT EXISTS (SELECT 1 FROM sources WHERE title LIKE '%H000917%');

INSERT INTO sources (source_type_code, title, creator, citation_full, notes)
SELECT 'secondary',
       'Flowers, Guns, and Money: Joel Roberts Poinsett and the Paradoxes of American Patriotism',
       'Lindsay Schakenbach Regele',
       'Regele, Lindsay Schakenbach. Flowers, Guns, and Money: Joel Roberts Poinsett and the Paradoxes of American Patriotism. Chicago: University of Chicago Press, 2023.',
       'Cited in draft chapter at 116-17 (Poinsett-Huger NC/VA mission, Sept. 1832). Publisher/year supplied from publisher record; verify against author''s copy.'
WHERE NOT EXISTS (SELECT 1 FROM sources WHERE title LIKE 'Flowers, Guns, and Money%');

INSERT INTO sources (source_type_code, title, creator, citation_full, notes)
SELECT 'secondary',
       'South Carolina Encyclopedia, s.v. "Hamilton, James, Jr."',
       'South Carolina Encyclopedia (USC Institute for Southern Studies)',
       'South Carolina Encyclopedia, s.v. "Hamilton, James, Jr."',
       'Cited in draft chapter for Hamilton''s legal training under Huger and Drayton and his marriage to Elizabeth Heyward. Entry author/URL to be added when confirmed.'
WHERE NOT EXISTS (SELECT 1 FROM sources WHERE title LIKE 'South Carolina Encyclopedia%Hamilton%');

------------------------------------------------------------------
-- 2. PLACES: Berkeley County, Limerick plantation
------------------------------------------------------------------
INSERT INTO places (place_name, place_type_code, parent_place_id, region_sc_code, notes)
SELECT 'Berkeley County', 'county',
       (SELECT place_id FROM places WHERE place_name = 'South Carolina' AND place_type_code = 'state'),
       'lowcountry', 'Lowcountry county near Charleston; Huger family seat.'
WHERE NOT EXISTS (SELECT 1 FROM places WHERE place_name = 'Berkeley County' AND place_type_code = 'county');

INSERT INTO places (place_name, place_type_code, parent_place_id, region_sc_code, notes)
SELECT 'Limerick', 'plantation',
       (SELECT place_id FROM places WHERE place_name = 'Berkeley County' AND place_type_code = 'county'),
       'lowcountry',
       'Huger family rice plantation near Charleston; birthplace of Daniel Elliott Huger (1779). Draft chapter "Building the Political World".'
WHERE NOT EXISTS (SELECT 1 FROM places WHERE place_name = 'Limerick' AND place_type_code = 'plantation');

------------------------------------------------------------------
-- 3. NEW PEOPLE (guarded by full_name; checked against existing roster
--    2026-11-25: no Arthur Middleton / Isabella / Mary Izard / Sabina /
--    standalone Daniel Huger / Henry William DeSaussure / Elizabeth Heyward rows)
------------------------------------------------------------------
INSERT INTO people (full_name, display_name, race_code, gender, class_code, home_region_sc_code, notes)
SELECT 'Isabella Johannes Middleton', 'Isabella Johannes Middleton (Huger)', 'white', 'female', 'elite', 'lowcountry',
       'Married Daniel Elliott Huger in 1800; daughter of Arthur Middleton and Mary Izard. Bailey, Biographical Directory of the SC House, 4:292.'
WHERE NOT EXISTS (SELECT 1 FROM people WHERE full_name = 'Isabella Johannes Middleton');

INSERT INTO people (full_name, display_name, race_code, gender, class_code, home_region_sc_code, notes)
SELECT 'Arthur Middleton', 'Arthur Middleton', 'white', 'male', 'elite', 'lowcountry',
       'Father of Isabella Johannes Middleton (Huger). Bailey, Biographical Directory of the SC House, 4:292. Entered only as Isabella''s father; fuller biography not yet coded.'
WHERE NOT EXISTS (SELECT 1 FROM people WHERE full_name = 'Arthur Middleton');

INSERT INTO people (full_name, display_name, race_code, gender, class_code, home_region_sc_code, notes)
SELECT 'Mary Izard', 'Mary Izard (Middleton)', 'white', 'female', 'elite', 'lowcountry',
       'Mother of Isabella Johannes Middleton (Huger); wife of Arthur Middleton. Bailey, Biographical Directory of the SC House, 4:292.'
WHERE NOT EXISTS (SELECT 1 FROM people WHERE full_name = 'Mary Izard');

INSERT INTO people (full_name, display_name, race_code, gender, class_code, occupation, home_region_sc_code, notes)
SELECT 'Daniel Huger', 'Daniel Huger (father of D. E. Huger)', 'white', 'male', 'elite', 'Planter / Politician', 'lowcountry',
       'Father of Judge Daniel Elliott Huger (person_id 94). Continental Congressman; served as SC representative in the U.S. Congress; elite lowcountry planter. Family an early French Huguenot dynasty in colonial SC (fled France late 17th c.); thousands of acres on the SC coast in rice and indigo. Per draft chapter "Building the Political World"; printed citation pending. Distinct from son (94) and from NER stub "Huger" (618).'
WHERE NOT EXISTS (SELECT 1 FROM people WHERE full_name = 'Daniel Huger');

INSERT INTO people (full_name, display_name, race_code, gender, class_code, home_region_sc_code, notes)
SELECT 'Sabina Elliott Huger', 'Sabina Elliott Huger', 'white', 'female', 'elite', 'lowcountry',
       'Mother of Judge Daniel Elliott Huger (person_id 94); wife of Daniel Huger. Per draft chapter "Building the Political World"; printed citation pending.'
WHERE NOT EXISTS (SELECT 1 FROM people WHERE full_name = 'Sabina Elliott Huger');

INSERT INTO people (full_name, display_name, race_code, gender, class_code, occupation, home_region_sc_code, notes)
SELECT 'Henry William DeSaussure', 'Henry William DeSaussure', 'white', 'male', 'elite', 'Jurist / Attorney', 'lowcountry',
       'Daniel Elliott Huger read law under him; Huger then began his law career in Charleston. Per draft chapter "Building the Political World"; printed citation pending. Distinct from Henry A. Desaussure (person_id 1305).'
WHERE NOT EXISTS (SELECT 1 FROM people WHERE full_name = 'Henry William DeSaussure');

INSERT INTO people (full_name, display_name, race_code, gender, class_code, home_region_sc_code, notes)
SELECT 'Elizabeth Heyward', 'Elizabeth Heyward (Hamilton)', 'white', 'female', 'elite', 'lowcountry',
       'Heiress; married James Hamilton, Jr. (person_id 832). SC Encyclopedia, s.v. "Hamilton, James, Jr." Marriage date not supplied in draft; left NULL.'
WHERE NOT EXISTS (SELECT 1 FROM people WHERE full_name = 'Elizabeth Heyward');

------------------------------------------------------------------
-- 4. ENRICH Daniel Elliott Huger (94) — fill blanks + append notes
------------------------------------------------------------------
UPDATE people SET
  class_code = COALESCE(class_code, 'elite'),
  race_code = COALESCE(race_code, 'white'),
  occupation = 'Politician / Attorney / Judge',
  birth_place_id = COALESCE(birth_place_id,
      (SELECT place_id FROM places WHERE place_name = 'Limerick' AND place_type_code = 'plantation')),
  notes = notes || char(10) ||
      'Born 1779 at the family''s Limerick rice plantation, Berkeley County, to Daniel Huger (Continental Congressman; SC representative in U.S. Congress; elite lowcountry planter) and Sabina Elliott Huger; early French Huguenot planter dynasty (rice and indigo, thousands of coastal acres). Read law under Henry William DeSaussure; began law career in Charleston. SOURCE CONFLICT (education): College of New Jersey (Princeton) per draft''s sources, but Kibler (Benjamin F. Perry, South Carolina Unionist) says Harvard; bar admission reported as both 1798 and 1811 — recorded, not resolved. Circuit court judge, 1819-1830 (Bioguide H000917). Won SC House seat for St. Philip''s & St. Michael''s Parish, 1830; a leader of the Unionist Party through the Nullification Crisis; "unionism and democratic reform for South Carolina" (draft chapter "Building the Political World").'
WHERE person_id = 94
  AND notes NOT LIKE '%Limerick rice plantation%';

-- Flag (do not delete) the implausible SCC register match: a man born 1779,
-- sitting circuit judge 1819-1830, was not an SCC student 1824-1825; register's
-- "Daniel E. Huger" is likely a younger kinsman (son?). Awaiting user ruling.
UPDATE person_organization
SET notes = notes || ' | SUSPECT MATCH (flagged 2026-11-25): person 94 was born 1779 and a sitting circuit judge 1819-1830; draft chapter places his education at College of New Jersey (or Harvard per Kibler). Register entry likely a younger Daniel E. Huger. Review before relying on this row.'
WHERE person_org_id = 1750
  AND notes NOT LIKE '%SUSPECT MATCH%';

-- person_sources for Huger and the new people
INSERT OR IGNORE INTO person_sources (person_id, source_id, notes)
SELECT 94, source_id, 'Bailey 4:292 — Huger biography (marriage, family).' FROM sources WHERE title LIKE 'Biographical Directory of the South Carolina House%';
INSERT OR IGNORE INTO person_sources (person_id, source_id, notes)
SELECT 94, source_id, 'Bioguide H000917 — circuit court judge 1819-1830; state house service.' FROM sources WHERE title LIKE '%H000917%';
INSERT OR IGNORE INTO person_sources (person_id, source_id, notes)
SELECT p.person_id, s.source_id, 'Bailey 4:292 — Huger marriage/family entry.'
FROM people p, sources s
WHERE p.full_name IN ('Isabella Johannes Middleton','Arthur Middleton','Mary Izard')
  AND s.title LIKE 'Biographical Directory of the South Carolina House%';
INSERT OR IGNORE INTO person_sources (person_id, source_id, notes)
SELECT p.person_id, s.source_id, 'SC Encyclopedia, "Hamilton, James, Jr." — marriage to Elizabeth Heyward.'
FROM people p, sources s
WHERE p.full_name = 'Elizabeth Heyward'
  AND s.title LIKE 'South Carolina Encyclopedia%Hamilton%';

------------------------------------------------------------------
-- 5. ORGANIZATIONS + MEMBERSHIPS (offices/education for Huger)
------------------------------------------------------------------
INSERT INTO organizations (name, org_type_code, notes)
SELECT 'South Carolina House of Representatives', 'other', 'State legislative body.'
WHERE NOT EXISTS (SELECT 1 FROM organizations WHERE name = 'South Carolina House of Representatives');

INSERT INTO organizations (name, org_type_code, notes)
SELECT 'South Carolina circuit courts (state judiciary)', 'other', 'State circuit bench, used to date judgeships.'
WHERE NOT EXISTS (SELECT 1 FROM organizations WHERE name = 'South Carolina circuit courts (state judiciary)');

INSERT INTO organizations (name, org_type_code, notes)
SELECT 'College of New Jersey (Princeton)', 'educational', 'Later Princeton University.'
WHERE NOT EXISTS (SELECT 1 FROM organizations WHERE name = 'College of New Jersey (Princeton)');

INSERT INTO person_organization (person_id, organization_id, role, date_start, date_end, source_id, notes)
SELECT 94, o.organization_id, 'Representative, St. Philip''s & St. Michael''s Parish (Unionist Party leader)', '1830', NULL, s.source_id,
       'Won the seat in 1830; a leader of the Unionist Party through the Nullification Crisis. Parish and party-leadership detail from draft chapter; Bioguide H000917 confirms state house service. End date not asserted.'
FROM organizations o, sources s
WHERE o.name = 'South Carolina House of Representatives'
  AND s.title LIKE '%H000917%'
  AND NOT EXISTS (SELECT 1 FROM person_organization po WHERE po.person_id = 94 AND po.organization_id = o.organization_id);

INSERT INTO person_organization (person_id, organization_id, role, date_start, date_end, source_id, notes)
SELECT 94, o.organization_id, 'Circuit court judge', '1819', '1830', s.source_id,
       'Biographical Directory of the United States Congress, bioguide H000917.'
FROM organizations o, sources s
WHERE o.name = 'South Carolina circuit courts (state judiciary)'
  AND s.title LIKE '%H000917%'
  AND NOT EXISTS (SELECT 1 FROM person_organization po WHERE po.person_id = 94 AND po.organization_id = o.organization_id);

INSERT INTO person_organization (person_id, organization_id, role, source_id, notes)
SELECT 94, o.organization_id, 'Student', NULL,
       'Education per draft chapter: College of New Jersey (later Princeton). SOURCE CONFLICT: Kibler (Perry''s biographer) says Harvard; bar admission reported as both 1798 and 1811. Recorded as contested; dates and source deliberately left blank.'
FROM organizations o
WHERE o.name = 'College of New Jersey (Princeton)'
  AND NOT EXISTS (SELECT 1 FROM person_organization po WHERE po.person_id = 94 AND po.organization_id = o.organization_id);

------------------------------------------------------------------
-- 6. BASELINE RELATIONSHIPS
------------------------------------------------------------------
-- 6a. Perry (2) <-> Huger (94): mentor/friend (Kibler, 44, 84-86). No prior
--     non-co-mention row exists for this pair.
INSERT OR IGNORE INTO relationships (person_low_id, person_high_id, relationship_type_code, start_date, end_date, strength, alignment_status_code, source_id, notes)
VALUES (2, 94, 'friendship', '1824-01-01', '1854-08-21', 3, 'aligned', 12,
        'Huger met young Perry in Greenville while riding circuit as judge (Perry read law under Baylis J. Earle from 1824). Perry called Huger his "beau ideal of honour and chivalry." They rode the western circuit together in 1829, when Huger''s unionism and democratic-reform views became firmly impressed on Perry. Kibler, Benjamin F. Perry, 44, 84-86. End date = Huger''s death (consistent with relationship_id 2148).');

-- 6b. Poinsett (3) <-> Huger (94): Sept. 1832 NC/VA mission (Regele, 116-17).
--     Complements existing 1828-1830 alliance row (relationship_id 2243, Neumann 33);
--     new dated row rather than an overwrite, per the time model.
INSERT OR IGNORE INTO relationships (person_low_id, person_high_id, relationship_type_code, start_date, end_date, strength, alignment_status_code, source_id, notes)
SELECT 3, 94, 'political_alliance', '1832-09-01', '1833-03-15', 3, 'aligned', s.source_id,
       'September 1832: the Union and States'' Rights convention tasked Poinsett and Huger to travel to North Carolina and Virginia to gauge whether other southern states would consider a southern convention on reducing federal tariffs. The mission was unsuccessful, but the trip deepened their relationship and they continued working together against nullification. Regele, Flowers, Guns, and Money, 116-17.'
FROM sources s WHERE s.title LIKE 'Flowers, Guns, and Money%';

-- 6c. Huger (94) <-> Hamilton Jr. (832): mentor-pupil legal tie, later fractured.
--     Training dates not supplied by cited sources; deliberately NULL.
-- NOTE: UNIQUE(low,high,type,start_date) does NOT de-duplicate NULL start_dates
-- in SQLite, so every NULL-dated insert below carries an explicit NOT EXISTS guard.
INSERT INTO relationships (person_low_id, person_high_id, relationship_type_code, start_date, end_date, strength, alignment_status_code, source_id, notes)
SELECT 94, 832, 'legal_connection', NULL, NULL, 2, 'fractured', 6,
        'James Hamilton, Jr. read law under Daniel Elliott Huger (and under William Drayton) — Huger''s former pupil — before his bar admission; the mentor-pupil tie fractured politically when Hamilton led nullification against his former teacher. Training dates not asserted (not supplied by sources cited in draft). Pease & Pease, James Louis Petigru, 19-22; SC Encyclopedia, s.v. "Hamilton, James, Jr."'
WHERE NOT EXISTS (SELECT 1 FROM relationships WHERE person_low_id = 94 AND person_high_id = 832 AND relationship_type_code = 'legal_connection');

-- 6d. Drayton (5) <-> Hamilton Jr. (832): Hamilton also read law under Drayton.
INSERT INTO relationships (person_low_id, person_high_id, relationship_type_code, start_date, end_date, strength, alignment_status_code, source_id, notes)
SELECT 5, 832, 'legal_connection', NULL, NULL, 2, NULL, s.source_id,
       'Hamilton read law under William Drayton as well as under Daniel Elliott Huger. SC Encyclopedia, s.v. "Hamilton, James, Jr."; cf. Pease & Pease, 19-22. Dates not asserted.'
FROM sources s WHERE s.title LIKE 'South Carolina Encyclopedia%Hamilton%'
  AND NOT EXISTS (SELECT 1 FROM relationships WHERE person_low_id = 5 AND person_high_id = 832 AND relationship_type_code = 'legal_connection');

-- 6e. Kinship: Huger-Isabella (spouse, m. 1800); Isabella-Arthur, Isabella-Mary
--     (parent/child); Huger-Daniel Sr., Huger-Sabina (parent/child);
--     Huger-DeSaussure (read law under); Hamilton-Heyward (spouse).
INSERT OR IGNORE INTO relationships (person_low_id, person_high_id, relationship_type_code, start_date, strength, alignment_status_code, source_id, notes)
SELECT MIN(94, p.person_id), MAX(94, p.person_id), 'kinship_spouse', '1800-01-01', 3, 'aligned', s.source_id,
       'Daniel Elliott Huger married Isabella Johannes Middleton in 1800; she was the daughter of Arthur Middleton and Mary Izard. Bailey, Biographical Directory of the SC House, 4:292.'
FROM people p, sources s
WHERE p.full_name = 'Isabella Johannes Middleton'
  AND s.title LIKE 'Biographical Directory of the South Carolina House%';

INSERT INTO relationships (person_low_id, person_high_id, relationship_type_code, strength, source_id, notes)
SELECT MIN(a.person_id, b.person_id), MAX(a.person_id, b.person_id), 'kinship_parent_child', 3, s.source_id,
       'Arthur Middleton, father of Isabella Johannes Middleton (Huger). Bailey, 4:292.'
FROM people a, people b, sources s
WHERE a.full_name = 'Isabella Johannes Middleton' AND b.full_name = 'Arthur Middleton'
  AND s.title LIKE 'Biographical Directory of the South Carolina House%'
  AND NOT EXISTS (SELECT 1 FROM relationships r WHERE r.person_low_id = MIN(a.person_id, b.person_id) AND r.person_high_id = MAX(a.person_id, b.person_id) AND r.relationship_type_code = 'kinship_parent_child');

INSERT INTO relationships (person_low_id, person_high_id, relationship_type_code, strength, source_id, notes)
SELECT MIN(a.person_id, b.person_id), MAX(a.person_id, b.person_id), 'kinship_parent_child', 3, s.source_id,
       'Mary Izard (Middleton), mother of Isabella Johannes Middleton (Huger). Bailey, 4:292.'
FROM people a, people b, sources s
WHERE a.full_name = 'Isabella Johannes Middleton' AND b.full_name = 'Mary Izard'
  AND s.title LIKE 'Biographical Directory of the South Carolina House%'
  AND NOT EXISTS (SELECT 1 FROM relationships r WHERE r.person_low_id = MIN(a.person_id, b.person_id) AND r.person_high_id = MAX(a.person_id, b.person_id) AND r.relationship_type_code = 'kinship_parent_child');

INSERT INTO relationships (person_low_id, person_high_id, relationship_type_code, strength, source_id, notes)
SELECT MIN(94, p.person_id), MAX(94, p.person_id), 'kinship_parent_child', 3, NULL,
       'Daniel Huger (Continental Congressman; SC representative in U.S. Congress), father of Daniel Elliott Huger. Per draft chapter "Building the Political World"; printed citation pending — recorded, not smoothed.'
FROM people p WHERE p.full_name = 'Daniel Huger'
  AND NOT EXISTS (SELECT 1 FROM relationships r WHERE r.person_low_id = MIN(94, p.person_id) AND r.person_high_id = MAX(94, p.person_id) AND r.relationship_type_code = 'kinship_parent_child');

INSERT INTO relationships (person_low_id, person_high_id, relationship_type_code, strength, source_id, notes)
SELECT MIN(94, p.person_id), MAX(94, p.person_id), 'kinship_parent_child', 3, NULL,
       'Sabina Elliott Huger, mother of Daniel Elliott Huger. Per draft chapter "Building the Political World"; printed citation pending.'
FROM people p WHERE p.full_name = 'Sabina Elliott Huger'
  AND NOT EXISTS (SELECT 1 FROM relationships r WHERE r.person_low_id = MIN(94, p.person_id) AND r.person_high_id = MAX(94, p.person_id) AND r.relationship_type_code = 'kinship_parent_child');

INSERT INTO relationships (person_low_id, person_high_id, relationship_type_code, strength, source_id, notes)
SELECT MIN(94, p.person_id), MAX(94, p.person_id), 'legal_connection', 2, NULL,
       'Daniel Elliott Huger read law under Henry William DeSaussure; began his law career in Charleston. Per draft chapter "Building the Political World"; printed citation pending. Dates not asserted.'
FROM people p WHERE p.full_name = 'Henry William DeSaussure'
  AND NOT EXISTS (SELECT 1 FROM relationships r WHERE r.person_low_id = MIN(94, p.person_id) AND r.person_high_id = MAX(94, p.person_id) AND r.relationship_type_code = 'legal_connection');

INSERT INTO relationships (person_low_id, person_high_id, relationship_type_code, strength, alignment_status_code, source_id, notes)
SELECT MIN(832, p.person_id), MAX(832, p.person_id), 'kinship_spouse', 3, 'aligned', s.source_id,
       'James Hamilton, Jr. married Elizabeth Heyward, an heiress. SC Encyclopedia, s.v. "Hamilton, James, Jr." Marriage date not supplied in draft; left NULL.'
FROM people p, sources s
WHERE p.full_name = 'Elizabeth Heyward'
  AND s.title LIKE 'South Carolina Encyclopedia%Hamilton%'
  AND NOT EXISTS (SELECT 1 FROM relationships r WHERE r.person_low_id = MIN(832, p.person_id) AND r.person_high_id = MAX(832, p.person_id) AND r.relationship_type_code = 'kinship_spouse');

------------------------------------------------------------------
-- 7. ENRICH existing Huger-Petigru friendship (relationship_id 2131)
--    (baseline row currently has no notes/source; this is blanks-fill,
--     not a stance overwrite)
------------------------------------------------------------------
UPDATE relationships SET
  strength = COALESCE(strength, 3),
  source_id = COALESCE(source_id, 6),
  notes = COALESCE(notes, '') ||
      'Met c. 1809-1810 when Petigru, fresh from South Carolina College, taught at Huger''s plantation at Eutaw; Huger (about ten years his senior) befriended him, introduced him to area planter elites and to Whitehall''s library. Helped Petigru obtain the assistant teaching position at Beaufort College (1810); in 1816 used his influence in the state legislature to have Petigru elected solicitor for Beaufort District; in 1819 secured Petigru the junior partnership with James Hamilton, Jr. Pease & Pease, James Louis Petigru, 19-22; Carson, Life, Letters and Speeches of James Louis Petigru. SOURCE CONFLICT: some sources credit Huger with connecting Petigru to his first Charleston law firm; others characterize Huger and Petigru as law partners in Beaufort — recorded, not resolved.'
WHERE relationship_id = 2131
  AND (notes IS NULL OR notes NOT LIKE '%Whitehall%');

------------------------------------------------------------------
-- 8. RELATIONSHIP CHARACTERIZATIONS (claims; all sourced)
------------------------------------------------------------------
-- 8a. Perry-Huger: mentor alignment on nullification carried out of the 1829
--     circuit rides (Kibler, 44, 84-86).
INSERT OR IGNORE INTO relationship_characterizations
  (relationship_id, date_start, date_end, issue_category_code, scale_level_code,
   alignment_status_code, strength, claim_type_code, confidence_score,
   evidence_type_code, counterevidence_present, source_id, justification_note)
SELECT r.relationship_id, '1829-01-01', '1833-03-15', 'nullification', 'state',
       'aligned', 3, 'observed', 3, 'mixed', 0, 12,
       'Kibler, Benjamin F. Perry, 44, 84-86: Huger met Perry in Greenville while riding circuit; on their 1829 western-circuit rides Huger''s unionism and program of democratic reform for South Carolina became firmly impressed on Perry, who called Huger his "beau ideal of honour and chivalry." Coded as mentor-pupil alignment carrying into the Nullification Crisis.'
FROM relationships r
WHERE r.person_low_id = 2 AND r.person_high_id = 94 AND r.relationship_type_code = 'friendship';

-- 8b. Poinsett-Huger: joint anti-nullification mission, Sept. 1832 (Regele, 116-17).
INSERT OR IGNORE INTO relationship_characterizations
  (relationship_id, date_start, date_end, issue_category_code, scale_level_code,
   alignment_status_code, strength, claim_type_code, confidence_score,
   evidence_type_code, counterevidence_present, source_id, justification_note)
SELECT r.relationship_id, '1832-09-01', '1833-03-15', 'nullification', 'regional',
       'aligned', 3, 'observed', 3, 'indirect_reference', 0, s.source_id,
       'Regele, Flowers, Guns, and Money, 116-17: the September 1832 Union and States'' Rights convention tasked Poinsett and Huger to travel to North Carolina and Virginia to gauge southern interest in a convention on tariff reduction. The mission failed, but the trip deepened the relationship and the two continued working together against nullification. Regional scale: the claim concerns inter-state coalition work, not only SC politics.'
FROM relationships r, sources s
WHERE r.person_low_id = 3 AND r.person_high_id = 94
  AND r.relationship_type_code = 'political_alliance' AND r.start_date = '1832-09-01'
  AND s.title LIKE 'Flowers, Guns, and Money%';

-- 8c. Huger-Hamilton: mentor-pupil fracture over nullification (window matches
--     rc 4 and rc 8 convention: 1830-07-01 to 1833-03-15).
INSERT OR IGNORE INTO relationship_characterizations
  (relationship_id, date_start, date_end, issue_category_code, scale_level_code,
   alignment_status_code, strength, claim_type_code, confidence_score,
   evidence_type_code, counterevidence_present, source_id, justification_note)
SELECT r.relationship_id, '1830-07-01', '1833-03-15', 'nullification', 'state',
       'fractured', 3, 'observed', 3, 'mixed', 0, 6,
       'Mentor-pupil political fracture: James Hamilton, Jr., who had read law under Huger, sided with nullification and led the Nullifier movement (governor, convention president) while his former teacher led Unionist resistance in the SC House from 1830. Pease & Pease, James Louis Petigru, 19-22; SC Encyclopedia, s.v. "Hamilton, James, Jr." Window follows the project''s nullification-fracture convention (cf. rc 4, rc 8).'
FROM relationships r
WHERE r.person_low_id = 94 AND r.person_high_id = 832 AND r.relationship_type_code = 'legal_connection';

-- 8 multi-source attribution (dual-write convention)
INSERT OR IGNORE INTO relchar_sources (relationship_characterization_id, source_id, source_role, notes)
SELECT rc.relationship_characterization_id, 12, 'primary', 'Kibler, Benjamin F. Perry, 44, 84-86.'
FROM relationship_characterizations rc JOIN relationships r ON r.relationship_id = rc.relationship_id
WHERE r.person_low_id = 2 AND r.person_high_id = 94 AND r.relationship_type_code = 'friendship'
  AND rc.issue_category_code = 'nullification' AND rc.date_start = '1829-01-01';

INSERT OR IGNORE INTO relchar_sources (relationship_characterization_id, source_id, source_role, notes)
SELECT rc.relationship_characterization_id, s.source_id, 'primary', 'Regele, Flowers, Guns, and Money, 116-17.'
FROM relationship_characterizations rc
JOIN relationships r ON r.relationship_id = rc.relationship_id, sources s
WHERE r.person_low_id = 3 AND r.person_high_id = 94 AND r.relationship_type_code = 'political_alliance'
  AND rc.date_start = '1832-09-01' AND s.title LIKE 'Flowers, Guns, and Money%';

INSERT OR IGNORE INTO relchar_sources (relationship_characterization_id, source_id, source_role, notes)
SELECT rc.relationship_characterization_id, 6, 'primary', 'Pease & Pease, James Louis Petigru, 19-22 — Hamilton as Huger''s law pupil.'
FROM relationship_characterizations rc JOIN relationships r ON r.relationship_id = rc.relationship_id
WHERE r.person_low_id = 94 AND r.person_high_id = 832 AND rc.issue_category_code = 'nullification';

INSERT OR IGNORE INTO relchar_sources (relationship_characterization_id, source_id, source_role, notes)
SELECT rc.relationship_characterization_id, s.source_id, 'secondary', 'SC Encyclopedia, "Hamilton, James, Jr." — legal training under Huger and Drayton; nullification leadership.'
FROM relationship_characterizations rc
JOIN relationships r ON r.relationship_id = rc.relationship_id, sources s
WHERE r.person_low_id = 94 AND r.person_high_id = 832 AND rc.issue_category_code = 'nullification'
  AND s.title LIKE 'South Carolina Encyclopedia%Hamilton%';

------------------------------------------------------------------
-- 9. POSITIONS: none inserted. Huger's nullification stance already exists
--    (position 14, constitutional_unionist/opposes, 1830-01-01..1833-03-15,
--    Pease; position 113, unionist/opposes, undated, Remonstrance source 18).
--    Add Kibler as corroborating secondary source on position 14 only.
------------------------------------------------------------------
INSERT OR IGNORE INTO position_sources (position_id, source_id, source_role, notes)
VALUES (14, 12, 'secondary',
        'Kibler, Benjamin F. Perry, 44, 84-86 — Huger''s unionism and democratic-reform program as impressed on Perry; corroborates the Unionist coding.');

COMMIT;
