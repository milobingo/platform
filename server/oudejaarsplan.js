import {normalizePlan,planIssues} from './plan-model.js'

// Deze versie van het draaiboek vertelt precies deze vier rondes. De kaarten,
// doelen en prijzen blijven afkomstig uit het bestaande showdossier.
const hoeken = [0,4,20,24]
const rijen = [0,1,2,3,4,20,21,22,23,24]
const vol = Array.from({length:25},(_,i)=>i).filter(i=>i!==12)

function controleerRondes(plan,rondes) {
  if (rondes.length!==4) throw Error('De Oudejaarsbingo heeft vier bestaande rondes nodig.')
  for (const [i,ronde] of rondes.entries()) {
    const verwacht = i===3 ? [vol] : [hoeken,rijen,vol]
    if (!ronde.newBoard || ronde.goals.length!==verwacht.length || (ronde.speakerId && ronde.speakerId!=='vlampie')) {
      throw Error(`Controleer de kaart, prijsstappen en presentator van ronde ${i+1}.`)
    }
    for (const [j,doel] of ronde.goals.entries()) {
      const patroon = plan.patterns.find(p=>p.id===doel.patternId)
      const vakjes = patroon?.cells.filter(n=>n!==12)
      if (!patroon?.freeCenter || patroon.variant!=='fixed' || vakjes.length!==verwacht[j].length ||
          !verwacht[j].every(n=>vakjes.includes(n))) {
        throw Error(`De uitleg past niet bij het patroon van ronde ${i+1}, prijsstap ${j+1}.`)
      }
    }
  }
}

function tekst(id,type,title,text,camera,animation,operatorNotes) {
  return {id:'v31-'+id,type,title,speakerId:'vlampie',text,camera,animation,hold:2,operatorNotes}
}

// In de bestaande speler is 'call' de handmatige wachtplek. Alleen de zeven
// v31-bel-* zijn gesprekken. v31-loting-* start geen tweede oproep of trekking.
function wacht(id,title,text,operatorNotes) {
  return {
    id:'v31-'+id,type:'call',title,speakerId:'vlampie',text,advance:'manual',
    seconds:id.startsWith('bel-')?90:12,unit:'seconds',camera:'portrait',animation:'speak',operatorNotes,
  }
}

function uitleg(ronde,claimSeconds) {
  const tijd = claimSeconds===30 ? 'dertig seconden' : claimSeconds+' seconden'
  // Zodra uitlegstappen bestaan leest de speler uitsluitend de stapteksten.
  const stappen = [
    `We beginnen met de kaart van ronde één. Zie je dat vakje in het midden? Dat krijg je vrij. Ik noem straks een getal. Staat het op je kaart? Streep het dan aan, ook als het ergens midden op een rij staat. Zo heb je er straks nog wat aan.

Kijk nu eens naar het voorbeeld. Zet je vinger linksboven. Schuif hem helemaal naar rechts. Daar heb je al twee hoekjes. Dan recht omlaag en onderlangs weer terug. Precies die vier hoekjes zoeken we als eerste. Zo gaat het in ronde één, twee en drie.`,

    `Na de vier hoekjes spelen we verder op dezelfde kaart. Alles wat je hebt afgestreept, blijft staan. Weet je die twee hoeken bovenaan nog? Vul in gedachten de drie vakjes ertussen in. Nu heb je de hele bovenste rij. Onderaan doen we precies hetzelfde.

Mag je nu al bingo roepen als alleen de bovenste rij vol is? Nog heel even geduld. We zoeken de bovenste én de onderste rij samen. Dat zijn de tien vakjes die je nu in het voorbeeld ziet.`,

    `En dan de volle kaart. Alle getallen op die kaart moeten zijn geweest. Het vrije midden telt al mee. Pas als we aan een nieuwe ronde beginnen, pak je de volgende kaart. Voor de vierde ronde bewaren we een bijzondere opdracht.

Heb je het patroon waar we op dat moment om spelen? Controleer je kaart en druk meteen op Bingo in de familieapp. Kies de juiste speler en het bijbehorende boekje en bevestig je melding. De eerste melding zet de trekking stil. Vanaf dat moment hebben we met z'n allen ${tijd} om onze boekjes te melden. Zie je de klok al lopen? Dan telt de tijd die daar nog op staat. Ook als iemand anders al bingo heeft geroepen, mag jij jouw bingo nog melden.

Van de geldige meldingen kijken we welke kaart het eerst compleet was. Dus ook als een ander net wat sneller op de knop drukte, kun jij nog winnen. Waren er meer kaarten tegelijk als eerste compleet? Dan wordt er geloot tussen die kaarten en zie je in een beslisspel wie de prijs krijgt.`,
  ]
  return {
    ...tekst('uitleg-bingo','explanation','Zo speel je mee','','wide','point',
      `Laat de drie patronen één voor één zien. Controleer het geluid en wacht tot de uitleg klaar is. De eerste ronde heeft een trekinterval van ${ronde.interval} seconden.`),
    explanationSteps:stappen.map((text,i)=>({patternId:ronde.goals[i].patternId,text})),
  }
}

