# AGENTS.md

Instruksjoner for kodeagenter som jobber i dette repoet. Les hele fila før du
endrer noe.

## Hva dette er

`rognsund.com` — nettstedet til bygda Rognsund i Alta kommune, Finnmark.
Publisert med Cloudflare Workers med statiske filer. Målgruppa er folk som bor
i bygda eller har røtter der, og besøkende som skal finne ut hvordan de kommer
seg hit.

**Repoet heter `rognsund_com`, og domenet er `rognsund.com`.** Ikke «rett» URL-er
til `.no` — det er ikke en feil. Merk likevel at e-postadressa til nettstedet er
`post@rognsund.no` — den er bevisst `.no` og skal ikke endres til `.com`.

## Kommandoer

```bash
npm install        # wrangler og testverktøyet
npm run dev        # workerd lokalt på http://localhost:8787
npm test           # testene, uten nett
npm run test:live  # testene som går mot de ekte kildene (krever nett)
npm run deploy     # manuell publisering til Cloudflare
npm run tail       # logger fra produksjon

python3 scripts/lag-rss.py      # bygger public/aktuelt/rss.xml av sakslista
python3 scripts/sjekk-sider.py  # topp, bunn, tagger og interne lenker
```

**Publisering skjer automatisk.** Cloudflare er koblet til Git-repoet og
autodeployer `main`-grenen. Så snart en endring er committet og pushet til
`main`, bygger og publiserer Cloudflare den — ingen `npm run deploy` nødvendig.
`npm run deploy` er bare en manuell nødutgang og skal normalt ikke brukes.

Det finnes **ingen byggeprosess og ingen bundler**. Filene i `public/` serveres
nøyaktig som de ligger, `public/aktuelt/rss.xml` inkludert — den lages av et
skript og sjekkes inn, den bygges ikke ved publisering. Ikke innfør et byggesteg
uten at det er bedt om.

Det finnes **tester**, i `tests/`, og de kjører ikke ved publisering — de er til
for deg før du pusher. Se [tests/LESMEG.md](tests/LESMEG.md) for hva de fanger
og hva de ikke fanger.

## Struktur

```
public/                  serveres som det er
  index.html             forsida — hero + sakslista + arrangementer + bidra
  om-bygda.html          grendene, skole, kirke, næring
  historie.html          tidslinje
  natur.html             nasjonalpark, turer, fiske, lys — lysåret står her
  praktisk.html          reise hit, levende data, beredskap
  kart.html              OpenLayers-kartet
  det-som-skjer.html     kalenderen
  kontakt.html           skjema og personvern
  404.html
  aktuelt/<slug>.html    én fil per sak. Ingen aktuelt.html — se nedenfor
  aktuelt/rss.xml        strøm over sakene. Lages av scripts/lag-rss.py
  data/arrangementer.json    kalenderen
  data/stedsnavn.json        stedsnavn til kartet (Kartverket SSR, NLOD)
  assets/css/rognsund.css    ett stilark for hele nettstedet
  assets/js/lysaret.js       regner ut og tegner lysåret (lastes av natur.html)
  assets/js/nettsted.js      meny, kalender, kontaktskjema
  assets/js/sanntid.js       viser levende data fra /api/* + månefase (lokalt)
  assets/js/kart.js, ol.js   kartet
  assets/fonts/              selvhostet, med OFL-lisensene
  _headers, _redirects       sikkerhetshoder, bufring, gamle adresser
src/index.js             worker: /api/kontakt, /api/helse, levende data, www→apex
scripts/lag-rss.py       bygger aktuelt/rss.xml av sakslista på forsida
scripts/sjekk-sider.py   topp, bunn, tagger og interne lenker i public/
tests/                   kjører i workerd. Se tests/LESMEG.md
.github/workflows/       sjekk ved PR og push. Publiserer ingenting
wrangler.jsonc           Cloudflare-oppsett
```

## Konvensjoner

