# Tasks

## 1. Konkurrencedata og filformat

- [x] 1.1 Definér strikte planlagte og fastlåste konkurrencer i holdplanen. Valider id'er, navn, dato, disciplin og intern historisk sammenhæng. Udvid `tests/domain/workspace.test.ts` med filrundtur, afvisning af ugyldig struktur og tilladt manglende scenariehenvisning.
- [x] 1.2 Udvid migrationskæden til format 8 med tomme konkurrencelister og bevaret format 7-skema. Afprøv deterministisk migration, bevarede id'er og støtte for eksisterende migrationsforløb i domæneprøverne.
- [x] 1.3 Tilpas lokal- og Drive-åbning, migrationsdialog, originaleksport og flettebasis til format 8. Dæk uændrede originalbytes ved annullering, særskilt gemning og en migreret lokal kopi med verificeret kildebasis i de eksisterende adapter- og sessionprøver.
- [x] 1.4 Opdatér den offentlige AI-inddatavejledning, syntetiske eksempler og genererede dokumenter efter semantisk gennemgang. Udvid AI-referenceprøverne med en aktuel vurderingsændring, der bevarer historiske konkurrencedata.

## 2. Projektion, handlinger og fælles fletning

- [x] 2.1 Udled en fælles visningsmodel fra kladden eller fastlåst indhold. Afprøv optælling af tællende og ekstra, reserve alene, nul deltagelse, gentagen lav vurdering, uvurderede spring, ambitioner, flyttede gymnaster og ens navne.
- [x] 2.2 Tilføj domænehandlinger for oprettelse, ændring og fastlåsning med kontrol af scenarievalg og forældet forhåndsvisning. Afprøv, at en fastlåsning bevarer samme id og historik gennem redigering af kilder, arkivering, sletning af et scenarie og genåbning.
- [x] 2.3 Tilføj eksplicit flettepolitik og dæk de nye underfelter i den almindelige dækningskontrol. Beskriv betydningen for fælles data, identitet, rækkefølge, afhængigheder og afledte tal i `docs/vedligeholdelse-fletning.md`. Dæk samtidige valg, ens og forskellige fastlåsninger, uafhængige konkurrencer, scenariesletning mod nyt valg og ændringer af kildedata i begge fletteretninger i `tests/domain/workspace-merge.test.ts`.
- [x] 2.4 Vis konkurrencens navn, hold, scenarier og fastlåst status i den eksisterende flettegennemgang. Udvid gennemgangsprøven med et konfliktvalg mellem to konkurrencetilstande og synlige forskelle i mindst én omgang.

## 3. Konkurrenceoverblik i appen

- [x] 3.1 Tilføj siden i holdnavigationen efter projektets frontend-skill. Implementér scenarievælgere, gymnastoversigt, begge sorteringer og detaljer for små og brede skærme. Dæk midlertidigt scenarieskift, sortering og rolle- og sikkerhedsvisning i det berørte browserforløb.
- [x] 3.2 Implementér listen over gemte konkurrencer, redigering af planlagte valg, visning af et manglende scenarie og fastlåsning med forhåndsvisning. Dæk oprettelse af flere konkurrencer, genåbning af en fastlåst udgave efter en ændret springplan og gennemsyn med læseadgang i browserprøverne.

## 4. Samlet kontrol og lokal brugertest

- [x] 4.1 Følg kontrolniveauerne i `AGENTS.md`. Kør `npm run verify:full` én gang før lokal brugertest, og kontrollér den nye visning ved 390 og 1440 px. Start `npm.cmd run preview:local` på den aftalte adresse, verificér at appen åbner, og lad testserveren køre til brugerens afprøvning med syntetiske data.
