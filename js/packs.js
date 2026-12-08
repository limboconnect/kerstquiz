// Kant-en-klare vragenpakketten per onderwerp
window.KQPacks = (() => {
  // q = meerkeuze (eerste antwoord is goed, wordt later gehusseld), tf = waar/niet waar, num = getal raden, typ = antwoord typen
  const q = (text, good, ...wrong) => ({ type: 'quiz', text, answers: [good, ...wrong], correct: [0] });
  const tf = (text, waar) => ({ type: 'truefalse', text, answers: ['Waar', 'Niet waar'], correct: [waar ? 0 : 1], time_limit: 15 });
  const num = (text, answer, min, max, margin = 0, step = 1) => ({ type: 'slider', text, correct: [answer], slider_min: min, slider_max: max, slider_step: step, margin, time_limit: 25 });
  const typ = (text, ...accepted) => ({ type: 'type', text, correct: accepted, time_limit: 25 });

  const PACKS = {
    Verkeer: [
      q('Wat is de maximumsnelheid binnen de bebouwde kom, als er geen bord staat?', '50 km/u', '30 km/u', '60 km/u', '70 km/u'),
      q('Sinds 2020 geldt op Nederlandse snelwegen overdag (6:00–19:00) welke maximumsnelheid?', '100 km/u', '110 km/u', '120 km/u', '130 km/u'),
      tf('Op een kruispunt zonder borden of verkeerslichten heeft verkeer van rechts voorrang.', true),
      q('Welke vorm heeft een stopbord?', 'Achthoek', 'Driehoek', 'Cirkel', 'Vierkant'),
      q('Hoeveel promille alcohol mag een ervaren automobilist maximaal in het bloed hebben?', '0,5', '0,2', '0,8', '1,0'),
      q('Hoeveel promille mag een beginnende bestuurder (eerste 5 jaar) maximaal hebben?', '0,2', '0,0', '0,5', '0,8'),
      tf('Je mag in Nederland tijdens het fietsen je mobiele telefoon in je hand houden.', false),
      q('Wat betekent een rond blauw bord met een witte fiets?', 'Verplicht fietspad', 'Fietsenstalling', 'Verboden voor fietsers', 'Fietsroute'),
      q('Wat is de wettelijke minimale profieldiepte van autobanden?', '1,6 mm', '1,0 mm', '2,5 mm', '3,0 mm'),
      q('Vanaf welke leeftijd mag je in Nederland beginnen met autorijlessen?', '16,5 jaar', '16 jaar', '17 jaar', '18 jaar'),
      q('Hoe hard mag een snorfiets met een blauw kenteken maximaal?', '25 km/u', '30 km/u', '35 km/u', '45 km/u'),
      typ('Hoe heten de witte driehoekjes op de weg die betekenen dat je voorrang moet geven?', 'Haaientanden', 'Haaientand'),
      tf('Op de meeste rotondes heeft het verkeer óp de rotonde voorrang.', true),
      q('Welke kleur heeft de rand van een verbodsbord?', 'Rood', 'Blauw', 'Geel', 'Zwart'),
      q('Wat moet je doen bij een oranje verkeerslicht?', 'Stoppen als dat veilig kan', 'Gas geven', 'Altijd doorrijden', 'Toeteren')
    ],
    Geschiedenis: [
      q('In welk jaar viel de Berlijnse Muur?', '1989', '1979', '1991', '1985'),
      q('Wie zette als eerste mens voet op de maan?', 'Neil Armstrong', 'Buzz Aldrin', 'Joeri Gagarin', 'Michael Collins'),
      num('In welk jaar landden de eerste mensen op de maan?', 1969, 1950, 1990, 1),
      q('Welke Nederlandse stad werd op 14 mei 1940 zwaar gebombardeerd?', 'Rotterdam', 'Amsterdam', 'Den Haag', 'Utrecht'),
      q('Wie was de eerste koning van het Koninkrijk der Nederlanden?', 'Willem I', 'Willem van Oranje', 'Lodewijk Napoleon', 'Willem III'),
      tf('De Watersnoodramp in Zeeland vond plaats in 1953.', true),
      num('In welk jaar begon de Tachtigjarige Oorlog?', 1568, 1500, 1650, 3),
      q('Wie bereikte in 1492 met zijn schepen Amerika?', 'Christoffel Columbus', 'Vasco da Gama', 'Abel Tasman', 'James Cook'),
      typ('Hoe heette het schip waarmee de Pilgrim Fathers in 1620 naar Amerika voeren?', 'Mayflower', 'De Mayflower'),
      q('Welk land schonk het Vrijheidsbeeld aan de Verenigde Staten?', 'Frankrijk', 'Engeland', 'Nederland', 'Spanje'),
      tf('Nederland was onder Napoleon een paar jaar het "Koninkrijk Holland".', true),
      q('In welk jaar betaalden we in Nederland voor het eerst met euromunten en -biljetten?', '2002', '1999', '2000', '2004'),
      q('Wiens graf werd in 1922 ontdekt door Howard Carter?', 'Toetanchamon', 'Cleopatra', 'Ramses II', 'Cheops'),
      num('In welk jaar zonk de Titanic?', 1912, 1880, 1950, 2),
      q('Wie schreef een beroemd dagboek terwijl ze ondergedoken zat in Amsterdam?', 'Anne Frank', 'Corrie ten Boom', 'Etty Hillesum', 'Hannie Schaft')
    ],
    Techniek: [
      q('Wat is de eenheid van elektrische spanning?', 'Volt', 'Ampère', 'Watt', 'Ohm'),
      q('Wat is de spanning op een gewoon stopcontact in Nederland?', '230 volt', '110 volt', '400 volt', '12 volt'),
      q('Met welke frequentie werkt het Nederlandse stroomnet?', '50 Hz', '60 Hz', '100 Hz', '25 Hz'),
      tf('LED staat voor "Light Emitting Diode".', true),
      q('Wie wordt meestal gezien als uitvinder van de praktische gloeilamp?', 'Thomas Edison', 'Nikola Tesla', 'Alexander Graham Bell', 'James Watt'),
      q('Welk getal is binair 1010?', '10', '5', '12', '1010'),
      typ('Hoe heet de eenheid van elektrische weerstand?', 'Ohm'),
      q('Waar staat "www" voor?', 'World Wide Web', 'Wide World Web', 'Web World Wide', 'World Web Window'),
      q('Hoe heet de formule U = I × R?', 'De wet van Ohm', 'De wet van Newton', 'De wet van Murphy', 'De wet van Kirchhoff'),
      num('Hoeveel bits zitten er in één byte?', 8, 0, 32, 0),
      tf('Een zonnepaneel wekt gelijkstroom (DC) op.', true),
      q('Welk apparaat zet de gelijkstroom van zonnepanelen om in wisselstroom?', 'De omvormer', 'De zekering', 'De slimme meter', 'De aardlekschakelaar'),
      q('In welk jaar werd de eerste iPhone gepresenteerd?', '2007', '2005', '2009', '2010'),
      q('Wat meet je in kilowattuur (kWh)?', 'Energie', 'Vermogen', 'Spanning', 'Stroomsterkte'),
      typ('Hoe heet het kleinste deeltje van een element dat nog de eigenschappen van dat element heeft?', 'Atoom', 'Een atoom', 'Het atoom')
    ],
    Aardrijkskunde: [
      q('Wat is de hoofdstad van Australië?', 'Canberra', 'Sydney', 'Melbourne', 'Perth'),
      q('Wat is de hoogste berg ter wereld?', 'Mount Everest', 'K2', 'Mont Blanc', 'Kilimanjaro'),
      q('Hoeveel provincies heeft Nederland?', '12', '10', '11', '13'),
      q('Wat is het hoogste punt van het Europese deel van Nederland?', 'Vaalserberg', 'Sint-Pietersberg', 'Posbank', 'Amerongse Berg'),
      num('Hoe hoog is de Vaalserberg ongeveer, in meters?', 323, 200, 450, 5),
      tf('Maastricht is de hoofdstad van de provincie Limburg.', true),
      q('In welk werelddeel ligt Egypte?', 'Afrika', 'Azië', 'Europa', 'Midden-Amerika'),
      typ('Wat is de hoofdstad van Canada?', 'Ottawa'),
      q('Welke zee ligt tussen Europa en Afrika?', 'Middellandse Zee', 'Noordzee', 'Rode Zee', 'Zwarte Zee'),
      q('Aan hoeveel landen grenst Nederland over land?', '2', '1', '3', '4'),
      q('Wat is qua oppervlakte het grootste land ter wereld?', 'Rusland', 'Canada', 'China', 'Verenigde Staten'),
      tf('De Maas ontspringt in Frankrijk.', true),
      q('Welke stad ligt aan de Bosporus?', 'Istanbul', 'Athene', 'Caïro', 'Rome'),
      q('Wat is de grootste oceaan?', 'Grote of Stille Oceaan', 'Atlantische Oceaan', 'Indische Oceaan', 'Noordelijke IJszee'),
      q('In welk land ligt de stad Luik (Liège)?', 'België', 'Frankrijk', 'Duitsland', 'Luxemburg')
    ],
    Kerst: [
      q('Hoeveel rendieren trekken de slee van de Kerstman (zonder Rudolf)?', '8', '6', '9', '12'),
      q('Hoe heet de Kerstman in Frankrijk?', 'Père Noël', 'Papa Noel', 'Saint Nicolas', 'Father Christmas'),
      typ('In welk kerstverhaal van Charles Dickens komt Ebenezer Scrooge voor?', 'A Christmas Carol', 'Christmas Carol', 'Een kerstlied'),
      q('Uit welk land komt het kerstlied "Stille Nacht"?', 'Oostenrijk', 'Duitsland', 'Zwitserland', 'Nederland'),
      q('Hoe heet het jongetje dat in de film "Home Alone" alleen thuis blijft?', 'Kevin', 'Kenny', 'Kyle', 'Charlie'),
      tf('"All I Want for Christmas Is You" van Mariah Carey kwam uit in 1994.', true),
      q('Waarmee is een traditionele kerststol gevuld?', 'Amandelspijs', 'Chocolade', 'Appel', 'Marsepein met kers'),
      q('Welke kleur hebben de bessen van de maretak (mistletoe) meestal?', 'Wit', 'Rood', 'Paars', 'Zwart'),
      tf('De traditie van de kerstboom in huis is in Duitsland ontstaan.', true),
      q('In welke maand viert men in Rusland (orthodox) meestal Kerstmis?', 'Januari', 'December', 'November', 'Februari')
    ],
    Sport: [
      q('Met hoeveel spelers staat een voetbalteam op het veld?', '11', '10', '9', '12'),
      q('Hoeveel ringen staan er op de Olympische vlag?', '5', '4', '6', '7'),
      q('In welke stad werden de Olympische Spelen van 1928 gehouden?', 'Amsterdam', 'Parijs', 'Berlijn', 'Londen'),
      q('Hoe lang is een marathon?', '42,195 km', '40 km', '42 km', '45,5 km'),
      tf('Bij tennis heet een score van 0 punten "love".', true),
      q('Met hoeveel spelers speel je normaal een partij padel?', '4', '2', '6', '3'),
      num('Hoe lang is de Elfstedentocht ongeveer, in kilometers?', 200, 100, 300, 15),
      q('In welk jaar werd Max Verstappen voor het eerst Formule 1-wereldkampioen?', '2021', '2020', '2022', '2019'),
      q('Hoeveel holes heeft een standaard golfbaan?', '18', '9', '12', '21'),
      q('In welke sport gebruik je een shuttle?', 'Badminton', 'Tafeltennis', 'Squash', 'Hockey')
    ]
  };

  // ---------- Muziekpakket: fragmenten van YouTube (gecontroleerd: mogen buiten YouTube spelen) ----------
  const SONGS = [
    ['Wham!', 'Last Christmas', 1984, 'E8gmARGvPlI'],
    ['Mariah Carey', 'All I Want for Christmas Is You', 1994, 'yXQViqx6GMY'],
    ['Band Aid', "Do They Know It's Christmas?", 1984, 'RH-xd5bPKTA'],
    ['Chris Rea', 'Driving Home for Christmas', null, 'uSjq7x67kzM'],
    ["Shakin' Stevens", 'Merry Christmas Everyone', 1985, 'N-PyWfVkjZc'],
    ['José Feliciano', 'Feliz Navidad', 1970, 'N8NcQzMQN_U'],
    ['Brenda Lee', "Rockin' Around the Christmas Tree", 1958, 'TFsZy9t-qDc'],
    ['Bobby Helms', 'Jingle Bell Rock', 1957, 'ZnDmmiiFSUU'],
    ['Wizzard', 'I Wish It Could Be Christmas Everyday', 1973, 'IJPc7esgvsA'],
    ['Slade', 'Merry Xmas Everybody', 1973, 'PTslBTBl1X8'],
    ['Ariana Grande', 'Santa Tell Me', 2014, 'nlR0MkrRklg'],
    ['John Lennon & Yoko Ono', 'Happy Xmas (War Is Over)', 1971, '8JhBG5UyYP8'],
    ['The Pogues & Kirsty MacColl', 'Fairytale of New York', 1987, 'j9jbdgZidu8'],
    ['Paul McCartney', 'Wonderful Christmastime', 1979, '94Ye-3C1FC8'],
    ['Justin Bieber', 'Mistletoe', 2011, 'LUjn3RpkcKY'],
    ['Kelly Clarkson', 'Underneath the Tree', 2013, 'EM2Fnp_qnE8'],
    ['Michael Bublé', "It's Beginning to Look a Lot Like Christmas", null, 'QJ5DOWPGxwg'],
    ['Elvis Presley', 'Blue Christmas', 1957, 'B6WnnZRSKYs']
  ];
  PACKS['Muziek (YouTube)'] = SONGS.map(([artist, song, year, id], i) => {
    const others = SONGS.filter((_, j) => j !== i);
    const pick = (k, n) => [1, 4, 9].map(d => others[(i * 7 + d) % others.length][k]).filter((v, x, a) => a.indexOf(v) === x).slice(0, n);
    const video = { video_url: 'https://www.youtube.com/watch?v=' + id, video_start: 40, video_end: 60, media_type: 'audio' };
    const kind = year ? i % 3 : 0;
    if (kind === 0) return { ...q('Wie zingt dit?', artist, ...pick(0, 3)), ...video };
    if (kind === 1) return { ...q('Hoe heet dit nummer?', song, ...pick(1, 3)), ...video };
    return { ...num(`Uit welk jaar komt "${song}" van ${artist}?`, year, year - 12 - (i % 5), Math.min(2026, year + 9 + (i % 4)), 2), ...video };
  });

  // ---------- Beroemde citaten: korte YouTube-fragmenten, alleen geluid ----------
  const yt = (id, start, end) => ({ video_url: 'https://www.youtube.com/watch?v=' + id, video_start: start, video_end: end, media_type: 'audio' });
  const FILM = 'Uit welke film komt dit beroemde citaat?';
  PACKS['Beroemde citaten (YouTube)'] = [
    { ...q(FILM, 'The Terminator', 'RoboCop', 'Predator', 'Total Recall'), ...yt('SZdVWKM1ILs', 0, 12) },
    { ...q(FILM, 'Star Wars', 'Star Trek', 'Indiana Jones', 'Back to the Future'), ...yt('D9XYKY4Km20', 0, 8) },
    { ...q(FILM, 'Apollo 13', 'Armageddon', 'Gravity', 'The Martian'), ...yt('Bti9_deF5gs', 0, 29) },
    { ...q(FILM, 'Jaws', 'Titanic', 'The Abyss', 'Moby Dick'), ...yt('V_zFG9S8MFs', 0, 11) },
    { ...q(FILM, 'Terminator 2', 'Rambo', 'Die Hard', 'Lethal Weapon'), ...yt('D9HSPW6lMHM', 0, 25) },
    { ...q(FILM, 'Titanic', 'The Wolf of Wall Street', 'Pirates of the Caribbean', 'The Great Gatsby'), ...yt('mtm3FmsErhI', 0, 6) },
    { ...q(FILM, 'Forrest Gump', 'Cast Away', 'The Green Mile', 'Big'), ...yt('RmTEEVH8GIY', 0, 12) },
    { ...q('Uit welke kerstfilm komt dit citaat?', 'Home Alone', 'Elf', 'The Grinch', 'Love Actually'), ...yt('-nHNHIDduH4', 0, 35) },
    { ...q(FILM, 'E.T.', 'Close Encounters', 'Alien', 'Gremlins'), ...yt('ostV7VaBUb4', 0, 5) },
    { ...q('Wie zei dit?', 'Neil Armstrong', 'Buzz Aldrin', 'John Glenn', 'Joeri Gagarin'), ...yt('2YdhghTtBZk', 0, 16) },
    { ...q('Wie hield deze beroemde toespraak?', 'Martin Luther King', 'Nelson Mandela', 'Malcolm X', 'John F. Kennedy'), ...yt('FYbtjHIoy1w', 0, null) },
    { ...q('Wie zei dit in Berlijn?', 'John F. Kennedy', 'Ronald Reagan', 'Richard Nixon', 'Willy Brandt'), ...yt('2Ha9GJwlus8', 0, 20) }
  ];

  // ---------- Raad het geluid: korte geluiden (Pixabay), zie README ----------
  const snd = (file, good, ...wrong) => ({ ...q('Wat hoor je?', good, ...wrong), media_url: 'music/geluiden/' + file + '.mp3', media_type: 'audio', video_start: 0, video_end: null, time_limit: 15 });
  PACKS['Raad het geluid'] = [
    snd('haan', 'Een haan', 'Een kalkoen', 'Een eend', 'Een gans'),
    snd('deurbel', 'Een deurbel', 'Een telefoon', 'Een wekker', 'Een magnetron'),
    snd('kurk', 'Een champagnekurk', 'Een ballon die knapt', 'Een klappertjespistool', 'Een vingerknip'),
    snd('magnetron', 'Een magnetron', 'Een wasmachine', 'Een vaatwasser', 'Een waterkoker'),
    snd('kerkklok', 'Kerkklokken', 'Arrenbellen', 'Een windgong', 'Een gong'),
    snd('trein', 'Een stoomtrein', 'Een scheepshoorn', 'Een fabrieksfluit', 'Een fluitketel'),
    snd('kat', 'Een spinnende kat', 'Iemand die snurkt', 'Een brommende koelkast', 'Een grommende hond'),
    snd('typemachine', 'Een typemachine', 'Een toetsenbord', 'Een naaimachine', 'Een klokkenmaker'),
    snd('sneeuw', 'Voetstappen in de sneeuw', 'Iemand die chips eet', 'Lopen op grind', 'Brood snijden'),
    snd('haard', 'Een knetterend haardvuur', 'Regen op het dak', 'Bakkend spek', 'Plastic dat verfrommeld wordt'),
    snd('stofzuiger', 'Een stofzuiger', 'Een föhn', 'Een bladblazer', 'Een vliegtuig'),
    snd('koekoek', 'Een koekoeksklok', 'Een uil', 'Een duif', 'Een speelgoedfluitje'),
    snd('tandarts', 'Een tandartsboor', 'Een boormachine', 'Een elektrische tandenborstel', 'Een scheerapparaat'),
    snd('mixer', 'Een blender', 'Een koffiemolen', 'Een boormachine', 'Een grasmaaier')
  ];

  // ---------- Buzzer-rondes: wie het eerst drukt, antwoordt hardop ----------
  const bz = (text, answer) => ({ type: 'buzzer', text, answers: [], correct: [answer], time_limit: 30 });
  PACKS['Buzzer: algemene kennis'] = [
    bz('Wat is de hoofdstad van Australië?', 'Canberra'),
    bz('Hoeveel poten heeft een spin?', '8'),
    bz('Welk land werd in 2010 wereldkampioen voetbal?', 'Spanje'),
    bz('Wie schilderde De Nachtwacht?', 'Rembrandt'),
    bz('Wat is het scheikundig symbool van goud?', 'Au'),
    bz('Welke planeet staat het dichtst bij de zon?', 'Mercurius'),
    bz('In welk jaar viel de Berlijnse Muur?', '1989'),
    bz('Wat is de hoofdstad van Canada?', 'Ottawa'),
    bz('Hoeveel provincies heeft Nederland?', '12'),
    bz('Wat is het grootste dier ter wereld?', 'Blauwe vinvis'),
    bz('Wie zette als eerste mens een voet op de maan?', 'Neil Armstrong'),
    bz('Wat is de hoofdstad van Nederlands Limburg?', 'Maastricht'),
    bz('Hoe heet de munteenheid van Japan?', 'Yen'),
    bz('Uit hoeveel kaarten bestaat een spel kaarten zonder jokers?', '52'),
    bz('Wat is het snelste landdier?', 'Jachtluipaard'),
    bz('Welke kleur krijg je als je blauw en geel mengt?', 'Groen'),
    bz('Hoeveel uur zitten er in een week?', '168'),
    bz('Wat is het hoogste punt van het Nederlandse vasteland?', 'Vaalserberg'),
    bz('Hoeveel snaren heeft een gewone gitaar?', '6'),
    bz('Welke oceaan is de grootste?', 'Grote of Stille Oceaan')
  ];
  PACKS['Buzzer: kerst'] = [
    bz('Hoe heet het rendier met de rode neus?', 'Rudolf'),
    bz('Wie schreef het verhaal "A Christmas Carol"?', 'Charles Dickens'),
    bz('Hoe heet de gierige hoofdpersoon uit "A Christmas Carol"?', 'Ebenezer Scrooge'),
    bz('Op welke datum is het Driekoningen?', '6 januari'),
    bz('In welke Finse stad staat het bekende Kerstmandorp?', 'Rovaniemi'),
    bz('Hoe heet de film waarin Kevin met kerst per ongeluk alleen thuis achterblijft?', 'Home Alone'),
    bz('Wat betekent "Feliz Navidad"?', 'Vrolijk kerstfeest'),
    bz('Welke vogel staat in Engeland traditioneel op het kerstmenu?', 'Kalkoen'),
    bz('Hoeveel rendieren trekken de slee van de kerstman, Rudolf niet meegerekend?', '8'),
    bz('Welke groene plant met witte bessen hangt boven de deur om onder te zoenen?', 'Maretak (mistletoe)'),
    bz('Wie zingt "All I Want for Christmas Is You"?', 'Mariah Carey'),
    bz('Welke kleur heeft het pak van de kerstman meestal?', 'Rood'),
    bz('In welk land is de traditie van de kerstboom ontstaan?', 'Duitsland'),
    bz('Hoe heet het groene wezen dat kerst wil stelen in het boek van Dr. Seuss?', 'De Grinch'),
    bz('Welke drank met ei, melk en suiker drinken Engelsen en Amerikanen met kerst?', 'Eggnog')
  ];
  PACKS['Buzzer: raad het geluid'] = PACKS['Raad het geluid'].map(x => ({
    ...bz('Wat hoor je? Druk zodra je het weet!', x.answers[0]),
    media_url: x.media_url, media_type: 'audio', video_start: 0, video_end: null
  }));

  // ---------- Opsommen: zoveel mogelijk noemen ----------
  const ls = (text, ...items) => ({ type: 'list', text, answers: [], correct: items, time_limit: 60 });
  PACKS['Opsommen'] = [
    ls('Noem de rendieren van de kerstman (Rudolf telt niet mee)', 'Dasher', 'Dancer / Danser', 'Prancer', 'Vixen', 'Comet / Komeet', 'Cupid / Cupido', 'Donder / Donner', 'Blitzen / Bliksem'),
    ls('Noem de 12 provincies van Nederland', 'Groningen', 'Friesland / Fryslân', 'Drenthe', 'Overijssel', 'Flevoland', 'Gelderland', 'Utrecht', 'Noord-Holland', 'Zuid-Holland', 'Zeeland', 'Noord-Brabant / Brabant', 'Limburg'),
    ls('Noem de planeten van ons zonnestelsel', 'Mercurius', 'Venus', 'Aarde', 'Mars', 'Jupiter', 'Saturnus', 'Uranus', 'Neptunus'),
    ls('Noem de kleuren van de regenboog', 'Rood', 'Oranje', 'Geel', 'Groen', 'Blauw', 'Indigo', 'Violet / Paars'),
    ls('Noem de landen die aan Duitsland grenzen', 'Nederland', 'België', 'Luxemburg', 'Frankrijk', 'Zwitserland', 'Oostenrijk', 'Tsjechië / Tsjechie', 'Polen', 'Denemarken'),
    ls('Noem de bewoonde Waddeneilanden van Nederland', 'Texel', 'Vlieland', 'Terschelling', 'Ameland', 'Schiermonnikoog'),
    ls('Noem de leden van The Beatles', 'John Lennon / Lennon / John', 'Paul McCartney / McCartney / Paul', 'George Harrison / Harrison / George', 'Ringo Starr / Ringo'),
    ls('Noem de verschillende schaakstukken', 'Koning', 'Dame / Koningin', 'Toren', 'Loper', 'Paard', 'Pion'),
    ls('Noem de kleuren van de Olympische ringen', 'Blauw', 'Geel', 'Zwart', 'Groen', 'Rood'),
    ls('Noem de landen van het Verenigd Koninkrijk', 'Engeland', 'Schotland', 'Wales', 'Noord-Ierland'),
    ls('Noem de vijf zintuigen', 'Zien / Zicht', 'Horen / Gehoor', 'Ruiken / Reuk', 'Proeven / Smaak', 'Voelen / Tast / Gevoel'),
    ls('Noem de werelddelen', 'Europa', 'Azië / Azie', 'Afrika', 'Noord-Amerika', 'Zuid-Amerika', 'Oceanië / Australië / Oceanie / Australie', 'Antarctica / Zuidpool'),
    ls('Noem de elf steden van de Elfstedentocht', 'Leeuwarden', 'Sneek', 'IJlst', 'Sloten', 'Stavoren', 'Hindeloopen', 'Workum', 'Bolsward', 'Harlingen', 'Franeker', 'Dokkum')
  ];

  // ---------- Wie zei dat? (spelers beantwoorden deze vragen stiekem in de lobby) ----------
  const ws = text => ({ type: 'whosaid', text, answers: [], correct: [], time_limit: 20 });
  PACKS['Wie zei dat?'] = [
    ws('Wat is je lievelingskerstfilm?'),
    ws('Wat is het slechtste cadeau dat je ooit kreeg?'),
    ws('Wat wil je dit jaar écht voor kerst?'),
    ws('Wat is je favoriete kerstgerecht?'),
    ws('Welk kerstliedje kun je niet meer horen?'),
    ws('Wat is je goede voornemen voor volgend jaar?'),
    ws('Wat was je eerste baantje?'),
    ws('Wat wilde je als kind later worden?'),
    ws('Wat is je verborgen talent?'),
    ws('Wat is het gekste dat je ooit hebt gegeten?'),
    ws('Met welke bekende Nederlander zou je kerst willen vieren?'),
    ws('Wat is je grootste ergernis tijdens de feestdagen?')
  ];

  // ---------- Tekenen: één speler tekent, de rest raadt ----------
  const dr = (...words) => ({ type: 'draw', text: 'Wat wordt er getekend?', answers: [], correct: words, time_limit: 90 });
  PACKS['Tekenen'] = [
    dr('Kerstboom', 'Kerstden', 'Boom'), dr('Sneeuwpop', 'Sneeuwman'), dr('Rendier', 'Eland', 'Hert'), dr('Kerstman', 'Santa', 'Santa Claus'),
    dr('Cadeau', 'Cadeautje', 'Pakje', 'Kado'), dr('Kaars', 'Kaarsje'), dr('Engel', 'Engeltje'), dr('Arrenslee', 'Slee', 'Slee van de kerstman'),
    dr('Zuurstok', 'Zuurstokken'), dr('Sneeuwvlok', 'Sneeuwvlokje'), dr('Kerstbal', 'Kerstballen', 'Bal'), dr('Schaatsen', 'Schaats', 'Schaatser'),
    dr('Pinguïn', 'Pinguin'), dr('Iglo'), dr('Oliebol', 'Oliebollen'), dr('Vuurwerk'), dr('Kerstmuts', 'Muts'), dr('Open haard', 'Haard', 'Openhaard'),
    dr('Vlaai', 'Limburgse vlaai', 'Taart'), dr('Molen', 'Windmolen'), dr('Fiets'), dr('Klomp', 'Klompen'), dr('Tulp', 'Tulpen'), dr('Giraf', 'Giraffe')
  ];

  // ---------- Selfie-opdrachten: iedereen maakt een foto, daarna stemmen ----------
  const sf = text => ({ type: 'selfie', text, answers: [], correct: [], time_limit: 60 });
  PACKS['Selfie-opdrachten'] = [
    sf('Trek je beste kerstgezicht'),
    sf('Doe de Kerstman na'),
    sf('Maak een selfie met iets roods'),
    sf('Laat je meest verbaasde gezicht zien'),
    sf('Doe een rendier na'),
    sf('Jouw gezicht als je de rekening van het kerstdiner ziet'),
    sf('Poseer als een echte filmster'),
    sf('Laat je beste Vastelaovend-gezicht zien'),
    sf('Maak een selfie met de mooiste kerstversiering in de kamer'),
    sf('Trek het gezicht van iemand die net een sok als cadeau krijgt'),
    sf('Maak een foto samen met de quizmaster'),
    sf('Doe je beste imitatie van een standbeeld')
  ];

  // ---------- Limburg & Limburgs ----------
  const img = (item, name) => ({ ...item, image_url: 'img/pack/' + name + '.svg' });
  PACKS['Limburg & Limburgs'] = [
    img(q('Wat betekent "Vastelaovend"?', 'Carnaval', 'Oudejaarsavond', 'Kerstavond', 'Vasten'), 'narrenkap'),
    img(q('Wat betekent "Ich höb dich laef"?', 'Ik hou van jou', 'Ik heb honger', 'Ik heb je gemist', 'Ik heb het koud'), 'hart'),
    img(q('Wat doe je als je "kalt"?', 'Praten', 'Koud hebben', 'Kaarten', 'Klagen'), 'praatwolk'),
    img(q('Wat is een "eerpel"?', 'Een aardappel', 'Een aardbei', 'Een appel', 'Een peer'), 'aardappel'),
    img(q('Wat is de "kirmes"?', 'De kermis', 'De kerk', 'De kerstmis', 'De kermisbaas'), 'reuzenrad'),
    img(q('Wat eet je als je "zoervleis" bestelt?', 'Zuurvlees', 'Zult', 'Zoete broodjes', 'Zuurkool met worst'), 'stoofpot'),
    img(q('Wat zijn "bótteramme"?', 'Boterhammen', 'Botten', 'Boterkoekjes', 'Bootjes'), 'boterham'),
    img(q('Wat is de hoofdstad van de provincie Limburg?', 'Maastricht', 'Venlo', 'Roermond', 'Heerlen'), 'nlkaart'),
    img(q('Wat is het hoogste punt van het Nederlandse vasteland?', 'Vaalserberg', 'Cauberg', 'Gulperberg', 'Sint-Pietersberg'), 'berg'),
    img(q('Welke landen komen samen bij het Drielandenpunt?', 'Nederland, België en Duitsland', 'Nederland, Duitsland en Luxemburg', 'België, Frankrijk en Luxemburg', 'Nederland, België en Frankrijk'), 'drielanden'),
    img(num('In welk jaar werd het Verdrag van Maastricht getekend?', 1992, 1980, 2005, 1), 'euro'),
    img(q('In welke plaats is de kerstmarkt in de grotten?', 'Valkenburg', 'Maastricht', 'Thorn', 'Sittard'), 'grot'),
    img(q('Welke rivier stroomt door Maastricht, Roermond en Venlo?', 'Maas', 'Rijn', 'Roer', 'Geul'), 'rivier'),
    img(q('Hoe heet het orkest van André Rieu?', 'Johann Strauss Orkest', 'Maastrichts Salon Orkest', 'Limburgs Symfonie Orkest', 'Wiener Walzer Orkest'), 'viool'),
    img(q('Wat is de "Mestreechter Geis"?', 'De geest van Maastricht, symbool van het carnaval', 'Een Maastrichts biertje', 'Een spookhuis in Maastricht', 'Een dans op de kermis'), 'geest'),
    img(q('Wat is hét Limburgse gebak?', 'Vlaai', 'Bossche bol', 'Tompouce', 'Stroopwafel'), 'vlaai'),
    img(q('Welke heuvel in Valkenburg is beroemd bij wielrenners?', 'Cauberg', 'Keutenberg', 'Eyserbosweg', 'Vaalserberg'), 'wielrenner'),
    img(q('Wat is de grootste stad van Limburg?', 'Maastricht', 'Venlo', 'Heerlen', 'Sittard-Geleen'), 'bebouwdekom'),
    img(tf('Het Limburgs is officieel erkend als streektaal.', true), 'praatwolk'),
    { ...q('Welke Limburgse band zingt dit?', 'Rowwen Hèze', 'Gé Reinders', 'Neet Oét Lottum', 'Rowen & Co'), ...yt('VcA-rUOZk-I', 40, 60) }
  ];

  // ---------- Jaren 80 muziek (YouTube, alleen geluid) ----------
  const SONGS80 = [
    ['a-ha', 'Take On Me', null, 'djV11Xbc914'],
    ['Michael Jackson', 'Billie Jean', null, 'Zi_XLOBDo_Y'],
    ['Europe', 'The Final Countdown', 1986, '9jK-NcRmVcw'],
    ['Bon Jovi', "Livin' on a Prayer", 1986, 'lDK9QqIzhwk'],
    ['Toto', 'Africa', 1982, 'FTQbiNvZqaY'],
    ['Cyndi Lauper', 'Girls Just Want to Have Fun', 1983, 'PIb6AZdTr-A'],
    ['Whitney Houston', 'I Wanna Dance with Somebody', 1987, 'eH3giaIzONA'],
    ['Survivor', 'Eye of the Tiger', 1982, 'btPJPFnesV4'],
    ['Madonna', 'Like a Prayer', 1989, '79fzeNUqQbQ'],
    ['Rick Astley', 'Never Gonna Give You Up', 1987, 'dQw4w9WgXcQ'],
    ['Kim Wilde', 'Kids in America', 1981, '80TfG7C9azA'],
    ['Queen', 'Radio Ga Ga', 1984, 'azdwsXLmrHE'],
    ['Dire Straits', 'Money for Nothing', 1985, 'wTP2RUD_cL0'],
    ['Wham!', 'Wake Me Up Before You Go-Go', 1984, 'pIgZ7gMze7A'],
    ['Golden Earring', 'When the Lady Smiles', 1984, 'E9-2sBo1T5s'],
    ['Doe Maar', 'Is dit alles', 1982, 'ZwOAR7SsUmc'],
    ['André Hazes', "'n Beetje verliefd", null, 'eEb9YtHVj8M'],
    ['Frank Boeijen Groep', 'Zwart wit', 1985, 'd8-mZ3lLQSw']
  ];
  PACKS['Jaren 80 muziek (YouTube)'] = SONGS80.map(([artist, song, year, id], i) => {
    const others = SONGS80.filter((_, j) => j !== i);
    const pick = (k, n) => [1, 4, 9, 13].map(d => others[(i * 5 + d) % others.length][k]).filter((v, x, a) => a.indexOf(v) === x).slice(0, n);
    const video = { video_url: 'https://www.youtube.com/watch?v=' + id, video_start: 40, video_end: 60, media_type: 'audio' };
    const kind = year ? i % 3 : i % 2;
    if (kind === 0) return { ...q('Wie zingt dit?', artist, ...pick(0, 3)), ...video };
    if (kind === 1) return { ...q('Hoe heet dit nummer?', song, ...pick(1, 3)), ...video };
    return { ...num(`Uit welk jaar komt "${song}" van ${artist}?`, year, 1978, 1992, 1), ...video };
  });

  // ---------- Series uit de jaren 80 en 90: raad de tune (YouTube, alleen geluid) ----------
  const SERIES = [
    ['Knight Rider', 'oNyXYPhnUIs', 25], ['The A-Team', 'UAO2JBjRRBk', 2], ['MacGyver', 'vi-7CxfRhZ0', 3], ['Baywatch', 'O0nqwgu_Us4', 3],
    ['Friends', 's2TyVQGoCYo', 1], ['The Fresh Prince of Bel-Air', '1nCqRmx3Dnw', 1], ['Miami Vice', 'PJu07uYJWx4', 2], ['Dallas', 'wKloBLFeYOs', 3],
    ['The Simpsons', 'Fttst9dG6Ko', 6], ['Beverly Hills, 90210', 'JDOrOMuo-9o', 3], ['Flodder', 'RMoLfRH5Rwk', 1],
    ['Goede Tijden, Slechte Tijden', 'bUuHgzHrUeM', 2], ['Baantjer', 'i_K3lsoKVos', 2], ['Medisch Centrum West', 'tcGgVAQIY-4', 3]
  ];
  PACKS['Series jaren 80 en 90 (YouTube)'] = SERIES.map(([name, id, start], i) => {
    const others = SERIES.filter((_, j) => j !== i).map(x => x[0]);
    const wrong = [2, 5, 9].map(d => others[(i * 3 + d) % others.length]);
    return { ...q('Van welke serie is deze tune?', name, ...wrong), video_url: 'https://www.youtube.com/watch?v=' + id, video_start: start, video_end: start + 18, media_type: 'audio', time_limit: 20 };
  });

  // ---------- Films: raad de film uit een stukje trailer (YouTube, met beeld) ----------
  const FILMS = [
    ['Home Alone', 'jEDaVHmw7r4', ['Mrs. Doubtfire', 'Jingle All the Way', 'The Santa Clause']],
    ['Titanic', 'LuPB43YSgCs', ['Pearl Harbor', 'The Notebook', 'Romeo + Juliet']],
    ['Jurassic Park', 'QWBKEmWWL38', ['King Kong', 'Godzilla', 'The Lost World']],
    ['The Lion King', 'eHcZlPpNt0Q', ['The Jungle Book', 'Madagascar', 'Bambi']],
    ['Back to the Future', 'qvsgGtivCgs', ['Ghostbusters', 'The Goonies', 'Gremlins']],
    ['E.T.', 'qYAETtIIClk', ['Close Encounters', 'The Goonies', 'Gremlins']],
    ['Toy Story', 'v-PjgYDrg70', ['A Bug\'s Life', 'Monsters, Inc.', 'Small Soldiers']],
    ['Harry Potter en de Steen der Wijzen', '5wUzpKCAD6k', ['The Lord of the Rings', 'De Kronieken van Narnia', 'Fantastic Beasts']],
    ['Pirates of the Caribbean', 'naQr0uTrH_s', ['Hook', 'Master and Commander', 'Treasure Planet']],
    ['Frozen', 'TbQm5doF_Uc', ['Tangled', 'Brave', 'Moana']],
    ['Top Gun', 'xa_z57UatDY', ['Days of Thunder', 'Iron Eagle', 'Cocktail']],
    ['Grease', 'qDKo8DNpwOw', ['Dirty Dancing', 'Footloose', 'Saturday Night Fever']],
    ['Ghostbusters', '6hDkhw5Wkas', ['Men in Black', 'Beetlejuice', 'Gremlins']],
    ['Shrek', 'CwXOrWvPBPk', ['Ice Age', 'Madagascar', 'Kung Fu Panda']],
    ['Mamma Mia!', 'iCVpJ8x1Tnc', ['Grease', 'Hairspray', 'The Greatest Showman']],
    ['The Matrix', 'vKQi3bBA1y8', ['Inception', 'Minority Report', 'The Terminator']]
  ];
  PACKS['Films: raad de film (YouTube)'] = FILMS.map(([name, id, wrong]) => ({
    ...q('Uit welke film komt dit fragment?', name, ...wrong),
    video_url: 'https://www.youtube.com/watch?v=' + id, video_start: 25, video_end: 43, media_type: 'video', time_limit: 20
  }));

  // ---------- Familie-polls: stemmen op elkaar, geen punten ----------
  const poll = text => ({ type: 'poll', text, answers: [], correct: [], effect: 'players', points: 'none', time_limit: 20 });
  PACKS['Familie-polls'] = [
    'Wie is de grootste snoeper?', 'Wie valt als eerste in slaap op de bank?', 'Wie zingt het hardst mee met kerstliedjes?',
    'Wie is het vaakst te laat?', 'Wie kan het best koken?', 'Wie zit het meest op zijn of haar telefoon?',
    'Wie zou de beste Kerstman zijn?', 'Wie danst het gekst op een feestje?', 'Wie vertelt de slechtste grappen?',
    'Wie eet het meest van het kerstdiner?', 'Wie heeft het eerst al zijn cadeautjes uitgepakt?', 'Wie wint deze quiz volgens jou?'
  ].map(poll);

  // ---------- Kunstwerken: publiek domein, afbeeldingen via Wikimedia Commons ----------
  const WM = f => ({ image_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/' + f + '/1280px-' + f.split('/').pop() });
  const WHO = 'Wie schilderde dit?';
  PACKS['Kunstwerken'] = [
    { ...q(WHO, 'Leonardo da Vinci', 'Michelangelo', 'Rafaël', 'Sandro Botticelli'), ...WM('e/ec/Mona_Lisa%2C_by_Leonardo_da_Vinci%2C_from_C2RMF_retouched.jpg') },
    { ...q('Hoe heet dit schilderij van Rembrandt?', 'De Nachtwacht', 'De Staalmeesters', 'Het Joodse bruidje', 'De anatomische les'), ...WM('3/3a/La_ronda_de_noche%2C_por_Rembrandt_van_Rijn.jpg') },
    { ...q('In welk museum hangt dit schilderij?', 'Mauritshuis', 'Rijksmuseum', 'Louvre', 'Van Gogh Museum'), ...WM('0/0f/1665_Girl_with_a_Pearl_Earring.jpg') },
    { ...q(WHO, 'Vincent van Gogh', 'Claude Monet', 'Paul Gauguin', 'Edvard Munch'), ...WM('d/de/Vincent_van_Gogh_Starry_Night.jpg') },
    { ...tf('Van Gogh schilderde meerdere versies van deze zonnebloemen.', true), ...WM('4/46/Vincent_Willem_van_Gogh_127.jpg') },
    { ...q(WHO, 'Edvard Munch', 'Vincent van Gogh', 'Gustav Klimt', 'Egon Schiele'), ...WM('c/c5/Edvard_Munch%2C_1893%2C_The_Scream%2C_oil%2C_tempera_and_pastel_on_cardboard%2C_91_x_73_cm%2C_National_Gallery_of_Norway.jpg') },
    { ...q('Hoe heet dit schilderij van Vermeer?', 'Het melkmeisje', 'Het straatje', 'Meisje met de parel', 'De brieflezeres'), ...WM('6/6e/Johannes_Vermeer_-_Het_melkmeisje_-_Google_Art_Project.png') },
    { ...q(WHO, 'Sandro Botticelli', 'Leonardo da Vinci', 'Rafaël', 'Titiaan'), ...WM('0/0b/Sandro_Botticelli_-_La_nascita_di_Venere_-_Google_Art_Project_-_edited.jpg') },
    { ...q('Hoe heet dit beroemde werk van Leonardo da Vinci?', 'Het Laatste Avondmaal', 'De Bergrede', 'De bruiloft te Kana', 'De aanbidding der wijzen'), ...WM('4/48/The_Last_Supper_-_Leonardo_Da_Vinci_-_High_Resolution_32x16.jpg') },
    { ...q('Uit welk land komt deze beroemde houtsnede?', 'Japan', 'China', 'Korea', 'Indonesië'), ...WM('a/a5/Tsunami_by_hokusai_19th_century.jpg') },
    { ...q('Wie maakte dit schilderij met bladgoud?', 'Gustav Klimt', 'Egon Schiele', 'Alfons Mucha', 'Wassily Kandinsky'), ...WM('4/40/The_Kiss_-_Gustav_Klimt_-_Google_Cultural_Institute.jpg') },
    { ...q(WHO, 'Jheronimus Bosch', 'Pieter Bruegel', 'Jan van Eyck', 'Rembrandt'), ...WM('9/96/The_Garden_of_earthly_delights.jpg') },
    { ...q('In welke stad schilderde Vermeer dit straatje?', 'Delft', 'Haarlem', 'Leiden', 'Amsterdam'), ...WM("2/2b/Johannes_Vermeer_-_Gezicht_op_huizen_in_Delft%2C_bekend_als_%27Het_straatje%27_-_Google_Art_Project.jpg") },
    { ...num('In welk jaar schilderde Van Gogh "De aardappeleters"?', 1885, 1860, 1900, 3), ...WM('c/c6/De_aardappeleters_-_s0005V1962_-_Van_Gogh_Museum.jpg') },
    { ...q('Waar is dit beroemde fresco te zien?', 'Sixtijnse Kapel', 'Louvre', 'Uffizi', 'Rijksmuseum'), ...WM('5/5b/Michelangelo_-_Creation_of_Adam_%28cropped%29.jpg') },
    { ...q('Uit welk land komt dit schilderij?', 'Verenigde Staten', 'Engeland', 'Canada', 'Australië'), ...WM('f/f7/Grant_Wood_-_American_Gothic_%281930%29.jpg') },
    { ...typ('Welke Nederlandse kunstenaar maakte dit?', 'Mondriaan', 'Piet Mondriaan', 'Mondrian'), ...WM('a/a4/Piet_Mondriaan%2C_1930_-_Mondrian_Composition_II_in_Red%2C_Blue%2C_and_Yellow.jpg') },
    { ...q(WHO, 'Rembrandt', 'Frans Hals', 'Johannes Vermeer', 'Jan Steen'), ...WM('4/4d/Rembrandt_-_The_Anatomy_Lesson_of_Dr_Nicolaes_Tulp.jpg') },
    { ...q('Aan welke kunststroming gaf dit schilderij van Monet zijn naam?', 'Impressionisme', 'Expressionisme', 'Kubisme', 'Surrealisme'), ...WM('5/59/Monet_-_Impression%2C_Sunrise.jpg') },
    { ...q('Wie schilderde dit stadsgezicht?', 'Johannes Vermeer', 'Rembrandt', 'Jacob van Ruisdael', 'Frans Hals'), ...WM('a/a2/Vermeer-view-of-delft.jpg') },
    { ...q('Welke vogel staat op dit schilderij van Carel Fabritius?', 'Puttertje (distelvink)', 'Mus', 'Roodborst', 'Koolmees'), ...WM('6/64/Fabritius-vink.jpg') }
  ];

  // Bij elke vraag een eigen illustratie (img/pack/*.svg), in dezelfde volgorde als hierboven
  const IMG = {"Verkeer": ["bebouwdekom", "snelweg", "kruispunt", "vraagbord", "glas", "glas", "fietstelefoon", "bordfiets", "band", "lesauto", "scooter", "haaientanden", "rotonde", "vraagbord", "stoplicht"], "Geschiedenis": ["muur", "maan", "raket", "vliegtuig", "kroon", "dijk", "zwaarden", "zeilschip", "mayflower", "fakkel", "napoleonhoed", "euro", "piramide", "titanic", "dagboek"], "Techniek": ["bliksem", "stopcontact", "sinus", "led", "lamp", "binair", "weerstand", "webglobe", "multimeter", "chip", "zonnepaneel", "omvormer", "smartphone", "meter", "atoom"], "Aardrijkskunde": ["kangoeroe", "berg", "nlkaart", "heuvel", "heuvel", "brug", "piramide", "esdoorn", "golven", "nlkaart", "globe", "rivier", "hangbrug", "globe", "kaartpin"], "Kerst": ["rendier", "kerstmuts", "boek", "noten", "huis", "microfoon", "stol", "kerstboom", "kerstboom", "kalender"], "Sport": ["voetbal", "fakkel", "medaille", "schoen", "tennisbal", "racket", "schaats", "racewagen", "golfvlag", "shuttle"]};
  Object.entries(PACKS).forEach(([k, list]) => list.forEach((item, i) => { if (IMG[k] && IMG[k][i]) item.image_url = 'img/pack/' + IMG[k][i] + '.svg'; }));

  // ---------- Moeilijke vragen: per pakket, voor een mix van makkelijk en moeilijk ----------
  const bzh = (text, answer) => ({ type: 'buzzer', text, answers: [], correct: [answer], time_limit: 30 });
  const lsh = (text, ...items) => ({ type: 'list', text, answers: [], correct: items, time_limit: 75 });
  const HARD = {
    'Verkeer': [
      q('Hoe dicht bij een kruispunt mag je maximaal parkeren?', 'Niet binnen 5 meter', 'Niet binnen 10 meter', 'Niet binnen 3 meter', 'Niet binnen 15 meter'),
      q('Hoe lang is een rijbewijs B geldig voor iemand van 40?', '10 jaar', '5 jaar', '15 jaar', 'Onbeperkt'),
      q('Hoe hard mag je op een erf (woonerf) rijden?', 'Stapvoets', '15 km/u', '30 km/u', '20 km/u'),
      q('Hoe hard moet een voertuig minimaal kunnen rijden om op de snelweg te mogen?', '60 km/u', '50 km/u', '70 km/u', '80 km/u'),
      q('Wat betekent een geel ruitvormig bord met een witte rand?', 'Voorrangsweg', 'Einde voorrangsweg', 'Gevaarlijke kruising', 'Werk in uitvoering'),
      q('Met 2toDrive mag je onder begeleiding autorijden vanaf je…', '17e', '16e', '16,5e', '18e'),
      q('Hoe breed mag een gewone vrachtwagen maximaal zijn?', '2,55 meter', '2,40 meter', '2,75 meter', '3,00 meter'),
      tf('Een doorgetrokken witte streep mag je niet overschrijden, ook niet om in te halen.', true)
    ],
    'Geschiedenis': [
      num('In welk jaar werd de Vrede van Münster gesloten?', 1648, 1550, 1750, 0),
      q('Wie was de laatste tsaar van Rusland?', 'Nicolaas II', 'Alexander III', 'Peter de Grote', 'Ivan de Verschrikkelijke'),
      num('In welk jaar werd de VOC opgericht?', 1602, 1550, 1700, 0),
      q('Welke Romeinse keizer liet een muur bouwen dwars door Noord-Engeland?', 'Hadrianus', 'Nero', 'Caligula', 'Augustus'),
      q('Naar welke Nederlandse ontdekkingsreiziger is Tasmanië vernoemd?', 'Abel Tasman', 'Willem Barentsz', 'Jan van Riebeeck', 'Cornelis de Houtman'),
      num('In welk jaar kregen vrouwen in Nederland actief kiesrecht?', 1919, 1890, 1950, 0),
      q('Welke stad was de eerste hoofdstad van de Verenigde Staten?', 'New York', 'Washington', 'Philadelphia', 'Boston'),
      q('Hoe lang duurde de Honderdjarige Oorlog echt?', '116 jaar', '100 jaar', '99 jaar', '130 jaar'),
      num('In welk jaar werd de Afsluitdijk gesloten?', 1932, 1900, 1960, 0),
      typ('Welke admiraal leidde in 1667 de Tocht naar Chatham?', 'Michiel de Ruyter', 'De Ruyter', 'Michiel Adriaenszoon de Ruyter')
    ],
    'Techniek': [
      q('Hoeveel watt is 1 pk ongeveer?', '736 W', '1000 W', '550 W', '1340 W'),
      q('Wat is de lichtsnelheid in vacuüm, afgerond?', '300.000 km/s', '30.000 km/s', '3.000.000 km/s', '150.000 km/s'),
      q('Hoeveel graden Celsius is het absolute nulpunt?', '−273,15 °C', '−100 °C', '−459,67 °C', '−300 °C'),
      q('Welke wet zegt dat de som van alle stromen in een knooppunt nul is?', 'De stroomwet van Kirchhoff', 'De wet van Ohm', 'De wet van Faraday', 'De wet van Coulomb'),
      q('Welk metaal geleidt elektriciteit het best?', 'Zilver', 'Koper', 'Goud', 'Aluminium'),
      q('Wat is het scheikundig symbool van wolfraam?', 'W', 'Wo', 'Wf', 'Tu'),
      num('Hoeveel is hexadecimaal FF in het tientallig stelsel?', 255, 0, 400, 0),
      q('Wie bedacht het World Wide Web?', 'Tim Berners-Lee', 'Bill Gates', 'Steve Jobs', 'Vint Cerf'),
      q('Wat is de spanning tussen twee fasen van het Nederlandse driefasennet?', '400 V', '230 V', '380 V', '690 V'),
      q('In welke eenheid druk je de capaciteit van een condensator uit?', 'Farad', 'Henry', 'Coulomb', 'Tesla')
    ],
    'Aardrijkskunde': [
      q('Wat is de hoofdstad van Kazachstan?', 'Astana', 'Almaty', 'Tasjkent', 'Bisjkek'),
      q('Wat is de langste rivier van Europa?', 'Wolga', 'Donau', 'Rijn', 'Dnjepr'),
      q('Wat is het diepste meer ter wereld?', 'Baikalmeer', 'Tanganyikameer', 'Kaspische Zee', 'Victoriameer'),
      q('Wat is de hoofdstad van Nieuw-Zeeland?', 'Wellington', 'Auckland', 'Christchurch', 'Queenstown'),
      num('Aan hoeveel landen grenst Duitsland?', 9, 4, 12, 0),
      q('In welk land ligt de Atacamawoestijn?', 'Chili', 'Peru', 'Mexico', 'Argentinië'),
      q('Welk land heeft de meeste tijdzones (overzeese gebieden meegerekend)?', 'Frankrijk', 'Rusland', 'Verenigde Staten', 'China'),
      q('Wat is de hoofdstad van Myanmar?', 'Naypyidaw', 'Yangon', 'Mandalay', 'Bangkok'),
      q('In welke gemeente ligt het zuidelijkste puntje van Nederland?', 'Eijsden-Margraten', 'Vaals', 'Maastricht', 'Gulpen-Wittem')
    ],
    'Kerst': [
      num('In welk jaar kwam "Last Christmas" van Wham! uit?', 1984, 1975, 1995, 0),
      q('In welk land zette Franciscus van Assisi in 1223 de eerste kerststal neer?', 'Italië', 'Frankrijk', 'Spanje', 'Israël'),
      q('In welk land is KFC met kerst een traditie?', 'Japan', 'Zuid-Korea', 'Australië', 'Brazilië'),
      q('Hoe heet de Kerstman in Italië?', 'Babbo Natale', 'Papà Noel', 'San Nicola', 'Befana'),
      q('Wie componeerde het ballet De Notenkraker?', 'Tsjaikovski', 'Mozart', 'Strauss', 'Prokofjev'),
      q('Waar staat de X in "Xmas" voor?', 'De Griekse letter chi, de eerste letter van Christus', 'Een kruis', 'Het onbekende', 'Het Latijnse woord voor tien'),
      q('Welk land schenkt Londen elk jaar de kerstboom op Trafalgar Square?', 'Noorwegen', 'Zweden', 'Denemarken', 'Canada'),
      num('In welk jaar werd "Stille Nacht" voor het eerst gezongen?', 1818, 1700, 1900, 0)
    ],
    'Sport': [
      num('Hoeveel WK-finales voetbal verloor het Nederlands elftal van de mannen?', 3, 0, 6, 0),
      q('Wie won de Elfstedentocht van 1997?', 'Henk Angenent', 'Evert van Benthem', 'Reinier Paping', 'Jeen van den Berg'),
      num('In welk jaar won Nederland het EK voetbal?', 1988, 1970, 2010, 0),
      q('Hoeveel punten is de zwarte bal waard bij snooker?', '7', '5', '6', '10'),
      num('In welk jaar won Joop Zoetemelk de Tour de France?', 1980, 1965, 1995, 0),
      q('Hoeveel spelers heeft een rugbyteam (rugby union) op het veld?', '15', '13', '11', '12'),
      q('In welke stad zit het Internationaal Olympisch Comité?', 'Lausanne', 'Genève', 'Athene', 'Parijs'),
      q('Welke Nederlandse sporter won de meeste olympische medailles?', 'Ireen Wüst', 'Sven Kramer', 'Inge de Bruijn', 'Fanny Blankers-Koen')
    ],
    'Buzzer: algemene kennis': [
      bzh('Wat is de chemische formule van keukenzout?', 'NaCl'),
      bzh('Wie schreef "Max Havelaar"?', 'Multatuli (Eduard Douwes Dekker)'),
      bzh('Hoe heet het langste bot in het menselijk lichaam?', 'Dijbeen'),
      bzh('Wat is de hoofdstad van IJsland?', 'Reykjavik'),
      bzh('Welk element heeft atoomnummer 1?', 'Waterstof'),
      bzh('Wie schilderde "Guernica"?', 'Pablo Picasso'),
      bzh('Wat is de wortel uit 169?', '13'),
      bzh('Welke planeet heeft de kortste dag?', 'Jupiter')
    ],
    'Buzzer: kerst': [
      bzh('Hoe heten de Drie Koningen?', 'Caspar, Melchior en Balthasar'),
      bzh('Welke componist schreef de "Messiah" met het Hallelujah?', 'Händel'),
      bzh('Hoe heet het dorp waar de Grinch op neerkijkt?', 'Whoville (Whostad)'),
      bzh('Uit welk land komt de adventskalender?', 'Duitsland'),
      bzh('Wat is panettone?', 'Italiaans kerstbrood'),
      bzh('Hoe heet het Noorse kerstmannetje dat cadeautjes brengt?', 'Julenisse'),
      bzh('In welke film zingt Bing Crosby "White Christmas"?', 'Holiday Inn (1942)')
    ],
    'Opsommen': [
      lsh('Noem de zeven wereldwonderen van de oudheid', 'Piramide van Gizeh / Piramides / Piramide', 'Hangende tuinen van Babylon / Hangende tuinen', 'Tempel van Artemis / Artemistempel', 'Zeusbeeld van Olympia / Beeld van Zeus / Zeusbeeld', 'Mausoleum van Halicarnassus / Mausoleum', 'Kolossus van Rodos / Kolossus', 'Vuurtoren van Alexandrië / Vuurtoren van Alexandrie / Pharos'),
      lsh('Noem de edelgassen', 'Helium', 'Neon', 'Argon', 'Krypton', 'Xenon', 'Radon'),
      lsh('Noem de koningen en koninginnen van Nederland', 'Willem I', 'Willem II', 'Willem III', 'Wilhelmina', 'Juliana', 'Beatrix', 'Willem-Alexander / Willem Alexander'),
      lsh('Noem de landen die aan Frankrijk grenzen (in Europa)', 'België', 'Luxemburg', 'Duitsland', 'Zwitserland', 'Italië', 'Monaco', 'Andorra', 'Spanje'),
      lsh('Noem de vier evangelisten', 'Matteüs / Mattheus / Matteus', 'Marcus', 'Lucas', 'Johannes'),
      lsh('Noem de planeten met ringen', 'Jupiter', 'Saturnus', 'Uranus', 'Neptunus')
    ],
    'Limburg & Limburgs': [
      num('In welk jaar werd Limburg definitief Nederlands, na de Belgische Opstand?', 1839, 1800, 1900, 0),
      q('Hoe heet het Limburgse volkslied?', 'Limburg mijn Vaderland', 'Limburg mien Landj', 'Ons Limburg', 'Oh Limburg'),
      q('Wie schreef de tekst van het Limburgse volkslied?', 'Gerard Krekelberg', 'Pierre Kemp', 'Hendrik Tijssen', 'Fons Olterdissen'),
      q('Welk Limburgs stadje heet "het witte stadje"?', 'Thorn', 'Valkenburg', 'Susteren', 'Stein'),
      q('Wat is de oudste brug van Nederland?', 'Sint Servaasbrug in Maastricht', 'Maasbrug in Venlo', 'Hoge Brug in Maastricht', 'Wilhelminabrug in Maastricht'),
      q('Welke mijn sloot in 1974 als laatste steenkolenmijn van Nederland?', 'Oranje-Nassau I in Heerlen', 'Staatsmijn Maurits in Geleen', 'Domaniale mijn in Kerkrade', 'Staatsmijn Hendrik in Brunssum'),
      q('Welke stad is "Remunj"?', 'Roermond', 'Reuver', 'Remich', 'Ransdaal'),
      q('Welke stad is "Zitterd"?', 'Sittard', 'Susteren', 'Stein', 'Schinnen'),
      q('Welke stad is "Kirchroa"?', 'Kerkrade', 'Kerkdriel', 'Kessel', 'Klimmen'),
      q('Hoeveel inwoners heeft de provincie Limburg ongeveer?', '1,1 miljoen', '600.000', '2 miljoen', '850.000')
    ]
  };
  HARD['Tekenen'] = [
    dr('Kerststal', 'Stal', 'Kribbe'), dr('Adventskrans', 'Krans', 'Kerstkrans'), dr('Notenkraker'), dr('Kerstmarkt'), dr('Sneeuwschuiver', 'Sneeuwschep', 'Schep'),
    dr('Glühwein', 'Gluhwein', 'Bisschopswijn'), dr('Peperkoekhuisje', 'Peperkoeken huisje', 'Snoephuisje'), dr('Drie Koningen', 'Driekoningen', 'Wijzen uit het oosten'),
    dr('Elfstedentocht', 'Elfsteden'), dr('Carnavalsoptocht', 'Optocht', 'Carnaval'), dr('Kerstdiner', 'Diner'), dr('Sneeuwbalgevecht', 'Sneeuwballen')
  ];
  // ---------- Eten & drinken ----------
  PACKS['Eten & drinken'] = [
    img(q('Uit welk land komt de pizza Margherita?', 'Italië', 'Spanje', 'Griekenland', 'Frankrijk'), 'stoofpot'),
    img(q('Waar wordt guacamole van gemaakt?', 'Avocado', 'Doperwten', 'Komkommer', 'Spinazie'), 'boterham'),
    img(q('Wat is het hoofdingrediënt van hummus?', 'Kikkererwten', 'Linzen', 'Bruine bonen', 'Doperwten'), 'boterham'),
    img(q('Uit welk land komt sushi?', 'Japan', 'China', 'Thailand', 'Korea'), 'stoofpot'),
    img(q('Van welk graan wordt bier meestal gemaakt?', 'Gerst', 'Rijst', 'Maïs', 'Haver'), 'glas'),
    img(tf('Een tomaat is botanisch gezien een vrucht.', true), 'aardappel'),
    img(q('Uit welke stad komt de stroopwafel?', 'Gouda', 'Edam', 'Delft', 'Leiden'), 'vlaai'),
    img(q('Van welke groente wordt zuurkool gemaakt?', 'Witte kool', 'Rode kool', 'Spruitjes', 'Boerenkool'), 'stoofpot'),
    img(q('Welk fruit zit in een tarte tatin?', 'Appel', 'Peer', 'Kers', 'Pruim'), 'vlaai'),
    img(num('Bij hoeveel graden Celsius kookt water op zeeniveau?', 100, 0, 200, 0), 'stoofpot'),
    img(typ('Hoe heet het bekendste Limburgse gebak?', 'Vlaai', 'Limburgse vlaai', 'Vlaaj'), 'vlaai'),
    img(q('Wat is "zoervleis"?', 'Zuurvlees, een Limburgs stoofgerecht', 'Een zure soep', 'Gepekelde haring', 'Een soort worst'), 'stoofpot'),
    img(q('Welke noot zit in marsepein?', 'Amandel', 'Hazelnoot', 'Walnoot', 'Pinda'), 'boterham'),
    img(tf('Witte chocolade bevat cacaoboter.', true), 'boterham'),
    img(q('In welk land is paella een nationaal gerecht?', 'Spanje', 'Portugal', 'Mexico', 'Italië'), 'stoofpot'),
    img(q('Wat is wasabi?', 'Een scherpe Japanse wortel', 'Een soort zeewier', 'Gemberpasta', 'Gefermenteerde soja'), 'boterham')
  ];
  HARD['Eten & drinken'] = [
    q('Welk kruid is per kilo het duurste ter wereld?', 'Saffraan', 'Vanille', 'Kardemom', 'Zwarte peper'),
    q('Van welke plant wordt tequila gemaakt?', 'Blauwe agave', 'Cactus', 'Suikerriet', 'Maïs'),
    q('Welke kaas hoort in een echte tiramisu?', 'Mascarpone', 'Ricotta', 'Mozzarella', 'Roomkaas'),
    q('Uit welk land komt Roquefort-kaas?', 'Frankrijk', 'Italië', 'Zwitserland', 'Spanje'),
    num('In welk jaar werd Coca-Cola uitgevonden?', 1886, 1850, 1950, 3),
    q('Waar wordt Japanse miso van gemaakt?', 'Gefermenteerde sojabonen', 'Rijstazijn', 'Zeewier', 'Gedroogde vis'),
    q('Wat is "umami"?', 'De vijfde basissmaak (hartig)', 'Een Japanse saus', 'Een soort rijst', 'Een sushimes'),
    q('Welk land produceert de meeste koffie ter wereld?', 'Brazilië', 'Colombia', 'Vietnam', 'Ethiopië'),
    typ('Hoe heet de bekendste rijstsoort voor risotto?', 'Arborio', 'Carnaroli'),
    q('Wat is "geuze"?', 'Een Belgisch bier op basis van lambiek', 'Een Franse kaas', 'Een Duits brood', 'Een Zwitserse wijn'),
    q('Van welk dier komt echte kaviaar?', 'Steur', 'Zalm', 'Kabeljauw', 'Haring')
  ];

  // ---------- Dieren & natuur ----------
  PACKS['Dieren & natuur'] = [
    img(q('Hoeveel poten heeft een spin?', '8', '6', '10', '12'), 'kangoeroe'),
    img(q('Wat is het grootste dier ter wereld?', 'Blauwe vinvis', 'Afrikaanse olifant', 'Walvishaai', 'Giraf'), 'golven'),
    img(q('Wat is het snelste landdier?', 'Jachtluipaard', 'Leeuw', 'Antilope', 'Paard'), 'kangoeroe'),
    img(tf('Een walvis is een vis.', false), 'golven'),
    img(q('Hoe heet een jong van een kangoeroe?', 'Joey', 'Welp', 'Veulen', 'Kalf'), 'kangoeroe'),
    img(q('Wat eten panda\'s vooral?', 'Bamboe', 'Vis', 'Bessen', 'Insecten'), 'esdoorn'),
    img(q('Welke vogel kan achteruit vliegen?', 'Kolibrie', 'Mus', 'Zwaluw', 'Specht'), 'esdoorn'),
    img(q('Hoeveel harten heeft een octopus?', '3', '1', '2', '8'), 'golven'),
    img(tf('Pinguïns leven op de Noordpool.', false), 'berg'),
    img(q('Wat is de grootste katachtige ter wereld?', 'Tijger', 'Leeuw', 'Jaguar', 'Luipaard'), 'kangoeroe'),
    img(q('Welke boom houdt in de winter zijn naalden?', 'Den', 'Eik', 'Beuk', 'Berk'), 'esdoorn'),
    img(typ('Hoe heet het proces waarbij planten met zonlicht suiker maken?', 'Fotosynthese', 'Fotosynthesis'), 'esdoorn'),
    img(q('Hoe noem je een groep wolven?', 'Roedel', 'Kudde', 'Zwerm', 'School'), 'berg'),
    img(q('Waar is een bever bekend om?', 'Dammen bouwen', 'Holen graven in zand', 'Nesten in bomen', 'Winterslaap in grotten'), 'rivier'),
    img(q('Welk dier heeft de langste nek?', 'Giraf', 'Struisvogel', 'Kameel', 'Lama'), 'kangoeroe'),
    img(tf('Een vleermuis is een zoogdier.', true), 'maan')
  ];
  HARD['Dieren & natuur'] = [
    q('Welk dier heeft blauw bloed?', 'Octopus', 'Kikker', 'Haai', 'Slang'),
    q('Uit hoeveel delen bestaat de maag van een koe?', '4', '2', '3', '6'),
    q('Welk dier heeft de grootste ogen van alle dieren?', 'Kolossale pijlinktvis', 'Blauwe vinvis', 'Struisvogel', 'Oehoe'),
    q('Hoe lang is een olifant ongeveer drachtig?', 'Bijna 2 jaar', '9 maanden', '1 jaar', '3 jaar'),
    q('Welk zoogdier legt eieren?', 'Vogelbekdier', 'Mol', 'Egel', 'Bever'),
    q('Wat is een axolotl?', 'Een salamander', 'Een vis', 'Een hagedis', 'Een kikker'),
    q('Hoe heet de wetenschap die vogels bestudeert?', 'Ornithologie', 'Entomologie', 'Herpetologie', 'Ichtyologie'),
    tf('Het skelet van een haai bestaat uit kraakbeen, niet uit bot.', true),
    q('Welk dier slaapt het langst per dag?', 'Koala', 'Kat', 'Luiaard', 'Leeuw'),
    q('Welke vogel legt het grootste ei?', 'Struisvogel', 'Emoe', 'Albatros', 'Pinguïn'),
    q('Wat is het enige zoogdier dat echt kan vliegen?', 'Vleermuis', 'Vliegende eekhoorn', 'Suikereekhoorn', 'Colugo')
  ];

  // ---------- Taal & spreekwoorden ----------
  const mk = (begin, ...acc) => ({ ...typ(`Maak het spreekwoord af: "${begin} …"`, ...acc), time_limit: 20 });
  PACKS['Taal & spreekwoorden'] = [
    img(mk('Wie A zegt, moet ook', 'B', 'B zeggen'), 'praatwolk'),
    img(mk('De appel valt niet ver van de', 'boom', 'stam'), 'praatwolk'),
    img(mk('Oost west, thuis', 'best'), 'huis'),
    img(mk('Beter één vogel in de hand dan tien in de', 'lucht'), 'praatwolk'),
    img(mk('Wie het laatst lacht, lacht het', 'best'), 'praatwolk'),
    img(mk('Geen rook zonder', 'vuur'), 'praatwolk'),
    img(mk('Wie niet waagt, wie niet', 'wint'), 'praatwolk'),
    img(mk('Hoge bomen vangen veel', 'wind'), 'esdoorn'),
    img(mk('Zoals de waard is, vertrouwt hij zijn', 'gasten'), 'praatwolk'),
    img(q('Wat betekent "met de deur in huis vallen"?', 'Meteen zeggen waar het om gaat', 'Onaangekondigd op bezoek komen', 'Iets kapotmaken', 'Hard binnenkomen'), 'boek'),
    img(q('Wat betekent "iemand een hart onder de riem steken"?', 'Iemand moed inspreken', 'Iemand verliefd maken', 'Iemand bang maken', 'Iemand bestelen'), 'hart'),
    img(q('Wat betekent "de kat uit de boom kijken"?', 'Eerst afwachten', 'Iemand helpen', 'Ruzie zoeken', 'Snel beslissen'), 'boek'),
    img(q('Wat betekent "boter op je hoofd hebben"?', 'Zelf doen wat je een ander verwijt', 'Erg zweten', 'Rijk zijn', 'Goed kunnen koken'), 'boek'),
    img(q('Wat betekent "door de mand vallen"?', 'Ontmaskerd worden', 'Ontslagen worden', 'Hard vallen', 'Zakken voor een examen'), 'boek'),
    img(q('Wat betekent "voor spek en bonen meedoen"?', 'Meedoen zonder echt mee te tellen', 'Gratis mee-eten', 'Alles winnen', 'Hard werken'), 'boek')
  ];
  HARD['Taal & spreekwoorden'] = [
    mk('Wie zijn billen brandt, moet op de', 'blaren'),
    mk('Als het kalf verdronken is, dempt men de', 'put'),
    { ...typ('Maak het spreekwoord af: "Een ezel stoot zich in het gemeen geen … keer aan dezelfde steen"', 'twee', '2'), time_limit: 20 },
    mk('Wat de boer niet kent, dat', 'eet hij niet', 'vreet hij niet', 'eet ie niet', 'lust hij niet'),
    q('Wat betekent "iemand knollen voor citroenen verkopen"?', 'Iemand bedriegen', 'Iemand slecht eten geven', 'Iets duur verkopen', 'Iemand voor de gek houden met een grap'),
    q('Wat betekent "het onderspit delven"?', 'Verliezen', 'Hard werken', 'Iets verstoppen', 'Een geheim ontdekken'),
    q('Wat betekent "het hazenpad kiezen"?', 'Vluchten', 'Een kortere weg nemen', 'Snel rijden', 'Jagen'),
    q('Wat betekent "met de Franse slag"?', 'Slordig en haastig', 'Heel beleefd', 'Met veel geweld', 'Met veel stijl'),
    q('Wat is een pleonasme?', 'Een overbodige herhaling, zoals "witte sneeuw"', 'Een woord met twee betekenissen', 'Een overdrijving', 'Een klanknabootsing'),
    typ('Hoe heet een woord dat je van voor naar achter hetzelfde leest, zoals "lepel"?', 'Palindroom', 'Palindroon')
  ];

  // ---------- Vlaggen ----------
  const fl = (code, good, ...wrong) => ({ ...q('Van welk land is deze vlag?', good, ...wrong), image_url: 'img/flag/' + code + '.svg', time_limit: 15 });
  PACKS['Vlaggen'] = [
    fl('nl', 'Nederland', 'Frankrijk', 'Rusland', 'Duitsland'), fl('be', 'België', 'Duitsland', 'Spanje', 'Roemenië'),
    fl('de', 'Duitsland', 'België', 'Oostenrijk', 'Spanje'), fl('fr', 'Frankrijk', 'Italië', 'Nederland', 'Rusland'),
    fl('it', 'Italië', 'Ierland', 'Mexico', 'Frankrijk'), fl('gb', 'Verenigd Koninkrijk', 'Australië', 'Ierland', 'Verenigde Staten'),
    fl('us', 'Verenigde Staten', 'Liberia', 'Verenigd Koninkrijk', 'Canada'), fl('jp', 'Japan', 'China', 'Zuid-Korea', 'Bangladesh'),
    fl('se', 'Zweden', 'Noorwegen', 'Finland', 'Denemarken'), fl('dk', 'Denemarken', 'Zwitserland', 'Noorwegen', 'Engeland'),
    fl('ch', 'Zwitserland', 'Denemarken', 'Oostenrijk', 'Engeland'), fl('es', 'Spanje', 'Portugal', 'Colombia', 'België'),
    fl('ie', 'Ierland', 'Italië', 'Ivoorkust', 'India'), fl('at', 'Oostenrijk', 'Letland', 'Polen', 'Zwitserland'),
    fl('gr', 'Griekenland', 'Israël', 'Finland', 'Cyprus'), fl('tr', 'Turkije', 'Tunesië', 'Marokko', 'Pakistan'),
    fl('cn', 'China', 'Vietnam', 'Rusland', 'Noord-Korea'), fl('pl', 'Polen', 'Oostenrijk', 'Indonesië', 'Japan')
  ];
  HARD['Vlaggen'] = [
    fl('lu', 'Luxemburg', 'Nederland', 'Frankrijk', 'Rusland'), fl('ro', 'Roemenië', 'Moldavië', 'Andorra', 'Mali'),
    fl('td', 'Tsjaad', 'Mali', 'Guinee', 'Moldavië'), fl('ci', 'Ivoorkust', 'Ierland', 'India', 'Niger'),
    fl('id', 'Indonesië', 'Polen', 'Japan', 'Oostenrijk'), fl('ee', 'Estland', 'Letland', 'Litouwen', 'Finland'),
    fl('lt', 'Litouwen', 'Bolivia', 'Ghana', 'Ethiopië'), fl('ng', 'Nigeria', 'Ierland', 'Italië', 'Mexico'),
    fl('ml', 'Mali', 'Senegal', 'Guinee', 'Kameroen'), fl('co', 'Colombia', 'Ecuador', 'Venezuela', 'Roemenië'),
    fl('is', 'IJsland', 'Noorwegen', 'Faeröer', 'Finland'), fl('no', 'Noorwegen', 'IJsland', 'Denemarken', 'Finland'),
    fl('fi', 'Finland', 'Zweden', 'IJsland', 'Estland'), fl('hu', 'Hongarije', 'Italië', 'Bulgarije', 'Iran'),
    fl('bg', 'Bulgarije', 'Hongarije', 'Litouwen', 'Italië'), fl('ua', 'Oekraïne', 'Zweden', 'Roemenië', 'Kazachstan'),
    fl('cz', 'Tsjechië', 'Slowakije', 'Polen', 'Filipijnen'), fl('jm', 'Jamaica', 'Zuid-Afrika', 'Tanzania', 'Brazilië')
  ];

  // ---------- Logo's & merken (in woorden, zonder afbeeldingen van logo's) ----------
  PACKS["Logo's & merken"] = [
    img(q('Welk merk heeft een appel met een hap eruit als logo?', 'Apple', 'BlackBerry', 'Samsung', 'Microsoft'), 'smartphone'),
    img(q('Welk automerk heeft een steigerend paard in het logo?', 'Ferrari', 'Lamborghini', 'BMW', 'Audi'), 'racewagen'),
    img(q('Welk sportmerk heeft een "swoosh" als logo?', 'Nike', 'Adidas', 'Puma', 'Reebok'), 'schoen'),
    img(q('Welk automerk heeft vier ringen in het logo?', 'Audi', 'Volkswagen', 'Opel', 'Toyota'), 'racewagen'),
    img(q('Welk dier staat in het logo van Lamborghini?', 'Stier', 'Paard', 'Leeuw', 'Adelaar'), 'racewagen'),
    img(q('Welke figuur staat in het logo van Starbucks?', 'Een zeemeermin', 'Een koffieboon', 'Een ster', 'Een kroon'), 'glas'),
    img(q('Welk Zweeds meubelmerk heeft een blauw-geel logo?', 'IKEA', 'H&M', 'Volvo', 'Spotify'), 'huis'),
    img(q('Welk automerk heeft een leeuw in het logo?', 'Peugeot', 'Renault', 'Citroën', 'Fiat'), 'racewagen'),
    img(q('Welk sportmerk staat bekend om drie strepen?', 'Adidas', 'Nike', 'Puma', 'Asics'), 'schoen'),
    img(q('Welk dier staat in het logo van Puma?', 'Een poema', 'Een tijger', 'Een panter', 'Een leeuw'), 'schoen'),
    img(q('Welke bank heeft een oranje leeuw in het logo?', 'ING', 'Rabobank', 'ABN AMRO', 'SNS'), 'euro'),
    img(q('Welk oliebedrijf heeft een schelp als logo?', 'Shell', 'BP', 'Esso', 'Total'), 'golven'),
    img(q('Welk Nederlands bedrijf begon in 1891 in Eindhoven met gloeilampen?', 'Philips', 'ASML', 'DAF', 'Heineken'), 'lamp'),
    img(q('Welke kleur heeft het logo van McDonald\'s?', 'Geel op rood', 'Blauw op wit', 'Groen op wit', 'Zwart op geel'), 'boterham'),
    img(q('Welk merk speelgoedblokjes komt uit Denemarken?', 'LEGO', 'Playmobil', 'K\'NEX', 'Mega Bloks'), 'huis')
  ];
  HARD["Logo's & merken"] = [
    q('Welk automerk heeft de drietand van Neptunus in het logo?', 'Maserati', 'Alfa Romeo', 'Lancia', 'Ferrari'),
    q('Welk automerk heeft een slang die een mens opeet in het logo?', 'Alfa Romeo', 'Fiat', 'Lancia', 'Seat'),
    q('Waar staat BMW voor?', 'Bayerische Motoren Werke', 'Berliner Motor Wagen', 'Bayerische Maschinen Werke', 'Bremer Motoren Werke'),
    q('Welke sterrengroep staat in het logo van Subaru?', 'De Pleiaden (Zevengesternte)', 'De Grote Beer', 'Orion', 'Cassiopeia'),
    q('Uit welk land komt Nokia?', 'Finland', 'Zweden', 'Japan', 'Duitsland'),
    q('Waar staat IKEA voor?', 'Ingvar Kamprad, Elmtaryd, Agunnaryd', 'Internationale Keuken- en Accessoire', 'Ingvar Kamprad Eigen Ateliers', 'Interieur Kwaliteit Europa Amsterdam'),
    q('Hoe heet het mannetje van bandenmerk Michelin?', 'Bibendum', 'Bubbel', 'Michou', 'Bertrand'),
    q('Waar komt de naam LEGO vandaan?', 'Van het Deense "leg godt": speel goed', 'Van "Lego" in het Latijn: ik bouw', 'Van de oprichter Leo Gold', 'Van "legging blocks"'),
    q('Wat betekent het driepuntige sterretje van Mercedes-Benz?', 'Motoren voor land, water en lucht', 'Drie oprichters', 'Drie fabrieken', 'Drie Duitse steden'),
    q('Welk Japans automerk betekent letterlijk "drie diamanten"?', 'Mitsubishi', 'Mazda', 'Honda', 'Nissan')
  ];

  // muziek, series en films: moeilijkere vragen bij dezelfde fragmenten
  HARD['Muziek (YouTube)'] = SONGS.filter(x => x[2]).map(([artist, song, year, id]) => ({ ...num(`In welk jaar precies kwam "${song}" van ${artist} uit?`, year, 1950, 2020, 0), video_url: 'https://www.youtube.com/watch?v=' + id, video_start: 40, video_end: 60, media_type: 'audio' }));
  HARD['Jaren 80 muziek (YouTube)'] = SONGS80.filter(x => x[2]).map(([artist, song, year, id]) => ({ ...num(`In welk jaar precies kwam "${song}" van ${artist} uit?`, year, 1978, 1992, 0), video_url: 'https://www.youtube.com/watch?v=' + id, video_start: 40, video_end: 60, media_type: 'audio' }));
  const SERIES_YEAR = { 'Knight Rider': 1982, 'The A-Team': 1983, 'MacGyver': 1985, 'Baywatch': 1989, 'Friends': 1994, 'The Fresh Prince of Bel-Air': 1990, 'Miami Vice': 1984, 'Dallas': 1978,
    'The Simpsons': 1989, 'Beverly Hills, 90210': 1990, 'Flodder': 1993, 'Goede Tijden, Slechte Tijden': 1990, 'Baantjer': 1995, 'Medisch Centrum West': 1988 };
  HARD['Series jaren 80 en 90 (YouTube)'] = SERIES.map(([name, id, start]) => ({ ...num('In welk jaar begon de serie met deze tune?', SERIES_YEAR[name], 1975, 2000, 1), video_url: 'https://www.youtube.com/watch?v=' + id, video_start: start, video_end: start + 18, media_type: 'audio' }));
  const FILM_YEAR = { 'Home Alone': 1990, 'Titanic': 1997, 'Jurassic Park': 1993, 'The Lion King': 1994, 'Back to the Future': 1985, 'E.T.': 1982, 'Toy Story': 1995, 'Harry Potter en de Steen der Wijzen': 2001,
    'Pirates of the Caribbean': 2003, 'Frozen': 2013, 'Top Gun': 1986, 'Grease': 1978, 'Ghostbusters': 1984, 'Shrek': 2001, 'Mamma Mia!': 2008, 'The Matrix': 1999 };
  const FILM_DIR = { 'Jurassic Park': 'Steven Spielberg', 'E.T.': 'Steven Spielberg', 'Titanic': 'James Cameron', 'Back to the Future': 'Robert Zemeckis', 'Home Alone': 'Chris Columbus', 'Top Gun': 'Tony Scott', 'The Matrix': 'De Wachowski\'s' };
  const DIRS = ['Steven Spielberg', 'James Cameron', 'Robert Zemeckis', 'Chris Columbus', 'Tony Scott', 'De Wachowski\'s', 'Ridley Scott', 'George Lucas'];
  HARD['Films: raad de film (YouTube)'] = FILMS.map(([name, id], i) => {
    const clip = { video_url: 'https://www.youtube.com/watch?v=' + id, video_start: 25, video_end: 43, media_type: 'video', time_limit: 20 };
    const d = FILM_DIR[name];
    if (d) return { ...q('Wie regisseerde de film uit dit fragment?', d, ...DIRS.filter(x => x !== d).slice(i % 4, i % 4 + 3)), ...clip };
    return { ...num('In welk jaar kwam de film uit dit fragment uit?', FILM_YEAR[name], 1975, 2020, 1), ...clip };
  });
  Object.entries(HARD).forEach(([k, list]) => {
    if (!PACKS[k]) return;
    const icons = [...new Set(PACKS[k].map(x => x.image_url).filter(u => u && u.startsWith('img/pack/')))];
    list.forEach((item, i) => {
      item.level = 'hard';
      if (!item.image_url && !item.video_url && !item.media_url && icons.length) item.image_url = icons[i % icons.length];
      PACKS[k].push(item);
    });
  });

  return { PACKS };
})();
