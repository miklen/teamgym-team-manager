# Kilder og referenceafsnit · format 8

| Kilde i produktet | Offentligt opslag og menneskelig gennemgang |
| --- | --- |
| `packages/domain/src/schema.ts`, `workspace.ts` | `structure-v8.json`, `format.md`: felter, version, krydsreferencer, serialisering og migration |
| `packages/domain/src/competition-source.ts`, `commands.ts` | `format.md`, `scenarios.md`: planlagte konkurrencevalg og brugerbekræftet historik |
| `identity.ts`, `commands.ts`, `twist.ts` | `registration.md`, `scenarios.md`: stabile ID'er, præcise udførelser, registreringer og ordnede pladser |
| `inheritance.ts`, `stability.ts` | `registration.md`: egen/aktiv arv, dato og effektive værdier |
| `spotting.ts` | `scenarios.md`: planlagt modtagning og afledte resultater |
| `round-apparatus.ts` | `scenarios.md`: redskab afledt af udførende spring, inklusive ekstra pladser og ambitioner |
| `packages/rules/src/catalog.ts`, `dk-data.ts`, `dk-v1.ts`, `reg-v1.ts`, `spring-rules.ts`, `rhythm.ts` | `catalog-v8.json`, `registration.md`, `scenarios.md`: pakkeversioner, profiler, katalogposter, varianter og deltagergrænser |
| `practical-connections.ts`, `apps/web/src/spring-library.ts`, `spring-connections.ts`, `foundation-catalog-model.ts`, `spring-picker-model.ts`, `spring-names.ts`, `twist-choice.ts`, `twist-split.tsx`, `rhythm.tsx` | `catalog-v8.json`, `registration.md`: praktiske springopskrifter, fundament og entydigt opslag |

`source-review-v8.json` fastholder et samlet fingerprint af disse kilder. En ændring kræver gennemgang af de nævnte tekster og syntetiske tests, selv når skemaversionen er uændret. JSON-schemaet udtrykker ikke alle krydsreferencer og domæneregler; referenceafsnittene og appens validering er nødvendige supplementer.