**Norsk i koden.** CSS-klasser, JS-funksjoner og variabler er på norsk:
`omslag`, `bolk`, `kort`, `merkelapp`, `etapper`, `tidslinje`, `hendelse`,
`knapp`, `skjema`, `dagslys`, `skumring`, `soneforskjell`, `håndterKontakt`,
`svar`. Følg mønsteret. Ikke innfør engelske navn i eksisterende filer, og ikke
døp om det som finnes.

**Farger kommer fra tokens.** Alle farger er CSS-variabler i `:root` øverst i
`rognsund.css`. Ikke skriv heksadesimale verdier ute i reglene. To unntak, som
er bevisste: SVG-en som tegnes i `lysaret.js`, og de innlagte kartene i
`om-bygda.html` og `praktisk.html` (pluss båtprikkene `sanntid.js` tegner
på det siste) — SVG-attributter kan ikke arve `var()` på samme måte.

**Topp og bunn er duplisert i alle HTML-filene** (ni sider pluss sakene under `aktuelt/`). Det er en villet
avveining for at folk uten utviklerbakgrunn skal kunne redigere. Endrer du
menyen, bunnteksten eller `<head>`, må endringen gjøres i **alle** filene, og
`aria-current="page"` skal stå på lenken til sida du er på.

**Vanlig JavaScript, ingen rammeverk.** Nettleserfilene er skrevet i konservativ
ES5-stil (`var`, funksjonsuttrykk, ingen moduler) fordi de lastes direkte uten
transpilering. Workeren i `src/index.js` bruker ES-moduler og moderne syntaks.
Ikke bland de to stilene.

**Ingen avhengigheter i nettstedet.** `wrangler`, `vitest` og
`@cloudflare/vitest-plugin` er alle `devDependencies` — ingenting av dem følger
med til nettleseren eller workeren. Ikke legg til npm-pakker som gjør det.

## Absolutte krav

**Ingenting skal lastes fra tredjepart.** Ingen Google Fonts, ingen CDN, ingen
analyse, ingen sporingspiksler, ingen informasjonskapsler. Nettstedet lover
dette eksplisitt på kontaktsida, og `Content-Security-Policy` i `public/_headers`
håndhever det med `'self'`. Trenger du noe utenfra, selvhost det — og endrer du
CSP-en, forklar hvorfor.

**Én bevisst unntak — kartfliser.** Kartsida kan laste raster- og vektorfliser
direkte fra Kartverkets fliseservere (`cache.kartverket.no`,
`opencache.statkart.no`) og Geonorge. Å selvhoste hele flisekatalogen er ikke
praktisk, og flisene er åpne data (CC BY 4.0/NLOD). Åpner du CSP-en for dette,
skal den åpnes bare for de konkrete flisevertene — aldri `img-src *` eller
`connect-src *` — og begrunnelsen skal stå i `_headers` og `docs/KART.md`. Alt
annet (skript, CSS, skrift, bilder) forblir `'self'`.

Eksterne data hentes derfor **på serversiden**: workeren i `src/index.js`
henter fra Entur, MET, Kartverket, NOAA, RSS og BarentsWatch, bufrer i
Cloudflares cache og serverer som `/api/*` fra samme opphav. Nettleseren skal
aldri kontakte kildene direkte. Nye datakilder skal følge samme mønster:
legg dem i `DATAKILDER`-tabellen i workeren, med fornuftig `levetid`, og
navngi kilden i svaret. `/api/baater` og `/api/baatlogg` trenger AIS-klienten
`BW_AIS_CLIENT_ID` og `BW_AIS_CLIENT_SECRET` (se `docs/BARENTSWATCH.md`), og
`/api/baatlogg` trenger i tillegg KV-navnerommet `BAATLOGG`. Uten dem svarer
endepunktene `{"konfigurert": false}` — ikke hardkod nøkler.

**Ikke dikt opp fakta om bygda.** Dette handler om et virkelig sted der virkelige
folk bor. Rutetider, telefonnumre, navn på personer og bedrifter, innbyggertall
og åpningstider skal ikke gjettes eller fylles ut med noe som «ser rimelig ut».
Mangler du opplysninger, legg inn en markør i stedet:

```html
<!-- FYLL INN: navn og telefonnummer til overnattingsstedene -->
```

