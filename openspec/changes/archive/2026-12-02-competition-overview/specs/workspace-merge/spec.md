## ADDED Requirements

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

## MODIFIED Requirements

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
