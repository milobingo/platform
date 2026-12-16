# Aanvullende besloten belproeven

Deze poorten zijn voorbereid, niet op staging uitgevoerd. Ze maken geen oproep en veranderen geen draaiboekhook. Alleen de twee expliciete volledige V5.1-fixtures met werkelijk uitgegeven generatie/vervaltijd en de twee vaste fictieve kindprofielen worden toegelaten. Productie en oude proefprofielen blijven uitgesloten.

`scripts/vlampie-v51/rehearsal-call-coverage.mjs` levert `createV51CallCoverageProbe`. Geef de bestaande eigenaarpagina, `read`/`write` van het private fsync-journal en de bestaande echte native-observer mee. Constructie verricht geen browser- of serveractie. Iedere mutatie heeft vooraf een duurzaam verzoek-ID. De poorten houden nummers, epoch, pauze en belblokkade vast; ze sluiten nooit zelf een hold af en hervatten geen trekking.

| Poort | Vooraf | Vereist echt bewijs |
| --- | --- | --- |
| `noAnswer({callId})` | Bestaande oproep rinkelt; genoeg tijd voor90s rinkelen én90s veilige afsluiting | Gewone serverfase returning/returned met outcome missed en resourcesClosed; exact dezelfde hold en spelstand. Wachten alleen slaagt niet. |
| `duplicateChoice({callId})` | Eén keuze is al vastgelegd in een bestaande liveoproep | Een bewust tweede tegengestelde regie-invoer verandert magic-ID/keuze niet. Twee nieuwe echte native receipts houden dezelfde cumulatieve effectteller; de teller hoeft na eerdere gesprekken niet1 te zijn. |
| `manualPreparedTakeover({callId})` | Bestaande echte AI-sessie is ready/live, nog geen magie gekozen | Gewone regieactie request-prepared-fallback resulteert in prepared én realtimeStopped/closed. Hoorbare voorbereide spraak moet de normale belrepetitie daarna nog apart meten. |
| `armAiStartFailure` + `awaitAiStartFailure` | Bestaande AI-oproep is staged; actuele eigen outputpagina bereikbaar in hetzelfde proces | Alleen een matching POST van die show/call/outputrol wordt via page.route afgebroken. Daarna moet de echte gewone client/server returning/failed/resourcesClosed melden zonder gestarte providersessie. |

De laatste fout is uitval van de eigen AI-startverbinding. Hij bewijst geen onderbreking van een reeds gevestigde provider-WebRTC-track. De afzonderlijke echte netwerkproeven blijven nodig.

## Output staat op RunPod

DEV-telemetrie blijft alleen-lezen. Maak geen extra publiek besturingspad en exporteer geen eigenaarcookie naar Pod. `createV51OutputAiStartFault` kan afzonderlijk onder de bestaande UID1000 op Pod via de bestaande loopback-CDP worden geladen. Hij verifieert het werkelijk gerenderde outputscope/gen/verval, heeft geen eigenaarpagina nodig en registreert uitsluitend één exact eigen routehandler. `persist` moet iedere intentie en daadwerkelijke abortontvangst privé fsyncen; SDP, headers en tokens worden niet gekopieerd. Gebruik `dispose()` altijd in finally, sluit alleen de eigen CDP-aansluiting en laat daarna de onafhankelijke normale eigenaar-/retourflow op DEV de echte eindstatus en hold controleren. Overbrengen van de kleine gesaniteerde receipt mag alleen via het bestaande besloten toolpad. Er komt geen listener/RPC bij.

De gewone twee geplande gesprekken, de twee afzonderlijke netwerkstoringsgesprekken en deze aanvullende dekking blijven apart gerapporteerd. Voeg geen nieuwe willekeurige cue toe. Voer een optionele proef uitsluitend uit na een expliciet gekozen veilige pauze en vóór de bestaande harde vervaltijd; maak geen nieuwe scope of verlenging. Bij ontbreken van runtimebewijs blijft de uitkomst open. De lokale zeven tests gebruiken uitdrukkelijk doubles en tellen niet als integratieproef of luisterbeoordeling.