Rutetider skal aldri hardkodes. Lenk til Snelandia. Levende avganger fra Entur
via `/api/avganger` er greit — de kan ikke bli foreldet — men faste klokkeslett
i HTML eller JS er det ikke. Dette er et bevisst valg som står forklart på
`praktisk.html` — ikke overstyr det.

**Ikke lag falskt innhold i `arrangementer.json`.** Innholdet skal være reelle,
bekreftede hendelser — hentet fra nyhetsoppslag, kirkens kalender eller lignende
kilder — ikke oppdiktet av en agent. Kildegrunnlaget for det som allerede ligger
der, står i `_les_meg`-feltet. Er du usikker på om noe er korrekt, la det stå og
marker med en `<!-- FYLL INN -->`-kommentar i stedet.

## Kvalitetsgulv

Alt du legger til, skal oppfylle det som allerede gjelder:

- Responsivt ned til 360 piksler bredde
- Synlig `:focus-visible`-markering på alt som kan få fokus
- `prefers-reduced-motion` respekteres (håndteres globalt i `rognsund.css`)
- `prefers-color-scheme: dark` støttes via tokens — sjekk begge modusene
- `alt`-tekst på alle bilder, `aria-label` på meningsbærende SVG
- Semantisk HTML: én `<h1>` per side, overskriftsnivåene i rekkefølge
- Sidene skal virke uten JavaScript, bortsett fra lysdiagrammet, kalenderen
  og sanntidsdataene — alle med `<noscript>`-alternativ som lenker til kilden

## Lysdiagrammet

Nettstedets signaturelement, på `natur.html` under «Lyset». `lysaret.js` regner
ut soloppgang, solnedgang og
borgerlig tussmørke for hver dag i året med NOAAs solalgoritme, lokalt i
nettleseren. Det finnes ingen datakilde og ingen API-nøkkel — ikke innfør en.

Endrer du matematikken, kontroller mot disse verdiene for 70,39 °N / 23,07 °Ø:

| | Forventet |
| --- | --- |
| Midnattssol | ca. 15. mai – 28. juli (75 døgn) |
| Mørketid | ca. 24. november – 18. januar (56 døgn) |
| Jevndøgn 20. mars | ca. 05:26 – 17:45 |
| Sommersolverv | 24 timer |

Slik kjører du funksjonene uten nettleser:

```bash
node -e '
const fs=require("fs");
let s=fs.readFileSync("public/assets/js/lysaret.js","utf8");
s=s.replace(/\}\)\(\);\s*$/,"globalThis.__t={dagslys,skumring,klokke};})();");
global.document={readyState:"complete",getElementById:()=>null,addEventListener(){}};
eval(s);
const d=globalThis.__t.dagslys(new Date(2026,5,21));
console.log(d.hele ? "midnattssol" : globalThis.__t.klokke(d.fra));
'
```

## Aktueltseksjonen

**Forsida er sakslista.** `public/index.html` inneholder `<ul class="saksliste">`
med alle sakene, nyeste øverst. Det finnes ingen `aktuelt.html` lenger —
`/aktuelt` omdirigeres til `/` med 301 i `_redirects`. Selve sakene ligger som
`public/aktuelt/<slug>.html` og nås på `/aktuelt/<slug>`.

### Legge til en sak

1. Kopiér `<head>`, `<header class="topp">` og `<footer class="bunn">` fra en
   eksisterende sak under `aktuelt/`, og bytt tittel, beskrivelse, canonical og
   `og:`-feltene.
2. Skriv innholdet som `<article class="bolk bolk--tett">` med
   `<div class="omslag sak">`. Klassene som finnes: `.sak-topp`, `.sak-ingress`,
   `.sak-signatur`, `.faktaboks`, `.kilder`, `.melding`,
   `.melding--oppdatert`, `.katalog`, `.tilbake`.
