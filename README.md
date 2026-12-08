# 🏆 De Slimste Lemmens

Een eigen quiz in Kahoot-stijl voor de familieavond. Het tv-scherm leidt het spel, en iedereen speelt mee op de eigen telefoon (iPhone en Android, gewoon via de browser).

| Pagina | Waarvoor |
|---|---|
| `host.html` | Tv-scherm (quizmaster): lobby met QR-code, vragen, uitslag, podium |
| `play.html` | Telefoon van de spelers |
| `admin.html` | Vragen en foto's beheren (inloggen vereist) |

## 1. Supabase klaarzetten (eenmalig)

1. Open je project **kerstquiz** → **SQL Editor** → **New query**.
2. Plak de inhoud van `setup.sql` en klik op **Run**.
3. Ga naar **Authentication → Users → Add user → Create new user**. Vul je e-mailadres en een wachtwoord in en vink **Auto Confirm User** aan. Met dit account log je in op `admin.html`.

## 2. Online zetten op GitHub Pages

1. Maak op GitHub een nieuwe **public** repo aan: `kerstquiz`.
2. Kies **Add file → Upload files** en sleep alle bestanden en mappen erin (`index.html`, `host.html`, `play.html`, `admin.html`, `css/`, `js/`). Klik op **Commit changes**.
3. Ga naar **Settings → Pages → Source: Deploy from a branch → main / (root) → Save**.
4. Na een minuut of twee staat hij op: `https://limboconnect.github.io/kerstquiz/`

## 3. Spelen

1. Open op de tv (of laptop aan de tv) `…/kerstquiz/host.html`, zet het geluid aan en kies **Start nieuw spel**.
2. Iedereen scant de QR-code of gaat naar `…/kerstquiz/play.html` en vult de PIN en een naam in.
3. Klik op **Start quiz**. Bedienen kan met de knoppen of met de **spatiebalk** (volgende stap).
4. Klik in de lobby op een naam om iemand te verwijderen.
5. Is de tv-pagina per ongeluk ververst? Kies dan **Doorgaan**: de scores blijven bewaard.

Zolang er nog geen eigen vragen zijn, speelt hij met 5 voorbeeldvragen. Zo kun je meteen testen.

**Puntentelling:** maximaal 1000 punten per vraag, en hoe sneller je antwoordt, hoe meer punten (minimaal 500 als het goed is; bij getal raden minder naarmate je verder van het antwoord zit). Bij dubbele punten is dat 2×. Wie meerdere vragen op rij goed heeft, krijgt een reeksbonus van +100 per vraag (maximaal +500).

**Soorten vragen:** meerkeuze (2–4 antwoorden, meerdere mogen goed zijn), waar/niet waar, getal raden (met marge) en antwoord typen (tikfouten worden vergeven). Bij elke soort kun je een foto toevoegen.

**Let op:** een gratis Supabase-project wordt gepauzeerd na een week zonder activiteit. Open daarom een paar dagen voor kerst `admin.html` en speel een testrondje.

## 4. Home Assistant (optioneel)

Het tv-scherm stuurt events naar HA, met als event-type `kerstquiz`. In `data.type` staat dan `lobby`, `question`, `reveal`, `scoreboard`, `winner` of `test`.

1. Zet in `configuration.yaml` het volgende en herstart HA:
   ```yaml
   http:
     cors_allowed_origins:
       - https://limboconnect.github.io
   ```
2. Maak in HA een **long-lived access token** aan (Profiel → Beveiliging).
3. Klik op het tv-scherm op **Home Assistant (optioneel)**, vul je **https**-adres van HA en de token in en klik op **Opslaan en testen**.
   Een `http://192.168…`-adres werkt niet, omdat de browser dat blokkeert vanaf een https-pagina.

Voorbeeldautomatisering (vervang `light.woonkamer` door je eigen lampen):

