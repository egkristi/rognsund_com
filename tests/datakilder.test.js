/* Sjekker at workeren plukker riktige felter ut av kildene.
   globalThis.fetch byttes ut med en svarer som serverer filene i data/.
   Workeren kjører i samme isolat som testene, så utbyttet gjelder den òg.
   Se LESMEG.md for hva dette fanger — og hva det ikke fanger. */

import { exports } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import entur from "./data/entur.json";
import met from "./data/met.json";
import noaa from "./data/noaa.json";
import kartverketXml from "./data/kartverket.xml?raw";
import nrkRss from "./data/nrk.rss?raw";
import altapostenRss from "./data/altaposten.rss?raw";

const SVAR = [
  [/api\.entur\.io/, () => json(entur)],
  [/api\.met\.no/, () => json(met)],
  [/vannstand\.kartverket\.no/, () => tekst(kartverketXml)],
  [/services\.swpc\.noaa\.gov/, () => json(noaa)],
  [/nrk\.no/, () => tekst(nrkRss)],
  [/altaposten\.no/, () => tekst(altapostenRss)],
];

function json(data) {
  return new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json" },
  });
}

function tekst(s) {
  return new Response(s, { headers: { "Content-Type": "application/xml" } });
}

let ekteFetch;
/* Adressene som ble bedt om, så en test kan slå fast at ingenting annet
   ble kontaktet. */
let bedtOm;

beforeEach(() => {
  ekteFetch = globalThis.fetch;
  bedtOm = [];
  globalThis.fetch = async (input, valg) => {
    const adresse = typeof input === "string" ? input : input.url;
    bedtOm.push(adresse);
    const treff = SVAR.find(([m]) => m.test(adresse));
    if (!treff) throw new Error("Ingen eksempelfil for " + adresse);
    return treff[1](valg);
  };
});

afterEach(() => {
  globalThis.fetch = ekteFetch;
});

/* Hver test må ha sin egen adresse: workeren bufrer svarene i
   caches.default, og bufferen lever gjennom hele kjøringen. */
let teller = 0;
async function hent(sti) {
  const r = await exports.default.fetch(
    new Request(`https://rognsund.com${sti}?test=${teller++}`)
  );
  expect(r.status).toBe(200);
  return r.json();
}

describe("avganger (Entur)", () => {
  it("plukker ut avganger, sanntid og innstilling", async () => {
    const d = await hent("/api/avganger");
    const storekorsnes = d.kaier.find((k) => k.navn === "Storekorsnes");

    expect(d.kaier).toHaveLength(5);
    expect(storekorsnes.avganger).toHaveLength(2);
    expect(storekorsnes.avganger[0]).toMatchObject({
      linje: "B310",
      mot: "Alta",
      sanntid: true,
      innstilt: false,
    });
    expect(storekorsnes.avganger[0].ventet).not.toBe(
      storekorsnes.avganger[0].planlagt
    );
    expect(storekorsnes.avganger[1].innstilt).toBe(true);
  });

  it("velger den norske avviksteksten framfor den engelske", async () => {
    const d = await hent("/api/avganger");
    expect(d.avvik).toEqual(["Innstilt på grunn av været"]);
  });

  it("kaier uten anløp kommer med som tomme", async () => {
    const d = await hent("/api/avganger");
    expect(d.kaier.find((k) => k.navn === "Pollen").avganger).toEqual([]);
  });
});

describe("vær (MET)", () => {
  it("leser temperatur, vind og nedbør fra første time", async () => {
    const d = await hent("/api/vaer");
    expect(d.oppdatert).toBe("2026-12-25T17:00:00Z");
    expect(d.timer[0]).toMatchObject({
      temperatur: -4.2,
      vind: 6.1,
      vindretning: 213.4,
      nedbør: 0.3,
      symbol: "lightsnow",
    });
  });

  it("tar bare midt-på-dagen-punktene med i langtidsvarselet", async () => {
    const d = await hent("/api/vaer");
    expect(d.utsikt.map((u) => u.tid)).toEqual([
      "2026-12-26T12:00:00Z",
      "2026-12-27T12:00:00Z",
    ]);
    expect(d.utsikt[1].symbol).toBe("heavysnow");
  });
});

