## MODIFIED Requirements

### Requirement: Opslag og registrering bruger præcise identiteter
Skillen SHALL forklare, hvordan agenten finder hold, gymnaster, eksisterende springdefinitioner og gymnastens registreringer i den valgte fil, og hvordan regelpakke og katalogversion styrer opslag af nye definitioner. Den SHALL skelne mellem arbejdsrummets ID'er, katalogets reference-ID'er, officielle koder, navne og springets præcise udførelse. Den MUST kræve afklaring ved tvetydigt match og MUST NOT opfinde en vurdering, dato, variant, forbindelse eller trænergodkendelse ud fra en løs note.

#### Scenario: Note om et eksisterende spring
- **WHEN** noten entydigt beskriver en eksisterende præcis definition hos en gymnast
- **THEN** instruerer skillen agenten i at genbruge definitionen og registreringen eller oprette netop én manglende registrering uden dublet.

#### Scenario: Navn eller kode er ikke entydig
- **WHEN** to katalogposter deler officiel kode eller en note mangler en udførelsesvariant
- **THEN** må agenten ikke vælge på navn eller kode alene og skal bede træneren præcisere springet.

#### Scenario: Note om flersalto med ukendt skruefordeling
- **WHEN** noten beskriver en flersalto med 1–5 halve skruer uden at placere skruen på saltoerne
- **THEN** beder agenten træneren om den præcise fordeling og skriver ingen ny definition ud fra noten. Skillen beskriver format 8 og overlader migration af format 1–7 til appen.

## ADDED Requirements

### Requirement: Konkurrencer bevares ved AI-inddata

Skillen SHALL dokumentere konkurrencefelter og sondringen mellem planlagte scenarievalg og fastlåst historik i det aktuelle skriveformat. Den SHALL instruere agenten i at bevare konkurrencer ved ændring af gymnaster, spring, vurderinger og scenarier og bruge appens brugerbekræftede forløb til oprettelse og fastlåsning.

#### Scenario: Ny vurdering efter konkurrencen
- **WHEN** en agent opdaterer en gymnasts aktuelle sikkerhed i en fil med en fastlåst konkurrence
- **THEN** bevarer den konkurrencens felter, herunder den historiske sikkerhedsvurdering, og den almindelige afstemning opdaterer kun de aktuelle registreringer.
