# workspace-merge Specification

## Purpose

Gør samtidige ændringer i det fælles arbejdsrum forståelige og mulige at kombinere uden tab af lokale eller fælles data. Fastlægger en fælles og verificerbar kontrakt for konflikthåndtering, som også gælder fremtidige funktioner.
## Requirements

### Requirement: Trevejssammenligning med en kendt fælles basis
Systemet SHALL sammenligne den indlæste eller senest bekræftet gemte basis, den aktuelle lokale kladde og et konsistent snapshot af den nyeste fil. En lokal kopi af en Drive-fil SHALL kunne bruge den verificerbart bevarede kildebasis fra kopien, men kun ved sammenligning mod præcis den kildefil, den stammer fra. Sammenligning SHALL omfatte hele arbejdsrummet, inklusive lukkede scenarier, reserver og øvrige hold. Sammenligning MUST NOT ændre input, erstatte kladden eller uploade data. Manglende fælles basis, anden arbejdsrumsidentitet, forkert kildefil, ukendt format eller ugyldige data SHALL blokere fletning med en forståelig forklaring og bevaret kladde. Visningen SHALL beskrive nettoændringer siden basis og MUST NOT påstå at vise en komplet historik eller kende forfatteren til hver ændring.

#### Scenario: Ændring uden for den åbne plan
- **WHEN** en anden session ændrer et lukket scenarie eller et andet hold siden den fælles basis
- **THEN** indgår ændringen i gennemgangen med sin kontekst, selv om træneren ikke har åbnet den del af arbejdsrummet.

#### Scenario: Sammenligning afvises uden datatab
- **WHEN** den nyeste fil har en ukendt formatversion eller en anden arbejdsrumsidentitet
- **THEN** kan den ikke flettes, årsagen vises, og den eksisterende kladde og basis bevares til gennemsyn og eksport.

#### Scenario: Lokal kopi mod forkert Drive-fil
- **WHEN** en lokal kopi med bevaret basis fra Drive-fil A vælges til Gennemgå og flet mod Drive-fil B med samme navn
- **THEN** blokeres fletning, begge filer forbliver uændrede, og appen forklarer, at kopien ikke har en kendt fælles basis med B.

### Requirement: Uafhængige og ens ændringer kan kombineres
Systemet SHALL klassificere ændringer i forhold til den fælles basis. Uændrede data SHALL bevares; ændringer på kun én side SHALL medtages; samme ændring på begge sider SHALL medtages én gang uden konflikt. Forskellige ændringer af samme sammenhængende data eller indbyrdes uforenelige ændringer SHALL kræve et valg. Tilføjelser, fjernelser, arkivering, flytning og rækkefølge SHALL omfattes. En fletning MUST NOT vælge en vinder alene ud fra tidsstempel, samlingsposition eller hvilken side der blev læst sidst.

#### Scenario: Hver sin gymnast
- **WHEN** træneren ændrer en vurdering for syntetisk gymnast A, og filen ændrer en uafhængig vurdering for syntetisk gymnast B
- **THEN** foreslås begge ændringer i den samlede kladde uden konflikt.

#### Scenario: Samme ændring på begge sider
- **WHEN** begge sider ændrer samme holdnavn til samme værdi uden andre forskelle i navneændringen
- **THEN** medtages navnet én gang uden et påkrævet konfliktvalg.

#### Scenario: Fjernelse mod redigering
- **WHEN** en side fjerner et scenarie, og den anden ændrer dets opstilling
- **THEN** vises en konflikt, der forklarer fjernelsen og redigeringen; opstillingen må ikke forsvinde stiltiende.

### Requirement: Valg pr. faktisk konflikt
Træneren SHALL kunne vælge Min udgave eller Filens udgave pr. konflikt med synligt udgangspunkt, begge siders ændringer og resultatet af valget. Ingen faktisk konflikt SHALL være forhåndsafgjort. Valg for én uafhængig konflikt MUST NOT afgøre andre konflikter. Afhængige ændringer SHALL samles i et forklaret konfliktvalg, når separate valg ellers kunne bryde deres sammenhæng. Alle krævede valg og en gyldig samlet kladde SHALL foreligge før anvendelse. Træneren SHALL kunne ændre valg og annullere uden at ændre sin eksisterende kladde.