```yaml
alias: Kerstquiz lampen
mode: restart
triggers:
  - trigger: event
    event_type: kerstquiz
actions:
  - choose:
      - conditions: "{{ trigger.event.data.type == 'question' }}"
        sequence:
          - action: light.turn_on
            target: { entity_id: light.woonkamer }
            data: { rgb_color: [255, 180, 60], brightness_pct: 60 }
      - conditions: "{{ trigger.event.data.type == 'reveal' }}"
        sequence:
          - action: light.turn_on
            target: { entity_id: light.woonkamer }
            data:
              brightness_pct: 100
              rgb_color: "{{ [30, 200, 90] if trigger.event.data.correct_ratio >= 0.5 else [230, 40, 30] }}"
      - conditions: "{{ trigger.event.data.type == 'winner' }}"
        sequence:
          - repeat:
              count: 6
              sequence:
                - action: light.turn_on
                  target: { entity_id: light.woonkamer }
                  data: { rgb_color: [255, 200, 40], brightness_pct: 100 }
                - delay: 0.5
                - action: light.turn_on
                  target: { entity_id: light.woonkamer }
                  data: { rgb_color: [255, 40, 40], brightness_pct: 100 }
                - delay: 0.5
```

## Techniek

Statische site (GitHub Pages) met Supabase:
- **Realtime (broadcast en presence)** voor de live verbinding tussen tv en telefoons. Het tv-scherm houdt de score bij.
- **Database** (`questions`) en **Storage** (bucket `kerstquiz`) voor vragen en foto's.

Lezen mag iedereen. Schrijven mag alleen de ingelogde beheerder (Row Level Security).

Alle muziek en geluiden worden in de browser zelf gemaakt, er zijn dus geen geluidsbestanden nodig. De lobbymuziek is Jingle Bells, en die is vrij van rechten.

## Muziek en geluiden

