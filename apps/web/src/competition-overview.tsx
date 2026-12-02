import { useRef, useState } from 'react';
import { createCompetition, lockCompetition, previewCompetitionLock, StaleCompetitionPreview, updateCompetition } from '@teamgym/domain';
import type { Competition, CompetitionChoices, CompetitionLockPreview, RoutinePlan, SpringDiscipline, Workspace } from '@teamgym/domain';
import { Dialog, Empty } from './components';
import { CompetitionRounds, PlaceDescription } from './competition-rounds';
import {
  competitionRoles, disciplineNames, formatCompetitionDate, isLowSafety, projectCompetitionOverview, safetyText,
  sortCompetitionRows, sortCompetitions, springDisciplines, summarizeCompetition,
} from './competition-model';
import type { CompetitionOverviewModel, CompetitionPlace, CompetitionRow, CompetitionSort } from './competition-model';
import { registry } from './rules';
import { useScenarioSelection } from './scenario-context';
import { springDisplayName } from './spring-library';
import { Icon } from './ui';

interface CompetitionPageProps {
  workspace: Workspace;
  readWorkspace: () => Workspace | null;
  teamId: string;
  writable: boolean;
  change: (next: Workspace) => void;
}

export function CompetitionPage({ workspace, readWorkspace, teamId, writable, change }: CompetitionPageProps) {
  const team = workspace.teams.find((item) => item.id === teamId)!;
  const plan = workspace.plans.find((item) => item.teamId === teamId)!;
  const binding = registry.resolve(team.rulesetBinding);
  const nameSpring = (skill: Parameters<typeof springDisplayName>[0]) =>
    binding.status === 'known' ? springDisplayName(skill, binding.rulePackage) : skill.name;
  const selectionKey = `competition:${workspace.workspaceId}:${plan.id}`;
  const [tumbling, setTumbling] = useScenarioSelection(`${selectionKey}:tumbling`, plan.tumbling.map((scenario) => scenario.id));
  const [trampet, setTrampet] = useScenarioSelection(`${selectionKey}:trampet`, plan.trampet.map((scenario) => scenario.id));
  const [selectedId, setSelectedId] = useState('');
  const [sort, setSort] = useState<CompetitionSort>('performance');
  const [formMode, setFormMode] = useState<'new' | 'edit' | null>(null);
  const [preview, setPreview] = useState<CompetitionLockPreview | null>(null);
  const [error, setError] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);
  const roundsHeading = useRef<HTMLHeadingElement>(null);
  const selected = plan.competitions.find((item) => item.id === selectedId);
  const planned = selected?.status === 'planned' ? selected : null;
  const choices = { tumbling, trampet };
  const model = projectCompetitionOverview(workspace, plan.id, selected ?? choices, nameSpring);
  const detail = model.rows.find((row) => row.id === detailId);

  function showRounds() {
    const heading = roundsHeading.current;
    if (!heading) return;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  function currentWorkspace() {
    const current = readWorkspace();
    if (!current || current.workspaceId !== workspace.workspaceId) throw new Error('Arbejdsrummet er ændret.');
    return current;
  }

  function startPreview() {
    if (!planned) return;
    try {
      setPreview(previewCompetitionLock(currentWorkspace(), plan.id, planned.id, nameSpring));
      setPreviewError('');
      setError('');
    } catch (failure) {
      setError(messageFor(failure));
    }
  }

  function confirmLock() {
    if (!preview || !writable) return;
    try {
      change(lockCompetition(currentWorkspace(), plan.id, preview, undefined, nameSpring));
      setPreview(null);
    } catch (failure) {
      setPreviewError(messageFor(failure));
      if (failure instanceof StaleCompetitionPreview) {
        try {
          setPreview(previewCompetitionLock(currentWorkspace(), plan.id, preview.competition.id, nameSpring));
        } catch (refreshFailure) {
          setPreviewError(messageFor(refreshFailure));
        }
      } else {
        setPreview(null);
        setError(messageFor(failure));
      }
    }
  }

  return (
    <section className="competition-page">
      <header className="competition-heading">
        <h1>Konkurrenceoverblik</h1>
        {writable && (!selected || planned) && <div className="competition-actions">
          {planned ? <>
            <button type="button" className="quiet" onClick={() => setFormMode('edit')}>Redigér konkurrence</button>
            <button type="button" onClick={startPreview} disabled={!model.complete}>Fastlås konkurrence</button>
          </> : <button type="button" onClick={() => setFormMode('new')} disabled={!model.complete}>
            <Icon name="plus" /> Gem som konkurrence
          </button>}
        </div>}
      </header>
      <div className="competition-control">
        <div className="competition-control-fields">
          <label className="competition-control-field">
            <span>Konkurrence</span>
            <select value={selected?.id ?? ''} onChange={(event) => {
              setSelectedId(event.target.value);
              setDetailId(null);
              setError('');
            }}>
              <option value="">Midlertidigt overblik</option>
              {sortCompetitions(plan.competitions).map((item) => <option key={item.id} value={item.id}>
                {item.name}{item.date ? ` · ${formatCompetitionDate(item.date)}` : ''} · {item.status === 'locked' ? 'Fastlåst' : 'Planlagt'}
              </option>)}
            </select>
          </label>
          {selected ? (
            <div className="competition-scenario-controls">
              {springDisciplines.map((discipline) => <div key={discipline} className="competition-control-field">
                <span>{disciplineNames[discipline]}</span>
                <strong className={model.source[discipline] ? '' : 'competition-scenario-missing'}>
                  {model.source[discipline]?.name ?? 'Scenarie mangler'}
                </strong>
              </div>)}
            </div>
          ) : <ScenarioControls plan={plan} choices={choices} onSelect={(discipline, id) =>
            (discipline === 'tumbling' ? setTumbling : setTrampet)(id)} />}
        </div>
        {selected?.status === 'locked' && <div className="competition-meta">
          <Icon name="check" /> Fastlåst <time dateTime={selected.lockedAt}>
            {new Intl.DateTimeFormat('da-DK', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(selected.lockedAt))}
          </time>
        </div>}
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
      {!model.complete && <p className="notice" role="status">Scenarie mangler. Tallene dækker kun de omgange, der kan vises.</p>}
      <section className="competition-roster-section">
        <header className="competition-section-heading">
          <h2>{selected?.status === 'locked' ? 'Historisk holdliste' : 'Gymnaster'} <small>{model.rows.length}</small></h2>
          <button type="button" className="quiet competition-round-jump" onClick={showRounds}>
            Se omgange <Icon name="down" />
          </button>
          <label>
            <span>Sortér efter</span>
            <select value={sort} onChange={(event) => setSort(event.target.value === 'safety' ? 'safety' : 'performance')}>
              <option value="performance">Flest udførende omgange</option>
              <option value="safety">Flest omgange med lav sikkerhed</option>
            </select>
          </label>
        </header>
        <CompetitionRoster model={model} sort={sort} openDetail={setDetailId} />
      </section>
      <section className="competition-round-section" aria-label="Omgangenes opstillinger">
        <h2 ref={roundsHeading} tabIndex={-1}>Omgange</h2>
        <CompetitionRounds tumbling={model.source.tumbling} trampet={model.source.trampet} />
      </section>
      {detail && <Dialog title={detail.name} close={() => setDetailId(null)} wide className="competition-detail-dialog">
        <div className="competition-detail-context">
          {detail.discriminator && <small>{detail.discriminator}</small>}
          <ParticipationCounts row={detail} />
        </div>
        <AthleteDetails row={detail} model={model} />
      </Dialog>}
      {formMode && writable && <CompetitionForm
        plan={plan} planned={formMode === 'edit' ? planned : null} choices={choices} close={() => setFormMode(null)}
        save={(input) => {
          const current = currentWorkspace();
          if (formMode === 'edit' && planned) change(updateCompetition(current, plan.id, planned.id, input));
          else {
            const created = createCompetition(current, plan.id, input);
            change(created.workspace);
            setSelectedId(created.competitionId);
          }
          setFormMode(null);
        }}
      />}
      {preview && <Dialog title="Forhåndsvisning af fastlåsning" wide close={() => setPreview(null)} className="competition-preview">
        <div className="competition-preview-content">
          <p><strong>{preview.competition.name}</strong>{preview.competition.date && ` · ${formatCompetitionDate(preview.competition.date)}`}</p>
          <p>Fastlås efter afholdelsen. Holdlisten, de seks omgange og vurderingerne gemmes som historik.</p>
          {previewError && <p className="notice" role="alert">{previewError}</p>}
          <CompetitionRoster model={summarizeCompetition(preview.snapshot)} sort={sort} />
          <CompetitionRounds tumbling={preview.snapshot.tumbling} trampet={preview.snapshot.trampet} />
        </div>
        <div className="actions competition-preview-actions">
          <button type="button" className="quiet" onClick={() => setPreview(null)}>Annuller</button>
          <button type="button" disabled={!writable} onClick={confirmLock}>Bekræft fastlåsning</button>
        </div>
      </Dialog>}
    </section>
  );
}

