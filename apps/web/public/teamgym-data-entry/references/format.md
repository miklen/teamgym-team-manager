# Filkontrakt · format 8

Læs [struktur-v8.json](structure-v8.json) for alle obligatoriske felter, datatyper, enumværdier og maksimallængder. JSON-schemaet er genereret fra appens Zod-schema og beskriver ikke alle krydsreferencer; reglerne nedenfor gælder også. Ukendte felter afvises. Kontroller **hele filen**, også scenarier der ikke ændres.

## Rod og gemmemetadata

`format` skal være `teamgym-team-manager`, `schemaVersion` skal være `8`, `workspaceId` er filens stabile interne ID. `revision` er et ikke-negativt heltal; `updatedAt` er et ISO-tidspunkt med tidszone. `recentOperations` har højst 30 app-gemmeoperationer `{id, payloadHash, revision, savedAt}`. En ekstern skrivning øger kun rodens `revision` med én og sætter `updatedAt` til et aktuelt ISO-tidspunkt. Bevar `recentOperations` uændret; opfind hverken app-operation eller payloadhash. Drive-filens ETag/version er særskilte metadata og er ikke rodens revision.

Appens lokale Drive-kopier kan have en særskilt indpakning med `format: "teamgym-local-copy"`, arbejdsrum og kildebasis. Den indpakning er ikke Drive-filens format 8 og må aldrig skrives direkte til Drive. Denne skill arbejder kun med den rå, validerede arbejdsrumsfil på Drive.

## Samlinger og ID'er

| Felt | Betydning |
| --- | --- |
| `teams` | `{id, name, archived, rulesetBinding}`; bindingen har `rulesetId`, `packageVersion`, `ageGroup`, `teamType` |
| `athletes` | `{id, name, discriminator, teamId, archived, mixCategory}`; `teamId` kan være `null` |
| `skills` | Præcise definitioner for `tumbling`, `trampet` og `rhythm`; se registrering |
| `athleteSkills` | Højst én registrering per `(athleteId, skillId)` med vurdering, dato, note og ophav |
| `inheritanceRelations` | Accepterede præcise kilde/mål-relationer; ingen automatisk skabelse |
| `inheritanceExclusions` | Personlige fravalg efter gymnast og målidentitet |
| `plans` | Præcis én plan per hold, med mindst ét scenarie i hver springdisciplin og en liste i `competitions` |

`workspaceId` og alle levende entitets-id'er for hold, gymnaster, definitioner, registreringer, planer, scenarier, omgange, pladser og konkurrencer skal være entydige i hele filen. Nye ID'er skal overholde schemaet og må ikke genbruges. Navne, katalogets `referenceId` og officielle koder er ikke arbejdsrums-ID'er. Vælg aldrig en anden fil ved navnelighed.

Arrayorden er betydende: `skills[*].elements`, forbindelsens `transitions`, scenarier, de tre omgange, `entries` og `reserves` må ikke sorteres ved serialisering. Første omgang er holdomgang; flyttes en omgang efter trænerens valg, bevarer den sit ID og indhold. Udførende pladsers gemte `role` følger positionen og skal beregnes igen, når `entries` ændres; se [scenarier og omgange](scenarios.md). Kode, point, D, C, søgestatus, match og *Kan nu* er afledte værdier og gemmes ikke som ekstra felter. Et arkiveret eller flyttet objekt kan stadig være refereret og skal bevares til diagnose.

For en flersalto med 1–5 halve skruer er `twistDistribution` obligatorisk med én ikke-negativ værdi per salto i `bodyPositions`. Summen skal være `twistsHalfTurns`. Fordelingen er en del af udførelsesidentiteten: `[1,0]` og `[0,1]` er to forskellige spring. Fra 6 halve skruer bruges kun totalen; nye definitioner har tom `twistDistribution`. En uklar note må ikke omsættes til en gættet fordeling.

## Konkurrencer

Hver konkurrence har et stabilt `id`, et trimmet `name` på 1–200 tegn og `date` som ISO-kalenderdato eller `null`. Navnet kan genbruges. En planlagt konkurrence har `status: "planned"` og `choices: {tumbling, trampet}` med scenarie-id'er for holdets respektive discipliner. Hvis et scenarie er fjernet, bevares id'et, og appen viser **Scenarie mangler**. Bevar begge id'er også ved omdøbning og sletning af kilder.

En fastlåst konkurrence har `status: "locked"`, `lockedAt` med tidszone og et selvstændigt `snapshot`. Holdlisten kopieres i `roster`. Hver af de to discipliner gemmer scenarie-id og -navn samt tre ordnede omgange med ordnede `entries` og `reserves`. Pladserne bevarer rolle, gymnastens historiske navn, kendetegn og status samt det præcise valgte spring. Et spring har historisk navn, identitet, disciplin, registrerings-id, tilgængelighed og eventuelt sikkerhed, vurderingsdato og ophav. En ambition bevarer sit planlagte spring uden gymnast. Historiske id'er kan genfindes i de nuværende samlinger eller kun i historikken. Tallene for deltagelse og lav sikkerhed beregnes først i visningen.

Bevar hele `competitions` uændret ved inddata. Opdatér fx den aktuelle `athleteSkills[*].stability` og `assessedAt` efter trænerens beslutning, mens `snapshot` beholder den historiske vurdering. Brug appen til konkurrencevalg og den brugerbekræftede forhåndsvisning.

## Version og migration

Skriv kun til en fil, der allerede er format 8. Format 1–7 læses og migreres eksplicit i appen; en agent må ikke lave egen konvertering eller fjerne nye felter for at gøre filen læsbar for en ældre app. En nyere version, en ukendt binding eller en valideringsfejl er stop for direkte skrivning. Kilde- og målversion må ikke gættes.
