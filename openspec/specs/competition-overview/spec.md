# competition-overview Specification

## Purpose

Giver trænerne overblik over, hvordan et holds gymnaster bruges på tværs af bane og trampet, og bevarer den bekræftede opstilling for afholdte konkurrencer.

## Requirements

### Requirement: To scenarier samles for det aktuelle hold

Konkurrenceoverblik SHALL være tilgængeligt fra holdnavigationen. Træneren SHALL kunne sammenstille ét banescenarie og ét trampetscenarie fra samme hold uden først at oprette en konkurrence. Scenarienavnene SHALL være synlige med deres disciplin, og hver disciplins tre omgange SHALL vises i konkurrencerækkefølge. Midlertidige valg og sortering SHALL være lokal visningstilstand. Overblikket SHALL følge den aktuelle arbejdsrumskladde og være tilgængeligt med læseadgang.

#### Scenario: Sammenlign et alternativ i kladden
- **WHEN** træneren skifter fra Bane A til Bane B og beholder Trampet A
- **THEN** viser overblikket de seks omgange fra Bane B og Trampet A, og skiftet ændrer hverken scenarierne, Springplans scenarievalg eller arbejdsrummets gemmetilstand.

### Requirement: Deltagelse og sikkerhed kan sammenlignes pr. gymnast

Overblikket SHALL vise alle aktive gymnaster på holdet med én række pr. identitet, inklusive gymnaster uden pladser. Hver af de seks omgange SHALL skelne mellem tællende, ekstra, reserve og ingen plads. Det samlede antal udførende omgange SHALL tælle tællende og ekstra pladser, også når springet mangler. Reserver SHALL vises med deres rolle og kunne skelnes fra gyldige holdmedlemmer uden nogen plads. En ambition uden gymnast SHALL fremgå som en ubesat plads for den relevante omgang.

For hver gymnast SHALL træneren kunne se springet og den effektive sikkerhed for den præcise valgte registrering. Oversigten SHALL synliggøre den enkelte udførende vurdering og antal udførende omgange med sikkerhed 1–2. Gentagelse af samme spring i flere omgange SHALL tælle som én forekomst pr. omgang. **Ikke vurderet**, **Spring mangler** og **Spring utilgængeligt** SHALL kunne skelnes og MUST NOT tælle som lave vurderinger. Reservevurderinger SHALL kunne ses i detaljerne, mens optællingen af lav sikkerhed alene omfatter udførende pladser. Træneren SHALL kunne sortere efter antal udførende omgange og efter antal med lav sikkerhed.

Flyttede, inaktive eller på anden måde utilgængelige deltagere og reserver SHALL fremgå i omgangens detaljer med disciplin, omgang og en forståelig status. De MUST NOT vises som aktuelle holdmedlemmer eller indgå i deres tal.

#### Scenario: Samme usikre spring bruges to gange
- **WHEN** én gymnast er tællende og ekstra i hver sin omgang med sikkerhed 2 på samme spring, er reserve med sikkerhed 1 i en tredje omgang og har en udførende plads uden valgt spring i en fjerde omgang
- **THEN** viser rækken tre udførende omgange og to med lav sikkerhed, og de fire pladser viser hver deres rolle og tilstand.

#### Scenario: Kun reserve og slet ikke udtaget
- **WHEN** én aktiv gymnast har en reserveplads, en anden ingen plads, og planen også indeholder en ambition og en plads til en gymnast, der er flyttet til et andet hold
- **THEN** vises begge aktive gymnaster med nul udførende omgange og deres respektive status, og de to særlige pladser kan findes i deres omgange med særskilte forklaringer.

#### Scenario: To gymnaster med samme navn
- **WHEN** to aktive gymnaster har samme navn og forskellige pladser
- **THEN** vises særskilte rækker med deres egne pladser, og et tilgængeligt kendetegn vises sammen med navnet.

### Requirement: Navngivne konkurrencer kan gemmes og genåbnes

Træneren SHALL kunne gemme den viste kombination som en konkurrence med et navn og en valgfri konkurrencedato. Samme hold SHALL kunne have flere gemte konkurrencer, også når de bruger de samme scenarier. Hver konkurrence SHALL have en stabil identitet. Under planlægning SHALL navn, dato og begge scenarievalg kunne ændres for den valgte konkurrence gennem en bevidst handling. Konkurrencen SHALL følge de valgte scenariers aktuelle navne, opstillinger og sikkerhed, også efter redigering i Springplan og genåbning af arbejdsrummet.