function messageFor(failure: unknown) {
  return failure instanceof Error ? failure.message : 'Konkurrencen kunne ikke gemmes.';
}

function ScenarioControls({ plan, choices, onSelect }: {
  plan: RoutinePlan;
  choices: CompetitionChoices;
  onSelect: (discipline: SpringDiscipline, id: string) => void;
}) {
  return <div className="competition-scenario-controls">{springDisciplines.map((discipline) => (
    <label className="competition-control-field" key={discipline}><span>{disciplineNames[discipline]}</span>
      <select value={choices[discipline]} onChange={(event) => onSelect(discipline, event.target.value)}>
        {!plan[discipline].some((scenario) => scenario.id === choices[discipline]) &&
          <option value={choices[discipline]}>Scenarie mangler</option>}
        {plan[discipline].map((scenario) => <option key={scenario.id} value={scenario.id}>{scenario.name}</option>)}
      </select>
    </label>
  ))}</div>;
}

function CompetitionForm({ plan, planned, choices: initialChoices, save, close }: {
  plan: RoutinePlan;
  planned: Extract<Competition, { status: 'planned' }> | null;
  choices: CompetitionChoices;
  save: (input: { name: string; date: string | null; choices: CompetitionChoices }) => void;
  close: () => void;
}) {
  const [name, setName] = useState(planned?.name ?? '');
  const [date, setDate] = useState(planned?.date ?? '');
  const [choices, setChoices] = useState(planned?.choices ?? initialChoices);
  const [error, setError] = useState('');
  return (
    <Dialog title={planned ? 'Redigér konkurrence' : 'Gem som konkurrence'} close={close}>
      <form className="competition-form" onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) {
          setError('Skriv et konkurrencenavn.');
          return;
        }
        try { save({ name, date: date || null, choices }); }
        catch (failure) { setError(messageFor(failure)); }
      }}>
        <label>Konkurrencenavn<input name="name" required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Dato (valgfri)<input name="date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
        <ScenarioControls plan={plan} choices={choices} onSelect={(discipline, id) => setChoices((current) => ({ ...current, [discipline]: id }))} />
        {error && <p className="notice" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="quiet" onClick={close}>Annuller</button>
          <button type="submit">{planned ? 'Gem ændringer' : 'Opret konkurrence'}</button>
        </div>
      </form>
    </Dialog>
  );
}

