#!/usr/bin/env python3
"""Generate lib/constitution-data.ts from the official Kenya Law PDF."""

from __future__ import annotations

import json
import re
from pathlib import Path

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
PDF_PATH = ROOT / "lib" / "The_Constitution_of_Kenya_2010.pdf"
OUT_PATH = ROOT / "lib" / "constitution-data.ts"

CHAPTER_TITLES = {
    1: "Sovereignty of the People and Supremacy of this Constitution",
    2: "The Republic",
    3: "Citizenship",
    4: "The Bill of Rights",
    5: "Land and Environment",
    6: "Leadership and Integrity",
    7: "Representation of the People",
    8: "The Legislature",
    9: "The Executive",
    10: "The Judiciary",
    11: "Devolved Government",
    12: "Public Finance",
    13: "The Public Service",
    14: "National Security",
    15: "Commissions and Independent Offices",
    16: "Amendment of this Constitution",
    17: "General Provisions",
    18: "Transitional and Consequential Provisions",
}

ROMAN = {
    "ONE": 1, "TWO": 2, "THREE": 3, "FOUR": 4, "FIVE": 5, "SIX": 6,
    "SEVEN": 7, "EIGHT": 8, "NINE": 9, "TEN": 10, "ELEVEN": 11,
    "TWELVE": 12, "THIRTEEN": 13, "FOURTEEN": 14, "FIFTEEN": 15,
    "SIXTEEN": 16, "SEVENTEEN": 17, "EIGHTEEN": 18,
}

# Official article ranges per chapter (Kenya Constitution 2010).
CHAPTER_ARTICLE_RANGES: list[tuple[int, int, int]] = [
    (1, 1, 6),
    (2, 7, 11),
    (3, 12, 18),
    (4, 19, 59),  # includes 58–59 (emergency; human rights commission)
    (5, 60, 72),
    (6, 73, 80),
    (7, 81, 92),
    (8, 93, 128),
    (9, 129, 158),
    (10, 159, 173),
    (11, 174, 200),
    (12, 201, 231),
    (13, 232, 237),
    (14, 238, 247),
    (15, 248, 254),
    (16, 255, 257),
    (17, 258, 260),
    (18, 261, 264),
]

