import { describe, expect, it } from 'vitest';
import {
  createCompetition, deleteScenario, lockCompetition, moveAthlete, parseWorkspace, previewCompetitionLock,
  renameScenario, serializeWorkspace, setArchived, setOwnAssessment, StaleCompetitionPreview, updateCompetition,
} from '@teamgym/domain';
import { projectCompetitionOverview, safetyText, sortCompetitionRows, sortCompetitions } from '../../apps/web/src/competition-model';
import { competitionWorkspace } from '../fixtures/competition-workspace';

describe('konkurrenceoverblik', () => {
  it('tæller udførende og gentagen lav sikkerhed, og bevarer øvrige roller og mangler', () => {
    const f = competitionWorkspace();
    const model = projectCompetitionOverview(f.workspace, f.planId, f.choices);
    const row = (id: string) => model.rows.find((row) => row.id === id)!;
    expect(model.rounds.map(({ discipline, number }) => [discipline, number])).toEqual([
      ['tumbling', 1], ['tumbling', 2], ['tumbling', 3], ['trampet', 1], ['trampet', 2], ['trampet', 3],
    ]);
    expect(row(f.athleteA.id)).toMatchObject({ name: 'Maja Test', discriminator: 'Test 1', performance: 3, safety: 2 });
    expect(row(f.athleteB.id)).toMatchObject({ name: 'Maja Test', discriminator: 'Test 2', performance: 5, safety: 0 });
    expect(row(f.athleteA.id).places.map((place) => place?.role ?? null)).toEqual(['counting', 'extra', null, 'reserve', 'counting', null]);
    expect(row(f.athleteA.id).places[3]?.spring?.assessment?.stability).toBe(1);
    expect(safetyText(row(f.athleteA.id).places[4]!.spring)).toBe('Spring mangler');
    expect(safetyText(row(f.unassessed.id).places[3]!.spring)).toBe('Ikke vurderet');
    expect(safetyText(row(f.unavailable.id).places[3]!.spring)).toBe('Spring utilgængeligt');
    expect(row(f.reserve.id)).toMatchObject({ performance: 0, safety: 0 });
    expect(row(f.reserve.id).places[2]?.role).toBe('reserve');
    expect(row(f.absent.id).places.every((place) => place === null)).toBe(true);
    expect(row(f.moved.id)).toBeUndefined();
    expect(model.rounds[0]!.round?.entries.find((place) => place.athlete?.id === f.moved.id)?.athlete?.status).toBe('moved');
    expect(model.rounds[2]!.round?.entries.at(-1)).toMatchObject({ athlete: null, spring: { name: 'Syntetisk baneserie' } });
    expect(sortCompetitionRows(model.rows, 'performance')[0]?.id).toBe(f.athleteB.id);
    expect(sortCompetitionRows(model.rows, 'safety')[0]?.id).toBe(f.athleteA.id);
  });

  it('validerer redigering af scenarievalg og giver plads til flere ens navne', () => {
    const f = competitionWorkspace();
    const input = { name: '  Syntetisk stævne  ', date: null, choices: f.choices };
    const a = createCompetition(f.workspace, f.planId, input, f.environment);
    const b = createCompetition(a.workspace, f.planId, { ...input, date: '2026-11-02' }, f.environment);
    expect(a.competitionId).not.toBe(b.competitionId);
    expect(sortCompetitions(b.workspace.plans[0]!.competitions).map((item) => [item.id, item.name])).toEqual([
      [b.competitionId, 'Syntetisk stævne'], [a.competitionId, 'Syntetisk stævne'],
    ]);
    expect(() => createCompetition(f.workspace, f.planId, { ...input, choices: { ...f.choices, tumbling: f.choices.trampet } })).toThrow();
    const renamed = renameScenario(b.workspace, f.planId, 'tumbling', f.choices.tumbling, 'Bane omdøbt');
    expect(projectCompetitionOverview(renamed, f.planId, a.workspace.plans[0]!.competitions[0]!).source.tumbling?.name).toBe('Bane omdøbt');
    const removed = deleteScenario(renamed, f.planId, 'tumbling', f.choices.tumbling);
    const record = removed.plans[0]!.competitions[0]!;
    const partial = projectCompetitionOverview(removed, f.planId, record);
    expect(partial.complete).toBe(false);
    expect(partial.source.trampet?.name).toBe('Trampet A');
    expect(() => previewCompetitionLock(removed, f.planId, record.id)).toThrow('begge discipliner');
    expect(() => updateCompetition(removed, f.planId, record.id, { ...input, choices: { ...f.choices, tumbling: 'nyt-ukendt' } })).toThrow();
    const repaired = updateCompetition(removed, f.planId, record.id, { ...input, choices: {
      ...f.choices, tumbling: removed.plans[0]!.tumbling[0]!.id,
    } });
    expect(previewCompetitionLock(repaired, f.planId, record.id).snapshot.tumbling.name).toBe('Bane B');
  });

  it('afviser forældet bekræftelse og bevarer den nye godkendte historik gennem kildeændringer og genåbning', () => {
    const f = competitionWorkspace();
    const input = { name: 'Syntetisk stævne', date: null, choices: f.choices };
    const { workspace, competitionId } = createCompetition(f.workspace, f.planId, input, f.environment);
    const preview = previewCompetitionLock(workspace, f.planId, competitionId);
    const changed = setOwnAssessment(workspace, f.low, { stability: 3, assessedAt: '2026-11-01', note: '' }, f.environment);
    expect(() => lockCompetition(changed, f.planId, preview, f.environment)).toThrow(StaleCompetitionPreview);
    expect(() => lockCompetition(updateCompetition(workspace, f.planId, competitionId, { ...input, date: '2026-11-01' }), f.planId, preview)).toThrow(StaleCompetitionPreview);
    expect(changed.plans[0]!.competitions[0]?.status).toBe('planned');
    const fresh = previewCompetitionLock(changed, f.planId, competitionId);
    const locked = lockCompetition(changed, f.planId, fresh, f.environment);
    const item = locked.plans[0]!.competitions[0]!;
    expect(item).toMatchObject({ id: competitionId, status: 'locked', lockedAt: f.environment.now(), snapshot: fresh.snapshot });
    expect(() => updateCompetition(locked, f.planId, competitionId, input)).toThrow('fastlåst');
    let later = deleteScenario(locked, f.planId, 'tumbling', f.choices.tumbling, f.environment);
    later = setArchived(later, 'athletes', f.athleteA.id, true, f.environment);
    later = moveAthlete(later, f.athleteB.id, f.teamB.id, f.environment);
    later = setOwnAssessment(later, f.low, { stability: 5, assessedAt: '2026-11-09', note: '' }, f.environment);
    const reopened = parseWorkspace(serializeWorkspace(later));
    const history = reopened.plans[0]!.competitions[0]!;
    expect(history).toEqual(item);
    expect(projectCompetitionOverview(reopened, f.planId, history)).toEqual(projectCompetitionOverview(locked, f.planId, item));
  });
});