function CompetitionRoster({ model, sort, openDetail }: {
  model: CompetitionOverviewModel;
  sort: CompetitionSort;
  openDetail?: (id: string) => void;
}) {
  if (!model.rows.length) return <Empty>Holdlisten er tom.</Empty>;
  const rows = sortCompetitionRows(model.rows, sort);
  return (
    <div className="competition-roster">
      <table className="competition-table" aria-label="Gymnaster og omgange">
        <colgroup><col className="competition-athlete-col" /><col className="competition-total-col" span={2} /></colgroup>
        <colgroup span={3} />
        <colgroup span={3} />
        <thead>
          <tr>
            <th scope="col" rowSpan={2}>Gymnast</th>
            <th scope="col" rowSpan={2} aria-sort={sort === 'performance' ? 'descending' : undefined}>Udførende</th>
            <th scope="col" rowSpan={2} aria-sort={sort === 'safety' ? 'descending' : undefined}>Lav sikkerhed</th>
            {springDisciplines.map((discipline) => <th key={discipline} scope="colgroup" colSpan={3}>
              <span className="competition-discipline-title">{disciplineNames[discipline]}</span>
            </th>)}
          </tr>
          <tr>
            {model.rounds.map(({ discipline, number }) => <th key={`${discipline}-${number}`} scope="col" className="competition-round-column">
              <span className="sr-only">{disciplineNames[discipline]} </span>{number}. omgang
            </th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => <tr key={row.id}>
            <th scope="row">
              {openDetail ? <button className="competition-row-button" type="button" onClick={() => openDetail(row.id)}>
                <span><AthleteName row={row} /></span><Icon name="right" />
              </button> : <AthleteName row={row} />}
            </th>
            <td className="competition-count"><strong>{row.performance}</strong></td>
            <td className={row.safety ? 'competition-count competition-low' : 'competition-count'}><strong>{row.safety}</strong></td>
            {row.places.map((place, index) => <td className="competition-round-column" data-discipline-start={index % 3 === 0 || undefined} key={index}>
              <RoleMark place={place} missing={!model.rounds[index]!.round} />
            </td>)}
          </tr>)}
        </tbody>
      </table>
      <div className="competition-mobile-list">
        <div className="competition-mobile-disciplines" aria-hidden="true">
          {springDisciplines.map((discipline) => <div key={discipline}>
            <strong>{disciplineNames[discipline]}</strong>
            <span>1</span><span>2</span><span>3</span>
          </div>)}
        </div>
        {rows.map((row) => (
          <details key={row.id}>
            <summary>
              <span className="competition-mobile-name"><AthleteName row={row} /></span>
              <ParticipationCounts row={row} />
              <span className="competition-mobile-marks" aria-hidden="true">
                {springDisciplines.map((discipline, group) => <span className="competition-mark-group" key={discipline}>
                  {row.places.slice(group * 3, group * 3 + 3).map((place, index) => <RoleMark
                    key={index} place={place} missing={!model.rounds[group * 3 + index]!.round} compact
                  />)}
                </span>)}
              </span>
            </summary>
            <AthleteDetails row={row} model={model} />
          </details>
        ))}
      </div>
    </div>
  );
}