#### Scenario: Forskellig sikkerhed
- **WHEN** begge sider har ændret samme vurdering fra sikkerhed 3 til henholdsvis 4 og 2
- **THEN** vises 3 som udgangspunkt og 4 og 2 som alternativer med tilhørende vurderingsdato og ophav; træneren skal vælge vurderingen som en sammenhængende helhed.

#### Scenario: Flere uafhængige konflikter
- **WHEN** der er to uafhængige vurderingskonflikter
- **THEN** kan træneren beholde sin udgave af den første og filens udgave af den anden; anvendelse er blokeret, indtil begge er afgjort.

#### Scenario: Annullering efter valg
- **WHEN** træneren foretager valg og derefter annullerer gennemgangen
- **THEN** er den lokale kladde og dens basis uændrede, og der er ikke uploadet data.

### Requirement: Domænesammenhænge bevares i hele resultatet
Systemet SHALL respektere stabile identiteter, vurderingsophav, arverelationer, afhængige referencer, præcise springdefinitioner, regelbindinger og ordnede lister. Afledte ændringer SHALL afstemmes efter de gældende domæneregler og indgå i forhåndsvisningen; de MUST NOT præsenteres som uafhængige trænerbeslutninger. To ellers gyldige sider, der kombineret bryder en domæneregel, SHALL give en forklaret konflikt eller blokering. Ugyldige kombinationer MUST NOT anvendes, og valideringsfejl MUST NOT løses ved stiltiende at fjerne data eller tilsidesætte et valg.

#### Scenario: Navnesammenstød ved samtidige tilføjelser
- **WHEN** begge sider uafhængigt opretter et scenarie med samme navn i samme holds disciplin
- **THEN** håndteres navnesammenstødet som et valg mellem de berørte ændringer, selv om scenarierne har forskellige identiteter.

#### Scenario: Arv efter ændret kilde
- **WHEN** en side ændrer en arvekildes vurdering, mens den anden ændrer en uafhængig note
- **THEN** afstemmes aktive arvede vurderinger i resultatet, noten bevares, og følgevirkningerne kan ses før anvendelse.

#### Scenario: Rækkefølge på begge sider
- **WHEN** begge sider ændrer samme deltager- eller reserverækkefølge forskelligt
- **THEN** tilbydes et forståeligt valg for den berørte liste med dens tilknyttede ændringer frem for at kombinere positioner vilkårligt.

### Requirement: Vedligeholdelig konflikthåndtering er et permanent acceptkrav
Enhver fremtidig funktion SHALL afklare og dokumentere sin betydning for fælles data, sammenligning, afhængigheder, præsentation og fletning. Nye eller ændrede gemte data SHALL have eksplicit dækning i den fælles konflikthåndtering og relevante tests før funktionen betegnes færdig. En funktion uden betydning for fælles data SHALL begrunde dette i ændringens planlægning eller verificering. Sammenligning, konfliktvalg og fletning SHALL bruge en fælles kontrakt; nye funktioner MUST NOT indføre selvstændige konkurrerende fletteforløb.

Automatiske kontroller SHALL opdage udækkede samlinger, felter, indlejrede strukturer og varianter i datamodellen. En bevidst atomisk gruppe SHALL have eksplicit afgrænsning og betydning; den MUST NOT skjule senere nye felter for dækningskontrollen. Ukendt eller udækket data SHALL blokere fletning uden tab. Dækningskontrol SHALL suppleres af tests af betydning, afhængigheder og samtidige handlinger; strukturel dækning alene MUST NOT tælle som fuld verifikation.

#### Scenario: Nyt felt uden beslutning om fletning
- **WHEN** en funktion tilføjer et gemt felt, også inde i en eksisterende atomisk gruppe, uden eksplicit dækning
- **THEN** fejler den automatiske kontrol; feltet kan ikke stiltiende ignoreres eller få en tilfældig standardpolitik.

#### Scenario: Ændret betydning uden nyt felt
- **WHEN** en funktion ændrer relationen mellem eksisterende data, eksempelvis hvordan en vurdering arves
- **THEN** kræves en vurdering af konfliktreglerne og tests af de berørte samtidige ændringer, selv om modeldækningen fortsat er komplet.

#### Scenario: Ren visningsfunktion
- **WHEN** en funktion kun ændrer lokal navigation eller præsentation og ikke påvirker fælles data eller fletning
- **THEN** dokumenteres denne afgrænsning, og funktionen behøver ikke nye fletteregler, der ikke har nogen adfærd at dække.

