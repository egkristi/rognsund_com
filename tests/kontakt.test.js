/* Kontaktskjemaet: validering, honningfelt og ratebegrensning.
   Ingen levering er satt opp i testmiljøet (verken RESEND_API_KEY eller
   KONTAKT), så workeren logger innsendingen og svarer 200 — det er den
   veien vi tester. */

import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const GYLDIG = {
  navn: "Kari Nordmann",
  epost: "kari@example.com",
  emne: "annet",
  melding: "Dette er en prøvemelding fra testene.",
};

/* Ratebegrensningen teller per IP, så hver test får sin egen. */
let nr = 0;
function send(kropp, ip) {
  return exports.default.fetch(
    new Request("https://rognsund.com/api/kontakt", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "CF-Connecting-IP": ip || `203.0.113.${nr++ % 250}`,
      },
      body: typeof kropp === "string" ? kropp : JSON.stringify(kropp),
    })
  );
}

describe("kontaktskjemaet", () => {
  it("tar imot en gyldig innsending", async () => {
    const r = await send(GYLDIG);
    expect(r.status).toBe(200);
    expect((await r.json()).melding).toContain("sendt");
  });

  it("krever navn, e-post og melding, og sier hvilke som mangler", async () => {
    const r = await send({ navn: "A", epost: "ikke-en-epost", melding: "" });
    expect(r.status).toBe(400);
    const { melding } = await r.json();
    expect(melding).toContain("navn");
    expect(melding).toContain("e-post");
    expect(melding).toContain("melding");
  });

  it("godtar ikke en e-postadresse uten toppdomene", async () => {
    const r = await send({ ...GYLDIG, epost: "kari@example" });
    expect(r.status).toBe(400);
    expect((await r.json()).melding).toContain("e-post");
  });

  it("later som alt gikk bra når honningfeltet er fylt ut", async () => {
    const r = await send({ ...GYLDIG, nettsted: "https://spam.example" });
    expect(r.status).toBe(200);
    expect((await r.json()).melding).toContain("mottatt");
  });

  it("svarer 400 på kropp som ikke er JSON", async () => {
    const r = await send("dette er ikke json");
    expect(r.status).toBe(400);
  });

  it("avviser GET", async () => {
    const r = await exports.default.fetch(
      new Request("https://rognsund.com/api/kontakt")
    );
    expect(r.status).toBe(405);
  });

  it("stopper den sjette innsendingen fra samme avsender", async () => {
    const ip = "198.51.100.7";
    const koder = [];
    for (let i = 0; i < 6; i++) koder.push((await send(GYLDIG, ip)).status);
    expect(koder.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(koder[5]).toBe(429);
  });

  it("lar en annen avsender slippe til samtidig", async () => {
    const r = await send(GYLDIG, "198.51.100.8");
    expect(r.status).toBe(200);
  });
});

describe("statussjekken", () => {
  it("svarer ok med tidspunkt", async () => {
    const r = await exports.default.fetch(
      new Request("https://rognsund.com/api/helse")
    );
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d.status).toBe("ok");
    expect(Number.isNaN(Date.parse(d.tid))).toBe(false);
  });
});