describe("tidevann (Kartverket)", () => {
  it("leser flo og fjære ut av XML-en", async () => {
    const d = await hent("/api/tidevann");
    expect(d.vannstander).toHaveLength(4);
    expect(d.vannstander[0]).toMatchObject({ cm: 212, type: "flo" });
    expect(d.vannstander[1]).toMatchObject({ cm: 38, type: "fjære" });
  });

  it("tar med forklaringen av hvor verdiene er beregnet fra", async () => {
    const d = await hent("/api/tidevann");
    expect(d.justering).toContain("Hammerfest");
  });
});

describe("nordlys (NOAA)", () => {
  it("skiller observert fra varslet, og hopper over overskriftsraden", async () => {
    const d = await hent("/api/nordlys");
    expect(d.naa).toEqual({ tid: "2026-12-25 15:00:00Z", kp: 3 });
    expect(d.varsel).toHaveLength(3);
    expect(d.varsel[1].kp).toBeCloseTo(5.67);
  });
});

describe("nytt (RSS)", () => {
  it("tar med saker som nevner området, og lar resten ligge", async () => {
    const d = await hent("/api/nytt");
    const titler = d.saker.map((s) => s.tittel);
    expect(titler.some((t) => t.startsWith("Nytt fiskemottak på Storekorsnes"))).toBe(true);
    expect(titler.some((t) => t.includes("Tromsø"))).toBe(false);
  });

  it("henter fra begge kildene", async () => {
    const d = await hent("/api/nytt");
    expect(new Set(d.saker.map((s) => s.kilde))).toEqual(
      new Set(["NRK", "Altaposten"])
    );
  });

  /* Kildene skriver de samme bokstavene på tre måter. Alle tre skal ut
     som vanlig tekst — ellers står det «Hurtigb&aring;ten» på sida. */
  it("løser opp CDATA, navngitte entiteter og tallreferanser", async () => {
    const d = await hent("/api/nytt");
    const titler = d.saker.map((s) => s.tittel);

    expect(d.saker.find((s) => s.kilde === "Altaposten").tittel).toBe(
      "Hurtigbåten til Kvalfjord innstilt i kulingen"
    );
    expect(d.saker.find((s) => s.kilde === "NRK").tittel).toBe(
      "Nytt fiskemottak på Storekorsnes i Rognsund, nærmere fiskerne"
    );
    expect(titler.join(" ")).not.toMatch(/&[a-zA-Z#]/);
  });
});

describe("fellesoppførsel", () => {
  it("kontakter bare kildene, ingen andre verter", async () => {
    await hent("/api/vaer");
    expect(bedtOm).toHaveLength(1);
    expect(new URL(bedtOm[0]).hostname).toBe("api.met.no");
  });

  it("gir alle kildene en frist, så ingen kan henge workeren", async () => {
    let fikkSignal = null;
    const forrige = globalThis.fetch;
    globalThis.fetch = async (input, valg) => {
      fikkSignal = valg && valg.signal;
      return forrige(input, valg);
    };
    await hent("/api/vaer");
    globalThis.fetch = forrige;
    expect(fikkSignal).toBeInstanceOf(AbortSignal);
  });

  it("svarer 502 når kilden feiler", async () => {
    globalThis.fetch = async () => new Response("nede", { status: 503 });
    const r = await exports.default.fetch(
      new Request(`https://rognsund.com/api/vaer?test=${teller++}`)
    );
    expect(r.status).toBe(502);
  });

  it("avviser POST mot datakildene", async () => {
    const r = await exports.default.fetch(
      new Request("https://rognsund.com/api/vaer", { method: "POST" })
    );
    expect(r.status).toBe(405);
  });
});