### Requirement: Planlagt modtagning følger den atomiske deltagerliste
Planlagt modtagning SHALL være en eksplicit klassificeret del af pladsen i den atomiske deltagerliste. Den har betegnelsen Planlagt modtagning, og grad, element og springreference udgør én samlet værdi. Forskellige samtidige ændringer i samme omgangs deltagerliste, herunder modtagning, SHALL kræve et valg for hele listen. Ændringer i forskellige omgange eller scenarier SHALL fortsat kunne flettes. Konfliktvisningen SHALL vise modtagningens grad og element på dansk for begge sider.

#### Scenario: Samme omgang i begge retninger
- **WHEN** én side planlægger modtagning på en plads, mens den anden side bytter to pladser i samme omgang
- **THEN** tilbydes ét valg for omgangens deltagerliste i begge fletteretninger, og den valgte sides modtagning og rækkefølge anvendes samlet.

#### Scenario: Forskellige omgange
- **WHEN** én side planlægger modtagning i omgang 1, mens den anden ændrer omgang 2
- **THEN** bevares begge ændringer uden konfliktvalg.

### Requirement: Samtidigt ændret spring gør modtagning afledt ugyldig
Når én side planlægger modtagning, og den anden samtidig redigerer den valgte færdighedsregistrering til en anden præcis udførelse, SHALL ændringerne kunne flettes uden konflikt. Resultatet SHALL vise modtagningen som afledt nulstillet i forhåndsvisningen og i alle beregninger. Den afledte nulstilling MUST NOT præsenteres som en uafhængig trænerbeslutning og MUST NOT stiltiende slette andre data. Det samme SHALL gælde, når en nyere fil indlæses til gennemgang med en lokal kladde.

#### Scenario: Begge fletteretninger
- **WHEN** basis B har en baneserie på en plads, lokal L planlægger Kraftig hjælp på seriens sidste element, og fil R redigerer serien til en anden elementliste
- **THEN** giver både fletning af L mod R og R mod L en gyldig kandidat, hvor serien er ændret, og modtagningen er markeret nulstillet uden halveret D eller planlagt E-fradrag.

### Requirement: Ambitionspladser følger den atomiske deltagerliste
Ambitionens planlagte spring SHALL være en eksplicit klassificeret del af pladsen i den atomiske deltagerliste med betegnelsen Planlagt spring. Oprettelse, ændring, besættelse og fjernelse af en ambition SHALL være ændringer af omgangens deltagerliste. Forskellige samtidige ændringer i samme omgangs deltagerliste SHALL kræve ét valg for hele listen, mens identiske ændringer og ændringer i forskellige omgange eller scenarier SHALL flettes uden konfliktvalg. Konfliktvisningen SHALL vise en ambition på dansk med springnavn og Mangler gymnast. Kan nu-antal og match er afledte værdier og MUST NOT gemmes eller flettes.

#### Scenario: To trænere besætter samme ambition
- **WHEN** basis B har en ambition, lokal L besætter den med Oskar, og fil R besætter den med Mia
- **THEN** tilbydes ét valg for omgangens deltagerliste i begge fletteretninger, og resultatet indeholder kun den valgte sides besættelse.

#### Scenario: Spring ændres mens pladsen besættes
- **WHEN** én side skifter ambitionens spring, og den anden side besætter ambitionen med en gymnast, der kan det oprindelige spring
- **THEN** kræves ét valg for deltagerlisten i begge retninger, og intet resultat kombinerer det nye spring med den anden sides gymnast.

#### Scenario: Samme gymnast som besættelse og reserve
- **WHEN** én side besætter en ambition med Oskar, og den anden side gør Oskar til reserve i samme omgang
- **THEN** giver kombinationen en forklaret konflikt eller blokering i begge fletteretninger, og der anvendes ikke en ugyldig kombineret fil.

#### Scenario: Samme spring defineret på to sider
- **WHEN** én side opretter en ambition med en ny definition, og den anden side samtidig registrerer samme spring på Mia som en anden definition med samme identitet
- **THEN** flettes begge uden konflikt, og Mia tæller i ambitionens Kan nu.

### Requirement: Nyt format åbnes ved et eksplicit lokalt valg