# Article titles from official TOC (PDF table of contents).
ARTICLE_TITLES: dict[int, str] = {}
_TOC_BLOCK = """
1 Sovereignty of the people.
2 Supremacy of this Constitution.
3 Defence of this Constitution.
4 Declaration of the Republic.
5 Territory of Kenya.
6 Devolution and access to services.
7 National, official and other languages.
8 State and religion.
9 National symbols and national days.
10 National values and principles of governance.
11 Culture.
12 Entitlements of citizens.
13 Acquisition of citizenship.
14 Citizenship by birth.
15 Citizenship by registration.
16 Dual citizenship.
17 Citizenship by registration to cease.
18 Legislation on citizenship.
19 Rights and fundamental freedoms.
20 Application of Bill of Rights.
21 Implementation of rights and fundamental freedoms.
22 Enforcement of Bill of Rights.
23 Authority of courts to uphold and enforce the Bill of Rights.
24 Limitation of rights and fundamental freedoms.
25 Fundamental rights and freedoms that may not be limited.
26 Right to life.
27 Equality and freedom from discrimination.
28 Human dignity.
29 Freedom and security of the person.
30 Slavery, servitude and forced labour.
31 Privacy.
32 Freedom of conscience, religion, belief and opinion.
33 Freedom of expression.
34 Freedom of the media.
35 Access to information.
36 Freedom of association.
37 Assembly, demonstration, picketing and petition.
38 Political rights.
39 Freedom of movement and residence.
40 Protection of right to property.
41 Labour relations.
42 Environment.
43 Economic and social rights.
44 Language and culture.
45 Family.
46 Consumer rights.
47 Fair administrative action.
48 Access to justice.
49 Rights of arrested persons.
50 Fair hearing.
51 Rights of persons detained, held in custody or imprisoned.
52 Interpretation of this Part.
53 Children.
54 Persons with disabilities.
55 Youth.
56 Minorities and marginalised groups.
57 Older members of society.
58 State of emergency.
59 Kenya National Human Rights and Equality Commission.
60 Principles of land policy.
61 Classification of land.
62 Public land.
63 Community land.
64 Private land.
65 Landholding by non-citizens.
66 Regulation of land use and property.
67 National Land Commission.
68 Legislation on land.
69 Obligations in respect of the environment.
70 Enforcement of environmental rights.
71 Agreements relating to natural resources.
72 Legislation relating to the environment.
73 Responsibilities of leadership.
74 Oath of office of State officers.
75 Conduct of State officers.
76 Financial probity of State officers.
77 Restriction on activities of State officers.
78 Citizenship and leadership.
79 Legislation to establish the ethics and anti-corruption commission.
80 Legislation on leadership.
81 General principles for the electoral system.
82 Legislation on elections.
83 Registration as a voter.
84 Candidates for election and political parties to comply with code of conduct.
85 Eligibility to stand as an independent candidate.
86 Voting.
87 Electoral disputes.
88 Independent Electoral and Boundaries Commission.
89 Delimitation of electoral units.
90 Allocation of party list seats.
91 Basic requirements for political parties.
92 Legislation on political parties.
93 Establishment of Parliament.
94 Role of Parliament.
95 Role of the National Assembly.
96 Role of the Senate.
97 Membership of the National Assembly.
98 Membership of the Senate.
99 Qualifications and disqualifications for election as member of Parliament.
100 Promotion of representation of marginalised groups.
101 Election of members of Parliament.
102 Term of Parliament.
103 Vacation of office of member of Parliament.
104 Right of recall.
105 Determination of questions of membership.
106 Speakers and Deputy Speakers of Parliament.
107 Presiding in Parliament.
108 Party leaders.
109 Exercise of legislative powers.
110 Bills concerning county government.
111 Special Bills concerning county governments.
112 Ordinary Bills concerning county governments.
113 Mediation committees.
114 Money Bills.
115 Presidential assent and referral.
116 Coming into force of laws.
117 Powers, privileges and immunities.
118 Public access and participation.
119 Right to petition Parliament.
120 Official languages of Parliament.
121 Quorum.
122 Voting in Parliament.
123 Decisions of Senate.
124 Committees and Standing Orders.
125 Power to call for evidence.
126 Location of sittings of Parliament.
127 Parliamentary Service Commission.
128 Clerks and staff of Parliament.
129 Principles of executive authority.
130 The National Executive.
131 Authority of the President.
132 Functions of the President.
133 Power of mercy.
134 Exercise of presidential powers during temporary incumbency.
135 Decisions of the President.
136 Election of the President.
137 Qualifications and disqualifications for election as President.
138 Procedure at presidential election.
139 Death before assuming office.
140 Questions as to validity of presidential election.
141 Assumption of office of President.
142 Term of office of President.
143 Protection from legal proceedings.
144 Removal of President on grounds of incapacity.
145 Removal of President by impeachment.
146 Vacancy in the office of President.
147 Functions of the Deputy President.
148 Election and swearing-in of Deputy President.
149 Vacancy in the office of Deputy President.
150 Removal of Deputy President.
151 Remuneration and benefits of President and Deputy President.
152 Cabinet.
153 Decisions, responsibility and accountability of the Cabinet.
154 Secretary to the Cabinet.
155 Principal Secretaries.
156 Attorney-General.
157 Director of Public Prosecutions.
158 Removal and resignation of Director of Public Prosecutions.
159 Judicial authority.
160 Independence of the Judiciary.
161 Judicial offices and officers.
162 System of courts.
163 Supreme Court.
164 Court of Appeal.
165 High Court.
166 Appointment of Chief Justice, Deputy Chief Justice and other judges.
167 Tenure of office of the Chief Justice and other judges.
168 Removal from office.
169 Subordinate courts.
170 Kadhis' Courts.
171 Establishment of the Judicial Service Commission.
172 Functions of the Judicial Service Commission.
173 Judiciary Fund.
174 Objects of devolution.
175 Principles of devolved government.
176 County governments.
177 Membership of county assembly.
178 Speaker of a county assembly.
179 County executive committees.
180 Election of county governor and deputy county governor.
181 Removal of a county government.
182 Vacancy in the office of county governor.
183 Functions of county executive committees.
184 Urban areas and cities.
185 Legislative authority of county assemblies.
186 Respective functions and powers of national and county governments.
187 Transfer of functions and powers between levels of government.
188 Boundaries of counties.
189 Cooperation between national and county governments.
190 Support for county governments.
191 Conflict of laws.
192 Suspension of county government.
193 Qualifications for election as member of county assembly.
194 Vacation of office of member of county assembly.
195 County assembly power to summon witnesses.
196 Public participation and county assembly powers, privileges and immunities.
197 County assembly gender balance and diversity.
198 County government during transition.
199 Publication of county legislation.
200 Legislation on Chapter.
201 Principles of public finance.
202 Equitable sharing of national revenue.
203 Equitable share and other financial laws.
204 Equalisation Fund.
205 Consultation on financial legislation affecting counties.
206 Consolidated Fund and other public funds.
207 Revenue Funds for county governments.
208 Contingencies Fund.
209 Power to impose taxes and charges.
210 Imposition of tax.
211 Borrowing by national government.
212 Borrowing by counties.
213 Loan guarantees by national government.
214 Public debt.
215 Commission on Revenue Allocation.
216 Functions of the Commission on Revenue Allocation.
217 Division of revenue.
218 Annual Division and Allocation of Revenue Bills.
219 Transfer of equitable share.
220 Form, content and timing of budgets.
221 Budget estimates and annual Appropriation Bill.
222 Expenditure before annual budget is passed.
223 Supplementary appropriation.
224 County appropriation Bills.
225 Financial control.
226 Accounts and audit of public entities.
227 Procurement of public goods and services.
228 Controller of Budget.
229 Auditor-General.
230 Salaries and Remuneration Commission.
231 Central Bank of Kenya.
232 Values and principles of public service.
233 The Public Service Commission.
234 Functions and powers of the Public Service Commission.
235 Staffing of county governments.
236 Protection of public officers.
237 Teachers Service Commission.
238 Principles of national security.
239 National security organs.
240 Establishment of the National Security Council.
241 Establishment of Defence Forces and Defence Council.
242 Establishment of National Intelligence Service.
243 Establishment of the National Police Service.
244 Objects and functions of the National Police Service.
245 Command of the National Police Service.
246 National Police Service Commission.
247 Other police services.
248 Application of Chapter.
249 Objects, authority and funding of commissions and independent offices.
250 Composition, appointment and terms of office.
251 Removal from office.
252 General functions and powers.
253 Incorporation of commissions and independent offices.
254 Reporting by commissions and independent offices.
255 Amendment of this Constitution.
256 Amendment by parliamentary initiative.
257 Amendment by popular initiative.
258 Enforcement of this Constitution.
259 Construing this Constitution.
260 Interpretation.
261 Consequential legislation.
262 Transitional and consequential provisions.
263 Effective Date.
264 Repeal of previous constitution.
"""
for line in _TOC_BLOCK.strip().splitlines():
    parts = line.split(" ", 1)
    if len(parts) == 2:
        ARTICLE_TITLES[int(parts[0])] = parts[1].rstrip(".")