const winnaarTeksten = [
  `Daar is onze eerste volle kaart! Wat was het laatste getal waar je op wachtte? Ik zou best willen weten hoe het er bij jullie aan tafel aan toe ging toen dat getal viel. Misschien sprong er iemand een gat in de lucht. Misschien moest iedereen eerst drie keer kijken. Allebei heel begrijpelijk!

We kijken of we de winnaar even kunnen spreken. Of je nou aan de lijn komt of thuis blijft meeluisteren, van harte gefeliciteerd!`,

  `Hé, hoor ik daar nog iemand heel zachtjes “bingo” zeggen? Voor deze volle kaart mag het best een beetje harder. We oefenen het met alle huiskamers tegelijk. Ik tel af. Drie, twee, één… bingo!

Een groot applaus voor de winnaar van ronde twee! We proberen even te bellen. Ik ben vooral benieuwd wie het als eerste doorhad. Was jij dat zelf, of zat er iemand naast je over je schouder mee te kijken?`,

  `De derde volle kaart is gevallen! Gefeliciteerd! Leg je stift maar even neer en schud je vingers los. Zo. Dat hadden die van mij ook nodig.

Zouden we de winnaar heel even kunnen spreken? Ik heb een vraag klaar. Als je deze ronde opnieuw kon beleven, welk stukje zou je dan nog eens willen meemaken? Denk er thuis ook maar eens over na. Dat ene getal, dat gekke geluid dat iemand maakte, of die paar tellen waarin iedereen ineens muisstil was?`,

  `Wat een finish! De laatste volle kaart van onze Oudejaarsbingo is bevestigd. Winnaar van de finale, dit applaus is voor jou! En als je thuis zelf op één getal zat te wachten, dan mag je ook even heel diep uitblazen. Ik doe met je mee.

We kijken of we de winnaar van de finale kunnen bellen. Wat zou jij de andere kinderen die vandaag hebben meegespeeld willen wensen voor het nieuwe jaar? Je mag dat natuurlijk ook gewoon tegen iemand bij je thuis zeggen.`,
]

const verhalen = [
  ['De brief op het strand', `Gaan jullie even met me mee naar het strand bij Duindorp? Je mag gewoon blijven zitten. Doe in gedachten je laarzen aan. Ik doe dat ook. O, wacht. Bij mij zitten ze verkeerd om. Zo, beter.

Stel je voor dat we samen langs de zee lopen. Vlak bij de waterkant ligt een piepklein bootje, gevouwen van een velletje papier. Op de zijkant staat in blauwe letters “Voor wie dit op de laatste dag van het jaar vindt”. Dat zijn wij! We vouwen het voorzichtig open. Binnenin staan drie lege vakjes en daaronder een vraagteken.

Dan komt er een golfje aan. We tillen het papier gauw op en precies waar het bootje lag, zie ik een woord in het zand. Drie letters. De D, de O en de E. Doe! Dat schrijf ik in het eerste vakje. Onthoud dat woord voor me. Na de volgende ronde gaan we samen op zoek naar het tweede.`],

  ['De meeuw met één sok', `Weet je het eerste woord op onze brief nog? Zeg het maar eens hardop. Doe! Juist. Ik heb het papier in mijn jas gestopt en nu steekt er een puntje uit. En wat gebeurt er als je op het strand iets uit je jas laat steken? Precies. Daar komt een nieuwsgierige meeuw aan.

Die meeuw hipt naar me toe. Aan één poot heeft hij een piepklein gestreept sokje. Ik vraag heel beleefd waar zijn andere sok is. Hij kijkt naar mijn laars. Ik kijk ook. En ja hoor, daar hangt hij, aan mijn veter!

Ik geef het sokje terug. Aan de binnenkant zitten twee letters geborduurd. Een J en een E. Je! Nu hebben we “doe je” en dan nog één leeg vakje. Doe je… de afwas? Doe je… je jas dicht? Ik denk dat er iets anders moet staan. Heb jij al een idee? Bewaar het nog heel even.`],

  ['De laatste drie letters', `Nog één keer naar het strand. De meeuw heeft zijn twee sokken weer aan en wij hebben nog één vakje over. Naast het bootje staan drie kinderen met schelpen in hun handen. Ze leggen ze om de beurt in het zand. De eerste maakt een M, de tweede een E en de derde… nóg een E. Mee!

Ik schrijf de letters in het laatste vakje en lees de hele vraag voor. Doe je mee? O, wacht eens even. Dat is precies wat de kinderen aan ons vragen! Ze hebben een heel klein doel gemaakt van twee laarzen en een bal die steeds de verkeerde kant op waait. Er is nog plek in hun team.

Weet je wat ik daar zo fijn aan vind? Soms sta je aan de kant en weet je niet zo goed hoe je ergens bij moet komen. En dan draait er iemand zich om en stelt precies die ene vraag. Doe je mee? Drie kleine woorden. Daar past een hele middag spelen in.`],
]