Arbejdsrum i format 1–5 SHALL kunne læses gennem den eksisterende migrationskæde, når format 6 indføres. Et ældre arbejdsrum SHALL først opgraderes til en lokal kladde, når træneren udtrykkeligt vælger det i migrationsdialogen. Dialogen SHALL forklare, hvorfor det nye format kræves, at originalen kan eksporteres uændret, og at Drive-filen først ændres ved en særskilt gemmehandling. Annullering MUST NOT erstatte en åben kladde eller skrive til Drive. Personlige forbindelsesbekræftelser SHALL bevares som personlige og MUST NOT automatisk blive fælles godkendelser.

Ved format 7 SHALL format 1–6 opgraderes gennem samme dialog, hvor manglende skruefordelinger bliver out, de berørte spring vises, og identiteter i bekræftelser, godkendelser, relationer og fravalg omregnes. En fil i format 3–6 SHALL migreres før sammenligning.

Ved format 8 SHALL arbejdsrum i format 1–7 følge samme dialog ved lokal åbning og Drive-åbning. Trinnet fra format 7 SHALL deterministisk tilføje en tom konkurrenceliste pr. holdplan og bevare eksisterende felter, identiteter og rækkefølger. En nyere format 8-app SHALL kunne bruge en deterministisk migreret basis fra format 3–7 i den fælles flettegennemgang. En lokal kopis arbejdsrum og en verificerbar Drive-basis SHALL begge kunne opgraderes med bevaret kildekobling. Ugyldige konkurrenceidentiteter, tilknytninger til en forkert plan eller disciplin og ufuldstændige historiske strukturer MUST NOT indlæses som gyldige data. Eksisterende format 8-konkurrencer SHALL bevares ved gemning, eksport og genåbning af hele arbejdsrummet.

#### Scenario: Åbn format 5 med ugemt kladde
- **WHEN** træneren har en ugemt kladde og åbner en anden fil i format 5
- **THEN** kan originalens bytes eksporteres uændret og opgraderingen annulleres uden at ændre kladden eller uploade, eller træneren kan efter kassationsvalg opgradere den nye fil lokalt til det aktuelle format gennem migrationskæden.

#### Scenario: Gem først efter opgradering
- **WHEN** træneren har valgt lokal opgradering af et ældre arbejdsrum
- **THEN** ligger originalfilen fortsat uændret på Drive, indtil træneren særskilt vælger Gem på Drive.

#### Scenario: Åbn en format 7-fil
- **WHEN** træneren opgraderer en format 7-fil med flere hold og scenarier
- **THEN** oprettes en lokal format 8-kladde med tomme konkurrencelister og de samme hold, scenarier, pladser, vurderinger og identiteter, og den tilbudte originaleksport svarer til de oprindelige bytes.

#### Scenario: Flet fra en bevaret format 7-basis
- **WHEN** en lokal kopi med en kendt format 7-basis opgraderes, og den præcise kildefil senere åbnes til gennemgang i format 8
- **THEN** bevares den verificerede kildeforbindelse, og sammenligningen kan kombinere uafhængige ændringer i scenarier og konkurrencer ud fra den migrerede basis.

### Requirement: Fælles kædegodkendelse og samlet pladsoprettelse flettes eksplicit
En trænergodkendelse af en komplet springkæde SHALL være fælles data knyttet til en præcis springidentitet og MUST NOT kopieres som en gymnastvurdering. Sammenligning og fletning SHALL vise godkendelse, ændring og fjernelse på dansk og bevare sammenhængen til definitionen. Ens samtidige godkendelser af samme præcise kæde SHALL samles uden dublet. Godkendelse samtidig med ændret udførelse, arkivering eller fjernelse af den refererede definition SHALL kræve et forklaret valg eller samlet valideret afstemning; godkendelsen MUST NOT stiltiende overføres til en anden kæde. Pladser oprettet med antalvalget SHALL fortsat være selvstændige identiteter i omgangens atomiske, ordnede deltagerliste. Forskellige samtidige ændringer i samme omgang SHALL kræve konfliktvalg efter den fælles flettekontrakt, mens uafhængige omgange SHALL kunne flettes. Afledt D, forbindelsesstatus og kan nu-antal SHALL genberegnes og MUST NOT gemmes som selvstændige trænerbeslutninger.