SPECIAL_STARTS: dict[int, str] = {
    1: "1. (1) All sovereign power",
    9: "9. (1) The national symbols",
    163: "163. (1) There is established the Supreme Court",
    262: "262. The transitional and consequential provisions",
}


def article_chapter(num: int) -> int:
    for ch, start, end in CHAPTER_ARTICLE_RANGES:
        if start <= num <= end:
            return ch
    return 0


def load_pdf_text() -> str:
    return "\n".join(page.extract_text() or "" for page in PdfReader(str(PDF_PATH)).pages)


def normalize(text: str) -> str:
    text = text.replace("\u2013", "-").replace("\u2014", "-").replace("\ufffd", "")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text


def find_body_bounds(text: str) -> tuple[int, int]:
    start = text.find(SPECIAL_STARTS[1])
    if start < 0:
        raise RuntimeError("Could not find Article 1 in PDF")
    end = text.find("\nSCHEDULES", start)
    if end < 0:
        end = text.find("SCHEDULES", start)
    if end < 0:
        raise RuntimeError("Could not find SCHEDULES section in PDF")
    return start, end


def find_article_positions(text: str, body_start: int, body_end: int) -> dict[int, int]:
    positions: dict[int, int] = {1: body_start}
    search_from = body_start
    min_gap = 120

    for n in range(2, 265):
        found = None
        if n in SPECIAL_STARTS:
            needle = SPECIAL_STARTS[n]
            idx = text.find(needle, search_from + min_gap)
            if idx >= 0 and idx < body_end:
                found = idx + (0 if needle.startswith("\n") else 0)
                if not needle.startswith("\n"):
                    found = idx
                else:
                    found = idx + 1
        if found is None:
            for needle in (f"\n{n}. (1)", f"\n{n}. (", f"\n{n}. "):
                idx = text.find(needle, search_from + min_gap)
                if idx >= 0 and idx < body_end:
                    found = idx + 1
                    break
        if found is None:
            print(f"WARN: could not locate article {n}")
            continue
        positions[n] = found
        search_from = found

    return positions