const lotingBellen = [
  `Zoek eens op je boekje waar je lotnummer staat. Gevonden? Hou dat nummer bij de hand. Voor onze eerste loting zoeken we iemand die me wil helpen. Als het lukt om elkaar te spreken, mag onze gast straks op mijn teken op de rode knop drukken. De rest van jullie krijgt een minstens zo belangrijke taak. Jullie mogen thuis de tromgeroffels verzorgen. Eerst heel zachtjes, met twee vingertoppen op tafel. Hoor je het al?`,
  `We zijn toe aan onze tweede loting. Deze keer wil ik graag een geluid van jullie lenen. Hoe klinkt volgens jou een machine die geluk maakt? Bij mij klinkt dat ongeveer zo. Ting, ting, tsjoek, plop! Doe die van jou maar eens. Ik wacht even.

We kijken wie ons deze keer kan helpen met de rode knop. Krijgen we iemand aan de lijn, dan wil ik natuurlijk ook weten wat voor geluid er uit díé geluksmachine komt.`,
  `Voor de laatste loting heb ik een heel klein lichtje nodig. Doe je handen als een kommetje bij elkaar. Stel je voor dat er een warm, goudgeel stipje in ligt. Maak nu heel voorzichtig je handen open. Daar gaat het, helemaal naar de studio!

We kijken of we nog iemand aan de lijn krijgen om samen met mij de laatste loting te openen. Als jij de rode knop te zien krijgt, wacht dan even tot ik zeg dat je mag drukken.`,
]

const lotingTeksten = [
  `Heb je je lotnummer erbij? Bij deze loting telt het nummer op je geldige, gekoppelde boekje. Ook als je daarnet geen bingo had. Wie op de knop drukt, mag de trekking in gang zetten. Welk lot eruit komt, is voor iedereen een verrassing. Daar komt dat tromgeroffel weer. Iets harder… en nu kijken we samen naar het scherm!`,
  `Tijd voor loting twee! Kijk op je geldige, gekoppelde boekje en lees je lotnummer eens cijfer voor cijfer. Staat er vooraan een nul, dan lees je die gewoon mee. Straks vergelijken we alle vier de cijfers van links naar rechts. Zijn ze alle vier hetzelfde en staan ze op precies dezelfde plek? Dan hoort de prijs die je ziet bij jouw lot. Ogen op het scherm!`,
  `Daar gaan we dan, onze derde en laatste loting. Nog één keer je lotnummer erbij. Alle vier de cijfers op je geldige, gekoppelde boekje zijn belangrijk. Houd je vinger maar bij het eerste cijfer. We kijken samen welk nummer er tevoorschijn komt. En daarna mag je je stift weer pakken voor de finale. Eerst het lot… daar gaan we!`,
]