#### Scenario: To sider godkender samme kæde
- **WHEN** to trænere godkender samme præcise springkæde fra samme basis og ændringerne sammenlignes
- **THEN** findes én gyldig fælles godkendelse uden dublet og med samme præcise springidentitet i begge fletteretninger.

#### Scenario: Godkendelse mod ændret udførelse
- **WHEN** én side godkender en kæde, mens den anden ændrer et elements retning i den samme definition
- **THEN** kan resultatet ikke stiltiende anvende godkendelsen på den ændrede kæde; konflikten forklares, og kun en samlet gyldig kladde kan anvendes.

#### Scenario: Antalvalg i samme omgang
- **WHEN** to sider hver tilføjer flere pladser i den samme omgang fra samme basis
- **THEN** behandles de forskellige ordnede deltagerlister som én konflikt med begge springblokke synlige, ikke som en skjult fletning af positioner.

#### Scenario: Antalvalg i forskellige omgange
- **WHEN** én side tilføjer tre pladser i omgang 1, og den anden tilføjer to i omgang 2
- **THEN** kan begge ændringer bevares uden konflikt, når den samlede kladde er gyldig.

### Requirement: Fletning fra lokal kopi bevarer Drive-beskyttelsen
Når en lokal kopis kendte basis og den præcise Drive-målfil er gyldige, SHALL Gennemgå og flet bruge den fælles flettekontrakt med basis, hele den lokale kladde og målfilens aktuelle snapshot. Alle faktiske konflikter SHALL kræve bevidste valg efter de eksisterende regler. Anvendelse af resultatet SHALL skabe en lokal kladde bundet til målfilens læste version; upload SHALL være en særskilt handling med normal Drive-rettighed, betinget version og kontrol af forældet gennemgang. En afbrudt eller forældet gennemgang MUST NOT overskrive målfilen eller kassere den lokale kildekopi.

#### Scenario: Uafhængige eksperimenter og fælles ændringer
- **WHEN** lokal kopi ændrer et syntetisk holds Plan A, mens Drive-filen ændrer et andet holds gymnastvurdering siden den bevarede basis
- **THEN** kan begge ændringer indgå i en gyldig kladde uden kunstigt konfliktvalg, og ingen upload sker ved selve gennemgangen.

#### Scenario: Samme opstilling ændres forskelligt
- **WHEN** lokal kopi og Drive-fil ændrer den samme omgangs ordnede deltagerliste forskelligt siden fælles basis
- **THEN** kræver gennemgangen ét forklaret valg for den sammenhængende liste, og ingen side vælges automatisk.

#### Scenario: Drive-filen ændres under gennemgangen
- **WHEN** en anden træner gemmer efter at den lokale træner har valgt konflikter, men før resultatet anvendes eller gemmes
- **THEN** bliver gennemgangen forældet eller den betingede upload afvises; den nyere Drive-fil og den lokale kladde bevares.

### Requirement: Kopiens oprindelse er metadata, ikke en fælles trænerbeslutning
Kildehenvisning og bevaret flettebasis for en lokal kopi SHALL holdes adskilt fra arbejdsrummets fælles domænedata. De MUST NOT optræde som gymnast-, hold- eller planændringer, kopieres ind i en ny Drive-fils fælles arbejdsrumsformat eller afgøres af nye formularspecifikke fletteregler. En Gem som-handling, der skifter aktiv fil, SHALL opdatere den aktive filkontekst uden at ændre identiteter, rækkefølge eller afledte sportslige værdier i den gemte kladde.

#### Scenario: Ren kopiering uden sportslig ændring
- **WHEN** en uændret Drive-fil gemmes som lokal kopi og åbnes igen
- **THEN** er hold, gymnaster, scenarier, identiteter og afledte beregninger uændrede, og oprindelsesoplysninger vises ikke som flettekonflikter.

### Requirement: Fletning respekterer omgangens redskabstype

Redskabstypen SHALL afledes af de eksisterende udførende springreferencer og definitioner; den MUST NOT gemmes som et særskilt felt. Den ordnede deltagerliste SHALL fortsat være atomisk ved samtidige ændringer i samme omgang. Efter kombination af uafhængige ændringer SHALL en ny blandet Pegasus-/trampetomgang give en forklaret konflikt eller blokering, før resultatet kan anvendes, også hvis blandingen skyldes ændret springdefinition. Fletning MUST NOT rydde spring, ambitioner, pladser eller modtagninger for at få resultatet gyldigt. En allerede blandet, ældre kladde SHALL kunne gennemgås og repareres uden at indlæsning eller sammenligning skriver til Drive.