def _title_line_match(line: str, article_title: str) -> bool:
    """True only for a short standalone PDF heading line — not clause (1) text."""
    line = line.strip()
    if not line:
        return False
    a = line.rstrip(".").lower()
    b = article_title.strip().rstrip(".").lower()
    # Exact title line (optional period), e.g. "Culture." or "National values..."
    if a == b:
        return True
    # Title plus trivial suffix (punctuation / PART label), still a heading not body text
    if a.startswith(b) and len(a) <= len(b) + 15:
        return True
    # Opening clauses are longer sentences and must not be stripped (Art. 10, 11, etc.)
    return False


def clean_body(raw: str, title: str, next_title: str | None = None) -> str:
    raw = raw.strip()
    raw = re.sub(r"^\d+\.\s*", "", raw, count=1)
    raw = re.sub(r"^\(1\)\s+", "", raw, count=1)
    lines = raw.split("\n")
    if lines:
        first = lines[0].strip()
        if len(first) < 120 and _title_line_match(first, title):
            lines = lines[1:]
    raw = "\n".join(lines)
    raw = normalize(raw)
    raw = re.sub(r"\n\d+\nConstitution of Kenya, 2010\n?", "\n", raw)
    raw = re.sub(r"\nConstitution of Kenya, 2010\n?", "\n", raw)
    raw = re.sub(r" Constitution of Kenya, 2010\n", "\n", raw)

    # Drop standalone PDF page numbers (e.g. "156" on its own line).
    lines = [
        ln
        for ln in raw.split("\n")
        if ln.strip() and not re.fullmatch(r"\d{1,3}", ln.strip())
    ]

    # PDF places the next article's heading at the end of the previous article.
    while lines:
        last = lines[-1].strip()
        if not last:
            lines.pop()
            continue
        if re.match(r"^CHAPTER\s+", last, re.I):
            lines.pop()
            continue
        if re.match(r"^PART\s+\d+", last, re.I):
            lines.pop()
            continue
        if last == "Constitution of Kenya, 2010":
            lines.pop()
            continue
        if next_title and _title_line_match(last, next_title):
            if len(lines) > 1:
                lines.pop()
                continue
            break
        break

    # Remove trailing multi-line CHAPTER / PART blocks (e.g. before Ch. 18).
    while lines:
        tail = "\n".join(lines[-3:]).strip()
        if re.search(r"CHAPTER\s+(ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|ELEVEN|TWELVE|THIRTEEN|FOURTEEN|FIFTEEN|SIXTEEN|SEVENTEEN|EIGHTEEN)", tail, re.I):
            if re.match(r"^CHAPTER\s+", lines[-1].strip(), re.I):
                lines.pop()
                continue
            if re.match(r"^(PROVISIONS|OFFICES)?\.?$", lines[-1].strip(), re.I):
                lines.pop()
                continue
        break

    # Trailing title sometimes glued to last clause: "...county level.\nSupremacy..."
    if next_title and lines:
        last = lines[-1].strip()
        nt = next_title.strip().rstrip(".")
        for sep in (f". {nt}.", f". {nt}", f"-\n{nt}.", f"-\n{nt}"):
            if sep.lower() in last.lower():
                idx = last.lower().find(nt.lower())
                if idx > 0:
                    lines[-1] = last[:idx].rstrip(".- \n")
                break

    return "\n".join(lines).strip()


def build_articles(text: str, positions: dict[int, int], body_end: int) -> list[dict]:
    nums = sorted(positions.keys())
    articles: list[dict] = []
    for i, num in enumerate(nums):
        end = positions[nums[i + 1]] if i + 1 < len(nums) else body_end
        title = ARTICLE_TITLES.get(num, f"Article {num}")
        next_title = ARTICLE_TITLES.get(nums[i + 1]) if i + 1 < len(nums) else None
        body = clean_body(text[positions[num] : end], title, next_title)
        if len(body) < 20:
            print(f"WARN: article {num} short body ({len(body)} chars)")
        ch = article_chapter(num)
        if not ch:
            print(f"WARN: article {num} outside chapter ranges")
            continue
        articles.append({"num": num, "title": title, "text": body, "chapter": ch})
    return articles


