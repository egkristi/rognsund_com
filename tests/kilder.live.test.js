/* Mot de ekte kildene. Dette er testen som faktisk fanger at Entur, MET,
   Kartverket, NOAA eller RSS-strømmene endrer format — eksempelfilene i
   data/ kan jo ikke gjøre det.

       npm run test:live

   Slår en av dem ut, er det enten fordi kilden er nede akkurat nå, eller
   fordi formatet er endret. Sjekk svaret for hånd før du endrer parseren,
   og oppdater eksempelfila i data/ i samme slengen.

   Testene sjekker form, ikke verdier: at feltene finnes og har riktig
   type. Tallene endrer seg jo hele tiden — det er poenget med dem. */

import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

let teller = 0;
async function hent(sti) {
  const r = await exports.default.fetch(
    new Request(`https://rognsund.com${sti}?live=${teller++}`)
  );
  expect(r.status, `${sti} svarte ${r.status}`).toBe(200);
  return r.json();
}

const erTid = (v) => expect(Number.isNaN(Date.parse(v))).toBe(false);

describe("ekte kilder", () => {
  it("Entur gir kaier med avganger", async () => {
    const d = await hent("/api/avganger");
    expect(d.kaier.map((k) => k.navn)).toEqual([
      "Storekorsnes", "Altneset", "Kvalfjord", "Pollen", "Bia",
    ]);
    const alle = d.kaier.flatMap((k) => k.avganger);
    expect(alle.length, "ingen avganger i det hele tatt").toBeGreaterThan(0);
    for (const a of alle) {
      erTid(a.planlagt);
      expect(typeof a.mot).toBe("string");
      expect(typeof a.sanntid).toBe("boolean");
    }
  });

  it("MET gir timesvarsel med temperatur og vind", async () => {
    const d = await hent("/api/vaer");
    erTid(d.oppdatert);
    expect(d.timer.length).toBeGreaterThan(5);
    expect(typeof d.timer[0].temperatur).toBe("number");
    expect(typeof d.timer[0].vind).toBe("number");
    expect(d.utsikt.length).toBeGreaterThan(0);
  });

  it("Kartverket gir kommende flo og fjære", async () => {
    const d = await hent("/api/tidevann");
    expect(d.vannstander.length).toBeGreaterThan(2);
    for (const v of d.vannstander) {
      erTid(v.tid);
      expect(Number.isInteger(v.cm)).toBe(true);
      expect(["flo", "fjære"]).toContain(v.type);
    }
  });

  it("NOAA gir Kp-verdier i et kjent område", async () => {
    const d = await hent("/api/nordlys");
    expect(d.varsel.length).toBeGreaterThan(0);
    for (const p of [...d.varsel, d.naa].filter(Boolean)) {
      expect(p.kp).toBeGreaterThanOrEqual(0);
      expect(p.kp).toBeLessThanOrEqual(9);
    }
  });

  /* Treffer ingen saker området akkurat nå, er lista tom — det er riktig
     oppførsel. Vi sjekker at strømmene lot seg lese, ikke at noen skriver
     om oss i dag. */
  it("RSS-strømmene lar seg lese", async () => {
    const d = await hent("/api/nytt");
    expect(d.kilder).toEqual(["NRK", "Altaposten"]);
    expect(Array.isArray(d.saker)).toBe(true);
    for (const s of d.saker) {
      expect(s.lenke).toMatch(/^https?:\/\//);
      expect(s.tittel, "uoppløst entitet i tittelen").not.toMatch(/&[a-zA-Z#]+;/);
    }
  });
});
