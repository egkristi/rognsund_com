#!/usr/bin/env python3
"""Sjekker HTML-sidene i public/.

Topp og bunn er bevisst duplisert i hver fil, så folk uten utviklerbakgrunn
kan redigere dem. Prisen er at de kan komme i utakt. Dette skriptet fanger
det, sammen med ubalanserte tagger og interne lenker som ikke fins.

    python3 scripts/sjekk-sider.py

Avslutter med 1 hvis noe er galt, og skriver hva.
"""

import hashlib
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
OMRÅDE = ROT / "public"

TOMME = {
    "area", "base", "br", "col", "embed", "hr", "img", "input",
    "link", "meta", "source", "track", "wbr",
}


class Tagger(HTMLParser):
    """Holder styr på at hver åpnet tagg blir lukket, i riktig rekkefølge."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stabel = []
        self.feil = []

    def handle_starttag(self, tagg, _attrs):
        if tagg not in TOMME:
            self.stabel.append((tagg, self.getpos()))

    def handle_endtag(self, tagg):
        if tagg in TOMME:
            return
        if not self.stabel:
            self.feil.append(f"</{tagg}> uten åpning, linje {self.getpos()[0]}")
        elif self.stabel[-1][0] != tagg:
            åpen, pos = self.stabel[-1]
            self.feil.append(
                f"</{tagg}> på linje {self.getpos()[0]} lukker <{åpen}> fra linje {pos[0]}"
            )
        else:
            self.stabel.pop()


def avtrykk(bit: str) -> str:
    """Hash som ser bort fra mellomrom og hvilken side man står på."""
    renset = re.sub(r'\s+|aria-current="page"', "", bit)
    return hashlib.sha1(renset.encode()).hexdigest()[:10]


def finn(mønster, tekst):
    treff = re.search(mønster, tekst, re.S)
    return treff.group(0) if treff else None


def main() -> int:
    filer = sorted(OMRÅDE.rglob("*.html"))
    if not filer:
        print("Fant ingen HTML-filer i public/")
        return 1

    feil = []
    varianter = {"nav": {}, "bunn": {}}

    for f in filer:
        vis = f.relative_to(ROT)
        kilde = f.read_text(encoding="utf-8")

        p = Tagger()
        p.feed(kilde)
        p.close()
        for e in p.feil:
            feil.append(f"{vis}: {e}")
        for tagg, pos in p.stabel:
            feil.append(f"{vis}: <{tagg}> fra linje {pos[0]} blir aldri lukket")

        for navn, mønster in (("nav", r"<nav.*?</nav>"), ("bunn", r"<footer.*?</footer>")):
            bit = finn(mønster, kilde)
            if bit is None:
                feil.append(f"{vis}: mangler <{'nav' if navn == 'nav' else 'footer'}>")
                continue
            varianter[navn].setdefault(avtrykk(bit), []).append(str(vis))

        for adresse in re.findall(r'href="(/[^"#?]*)"', kilde):
            if adresse == "/":
                continue
            rel = adresse.lstrip("/")
            if not any(
                (OMRÅDE / p).exists()
                for p in (rel, rel + ".html", rel + "/index.html")
            ):
                feil.append(f"{vis}: lenka {adresse} peker ingen steder")

    for navn, grupper in varianter.items():
        if len(grupper) > 1:
            feil.append(f"{navn} finnes i {len(grupper)} ulike utgaver:")
            for i, (_, filene) in enumerate(sorted(grupper.items(), key=lambda g: -len(g[1])), 1):
                vist = ", ".join(filene[:4]) + (" …" if len(filene) > 4 else "")
                feil.append(f"  utgave {i} ({len(filene)} filer): {vist}")

    if feil:
        print("\n".join(feil))
        print(f"\n{len(filer)} filer, {len(feil)} ting å se på")
        return 1

    print(f"{len(filer)} filer, én nav-utgave, én bunn-utgave, ingen døde lenker")
    return 0


if __name__ == "__main__":
    sys.exit(main())