function ParticipationCounts({ row }: { row: CompetitionRow }) {
  return <span className="competition-participation">
    <span><strong>{row.performance}</strong> udførende</span>
    <span className={row.safety ? 'competition-low' : ''}><strong>{row.safety}</strong> lav sikkerhed</span>
  </span>;
}

function AthleteName({ row }: { row: CompetitionRow }) {
  return <><strong>{row.name}</strong>{row.discriminator && <small>{row.discriminator}</small>}</>;
}

function RoleMark({ place, missing, compact = false }: { place: CompetitionPlace | null; missing: boolean; compact?: boolean }) {
  if (!place) return <span className="competition-no-place">
    <span aria-hidden="true">—</span><span className="sr-only">{missing ? 'Scenarie mangler' : 'Ingen plads'}</span>
  </span>;
  const assessment = place.spring?.assessment;
  const role = compact && place.role === 'counting' ? 'Tæll.' : competitionRoles[place.role];
  const springStatus = !place.spring ? 'Mangler'
    : place.spring.status === 'unavailable' ? (compact ? 'Utilg.' : 'Utilgængeligt')
      : compact ? 'Uvurd.' : 'Uvurderet';
  return (
    <span className={`competition-role role-${place.role}`} title={`${competitionRoles[place.role]} · ${safetyText(place.spring)}`}>
      <span aria-hidden="true" className="competition-role-label">{role}</span>
      <span aria-hidden="true" className={isLowSafety(place.spring) ? 'competition-score competition-low' : 'competition-score'}>
        {assessment ? `${assessment.stability}/5` : springStatus}
      </span>
      <span className="sr-only">{competitionRoles[place.role]} · {safetyText(place.spring)}</span>
    </span>
  );
}

function AthleteDetails({ row, model }: { row: CompetitionRow; model: CompetitionOverviewModel }) {
  return (
    <div className="competition-athlete-detail">
      {springDisciplines.map((discipline) => (
        <section key={discipline} aria-label={disciplineNames[discipline]}>
          <h3>{disciplineNames[discipline]}</h3>
          <ol>
            {model.rounds.map(({ discipline: current, number, round }, index) => {
              if (current !== discipline) return null;
              const place = row.places[index];
              return <li key={number}>
                <div><strong>{number}. omgang</strong><small>{place ? competitionRoles[place.role] : round ? 'Ingen plads' : 'Scenarie mangler'}</small></div>
                {place && <PlaceDescription place={place} />}
              </li>;
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