const finaleverhaal = `We hebben nog één kaart over. Laat die maar even dicht. Ik wil jullie iets vragen. Hoe zou het zijn als je één minuut van het afgelopen jaar nog een keer mocht beleven? Misschien de minuut dat je voor het eerst los op de fiets zat. Of die ene keer dat je zo hard moest lachen dat er geen geluid meer uit je mond kwam. Of gewoon een minuutje samen op de bank, met precies genoeg ruimte voor jou onder het dekentje.

Kies er in je hoofd maar eentje uit. Heb je hem? Dan gaan we die minuut in ons papieren bootje stoppen. Ja, dat bootje uit Duindorp. We vouwen het weer dicht. Er past veel meer in dan je denkt. Bij mij gaat het moment erin dat de kinderen bij die twee laarzen zich omdraaiden en vroegen… weet je het nog? Doe je mee?

Die vraag wil ik meenemen naar het nieuwe jaar. Als je straks een spelletje gaat doen en je ziet iemand die een beetje opzij staat, probeer het dan eens. Misschien begint er precies op dat moment voor jullie allebei een minuut die je nooit meer wilt vergeten.

En nu heb ik die vraag ook voor jou. Doe je mee met de finale? Dan mag kaart vier open! Kijk eens bij het getal linksboven. Loop met je vinger helemaal langs de buitenkant, terug naar waar je begon. En kijk dan ook naar de getallen binnen die rand. Deze keer hebben we ze allemaal nodig.

We beginnen met een leeg bord. Alleen het middenvak is al vrij. De getallen uit de vorige ronde laat je op kaart drie staan. Op kaart vier gaan we meteen voor de volle kaart. De vier hoekjes en de twee rijen zijn nu tussenstanden. Deze ronde spelen we om één prijs. Zodra alle getallen op je kaart zijn geweest, meld je bingo.

Voel je die kriebels in je buik? Die heb ik ook. Schouders even omhoog… en weer los. Geef iemand in de kamer een high five, of hou je hand voor het scherm. Dan krijg je er eentje van mij. Klaar voor de allerlaatste ronde van dit jaar?`