def group_by_chapter(articles: list[dict]) -> list[dict]:
    chapters: dict[int, list[dict]] = {n: [] for n in range(1, 19)}
    for a in articles:
        chapters[a["chapter"]].append({"num": a["num"], "title": a["title"], "text": a["text"]})
    return [
        {"num": ch_num, "title": CHAPTER_TITLES[ch_num], "articles": sorted(chapters[ch_num], key=lambda x: x["num"])}
        for ch_num in range(1, 19)
        if chapters[ch_num]
    ]


DAILY_FACTS_AND_FAQS = '''
export const DAILY_FACTS = [
  { fact: "Every Kenyan has the right to a clean and healthy environment — for both present and future generations.", chap: 4, art: 42 },
  { fact: "There is no State religion in Kenya. The Constitution explicitly separates government from religion.", chap: 2, art: 8 },
  { fact: "The President of Kenya cannot serve more than two terms of office, protecting against indefinite executive power.", chap: 9, art: 142 },
  { fact: "Every child in Kenya has the constitutional right to free and compulsory basic education.", chap: 4, art: 53 },
  { fact: "All land in Kenya ultimately belongs to the people collectively — as a nation, as communities, and as individuals.", chap: 5, art: 61 },
  { fact: "The right to go on strike is a constitutionally guaranteed labour right for every Kenyan worker.", chap: 4, art: 41 },
  { fact: "The Judiciary is constitutionally independent and shall not be subject to the control of any person or authority.", chap: 10, art: 160 },
  { fact: "Kenya's national language is Kiswahili. Both Kiswahili and English are the official languages.", chap: 2, art: 7 },
  { fact: "Every citizen has the constitutional right to access information held by the State.", chap: 4, art: 35 },
  { fact: "No person may be subjected to torture or cruel treatment — this right cannot be limited under any circumstance.", chap: 4, art: 25 },
  { fact: "Kenya has 47 counties, each with its own county assembly and county executive committee.", chap: 11, art: 176 },
  { fact: "Every Kenyan has the right to human dignity, and the Constitution requires that dignity be respected and protected.", chap: 4, art: 28 },
  { fact: "Freedom of the media is constitutionally guaranteed. The State cannot control or interfere with broadcasting or publishing.", chap: 4, art: 34 },
  { fact: "The national government must maintain a tree cover of at least ten per cent of the land area of Kenya.", chap: 5, art: 69 },
  { fact: "Every person in Kenya has the right to emergency medical treatment — it cannot be denied.", chap: 4, art: 43 },
  { fact: "State authority is a public trust. Every State officer is required to serve the people, not rule them.", chap: 6, art: 73 },
  { fact: "Every Kenyan adult has the right to vote by secret ballot in any election or referendum.", chap: 4, art: 38 },
  { fact: "Parliament consists of two chambers: the National Assembly and the Senate, representing constituencies and counties respectively.", chap: 8, art: 93 },
  { fact: "No more than two-thirds of the members of any county representative body may be of the same gender.", chap: 11, art: 175 },
  { fact: "Only the national government can impose income tax, VAT, and excise duty. Counties can impose property rates.", chap: 12, art: 209 },
  { fact: "Revenue raised nationally is shared equitably between the national government and all 47 county governments.", chap: 12, art: 202 },
  { fact: "Every Kenyan has the right to privacy — including protection of their home, possessions and communications.", chap: 4, art: 31 },
  { fact: "Children's best interests are of paramount importance in every matter concerning a child under the Constitution.", chap: 4, art: 53 },
  { fact: "Public offices must be filled by individuals who display integrity, impartiality and objectivity.", chap: 6, art: 73 },
  { fact: "The objects of devolution include giving communities the power to manage their own affairs and further their development.", chap: 11, art: 174 },
  { fact: "Every person in Kenya has the right to peaceful assembly, demonstration, and picketing.", chap: 4, art: 37 },
  { fact: "The State must ensure that minorities and marginalised groups participate in governance and other spheres of life.", chap: 4, art: 56 },
  { fact: "Dual citizenship is permitted — a Kenyan citizen by birth does not lose citizenship by acquiring citizenship of another country.", chap: 3, art: 16 },
  { fact: "Every arrested person has the right to remain silent and the right to communicate with an advocate.", chap: 4, art: 49 },
  { fact: "The Senate's key role is to protect the interests of the 47 counties and determine how national revenue is shared among them.", chap: 8, art: 96 },
];

export const FAQS = [
  { q: "Can the government take my land or property?", a: "The State cannot arbitrarily deprive you of property. Any acquisition must be for a public purpose, done lawfully, and come with prompt and just compensation. You also have the right to challenge the acquisition in court.", chap: 4, art: 40 },
  { q: "Do I have the right to information held by the government?", a: "Yes. Every citizen has the right to access information held by the State. The government is also obligated to publish and publicise any important information affecting the nation.", chap: 4, art: 35 },
  { q: "What are my rights if I am arrested?", a: "You have the right to be told why you were arrested, to remain silent, to contact a lawyer, to be treated with dignity, and not to be detained without trial. You must also be brought before a court as soon as reasonably possible.", chap: 4, art: 49 },
  { q: "Can I be tortured or subjected to cruel treatment?", a: "Absolutely not. Freedom from torture and cruel, inhuman or degrading treatment is one of the rights that cannot be limited under any circumstances — not even during a state of emergency.", chap: 4, art: 25 },
  { q: "How many counties does Kenya have?", a: "Kenya has 47 counties as specified in the First Schedule of the Constitution. Each county has its own government consisting of a county assembly and a county executive committee headed by a governor.", chap: 11, art: 176 },
  { q: "Who can run for President?", a: "To run for President you must be a Kenyan citizen by birth, eligible to be a Member of Parliament, at least 35 years old on election day, and nominated by a political party or standing as an independent with at least 2,000 supporters from a majority of counties.", chap: 9, art: 137 },
  { q: "What is the role of the Senate?", a: "The Senate represents the 47 counties and protects their interests. It participates in law-making on matters affecting counties, determines how national revenue is shared among counties, and exercises oversight over county governments.", chap: 8, art: 96 },
  { q: "Does Kenya have freedom of the press?", a: "Yes. The Constitution guarantees freedom and independence of all media — electronic, print and digital. The State is prohibited from interfering with or controlling anyone engaged in broadcasting or publishing.", chap: 4, art: 34 },
  { q: "What economic and social rights do I have?", a: "Every person has the right to health care, adequate housing, food, clean water, social security, and education. A person cannot be denied emergency medical treatment under any circumstances.", chap: 4, art: 43 },
  { q: "Can I own land anywhere in Kenya?", a: "Yes. Every person has the right to acquire and own property in any part of Kenya. However, non-citizens face limitations on freehold land ownership. All land ultimately belongs to the people of Kenya collectively.", chap: 5, art: 61 },
  { q: "What rights do children have?", a: "Every child has the right to a name and nationality from birth, free and compulsory basic education, nutrition, shelter, health care, and protection from abuse, neglect and exploitation. A child's best interests are paramount in all matters.", chap: 4, art: 53 },
  { q: "How can I enforce my constitutional rights?", a: "Every person has the right to go to the High Court to seek redress if their rights have been violated or threatened. You can do this personally, on behalf of someone else, as part of a group, or in the public interest.", chap: 4, art: 22 },
];
'''


