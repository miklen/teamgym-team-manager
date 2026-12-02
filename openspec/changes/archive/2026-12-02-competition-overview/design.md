# Design

## Context

Springplan har ét selvstændigt scenarievalg i appsessionen pr. arbejdsrum, hold og disciplin. Holdplanen gemmer allerede scenarier, omgangsrækkefølge og prioriterede reserver. Sikkerheden følger gymnastens præcise valgte registrering med værdier afstemt af domænet efter ændring og fletning. PDF-projektionen viser, hvordan appen læser en konkret plan fra en kladde og håndterer ufuldstændige valg. Se [forslaget](proposal.md).

## Goals / Non-Goals

**Mål**

- Brug én visningsmodel og én optælling for den midlertidige sammenstilling, den navngivne plan og den fastlåste udgave.
- Lad historikken kunne valideres og læses uafhængigt af senere ændringer i kartotek, regelpakke og Springplan.

**Afgrænsning**

- Konkurrencefunktionen bruger arbejdsrummets eksisterende gemning, adgangsmodel og flettegennemgang. Egen filtype, synkroniseringstjeneste og registrering af faktisk udførelse ligger uden for designet.

## Decisions

### Identitet, navn og levetid

Gem en samling af konkurrencer under hver holdplan i `packages/domain/src/schema.ts`. Hver post har et stabilt id, et trimmet konkurrencenavn på 1–200 tegn og en valgfri kalenderdato i ISO-datoformat. Navne kan genbruges. Vis listen efter konkurrencedato med nyere datoer først, udaterede bagefter og dansk navnesortering ved samme dato. Samlingens fysiske rækkefølge har ingen fælles betydning.

En planlagt post indeholder to scenarie-id'er med en fast betydning pr. disciplin. Opslag bruger hold, disciplin og id, også ved to ens scenarienavne. Ved sletning bevares planens valgte id som en uafklaret reference. Ændringer af scenarievalg via en domænekommando kræver et aktuelt scenarie fra rette disciplin for det valg, der ændres. Filvalidering tillader et slettet mål og afviser et kendt id fra forkert hold eller disciplin. Det lader træneren slette scenarier efter de gældende regler og genfinde den gemte konkurrence med en tydelig vej til et nyt valg.

### Visning fra kladde og fastlåst indhold

Byg en ren projektion af ét arbejdsrumssnapshot i webappen. Brug de eksisterende hold- og pladsreferencer, springnavne, sikkerhedsskala og relevante pladsdiagnoser. Den præcise registrering giver vurdering, dato og ophav. Omgangens gemte roller og rækkefølge er grundlaget for opstillingerne. Ubesatte og utilgængelige pladser kan ses i omgangens detaljer, mens optællingen pr. gymnast tager udgangspunkt i den aktive holdliste og valgte udførende pladser. Når den præcise regelpakke mangler, bruges tilgængelige navne og de gemte opstillinger til gennemsyn. Sportslig validering ligger i Springplan.

Giv hver disciplin en uafhængig scenarievælger. Den midlertidige sammenstilling starter med første scenarie i hver disciplin og husker egne valg for holdet, mens appsessionen er åben. Gemte konkurrencer åbnes med deres præcise valg. Brug en kompakt tabel med to grupper af tre omgange på brede skærme. På mobil vises gymnastrækker med samme totaler, korte rolle- og sikkerhedsmarkører og udfoldelige detaljer opdelt efter disciplin. Kolonne- og cellenavne bærer betydningen for hjælpemidler, og fokus bevares ved lukning. Brug projektets frontend-skill ved implementeringen.

### Fastlåsning med forhåndsvisning

Fastlåsning erstatter den planlagte posts indhold med en selvstændigt validerbar historisk værdi under samme konkurrence-id. Kopiér den viste holdliste, scenariernes id'er og navne, omgangenes id'er, to ordnede lister pr. omgang samt hver plads' id, rolle og historiske gymnast- og springoplysninger. Gem tekst og kendetegn til historisk visning, disciplin og identitet for det valgte spring, sikkerhed, vurderingsdato, vurderingsophav og relevante mangler som de fremstod ved bekræftelsen. Gymnast-, spring- og scenarie-id'er inde i historikken bruges til historisk identifikation og skal kunne vises uden opslag i aktuelle samlinger. Bevar også den viste gymnastidentitet ved en historisk utilgængelig plads.

