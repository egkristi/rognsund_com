# Tester

```bash
npm test            # kjører én gang
npm run test:watch  # kjører om igjen når noe endres
```

Testene kjører i workerd gjennom `@cloudflare/vitest-plugin`, altså samme
kjøretid som i produksjon. Oppsettet leses fra `wrangler.jsonc`.

## Hva som testes, og hva som ikke blir fanget

`datakilder.test.js` bytter ut `globalThis.fetch` med en svarer som
serverer filene i `data/`, og sjekker at hver `hent*`-funksjon i workeren
plukker ut riktige felter. Workeren kjører i samme isolat som testene, så
utbyttet gjelder også for den.

**Dette fanger at vi selv ødelegger en parser.** Det fanger *ikke* at
Entur, MET, Kartverket, NOAA eller NRK endrer formatet sitt — eksempelfilene
endrer seg jo ikke av at kilden gjør det.

For det siste finnes `kilder.live.test.js`, som går mot de ekte kildene.
Den er ikke med i `npm test` og ikke i CI, fordi den krever nett og
feiler når en kilde er nede — noe som ikke er vår feil:

```bash
npm run test:live
```

Kjør den når du har rørt en parser, og ellers av og til. Slår den ut,
har kilden endret seg, og eksempelfila i `data/` må oppdateres sammen med
parseren.

## Eksempelfilene i `data/`

Avkortede svar som følger det kildene dokumenterer: nok felter til at
parserne har noe å gå på, ikke fullstendige. De er laget for hånd, ikke
lastet ned — se avsnittet over for hva det betyr.

Oppdaterer du en av dem, ta med en kommentar om hvor formatet er beskrevet.
