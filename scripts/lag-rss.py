#!/usr/bin/env python3
"""Bygger public/aktuelt/rss.xml av sakslista på forsida.

Sakslista i public/index.html er fasiten. Dette skriptet leser den og
skriver strømmen, så de to ikke kan komme i utakt. Kjør det hver gang du
har lagt til eller endret en sak:

    python3 scripts/lag-rss.py

Dette er ikke et byggesteg — resultatet sjekkes inn og serveres som det
ligger, på linje med resten av public/.
"""

import html
import re
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
FORSIDE = ROT / "public" / "index.html"
UT = ROT / "public" / "aktuelt" / "rss.xml"

BASIS = "https://rognsund.com"
TITTEL = "Rognsund — saker fra bygda"
OMTALE = (
    "Nytt og bakgrunn fra Rognsund i Alta kommune, Finnmark — sundet "
    "mellom Seiland og Stjernøya. Alle saker har kildeliste."
)

# Publiseringstidspunkt når saken bare har en dato: midt på dagen, norsk tid.
# Fast klokkeslett gjør at strømmen ikke endrer seg av seg selv.
NORSK_VINTER = timezone(timedelta(hours=1))
KLOKKEN = 12


def saker(forside: str):
    blokk = re.search(
        r'<ul class="saksliste">(.*?)</ul>', forside, re.S
    )
    if not blokk:
        sys.exit("Fant ingen <ul class=\"saksliste\"> i index.html")

    for li in re.findall(r"<li>(.*?)</li>", blokk.group(1), re.S):
        lenke = re.search(r'<a href="([^"]+)"', li)
        dato = re.search(r'<time datetime="([^"]+)"', li)
        tittel = re.search(r"<h2>(.*?)</h2>", li, re.S)
        ingress = re.search(r"<p>(.*?)</p>", li, re.S)
        if not (lenke and dato and tittel):
            sys.exit(f"Sak uten lenke, dato eller tittel:\n{li.strip()[:200]}")
        yield {
            "lenke": BASIS + lenke.group(1),
            "dato": dato.group(1),
            "tittel": rydd(tittel.group(1)),
            "ingress": rydd(ingress.group(1)) if ingress else "",
        }


def rydd(s: str) -> str:
    """Tar bort tagger og klemmer mellomrom, og gjør entiteter om til tegn."""
    return html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", s))).strip()


def rfc822(dato: str) -> str:
    d = datetime.strptime(dato, "%Y-%m-%d").replace(
        hour=KLOKKEN, tzinfo=NORSK_VINTER
    )
    return d.strftime("%a, %d %b %Y %H:%M:%S %z")


def main() -> None:
    liste = list(saker(FORSIDE.read_text(encoding="utf-8")))
    if not liste:
        sys.exit("Sakslista er tom")

    # Nyeste sak, ikke klokka nå: da gir to kjøringer samme fil, og CI kan
    # sjekke at strømmen er i takt med sakslista.
    sist = max(s["dato"] for s in liste)
    e = html.escape

    deler = [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
        "<channel>",
        f"<title>{e(TITTEL)}</title>",
        f"<link>{BASIS}/</link>",
        f"<description>{e(OMTALE)}</description>",
        "<language>nb-NO</language>",
        f"<lastBuildDate>{rfc822(sist)}</lastBuildDate>",
        f'<atom:link href="{BASIS}/aktuelt/rss.xml" rel="self" '
        'type="application/rss+xml" />',
    ]
    for s in liste:
        deler += [
            "<item>",
            f"<title>{e(s['tittel'])}</title>",
            f"<link>{e(s['lenke'])}</link>",
            f'<guid isPermaLink="true">{e(s["lenke"])}</guid>',
            f"<pubDate>{rfc822(s['dato'])}</pubDate>",
            f"<description>{e(s['ingress'])}</description>",
            "</item>",
        ]
    deler += ["</channel>", "</rss>", ""]

    UT.write_text("\n".join(deler), encoding="utf-8")
    print(f"Skrev {UT.relative_to(ROT)} med {len(liste)} saker")


if __name__ == "__main__":
    main()