Hvis et tilknyttet scenarie slettes, SHALL konkurrencen bevares med det berørte valg markeret som manglende. Den anden disciplin SHALL fortsat kunne ses. Overblikket MUST NOT vise en samlet optælling som komplet, vælge et erstatningsscenarie automatisk eller tillade fastlåsning før begge valg igen er gyldige. Træneren SHALL kunne vælge en erstatning for den berørte disciplin. Ændringer af gemte konkurrencer SHALL ske i den almindelige arbejdsrumskladde og følge arbejdsrummets gemning og læserettigheder.

#### Scenario: To konkurrencer bruger samme baneplan
- **WHEN** træneren gemmer to navngivne konkurrencer med det samme banescenarie og hver sit trampetscenarie og genåbner filen
- **THEN** kan hver konkurrence åbnes med sit eget navn, sin dato hvis angivet og sin præcise kombination.

#### Scenario: Omdøbning og sletning af et valgt scenarie
- **WHEN** et scenarie i en planlagt konkurrence omdøbes og senere slettes
- **THEN** vises først det nye navn og derefter en tydelig status for manglende scenarie, mens konkurrencen og den anden disciplins valg bevares.

### Requirement: Fastlåsning bevarer den bekræftede opstilling

En træner med skriverettighed SHALL kunne fastlåse en planlagt konkurrence med begge scenarier til stede. Før bekræftelse SHALL appen vise det indhold, der bliver fastlåst, herunder scenarier, holdliste, omgange og uafklarede pladser og vurderinger. Fastlåsning SHALL ske ved et eksplicit valg efter afholdelsen, uanset om konkurrencedatoen er angivet. Annullering SHALL bevare konkurrencens planlægningstilstand. Hvis konkurrencen eller det viste indhold ændres før bekræftelsen, SHALL en ny forhåndsvisning godkendes.

Den fastlåste konkurrence SHALL gemme navn og eventuel konkurrencedato, tidspunkt for fastlåsning, holdliste med visningsnavne og kendetegn samt scenarienavne og seks omgange i den bekræftede rækkefølge. Hver omgang SHALL bevare pladsernes rækkefølge og rolle, reserveprioritering, de valgte spring samt sikkerhed, vurderingsdato og relevant vurderingsophav. Kendte mangler og utilgængelige pladser SHALL bevares med deres status. En fastlåst konkurrence SHALL vises som fastlåst og kunne åbnes med læseadgang. Den fastlåste udgave SHALL forblive redigeringslåst, og senere ændringer i hold, scenarier, spring og vurderinger MUST NOT ændre dens indhold.

#### Scenario: Planlæg videre efter konkurrencen
- **WHEN** træneren fastlåser en konkurrence og senere ændrer en omgangs bemanding, sletter et af kildescenarierne, flytter et tidligere holdmedlem og ændrer en vurdering i kartoteket
- **THEN** viser den fastlåste konkurrence efter genåbning stadig sin oprindelige holdliste, rækkefølge, pladser, spring og sikkerhed, mens nye overblik viser de aktuelle data.

#### Scenario: Ufuldstændig opstilling bevares
- **WHEN** begge scenarier er valgt, og træneren bekræfter en forhåndsvisning med en ubesat ambition og et uvurderet spring
- **THEN** bevarer den fastlåste konkurrence ambitionen som ubesat og springet som ikke vurderet. Det uvurderede spring tæller som en udførende omgang for gymnasten, mens ingen af de to pladser bidrager til antal lave vurderinger.

#### Scenario: Forhåndsvisning bliver forældet
- **WHEN** en afhængig planplads eller dens effektive sikkerhed ændres før bekræftelse
- **THEN** bevares den planlagte konkurrence, og træneren får mulighed for at godkende en frisk forhåndsvisning.

### Requirement: Overblikket er læsbart på mobil og med tastatur

Bred visning SHALL gøre gymnaster og omgange sammenlignelige på tværs af de seks kolonner. Smal visning SHALL bevare gymnast, disciplin, omgang og rolle uden vandret rulning af siden. Valg, sortering, detaljevisning og fastlåsning SHALL være tilgængelige med tastatur og berøring. Roller, lave vurderinger og mangler SHALL kunne forstås uden farve alene. Tom holdliste og ufuldstændige opstillinger SHALL have en tydelig visning.

#### Scenario: Find springet bag en lav vurdering på mobil
- **WHEN** træneren sorterer efter lav sikkerhed på en smal skærm og åbner en gymnasts detaljer
- **THEN** kan træneren læse rolle, disciplin, omgang, spring og vurdering og komme tilbage til den sorterede liste uden at miste kontekst.
