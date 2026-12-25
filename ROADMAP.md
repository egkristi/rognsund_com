# Veikart — rognsund.com

Planlagte endringer sortert etter prioritet. Hver oppgave er merket med omfang:
🟢 liten, 🟡 middels, 🔴 større.

Det som er gjort, står nederst, med dato. Punkter strykes ikke — det er
nyttig å se hva som er prøvd.

## 1. Venter på eieren

To ting er ferdig i koden, men gjør ingenting før noen med tilgang til
Cloudflare-kontoen setter dem opp. Begge er skrevet slik at nettstedet
virker som før uten dem — ingenting er ødelagt i mellomtiden.

### 🟢 KV-navnerommet `RESERVE`
Reserven for båtavgangene er bygget, men har ingen plass å lagre i:

```bash
npx wrangler kv namespace create RESERVE
```

Lim id-en inn i `kv_namespaces` i `wrangler.jsonc` — blokka ligger der
utkommentert. Fram til da svarer `/api/avganger` med feilmelding når Entur
er nede, slik den alltid har gjort.

### 🟢 Se over ratebegrensningen etter første uke
`KONTAKT_RATE` står på fem innsendinger per minutt per IP. Tallet er gjettet,
ikke målt. Se i `npm run tail` om noen ekte avsender treffer taket, og juster
`limit` i `wrangler.jsonc` hvis det skjer.

Merk at `unsafe`-blokka i `wrangler.jsonc` er merket eksperimentell av
Cloudflare selv. Slutter den å virke, er fallet mykt — workeren hopper over
begrensningen når bindingen mangler — men da bør en WAF-regel i dashbordet
settes opp i stedet.

## 2. Robusthet i sanntidslaget

### 🟡 Sjekk geografisk filter for `/api/baater`
`hentAisPosisjoner()` henter hele Norges AIS-bilde hvert andre minutt og
filtrerer i workeren. Spørsmålet er om BarentsWatch tilbyr geografisk
avgrensning på `latest/combined`.

Forsøkt desember 2026 uten å komme i mål: dokumentasjonen ligger som
Swagger UI på `live.ais.barentswatch.no/index.html` og tegnes opp i
nettleseren, og spesifikasjonen lå ikke på de vanlige adressene
(`/swagger/v1/swagger.json`, `/openapi.json`, `/v1/swagger.json`).
`developer.barentswatch.no/docs/AIS/` svarte 403 på maskinhenting.
**Neste steg:** åpne Swagger-sida i en vanlig nettleser og se etter
parametre på `latest/combined`.

Finnes det ikke avgrensning, vurder å sette levetiden opp fra 120 sekunder.
Beskrivelsen nevner også at dette egentlig er et strømmende API med
nedsampling — men en worker kan ikke holde en åpen strøm, så snapshot-
endepunktet blir stående uansett.

## 3. Aktueltseksjonen

### 🟡 Arkiv når sakslista vokser
**Terskel: ti saker. Nå: åtte.** Over åtte–ti blir forsida for lang til at
folk finner fram. Da vises de åtte nyeste på forsida, og resten flyttes til
`public/aktuelt/arkiv.html` med en «Eldre saker»-lenke nederst i lista.

Sorteringa er i dag manuell — nye saker legges øverst i `<ul class="saksliste">`
i `index.html` for hånd. Med arkiv bør det vurderes om sakene heller skal
ligge i en `saker.json` som bygges til liste i nettleseren, slik
arrangementene gjør. Det koster at sakene da ikke finnes uten JavaScript,
så alternativt beholdes HTML-lista og arkivet klippes manuelt.

Merk at `scripts/lag-rss.py` leser sakslista i `index.html`. Flyttes sakene
til arkivet eller til JSON, må skriptet lese begge steder — ellers faller de
eldste ut av strømmen.

## 4. Innhold som mangler

### 🟢 Kommende arrangementer
`public/data/arrangementer.json` inneholder bare hendelser som har vært. Det
er riktigere enn å dikte opp noe, men kalenderen har ingenting å vise
framover. Dette løses ikke av en agent — det trengs noen som vet hva som
skjer. Markøren står i `det-som-skjer.html`.

## 5. Lengre fram

### 🔴 Tester som dekker mer enn datakildene
`tests/` dekker nå workeren. Det som ikke er dekket, er nettleserkoden:
`lysaret.js`, `nettsted.js` og `sanntid.js` har ingen tester, og
lysdiagrammet er nettstedets signaturelement. Verdiene å kontrollere mot
står i [AGENTS.md](AGENTS.md#lysdiagrammet).

### 🟡 Bilder med skikkelig kreditering
Flere saker ville tjent på bilder, men da trengs en ordning for fotograf,
år og lisens — og samtykke fra folk som er med på bildene. Ikke start før
det er tenkt gjennom.

---

## Gjort

**25. desember 2026**

- 🟢 `Disallow: /api/` i `robots.txt`
- 🟢 HSTS-header i `_headers`
- 🟡 JSON-LD (`Place` med koordinater) på forsida
- 🟢 Ryddet den utdaterte `routes`-kommentaren i `wrangler.jsonc` — sonen
  finnes, rutene virker
- 🟡 `AbortSignal.timeout(5000)` på alle oppstrømskall i workeren, samlet i
  `medFrist()`. En treg kilde kan ikke lenger holde på workeren
- 🟢 Ratebegrensning på `/api/kontakt` via `KONTAKT_RATE`-bindingen
- 🔴 KV-reserve for `/api/avganger`: siste vellykkede Entur-svar serveres med
  «sist hentet»-merknad når kilden er nede, og avganger som alt har gått,
  filtreres bort. Venter på navnerommet, se punkt 1
- 🟢 `aria-live="polite"` på alle åtte sanntidsboksene
- 🟢 Klokkeslett og datoer i `<time datetime="…">` — sanntidslistene,
  nyhetslista og kalenderen
- 🟡 CI-validering ved PR og push (`.github/workflows/sjekk.yml`). Publiserer
  ingenting; Workers Builds er fortsatt eneste vei til produksjon
- 🔴 Tester i `tests/`, kjørende i workerd. 24 tester over datakildene og
  kontaktskjemaet, pluss `npm run test:live` mot de ekte kildene.
  Se [tests/LESMEG.md](tests/LESMEG.md)
- 🟢 RSS-strøm på `/aktuelt/rss.xml`, bygget av `scripts/lag-rss.py` fra
  sakslista og lenket fra bunnteksten og `<head>` på alle sidene
- 🟢 `scripts/sjekk-sider.py` — balanserte tagger, interne lenker, og at topp
  og bunn er like i alle sidene
- 🟢 Fast praksis for oppdatering av publiserte saker, med `.melding--oppdatert`
  skilt fra rettelser. Står i [AGENTS.md](AGENTS.md#når-en-sak-blir-utdatert)
- **Funnet av testene:** `avXml()` løste ikke opp tallreferanser (`&#229;`)
  eller navngitte entiteter utover de fem XML-definerte, og løste `&amp;`
  først, slik at `&amp;lt;` ble til `<`. Begge rettet

**Tidligere**

- 🟢 Fjernet de oppdiktede arrangementene («Dugnad på kaia», «Mørketidskveld
  i forsamlingshuset», «Juletrefest»). Det som står igjen, er kildebelagt og
  dokumentert i `_les_meg`
- ✅ `KONTAKT_FRA` — `post@rognsund.no` er riktig, verifisert hos ProISP