Vis forhåndsvisning af samme projektion, som gemmes. Bind bekræftelsen til konkurrencens metadata og det indhold, der skal bevares. Genberegn og sammenlign ved bekræftelse. Ved forskel bevares den planlagte post, og brugeren skal godkende den aktuelle udgave. Brug eksplicit bekræftelse også ved mangler i en ellers eksisterende opstilling. Gem fastlåsningstidspunkt via domænets testbare ur og anvend én lokal kladdeændring. Tidspunktet dokumenterer den faktiske fastlåsning. Den valgfri konkurrencedato beskriver selve konkurrencen.

En henvisning til de levende scenarier alene kan bruges under planlægning, hvor ændringer skal slå igennem, mens den selvstændige historiske værdi sikrer historisk visning. En kopi af hele arbejdsrummet ville medtage detaljer og personoplysninger uden anvendelse i overblikket. Antal omgange, rolleafledte visninger og antal lave vurderinger beregnes fra enten den aktuelle opstilling eller det gemte indhold.

### Flettepolitik og gennemgang

Indfør en identitetsbaseret samling med én atomisk værdi pr. konkurrence i `merge-policy.ts`. Klassificér alle underfelter eksplicit, også de historiske lister og deres orden. Forskellige samtidige ændringer af samme post, herunder ændring af dens navn, dato, scenarievalg eller fastlåsning, sammenlignes som samlede udgaver. En feltvis sammenfletning kunne ellers give en fastlåst post med dato eller scenarier fra en udgave, træneren aldrig godkendte. Selvstændige poster flettes efter id. Identiske udgaver samles, og en forskel alene i tidspunktet mellem ellers identiske fastlåsninger kan samles med det tidligst dokumenterede fastlåsningstidspunkt. Forskelle i de godkendte opstillinger kræver et valg, uanset tidspunkt.

Brug de almindelige ændrings- og konfliktvisninger. Vis konkurrencenavn, hold, scenarier og fastlåst status og giv adgang til forskelle i omgange og vurderinger i konfliktens to udgaver. En fjernet kilde til en planlagt post vises med **Scenarie mangler** og kontekst i gennemgangen. En fastlåst post har ingen aktive scenarie- eller registreringsafhængigheder. Samtidige ændringer af kildedata kan derfor bevares sammen med den godkendte historiske udgave. Afledte tal hører til projektionen af den valgte kandidat og optræder ikke som selvstændige flettevalg.

## Risks / Trade-offs

- En fastlåsning efter senere scenarieredigering vil afspejle det aktuelle indhold. Forhåndsvisningen viser præcis, hvad der fastlåses, så træneren kan rette opstillingen inden bekræftelse.
- Gemte historiske oplysninger fylder mere end et scenarie-id. Gem kun de godkendte oplysninger, som overblikket skal kunne gengive, og valider begge discipliner og deres lister samlet.

## Migration Plan

Fastfrys format 7-skemaet og føj en deterministisk migration til format 8 til `packages/domain/src/workspace.ts`. Trinnet tilføjer tomme konkurrencelister og bevarer eksisterende data. Opdatér åbning, migrationsdialog og gennemgang i Drive- og lokalfiladapterne. For lokale kopier med bevaret Drive-basis migreres arbejdsrum og verificeret basis gennem samme kæde, mens filens oprindelse og originalbytes bevares. Ældre appversioner afviser format 8. Originaleksporten bevarer en vej tilbage til originalformatet, mens nye konkurrencer gemmes i format 8.

Tilpas AI-inddatavejledning, syntetiske eksempler og genererede referencer til format 8 og gennemgå deres betydning før opdatering af fingeraftrykket. Følg kontrolniveauerne i `AGENTS.md` med særlig dækning af fastlåsning, filrundtur og samtidige ændringer.