def main() -> None:
    text = normalize(load_pdf_text())
    body_start, body_end = find_body_bounds(text)
    positions = find_article_positions(text, body_start, body_end)

    # Manual fixes for articles missed by sequential scan
    for num, needle in SPECIAL_STARTS.items():
        if num not in positions and num > 1:
            idx = text.find(needle, body_start)
            if idx >= 0 and idx < body_end:
                positions[num] = idx if num == 1 else idx + (1 if needle.startswith("\n") else 0)

    articles = build_articles(text, positions, body_end)
    chapters = group_by_chapter(articles)
    total = sum(len(c["articles"]) for c in chapters)
    print(f"Generated {len(chapters)} chapters, {total} articles")

    all_nums = {a["num"] for c in chapters for a in c["articles"]}
    missing = [n for n in range(1, 265) if n not in all_nums]
    if missing:
        print(f"Still missing articles: {missing}")

    for ch in chapters:
        arts = ch["articles"]
        print(f"  Ch {ch['num']:2} ({ch['title'][:30]}...): {arts[0]['num']}-{arts[-1]['num']} ({len(arts)} arts)")

    header = """// lib/constitution-data.ts
// Generated from lib/The_Constitution_of_Kenya_2010.pdf via scripts/generate-constitution-data.py
// Regenerate: python scripts/generate-constitution-data.py

export interface Article {
  num: number;
  title: string;
  text: string;
}

export interface Chapter {
  num: number;
  title: string;
  articles: Article[];
}

export const CONSTITUTION: Chapter[] = """
    out = header + json.dumps(chapters, indent=2, ensure_ascii=False) + ";\n" + DAILY_FACTS_AND_FAQS
    OUT_PATH.write_text(out, encoding="utf-8")
    print(f"Wrote {OUT_PATH}")


if __name__ == "__main__":
    main()
