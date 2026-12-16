Tijdens de besloten V5.1-proef stopte de programmabron tweemaal doordat een
regiepublicatie ouder dan acht seconden werd. Unreal bleef daarbij actief.
De fout wordt nu afzonderlijk behandeld in de twee expliciete R3/R4-proefshows.

De bestaande verbinding houdt bij alleen deze tijdelijke storing dezelfde
tracks, met stil geluid en het laatste beeld. De oorspronkelijke deadline
blijft gelden. Alleen een nieuw geldig regiebericht herstelt de weergave;
overname, intrekken of verlopen rechten sluiten de bron af. Eenmalige spraak
en effecten uit de onderbreking worden niet opnieuw afgespeeld.

De lokale Chromiumproef gebruikt echte WebAudio en capturetracks met een
gesimuleerde peer. Zij bewijst 8.810 ms onderbreking, stilte, herstel op dezelfde
tracks, één publisher en afsluiting na intrekken. Dit is geen bewijs van een
geslaagde LiveKit-duurproef of stabiele 30 fps. De nieuwe afzonderlijke R4-show
heeft een vaste identiteit; de registratie geeft geen toegangsrechten.

Gebruik de bestaande beschermde stagingroute na volledige CI en exact-main-CI.
Voer daarna de volledige besloten uitzendproef uit. Productie en
`approvedGames=[]` blijven ongewijzigd. Bij een regressie kan dezelfde workflow
de voorafgaande release herstellen.
