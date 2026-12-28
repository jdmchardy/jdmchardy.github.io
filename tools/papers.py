#!/usr/bin/env python3
"""Builds papers/index.html from data/papers.json. Needs only Python 3.9 or newer.

  python3 tools/papers.py         rebuild the page
  python3 tools/papers.py --new   list papers on OpenAlex that are not in the file yet
"""
import html
import json
import re
import sys
import urllib.request
from itertools import groupby
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "papers.json"
PAGE = ROOT / "papers" / "index.html"
ORCID = "0000-0002-2630-8092"
ME = "J. D. McHardy"


def authors(p):
    names = [f"<b>{html.escape(n)}</b>" if n == ME else html.escape(n) for n in p["lead"]]
    total, pos = p["authors"], p["position"]
    if total <= len(names):
        return ", ".join(names)
    text = ", ".join(names)
    if pos > len(names):
        text += f" … <b>{ME}</b>"
    text += " and others"
    return text + f" ({total} authors)" if total > 8 else text


def entry(p):
    first = '<span class="first">First author</span>' if p["position"] == 1 and p["authors"] > 1 else ""
    return (
        f'<li><h3><a href="https://doi.org/{html.escape(p["doi"])}">{html.escape(p["title"])}</a></h3>'
        f'<p>{authors(p)}</p><p class="venue"><cite>{html.escape(p["venue"])}</cite>{first}</p></li>'
    )


def section(heading, items):
    rows = "\n".join(entry(p) for p in items)
    return f'<section class="year"><h2>{heading}</h2>\n<ul>\n{rows}\n</ul></section>'


def build():
    papers = sorted(json.loads(DATA.read_text("utf-8")), key=lambda p: p["date"], reverse=True)
    journal = [p for p in papers if p["kind"] == "paper"]
    parts = []
    preprints = [p for p in papers if p["kind"] == "preprint"]
    if preprints:
        parts.append(section("Preprints", preprints))
    parts += [section(year, list(group)) for year, group in groupby(journal, key=lambda p: p["year"])]
    parts.append(section("Thesis", [p for p in papers if p["kind"] == "thesis"]))
    parts.append(section("Los Alamos reports", [p for p in papers if p["kind"] == "report"]))

    first = sum(p["position"] == 1 for p in journal)
    page = PAGE.read_text("utf-8")
    page = swap(page, "list", "\n".join(parts))
    page = swap(page, "count", f"{len(journal)} journal papers, {first} of them as first author")
    PAGE.write_text(page, "utf-8")
    print(f"Wrote {PAGE.relative_to(ROOT)}: {len(journal)} journal papers, {len(papers)} entries in all.")


def swap(page, name, content):
    pattern = re.compile(rf"(<!-- {name} -->).*?(<!-- /{name} -->)", re.S)
    page, n = pattern.subn(lambda m: m[1] + content + m[2], page)
    if n != 1:
        sys.exit(f"Expected one '{name}' marker pair in {PAGE}, found {n}.")
    return page


def new():
    have = {p["doi"].lower() for p in json.loads(DATA.read_text("utf-8"))}
    url = (
        f"https://api.openalex.org/works?filter=author.orcid:{ORCID}"
        "&per-page=100&sort=publication_date:desc&select=doi,title,publication_date,type"
    )
    with urllib.request.urlopen(url, timeout=30) as reply:
        works = json.load(reply)["results"]
    found = 0
    for w in works:
        doi = (w["doi"] or "").lower().split("doi.org/")[-1]
        # 10.3204 is DESY's own archive, which repeats papers published elsewhere.
        if w["type"] in ("article", "preprint") and doi and doi not in have and not doi.startswith("10.3204/"):
            found += 1
            print(f'{w["publication_date"]}  {w["title"]}\n            {doi}')
    print(f"{found} not in data/papers.json." if found else "Nothing new.")


if __name__ == "__main__":
    if sys.argv[1:] == ["--new"]:
        new()
    elif not sys.argv[1:]:
        build()
    else:
        sys.exit(__doc__)
