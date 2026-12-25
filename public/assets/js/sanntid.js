/* ==========================================================================
   sanntid.js — viser levende data der siden ber om det.
   Alt hentes fra /api/* på rognsund.com; nettleseren snakker aldri med
   tredjepart. Månefasen regnes ut lokalt, uten datakilde i det hele tatt.
   Elementer melder seg på med data-attributter:
     data-avganger   neste båtavganger og avvik
     data-vaer       værvarsel for sundet
     data-tidevann   flo og fjære
     data-nordlys    Kp-indeks nå og i natt
     data-maane      månefase (regnes lokalt)
     data-nytt       nyhetssaker som nevner bygda
     data-baater     fartøy i sundet (AIS)
   ========================================================================== */
(function () {
  "use strict";

  var SONE = "Europe/Oslo";
  var UKEDAG = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];

  /* Rutesider hos Havspor, med kart og sanntidsposisjon for båtene. */
  var RUTELENKER = {
    B310: "https://havspor.no/rute/altafjordxpressen",
    B330: "https://havspor.no/rute/vargsundxpressen",
    B340: "https://havspor.no/rute/skyssbaat-rognsund"
  };

  /* --- Små hjelpere -------------------------------------------------------- */

  function hent(sti, vis, vert) {
    fetch(sti)
      .then(function (r) {
        if (!r.ok) throw new Error(sti + " svarte " + r.status);
        return r.json();
      })
      .then(function (data) { vis(vert, data); })
      .catch(function () {
        vert.innerHTML = "";
        var p = document.createElement("p");
        p.className = "dempet";
        p.textContent = "Dataene lot seg ikke hente akkurat nå. " +
          "Prøv å laste siden på nytt, eller bruk lenken til kilden.";
        vert.appendChild(p);
      });
  }

  function klokke(iso) {
    return new Date(iso).toLocaleTimeString("nb-NO", {
      timeZone: SONE, hour: "2-digit", minute: "2-digit"
    });
  }

  function datoStubb(dato) {
    return dato.toLocaleDateString("sv-SE", { timeZone: SONE });
  }

  function dagNavn(iso) {
    var d = new Date(iso);
    var iDag = new Date();
    if (datoStubb(d) === datoStubb(iDag)) return "";
    var iMorgen = new Date(iDag.getTime() + 86400000);
    if (datoStubb(d) === datoStubb(iMorgen)) return "i morgen";
    return UKEDAG[d.getDay()];
  }

  function tidMedDag(iso) {
    var dag = dagNavn(iso);
    return klokke(iso) + (dag ? " " + dag : "");
  }

  /* Full merking med ukedag og dato, så ingen avgang kan misforstås:
     «i dag 2. aug. 15:55», «i morgen 3. aug. 07:40», «ons. 5. aug. 07:40». */
  function avgangstid(iso) {
    var d = new Date(iso);
    var stubb = datoStubb(d);
    var dato = d.toLocaleDateString("nb-NO", {
      timeZone: SONE, day: "numeric", month: "short"
    });
    var dag;
    if (stubb === datoStubb(new Date())) dag = "i dag";
    else if (stubb === datoStubb(new Date(Date.now() + 86400000))) dag = "i morgen";
    else dag = d.toLocaleDateString("nb-NO", { timeZone: SONE, weekday: "short" });
    return dag + " " + dato + " " + klokke(iso);
  }

  function himmelretning(grader) {
    var navn = ["N", "NØ", "Ø", "SØ", "S", "SV", "V", "NV"];
    return navn[Math.round(grader / 45) % 8];
  }

  function tall(verdi) {
    return String(verdi).replace(".", ",");
  }

  function el(navn, klasse, tekst) {
    var n = document.createElement(navn);
    if (klasse) n.className = klasse;
    if (tekst) n.textContent = tekst;
    return n;
  }

  /* Klokkeslett skrives som <time datetime="…"> med full ISO-verdi, slik at
     skjermlesere og søkemotorer får tidspunktet maskinlesbart — den synlige
     teksten er fortsatt forkortet («i dag 2. aug. 15:55»). */
  function tidEl(iso, tekst, klasse) {
    var t = el("time", klasse || "tid", tekst);
    if (iso) t.setAttribute("datetime", iso);
    return t;
  }

  /* Eksterne lenker åpnes i ny fane, som ellers på nettstedet. */
  function eksternLenke(adresse, tekst) {
    var a = el("a", null, tekst);
    a.href = adresse;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }

  function liste(vert) {
    vert.innerHTML = "";
    var ul = el("ul", "sanntidsliste");
    vert.appendChild(ul);
    return ul;
  }

  function rad(ul, tid, tekst, klasse, iso) {
    var li = el("li", klasse);
    li.appendChild(iso ? tidEl(iso, tid) : el("span", "tid", tid));
    li.appendChild(el("span", null, tekst));
    ul.appendChild(li);
    return li;
  }

  /* --- Avganger ------------------------------------------------------------ */

  /* Når Entur er nede, serverer workeren siste vellykkede svar med
     `reserve: true`. Da sier vi fra hvor gammelt det er, og tar bort
     avganger som alt har gått — gammel rutetabell er bedre enn ingen,
     men den skal ikke påstå at en båt som er borte, snart går. */
  function reserveMerknad(vert, data) {
    if (!data.reserve) return false;
    var p = el("p", "melding", null);
    p.textContent = "Entur svarer ikke nå. Dette er sist hentede rutetabell" +
      (data.hentet ? ", fra " + avgangstid(data.hentet) : "") + ".";
    vert.appendChild(p);
    return true;
  }

  function visAvganger(vert, data) {
    vert.innerHTML = "";
    var gammelt = reserveMerknad(vert, data);
    (data.avvik || []).forEach(function (tekst) {
      var avvik = el("p", "melding", null);
      avvik.textContent = "Avvik: " + tekst;
      vert.appendChild(avvik);
    });
    var noe = false;
    var naa = Date.now();
    (data.kaier || []).forEach(function (kai) {
      var avganger = kai.avganger || [];
      if (gammelt) {
        avganger = avganger.filter(function (a) {
          return new Date(a.ventet || a.planlagt).getTime() > naa;
        });
      }
      if (!avganger.length) return;
      noe = true;
      vert.appendChild(el("h4", "sanntid-kai", kai.navn));
      var ul = el("ul", "sanntidsliste");
      avganger.slice(0, 3).forEach(function (a) {
        var hale = " mot " + a.mot;
        if (a.innstilt) hale += " — innstilt";
        else if (a.sanntid && a.ventet !== a.planlagt) {
          hale += " (rutetid " + klokke(a.planlagt) + ")";
        }
        var li = el("li", a.innstilt ? "innstilt" : null);
        var naar = a.ventet || a.planlagt;
        li.appendChild(tidEl(naar, avgangstid(naar)));
        var tekst = el("span");
        if (RUTELENKER[a.linje]) {
          var lenke = eksternLenke(RUTELENKER[a.linje], a.linje);
          lenke.title = "Rutekart og sanntid hos Havspor";
          tekst.appendChild(lenke);
          tekst.appendChild(document.createTextNode(hale));
        } else {
          tekst.textContent = a.linje + hale;
        }
        li.appendChild(tekst);
        ul.appendChild(li);
      });
      vert.appendChild(ul);
    });
    if (!noe) {
      vert.appendChild(el("p", "dempet", gammelt
        ? "Alle avgangene i den lagrede rutetabellen har gått. Sjekk Snelandia."
        : "Ingen avganger er lagt inn hos Entur for den kommende uka."));
    }
  }

  /* --- Vær ------------------------------------------------------------------ */

  function visVaer(vert, data) {
    var timer = data.timer || [];
    if (!timer.length) throw new Error("tomt værvarsel");
    vert.innerHTML = "";

    var naa = timer[0];
    vert.appendChild(el("p", "sanntid-naa",
      Math.round(naa.temperatur) + " °C · vind " + Math.round(naa.vind) +
      " m/s fra " + himmelretning(naa.vindretning)));

    var ul = el("ul", "sanntidsliste");
    [3, 6, 9, 12].forEach(function (i) {
      var t = timer[i];
      if (!t) return;
      var tekst = Math.round(t.temperatur) + " °C · " + Math.round(t.vind) + " m/s";
      if (t.nedbør > 0) tekst += " · " + tall(t.nedbør) + " mm";
      rad(ul, tidMedDag(t.tid), tekst, null, t.tid);
    });
    vert.appendChild(ul);
  }

  /* --- Tidevann ------------------------------------------------------------- */

  function visTidevann(vert, data) {
    var naa = Date.now();
    var kommende = (data.vannstander || []).filter(function (v) {
      return new Date(v.tid).getTime() > naa;
    });
    if (!kommende.length) throw new Error("ingen kommende tidevann");
    vert.innerHTML = "";
    var ul = el("ul", "sanntidsliste");
    kommende.slice(0, 4).forEach(function (v) {
      rad(ul, tidMedDag(v.tid),
          (v.type === "flo" ? "Flo" : "Fjære") + " · " + v.cm + " cm",
          null, v.tid);
    });
    vert.appendChild(ul);
    if (data.justering) vert.appendChild(el("p", "dempet", data.justering + "."));
  }

  /* --- Nordlys -------------------------------------------------------------- */

  function visNordlys(vert, data) {
    vert.innerHTML = "";
    if (data.naa) {
      vert.appendChild(el("p", "sanntid-naa", "Kp " + tall(data.naa.kp) + " nå"));
    }
    var maks = 0;
    (data.varsel || []).slice(0, 8).forEach(function (p) {
      if (p.kp > maks) maks = p.kp;
    });
    var tekst;
    if (maks >= 5) tekst = "Varselet melder sterk aktivitet (Kp opp mot " +
      tall(maks) + ") det nærmeste døgnet.";
    else if (maks >= 3) tekst = "Varselet melder god aktivitet (Kp opp mot " +
      tall(maks) + ") det nærmeste døgnet.";
    else tekst = "Varselet melder rolige forhold (Kp opp mot " + tall(maks) +
      ") det nærmeste døgnet.";
    vert.appendChild(el("p", null, tekst + " Ved 70 grader nord kan nordlys " +
      "ses selv ved lav Kp — det som trengs, er mørk og klar himmel."));
  }

  /* --- Månen: regnes lokalt, som lysåret ------------------------------------ */

  var SYNODISK = 29.530588853;                    // døgn fra nymåne til nymåne
  var KJENT_NYMAANE = Date.UTC(2000, 0, 6, 18, 14); // nymåne 6. januar 2000

  function visMaane(vert) {
    var alder = ((Date.now() - KJENT_NYMAANE) / 86400000) % SYNODISK;
    var opplyst = Math.round((1 - Math.cos(2 * Math.PI * alder / SYNODISK)) * 50);
    var fase;
    if (alder < 1 || alder > SYNODISK - 1) fase = "nymåne";
    else if (Math.abs(alder - SYNODISK / 2) < 1) fase = "fullmåne";
    else if (alder < SYNODISK / 2) fase = "voksende måne";
    else fase = "minkende måne";
    var tilFull = (SYNODISK / 2 - alder + SYNODISK) % SYNODISK;
    vert.textContent = "Omtrent " + fase + " i natt, " + opplyst +
      " prosent opplyst" +
      (fase === "fullmåne" ? "." : " — " + Math.round(tilFull) +
        " døgn til neste fullmåne.") +
      " Lite måne gir mørkere himmel og tydeligere nordlys.";
  }

  /* --- Nyheter --------------------------------------------------------------- */

  function visNytt(vert, data) {
    vert.innerHTML = "";
    if (!data.saker || !data.saker.length) {
      vert.appendChild(el("p", "dempet",
        "Ingen ferske saker hos " + (data.kilder || []).join(" eller ") +
        " nevner området akkurat nå."));
      return;
    }
    var ul = el("ul", "sanntidsliste");
    data.saker.forEach(function (sak) {
      var li = el("li");
      li.appendChild(eksternLenke(sak.lenke, sak.tittel));
      var d = new Date(sak.dato);
      var merke = el("span", "tid", sak.kilde);
      if (!isNaN(d)) {
        merke.appendChild(document.createTextNode(" · "));
        merke.appendChild(tidEl(sak.dato, d.toLocaleDateString("nb-NO",
          { timeZone: SONE, day: "numeric", month: "short" }), null));
      }
      li.appendChild(merke);
      ul.appendChild(li);
    });
    vert.appendChild(ul);
  }

  /* --- Båter i sundet ---------------------------------------------------------- */

  /* Samme utsnitt som SVG-kartet på praktisk-sida og filteret i workeren. */
  var KART = { vest: 22.55, øst: 23.45, sør: 70.17, nord: 70.52, b: 700, h: 810 };
  var SVGNS = "http://www.w3.org/2000/svg";

  /* Grupperer AIS-skipstypen (kode 0–99) i fire former, som på et sjøkart. */
  function skipstype(type) {
    if (type >= 60 && type <= 69) return { navn: "Passasjer", form: "rombe" };
    if (type >= 40 && type <= 49) return { navn: "Hurtigbåt", form: "rombe" };
    if (type === 30) return { navn: "Fiskebåt", form: "trekant" };
    if (type >= 70 && type <= 79) return { navn: "Lasteskip", form: "firkant" };
    if (type >= 80 && type <= 89) return { navn: "Tanker", form: "firkant" };
    return { navn: "Fartøy", form: "sirkel" };
  }

  function fartoyFarge(form) {
    if (form === "trekant") return "#f2b441"; // fiskebåt — sol
    if (form === "rombe") return "#d6006e";   // passasjer/hurtigbåt — magenta
    if (form === "firkant") return "#17475c"; // last/tank — havblå
    return "#3fbf8f";                         // slepebåt/redning/annet — nordlysgrønn
  }

  function tegnBaatkart(baater, spor) {
    var lag = document.querySelector("[data-baatkart]");
    if (!lag) return;
    while (lag.firstChild) lag.removeChild(lag.firstChild);

    // Slepespor tegnes først, under merkene.
    (spor || []).forEach(function (s) {
      var punkter = s.spor.map(function (p) {
        var x = (p.l - KART.vest) / (KART.øst - KART.vest) * KART.b;
        var y = (KART.nord - p.b) / (KART.nord - KART.sør) * KART.h;
        return x.toFixed(1) + "," + y.toFixed(1);
      });
      if (punkter.length < 2) return;
      var sti = document.createElementNS(SVGNS, "polyline");
      sti.setAttribute("points", punkter.join(" "));
      sti.setAttribute("fill", "none");
      sti.setAttribute("stroke", "#8ba7b4");
      sti.setAttribute("stroke-width", "1.6");
      sti.setAttribute("stroke-opacity", "0.75");
      lag.appendChild(sti);
    });

    baater.forEach(function (b) {
      var x = (b.lengde - KART.vest) / (KART.øst - KART.vest) * KART.b;
      var y = (KART.nord - b.bredde) / (KART.nord - KART.sør) * KART.h;
      if (x < 0 || x > KART.b || y < 0 || y > KART.h) return;
      var t = skipstype(b.type);
      var farge = fartoyFarge(t.form);
      var iRo = typeof b.fart === "number" && b.fart < 0.5;

      var form = document.createElementNS(SVGNS, "path");
      var d;
      if (t.form === "trekant") {
        d = "M" + x.toFixed(1) + " " + (y - 6).toFixed(1) +
          " L" + (x + 5.5).toFixed(1) + " " + (y + 5).toFixed(1) +
          " L" + (x - 5.5).toFixed(1) + " " + (y + 5).toFixed(1) + " Z";
      } else if (t.form === "rombe") {
        d = "M" + x.toFixed(1) + " " + (y - 6).toFixed(1) +
          " L" + (x + 5.5).toFixed(1) + " " + y.toFixed(1) +
          " L" + x.toFixed(1) + " " + (y + 6).toFixed(1) +
          " L" + (x - 5.5).toFixed(1) + " " + y.toFixed(1) + " Z";
      } else if (t.form === "firkant") {
        d = "M" + (x - 5).toFixed(1) + " " + (y - 5).toFixed(1) +
          " L" + (x + 5).toFixed(1) + " " + (y - 5).toFixed(1) +
          " L" + (x + 5).toFixed(1) + " " + (y + 5).toFixed(1) +
          " L" + (x - 5).toFixed(1) + " " + (y + 5).toFixed(1) + " Z";
      } else {
        d = "M" + (x - 5).toFixed(1) + " " + y.toFixed(1) +
          " a5,5 0 1,0 10,0 a5,5 0 1,0 -10,0";
      }
      form.setAttribute("d", d);
      form.setAttribute("fill", iRo ? "none" : farge);
      form.setAttribute("stroke", farge);
      form.setAttribute("stroke-width", iRo ? "2" : "1");
      var tittel = document.createElementNS(SVGNS, "title");
      tittel.textContent = b.navn + " · " + t.navn +
        (typeof b.fart === "number" ? " · " + Math.round(b.fart) + " knop" : "") +
        (iRo ? " · ligger i ro" : "");
      form.appendChild(tittel);
      lag.appendChild(form);

      var navn = document.createElementNS(SVGNS, "text");
      navn.setAttribute("x", (x + 8).toFixed(1));
      navn.setAttribute("y", (y - 7).toFixed(1));
      navn.setAttribute("fill", farge);
      navn.setAttribute("font-family", "IBM Plex Mono, monospace");
      navn.setAttribute("font-size", "12");
      navn.textContent = b.navn;
      lag.appendChild(navn);
    });
  }

  function visBaater(vert, data) {
    vert.innerHTML = "";
    if (!data.konfigurert) {
      var p = el("p", "dempet", "Posisjonsdata er ikke koblet til ennå. ");
      p.appendChild(eksternLenke(RUTELENKER.B340, "Følg båtene på kart hos Havspor"));
      p.appendChild(document.createTextNode("."));
      vert.appendChild(p);
      return;
    }
    tegnBaatkart(data.baater, data.spor);
    if (!data.baater.length) {
      vert.appendChild(el("p", "dempet",
        "Ingen fartøy med AIS-sender i sundet akkurat nå."));
      return;
    }
    var ul = el("ul", "sanntidsliste");
    data.baater.slice(0, 8).forEach(function (b) {
      var t = skipstype(b.type);
      var tekst = t.navn;
      if (typeof b.fart === "number") tekst += " · " + Math.round(b.fart) + " knop";
      if (b.destinasjon) tekst += " · mot " + b.destinasjon;
      rad(ul, b.navn, tekst || "ligger i ro");
    });
    vert.appendChild(ul);
  }

  /* --- Båtloggen: innom sundet siste uka ----------------------------------------- */

  function visBaatlogg(vert, data) {
    vert.innerHTML = "";
    if (!data.konfigurert) {
      vert.appendChild(el("p", "dempet",
        "Loggen er ikke i gang ennå. Den bygger seg opp dag for dag når " +
        "AIS-tilgangen er koblet til."));
      return;
    }
    if (!data.baater.length) {
      vert.appendChild(el("p", "dempet",
        "Ingen fartøy logget ennå. Loggen fylles dag for dag fra nå av."));
      return;
    }
    var ul = el("ul", "sanntidsliste");
    data.baater.forEach(function (b) {
      var li = el("li");
      var navn = el("span");
      var lenke = eksternLenke(
        "https://www.vesselfinder.com/vessels/details/" + b.mmsi, b.navn);
      lenke.title = "Fartøyoppslag på MMSI " + b.mmsi;
      navn.appendChild(lenke);
      li.appendChild(navn);
      li.appendChild(tidEl(b.siste,
        "sist " + avgangstid(b.siste) + " · " + b.dagerSett +
        (b.dagerSett === 1 ? " dag" : " dager")));
      ul.appendChild(li);
    });
    vert.appendChild(ul);
  }

  /* --- Påmelding ---------------------------------------------------------------- */

  var deler = [
    ["[data-avganger]", "/api/avganger", visAvganger],
    ["[data-vaer]", "/api/vaer", visVaer],
    ["[data-tidevann]", "/api/tidevann", visTidevann],
    ["[data-nordlys]", "/api/nordlys", visNordlys],
    ["[data-nytt]", "/api/nytt", visNytt],
    ["[data-baater]", "/api/baater", visBaater],
    ["[data-baatlogg]", "/api/baatlogg", visBaatlogg]
  ];
  deler.forEach(function (del) {
    var vert = document.querySelector(del[0]);
    if (vert) hent(del[1], del[2], vert);
  });

  /* Sider som har kartet, men ikke båtlista, får likevel båtene tegnet inn. */
  if (!document.querySelector("[data-baater]") &&
      document.querySelector("[data-baatkart]")) {
    fetch("/api/baater")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (data && data.baater) tegnBaatkart(data.baater, data.spor);
      })
      .catch(function () {});
  }

  var maane = document.querySelector("[data-maane]");
  if (maane) visMaane(maane);
})();