Alle bestanden komen van [Pixabay](https://pixabay.com) en vallen onder de Pixabay Content License (gratis te gebruiken).

| Bestand | Gebruik | Pixabay-titel |
|---|---|---|
| `music/lobby.mp3` | Lobby | Christmas Tune (twisterium) |
| `music/podium.mp3` | Podium | Emotional (miromaxmusic) |
| `music/vraag.mp3` | Tijdens de vraag | quiz game music loop BPM 90 (freesound_community) |
| `music/sfx/goed.mp3` | Goed antwoord | correct answer bells (cartoon_music) |
| `music/sfx/fout.mp3` | Fout antwoord | wrong answer (universfield) |
| `music/sfx/trom.mp3` | Tromgeroffel | drum roll sound effect |
| `music/sfx/applaus.mp3` | Applaus bij het podium | applause cheer (driken5482) |
| `music/sfx/pop.mp3` | Speler doet mee | bubble pop 06 (universfield) |
| `music/sfx/hohoho.mp3` | Start van de quiz | ho ho ho merry christmas (voicebosch) |
| `music/sfx/whoosh.mp3` | Nieuwe vraag | whoosh cinematic (dragon-studio) |
| `music/sfx/tada.mp3` | Antwoord in beeld | presenting |
| `music/sfx/bellen.mp3` | Tussenstand | sleigh bells (missywhimsyart) |
| `music/sfx/wow.mp3` | Nieuwe koploper | wow (dragon-studio) |
| `music/sfx/klok.mp3` | Laatste 5 seconden | clock tick (ingekort) |
| `music/sfx/vuurwerk.mp3` | Podium | fireworks 07 (dragon-studio) |

## Kunstwerken

Het pakket **Kunstwerken** gebruikt foto's van schilderijen waarvan het auteursrecht is verlopen (publiek domein). De afbeeldingen komen van Wikimedia Commons (upload.wikimedia.org).

## Raad het geluid

De geluiden in `music/geluiden/` komen van [Pixabay](https://pixabay.com/sound-effects/) (Pixabay Content License) en zijn ingekort tot maximaal 8 seconden.

## Meerdere quizzen, buzzer en afstandsbediening

- **Meerdere quizzen**: voer eerst het laatste stuk van `setup.sql` uit (tabel `quizzes`). Je bestaande vragen komen dan in "Kerstquiz 2026". In het beheer kies je bovenaan welke quiz je bewerkt; op de tv kies je bij de start welke quiz je speelt.
- **Buzzer-vraag**: wie het eerst drukt, zegt het antwoord hardop. Keur goed of fout op de afstandsbediening (of met G/F op het tv-toetsenbord). Bij fout is de volgende in de rij aan de beurt.
- **Afstandsbediening**: scan de QR-code op het startscherm van de tv (of klik op het telefoon-icoon rechtsboven). Je ziet de goede antwoorden en kunt starten, pauzeren, overslaan, muziek en geluid uitzetten en stoppen. Op de tv werkt `P` ook als pauzeknop.

## Oorkondes en hall of fame

- Na het podium: **Oorkondes uitreiken** toont op de tv één voor één een oorkonde (van de laatste plaats naar de winnaar). Iedereen krijgt een titel, zoals Kerstkampioen, Snelste Vinger, Vuurvreter of Rode Lantaarn. Op de telefoon kan elke speler zijn oorkonde opslaan of delen.
- **Hall of fame** (startscherm, podium of afstandsbediening): ranglijst aller tijden, records en winnaars. Voer hiervoor het laatste stuk van `setup.sql` uit (tabel `games`). Proefspelletjes verwijder je in het beheer.

## Muziek bij de tussenstand

Elke tussenstand speelt een ander nummer uit `music/tussenstand/` (Pixabay Content License): TV Show Intro Music (TheoJT), Upbeat Rock, Funk Upbeat en Upbeat Electronic (JonasBlakewood), Extreme Sport Trap (VicateStudio), Start Kids Game Show (os_music), Christmas Rock (The_Mountain), Jingle Bells House (White_Records), A Crazy Christmas (Dominique_GARNIER), Upbeat Christmas Advertising (zec53).

## Proefspel

Klik in de lobby op **🤖 Proefspel met nep-spelers** (ook op de afstandsbediening). Er doen dan 7 nep-spelers mee die zelf antwoorden, buzzen, opsommen, geheime vragen invullen, sneeuwballen gooien en reageren. Zo kun je de hele quiz alleen doorlopen. Een proefspel komt niet in de hall of fame.

## Trailer

`video/trailer.mp4` speelt als je op **Start quiz** drukt (uit te zetten op het startscherm van de tv). Muziek: "Dark Mystery Trailer" van AlexGrohl (Pixabay Content License).

## Rad van fortuin

Bij het antwoord of de tussenstand staat de knop **🎡 Draai het rad** (ook op de afstandsbediening, waar je eventueel zelf de speler kiest). Het rad kiest eerst een speler en dan een opdracht. Opdrachten bewerk je in het beheer; ze worden opgeslagen in Supabase Storage als `config/rad.json`.

## Tekenronde en selfie-opdracht
- **Tekenen**: een willekeurige speler (iedereen om de beurt) krijgt een woord op zijn telefoon en tekent het. De tekening verschijnt live op de tv en op de telefoons; de rest typt wat het is. Foute gokken zweven over de tv, "Bijna!" bij een gok die er dichtbij zit. Raden tot 1000 punten (sneller = meer), tekenaar 250 per goede rader.
- **Selfie-opdracht**: iedereen maakt een foto bij de opdracht, daarna stemt iedereen (niet op zichzelf) op de leukste. 250 punten per stem. Foto's gaan alleen via het live-kanaal naar de tv en worden nergens opgeslagen.
- Pakketten: "Tekenen" (makkelijk + moeilijk) en "Selfie-opdrachten".

## Quizmaster-soundboard
- Beheer → 🎙️ Quizmaster-uitspraken: neem korte zinnen op met de microfoon (of kies een bestand) en kies een effect: galm, echo, stadion (galm + echo), megafoon of geen.
- Opnames staan in Storage `muziek/stem/`, de lijst in `config/stem.json`. Het effect wordt pas op de tv toegevoegd, dus je kunt het later nog wijzigen.
- Op de afstandsbediening onder 🎙️ Stem: je eigen uitspraken plus vaste effectgeluiden. De muziek gaat even zachter tijdens een uitspraak.