3. Avslutt med `<p class="tilbake"><a href="/">← Flere saker fra Rognsund</a></p>`.
4. Legg saken **øverst** i `<ul class="saksliste">` i `index.html`.
5. Legg URL-en i `public/sitemap.xml` med `<lastmod>`.
6. Kjør `python3 scripts/lag-rss.py` og sjekk inn `public/aktuelt/rss.xml`.
   Glemmer du det, sier CI fra — strømmen skal aldri være i utakt med lista.

Rekkefølgen er manuell. Når lista passerer ti saker, skal arkivet i
[ROADMAP.md](ROADMAP.md) settes opp — ikke la forsida vokse forbi det.

### Redaksjonelle krav til saker

Dette er et bygdenettsted, ikke en blogg. Sakene handler om virkelige
mennesker, bedrifter og myndigheter i et lite lokalsamfunn der folk kjenner
hverandre. Da gjelder:

- **Bruk primærdokumentene der de finnes.** Planprogram, forskrifter,
  møtereferat og pressemeldinger slår andrehånds omtale. Kontrollér påstander
  som bærer saken mot originalen, ikke mot en gjengivelse av den.
- **Attribuér alt som er omstridt.** «X skriver at …», «etter Y sitt syn …».
  Faktiske forhold kan stå i konstaterende form; vurderinger kan ikke.
- **Gi alle parter plass**, og hold lengden noenlunde i balanse. Gjengi
  næringsaktørens begrunnelse fra deres egne dokumenter, ikke fra kritikernes
  referat av den.
- **Nøytrale overskrifter og mellomtitler.** Ingen verdiladde ord, ingen
  retoriske spørsmål som konkluderer.
- **Nummerert kildeliste nederst**, med lenke til hver kilde.
- **Si fra når noe ikke er bekreftet.** «Vi har per <dato> ikke funnet …» er en
  bedre setning enn en antakelse.
- **Ingen oppdiktede detaljer.** Dette gjelder særlig navn, tall, datoer og
  sitater. Mangler du noe, skriv at det mangler.
- **Datér saken** i `<time datetime="…">` både i `.sak-signatur` og i
  sakslista på forsida.

Sitatregelen: høyst ett kort sitat per kilde, og parafrasér resten. Lange
sitater fra aviser bak betalingsmur skal ikke gjengis.

### Når en sak blir utdatert

Flere av sakene er ferskvare. Ved vesentlige endringer legges en merknad
øverst i saken framfor stilltiende omskriving. Det er to slag, og de skal
ikke blandes:

**Oppdatering** — saken var riktig, men noe har skjedd siden. Skriv en
`<div class="melding melding--oppdatert">` rett etter `.sak-topp`, med
`<strong>Oppdatert <time datetime="ÅÅÅÅ-MM-DD">12. januar 2027</time>:</strong>`
først, så hva som er nytt og hva det betyr for resten av saken. Den gamle
teksten blir stående. Er flere oppdateringer nødvendige, legges de i samme
boks med nyeste først.

**Rettelse** — saken var feil. Samme plassering, men `<div class="melding">`
uten modifikator, slik at de to er til å skille fra hverandre i en rask
skumming. Reglene for rettelser står under.

Hvilken av de to det er, avgjøres av om den opprinnelige teksten var
korrekt da den ble skrevet. Var den det, er det en oppdatering. Var den
ikke det, er det en rettelse — også når feilen kom av at kilden var
mangelfull.

Rettelser skrives som en `<div class="melding">` rett etter
`.sak-topp`, med `<strong>Rettet &lt;dato&gt;:</strong>` først. Den skal si
hva som sto feil, hva som er riktig, og hva som er endret i saken — ikke bare
at noe er rettet. Fjern aldri en rettelsesmerknad når den først står der.

**Vedtak og forskrifter kan være endret etter at saken ble skrevet.** Når en
sak hviler på en forskrift, kontrollér konsolidert versjon på Lovdata — se
feltene «Sist endret» og «Ikrafttredelse» — før du gjengir innholdet. Gjengi
koordinater, frister og avgrensninger fra den gjeldende teksten, og oppgi
både grunnforskriften og endringsforskriften i kildelista. Regn aldri videre
på egne avstands- eller arealslutninger fra en avgrensning du ikke har
kontrollert på nytt; henvis til etatens eget kart i stedet.

