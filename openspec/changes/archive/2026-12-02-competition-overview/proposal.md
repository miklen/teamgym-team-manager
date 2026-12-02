# Proposal

## Why

Trænerne planlægger bane og trampet i hver sit scenarie og mangler et samlet billede af, hvem der skal springe meget, hvem der har flere spring med lav sikkerhed, og hvem der kun er reserve eller slet ikke er sat på. En gemt konkurrence skal kunne genåbnes med samme opstilling efter konkurrencedagen, også når trænerne planlægger videre i de samme scenarier.

## What Changes

- Tilføj **Konkurrenceoverblik** for det aktuelle hold med valg af ét bane- og ét trampetscenarie. Vis seks omgange, roller og sikkerhed for hvert aktivt holdmedlem, med sortering efter antal udførende omgange og spring med lav sikkerhed.
- Lad trænerne gemme og genåbne flere navngivne konkurrencer pr. hold med valgfri dato. Under planlægningen følger en gemt konkurrence de valgte scenarier og arbejdsrummets aktuelle kladde.
- Lad træneren fastlåse en konkurrence efter afholdelsen med forhåndsvisning. Den fastlåste udgave bevarer holdlisten, de seks omgange, pladser, reserver, spring og sikkerhedsvurderinger fra fastlåsningstidspunktet.
- Gem konkurrencer i arbejdsrumsfilen og dæk opgraderingen, lokal gemning, Drive-gemning og den fælles flettekontrakt. **BREAKING** Ældre appversioner kan ikke åbne det nye format 8. Format 1–7 kan opgraderes i appens eksisterende, eksplicitte forløb.

## Capabilities

### New Capabilities

- `competition-overview` omfatter sammenstilling af to springscenarier, navngivne konkurrencer og fastlåst historik.

### Modified Capabilities

- `workspace-merge` dækker konkurrenceidentitet, afhængigheder, format 8 og sammenligning af planlægning og fastlåsning.
- `ai-workspace-entry` opdaterer den offentlige formatkontrakt og bevarer konkurrencer ved direkte gymnast- og scenarieredigering.

## Impact

- Holdnavigation og visning i webappen, fælles domænemodel og flettegennemgang samt filåbning og gemning lokalt og på Drive.
- Den offentlige AI-inddatavejledning, dens genererede referencer og syntetiske eksempler følger format 8.

## Afgrænsning

Overblikket omfatter springdisciplinerne og den opstilling, træneren bekræfter. Pointberegning, resultatregistrering og rytme ligger uden for ændringen.
