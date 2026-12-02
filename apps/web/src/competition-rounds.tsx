import type { CompetitionScenario } from '@teamgym/domain';
import {
  competitionRoles, disciplineNames, formatCompetitionDate, isLowSafety, participantStatuses, safetyText,
} from './competition-model';
import type { CompetitionPlace } from './competition-model';
import './competition.css';

export function PlaceDescription({ place }: { place: CompetitionPlace }) {
  const { athlete, spring } = place;
  const assessment = spring?.assessment;
  return (
    <span className="competition-place-detail">
      <strong>{spring?.name ?? 'Spring mangler'}</strong>
      {spring && <span className={isLowSafety(spring) ? 'competition-low' : 'muted'}>{safetyText(spring)}</span>}
      {assessment && (
        <small>{formatCompetitionDate(assessment.assessedAt)} · {assessment.origin.kind === 'inherited'
          ? `Arvet fra ${assessment.origin.sourceName}` : 'Egen vurdering'}</small>
      )}
      {!athlete && <small>Ubesat ambition</small>}
      {athlete && athlete.status !== 'active' && <small>{participantStatuses[athlete.status]}</small>}
    </span>
  );
}

export function CompetitionRound({ round }: { round: CompetitionScenario['rounds'][number] }) {
  return (
    <div className="competition-lineup">
      {round.entries.length ? (
        <ol aria-label="Udførende i springrækkefølge">
          {round.entries.map((entry) => <LineupPlace key={entry.id} place={entry} />)}
        </ol>
      ) : <p className="muted">Ingen udførende pladser.</p>}
      {!!round.reserves.length && (
        <>
          <strong>Reserver i prioriteret rækkefølge</strong>
          <ol aria-label="Reserver i prioriteret rækkefølge">
            {round.reserves.map((reserve) => <LineupPlace key={reserve.id} place={reserve} />)}
          </ol>
        </>
      )}
    </div>
  );
}

function LineupPlace({ place }: { place: CompetitionPlace }) {
  return (
    <li>
      <div className="competition-lineup-row">
        <span className="competition-lineup-name">
          <strong>{place.athlete?.name ?? 'Ledig plads'}</strong>
          {place.athlete?.discriminator && <small>{place.athlete.discriminator}</small>}
          <small>{competitionRoles[place.role]}</small>
        </span>
        <PlaceDescription place={place} />
      </div>
    </li>
  );
}

export function CompetitionRounds({ tumbling, trampet }: {
  tumbling: CompetitionScenario | null;
  trampet: CompetitionScenario | null;
}) {
  return (
    <div className="competition-rounds">
      {([tumbling, trampet] as const).map((scenario, index) => {
        const discipline = index === 0 ? 'tumbling' : 'trampet';
        return (
          <section key={discipline}>
            <h3>{disciplineNames[discipline]} <small>{scenario?.name ?? 'Scenarie mangler'}</small></h3>
            {scenario?.rounds.map((round, index) => {
              const issues = [...round.entries, ...round.reserves].filter((place) =>
                place.athlete?.status !== 'active' || !place.spring?.assessment).length;
              return (
                <details key={round.id}>
                  <summary>
                    <span className="competition-round-label">
                      <strong>{index + 1}. omgang</strong>
                      {index === 0 && <small>Holdomgang</small>}
                    </span>
                    <small data-issues={issues > 0 || undefined}>{issues ? `${issues} med mangler` : round.entries.length ? `${round.entries.length} udførende` : 'Tom omgang'}</small>
                  </summary>
                  <CompetitionRound round={round} />
                </details>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