#### Scenario: To sider ændrer samme omgang
- **WHEN** to trænere fra fælles basis vælger henholdsvis Pegasus og trampet i samme omgangs deltagerliste
- **THEN** kræver begge fletteretninger et valg for den samlede liste, og ingen kombination blander springene.

#### Scenario: Ændret definition mod deltagerliste
- **WHEN** én side ændrer en refereret springdefinition til modsat redskabstype, mens den anden ændrer en uafhængig plads i samme omgang
- **THEN** kan et resulterende blandet redskab ikke anvendes; konflikten forklares med de berørte pladser uden automatisk tab.

#### Scenario: Uafhængige omgange
- **WHEN** hver side ændrer forskellige trampetomgange, og hver omgang fortsat har én redskabstype
- **THEN** kan ændringerne kombineres uden et kunstigt konfliktvalg, og C-analysen genberegnes fra resultatet.

### Requirement: Konkurrencens valg og fastlåsning flettes samlet

Konkurrencer SHALL sammenlignes efter stabil identitet inden for deres hold. Navn, dato, disciplinernes scenarievalg og overgang til en fastlåst udgave SHALL sammenlignes som én beslutning pr. konkurrence. Identiske ændringer SHALL kunne samles. Forskellige samtidige ændringer af samme konkurrence, herunder fastlåsning samtidig med omlægning af scenarievalg, SHALL kræve ét valg mellem de samlede udgaver. To selvstændige konkurrencer SHALL kunne kombineres, også hvis de har samme navn eller bruger de samme scenarier.

Et eksisterende scenarie valgt til en planlagt konkurrence SHALL tilhøre samme hold og den angivne disciplin. Sletning af kildescenariet SHALL bevare en planlagt konkurrences valgte identitet med status **Scenarie mangler**. En ny kombination af en ændret scenariehenvisning og en samtidig sletning af dens mål SHALL fremgå af gennemgangen med både konkurrencens og scenariets kontekst. Den MUST NOT skabe et erstatningsvalg eller en skjult ændring af konkurrencen.

Den fastlåste udgave SHALL være en samlet historisk værdi. Dens identiteter, omgangs- og pladsrækkefølge samt vurderinger SHALL bevares uafhængigt af samtidige ændringer i de levende kildedata. Gennemgangen SHALL vise hold, konkurrence, scenarievalg og fastlåst status på dansk og give adgang til de relevante forskelle, hvis to forskellige fastlåste udgaver kræver et valg. Deltagelsestal og antal lave vurderinger SHALL afledes af den viste opstilling efter fletning.

#### Scenario: Samtidig fastlåsning og nyt scenarievalg
- **WHEN** én træner fastlåser en konkurrence, og en anden vælger et andet trampetscenarie i samme konkurrence fra samme basis
- **THEN** kræves ét valg i begge fletteretninger mellem den fastlåste udgave og den nye planlagte kombination, og ingen udgave blandes med den andens scenarievalg.

#### Scenario: To forskellige fastlåste udgaver
- **WHEN** to trænere fastlåser samme konkurrence fra samme basis med forskellig bemanding i én omgang
- **THEN** viser gennemgangen den berørte omgang, og den valgte fastlåsning bevares samlet i begge fletteretninger.

#### Scenario: Sletning og nyt scenarievalg mødes
- **WHEN** én træner vælger et andet banescenarie i en planlagt konkurrence, og en anden samtidig sletter netop det scenarie
- **THEN** bevares både sletningen og det valgte id med tydelig status for manglende scenarie i begge fletteretninger.

#### Scenario: Historisk og aktuel plan bevares
- **WHEN** én træner fastlåser en konkurrence, og en anden samtidig redigerer dens kildescenarie eller en anvendt vurdering uden at ændre konkurrencen
- **THEN** kombineres ændringerne i begge fletteretninger, mens den fastlåste udgave bevarer det bekræftede indhold, og den aktuelle Springplan viser den nyere ændring.

#### Scenario: Uafhængige konkurrencer
- **WHEN** to trænere ændrer hver sin konkurrence for samme hold fra samme basis
- **THEN** kan begge ændringer bevares uden konflikt, og dato, valg og fastlåst status følger hver sin konkurrence.