## Slik verifiserer du før du er ferdig

```bash
node --check public/assets/js/lysaret.js
node --check public/assets/js/nettsted.js
node --check public/assets/js/sanntid.js
node --check src/index.js
python3 -c "import json;json.load(open('public/data/arrangementer.json'))"
python3 -c "import json;json.load(open('public/manifest.webmanifest'))"
python3 scripts/sjekk-sider.py
npm test
npm run dev
```

`scripts/sjekk-sider.py` tar seg av at taggene er balansert, at interne lenker
peker på filer som finnes, og at topp og bunn er like i alle sidene. Har du rørt
en sak, kjør `python3 scripts/lag-rss.py` også.

Har du rørt workeren, test endepunktene:

```bash
curl -s localhost:8787/api/helse
curl -s -X POST localhost:8787/api/kontakt \
  -H 'Content-Type: application/json' \
  -d '{"navn":"Test Testesen","epost":"test@example.com","melding":"Prøvemelding"}'
```

Forventet: gyldig innsending gir 200, manglende felt gir 400 med hvilke felt som
mangler, utfylt honningfelt (`nettsted`) gir 200 uten at noe sendes.

Har du rørt datakildene, test dem også (de går mot ekte kilder, så det krever
nett):

```bash
for e in avganger vaer tidevann nordlys nytt baater baatlogg; do
  echo "== $e"; curl -s "localhost:8787/api/$e" | head -c 300; echo
done
```

Forventet: alle gir 200 med JSON. `/api/baater` og `/api/baatlogg` gir
`{"konfigurert": false}` uten AIS-hemmelighetene (og `BAATLOGG`) — det er
riktig oppførsel, ikke en feil.

## Ikke gjør dette

- Ikke gjenopprett `aktuelt.html` — forsida er sakslista, og `/aktuelt` omdirigerer dit
- Ikke publisér en sak uten kildeliste
- Ikke innfør byggesteg, rammeverk eller CSS-preprosessor
- Ikke bytt ut de selvhostede skriftene med Google Fonts
- Ikke legg til analyse eller informasjonskapsler
- Ikke fjern eller løsne på CSP-en i `public/_headers`
- Ikke sjekk inn `.dev.vars`, API-nøkler eller kontonumre
- Ikke ta bort `routes` i `wrangler.jsonc` — sonen `rognsund.com` finnes i
  Cloudflare, og uten rutene havner nettstedet på `workers.dev`-adressa igjen
- Ikke skriv om tekst til markedsføringsspråk. Tonen er nøktern og konkret:
  aktive verb, vanlige ord, ingen superlativer

## Tekst og tone

Bokmål. Punktum og små bokstaver i overskrifter, ikke Store Forbokstaver I Hver
Setning. Skriv fra leserens side av skjermen: si hva noe er og hva som skjer,
ikke hvordan det er bygd. En knapp heter det den gjør — «Send melding», ikke
«Send inn». Feilmeldinger forklarer hva som gikk galt og hva man gjør nå, uten å
be om unnskyldning.

Faguttrykk brukes bare der de er riktige. Stedsnavn skrives som lokalt: Rognsund,
Rognsundet, Seiland (nordsamisk *Sievju*), Stjernøya, Altneset, Hakkstabben,
Kvalfjord, Storekorsnes.

## Videre lesing

- [README.md](README.md) — oversikt og oppsett
- [INSTRUCTIONS.md](INSTRUCTIONS.md) — driftshåndbok, domene, hemmeligheter, feilsøking
- [INNHOLD.md](INNHOLD.md) — redigeringsveiledning for folk i bygda
- [docs/KART.md](docs/KART.md) — kartløsning, fliser og lag
- [docs/BARENTSWATCH.md](docs/BARENTSWATCH.md) — BarentsWatch-API, klienttyper, lisens
- [tests/LESMEG.md](tests/LESMEG.md) — hva testene fanger, og hva de ikke fanger
- [ROADMAP.md](ROADMAP.md) — planlagte endringer og prioriteringer