export function maakOudejaarsplan(plan,options={}) {
  const rondes = plan.blocks.filter(b=>b.type==='round')
  controleerRondes(plan,rondes)
  const claimSeconds = options.claimSeconds??30
  if (!Number.isInteger(claimSeconds) || claimSeconds<30 || claimSeconds>600) throw Error('Controleer de duur van het meldvenster.')

  const blocks = [
    {id:'v31-aftellen',type:'countdown',title:'Nog één minuut',seconds:60,unit:'seconds',camera:'establish'},
    tekst('intro','story','Goedemorgen Duindorp!',`Tik, tik, tik… Horen jullie dat? Dat is mijn stift op tafel. Die wil zó graag aan de slag dat hij al vanzelf begint te trommelen! Goedemorgen Duindorp! Goedemorgen aan iedereen die ergens anders met ons meekijkt!

Het is net elf uur geweest op de laatste ochtend van het jaar. Vanavond tellen we af naar twaalf uur, maar ik kon daar onmogelijk op wachten. Ik wilde nu al samen met jullie aftellen. En dat is gelukt! Ik ben Vlampie en dit is onze Oudejaarsbingo!`,
      'wide','wave','Controleer de overgang van de aftelklok naar Vlampie en de uitzendmix.'),
    tekst('welkom','welcome','Welkom bij Vlampies Oudejaarsbingo',`Schuif gezellig aan. Wie heeft er thuis het beste plekje veroverd? Aan het hoofd van de tafel, vlak bij het scherm, of misschien nog in je pyjama op de bank? Je zit precies goed. Ook alle vaders, moeders, opa’s, oma’s en andere grote mensen die meehelpen, van harte welkom.

We doen eerst een kleine geluidstest. Ik zeg “bin”, jullie zeggen “go”. Klaar? Bin… Nog een keertje, maar nu zo zacht dat alleen de persoon naast je het kan horen. Bin… En nu op je allerhardst. Bin… Zo, ik geloof dat we er klaar voor zijn!

Pak je boekje en je stift. Laat een volwassene even meekijken of het juiste boekje in de familieapp aan de juiste speler is gekoppeld. Spreek ook even af wie er op de bingoknop drukt als het zover is. Voor ons oefenrondje van net hoef je natuurlijk niets te melden.`,
      'portrait','welcome','Geef gezinnen tijd om kaart één en de familieapp klaar te leggen.'),
    uitleg(rondes[0],claimSeconds),
    tekst('uitleg-prijzen','explanation','De prijzen en de drie lotingen',`Als ik straks zeg waar we voor spelen, kijk dan ook even naar het scherm. Daar zie je de prijs die bij dat patroon hoort. We beginnen met de vier hoekjes. Dan komt er een prijs voor de bovenste én de onderste rij samen. En daarna spelen we voor de volle kaart. Zo hebben we in elk van de eerste drie rondes drie momenten om bingo te melden. Drie keer drie… wie weet het? Negen! Met de volle kaart van de finale erbij komen we op tien.

Na elk van de eerste drie rondes kijken we of we de winnaar van de volle kaart kunnen bellen. Daarna hebben we een aparte loting. Daarvoor heb je het lotnummer op je geldige, gekoppelde boekje nodig. Dus ook als je tijdens het spelen nog geen bingo hebt gehad, let dan goed op. En als we iemand bellen om te helpen bij een loting, mag diegene de trekking starten met de rode knop.

Na de derde loting wacht de finale. Daarna kijken we of we ook de laatste winnaar nog even kunnen spreken. Maar nu eerst naar je eerste kaart. Wijs de vier hoeken nog één keer aan. Precies. Daar gaan we voor!`,
      'desk','speak','Controleer de tien prijsstappen en de drie afzonderlijke lotingprijzen in de regie.'),
  ]
  for (const [i,ronde] of rondes.entries()) {
    const n=i+1
    if (n===4) blocks.push(tekst('finaleverhaal','story','Een minuut om mee te nemen',finaleverhaal,
      'portrait','speak','Houd de trekking stil tot het verhaal is afgelopen en kaart vier klaar ligt.'))
    blocks.push(ronde,wacht(`bel-winnaar-${n}`,n===4?'De winnaar van de finale':`Winnaar volle kaart · ronde ${n}`,winnaarTeksten[i],
      'Controleer de officiële vollekaartwinnaar. Bel die speler alleen met toestemming en na de geluidscontrole. Rond het gesprek af of sla het over bij geen gehoor. Ga dan handmatig verder.'))
    if (n===4) break
    const [titel,verhaal]=verhalen[i]
    blocks.push(
      tekst(`tussenverhaal-${n}`,'story',titel,verhaal,'portrait','speak','Laat Vlampie uitspreken en bereid de volgende loting voor.'),
      wacht(`bel-loting-${n}`,`Bellen voor loting ${n}`,lotingBellen[i],
        'Kies een beschikbare gast met toestemming en controleer de verbinding. Koppel de live beller, geef de rode knop vrij en wacht op bevestiging. Sluit het gesprek af. Gebruik zo nodig de handmatige trekking zonder beller.'),
      wacht(`loting-${n}`,`Loting ${n}`,lotingTeksten[i],
        'Dit is de wachtplek voor de onthulling. Controleer de gekoppelde loten, de prijs en een eventuele eerdere druk. Start geen tweede oproep of trekking. Wacht op de definitieve uitslag en ga handmatig verder.'),
    )
  }
  blocks.push(
    tekst('eindshow','story','Het applaus van Duindorp',`Leg je stift maar dwars over je boekje. Dat is het teken dat alle rondes gespeeld zijn. Tijd voor het grote applaus van Duindorp! En we beginnen heel klein. Eén vinger van je ene hand tegen één vinger van je andere hand. Tik, tik, tik. Nu twee vingers erbij. En nu met je hele handen!

Dit applaus is voor de winnaars, voor iedereen die tot de laatste bal mee heeft gezocht, voor de mensen die mee hebben gekeken op de kaarten en voor de mensen achter de schermen. En weet je wie er ook nog eentje verdient? Degene die straks alle doppen weer op de stiften doet. Ja, daar mag je nu alvast mee beginnen.

Kijk nog één keer naar het papieren bootje in je gedachten. Het wiebelt een beetje op de golven. Daar gaat het, met al onze mooie minuten aan boord. Zwaai maar even mee!`,
      'wide','clap','Laat het applaus en de laatste woorden uitklinken voordat het afscheid begint.'),
    tekst('outro','finale','Tot ziens en een gelukkig nieuwjaar!',`Dank je wel dat ik deze laatste ochtend van het jaar bij jullie thuis mocht zijn. Als vanavond de klok twaalf slaat, denk ik nog even aan al die handen in de lucht en aan dat ene vraagje uit ons bootje. Doe je mee?

Ik wens jou en de mensen om je heen een fijne oudejaarsdag en een heel gelukkig tweeduizend zevenentwintig. Een grote, warme zwaai uit Duindorp. Ik ben Vlampie. Dag allemaal!`,
      'wide','wave','Wacht tot de stem en de slotmuziek klaar zijn. Zet het eindscherm in beeld en controleer de uitzending.'),
  )
  const nieuw=normalizePlan({
    version:plan.version,title:plan.title,leadId:'vlampie',studioId:'showtime',
    patterns:plan.patterns,prizes:plan.prizes,prizeSpeeches:plan.prizeSpeeches,blocks,
  })
  const issues=planIssues(nieuw)
  if (issues.length) throw Error(issues[0])
  return nieuw
}
