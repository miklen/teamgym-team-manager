import { describe, expect, it } from 'vitest';
import {
  moveScenario,
  moveRound,
  checkMergePolicy,
  workspaceMergePolicy,
  mergeWorkspace,
  reconcileInheritance,
  validateWorkspace,
  updateAssessment,
  renameTeam,
  renameScenario,
  duplicateScenario,
  deleteScenario,
  createTeam,
  createWorkspace,
  registerAthleteSkill,
  replaceAthleteSkill,
  setOwnAssessment,
  setArchived,
  moveAthlete,
  deleteTeam,
  createAthlete,
  skillIdentity,
  confirmConnection,
  approveSharedConnection,
  bindingFingerprint,
  setPlannedSpot,
  plannedSpotState,
  setRoundEntries,
  setRoundReserves,
  addAmbition,
  addAmbitions,
  changeAmbitionSkill,
  fillAmbition,
  createCompetition,
  updateCompetition,
  previewCompetitionLock,
  lockCompetition,
} from '@teamgym/domain';
import type { MergeContext, MergeResult, SkillDefinition, Workspace } from '@teamgym/domain';
import { syntheticWorkspace, binding, trampetSkill } from '../fixtures/synthetic-workspace';
import { DK_V1, DK_V2 } from '../../packages/rules/src/dk-v1';
import { REG_V1 } from '../../packages/rules/src/reg-v1';
import { DK_SPRING_CATALOG } from '../../packages/rules/src/catalog';
import { workspaceBuilder } from '../fixtures/rule-workspace';
import { competitionWorkspace } from '../fixtures/competition-workspace';

const context: MergeContext = {
  fingerprint: 'synthetic-rules-v1',
  reconcile: (workspace) => {
    reconcileInheritance(workspace, undefined, '2026-10-27T12:00:00Z');
    return validateWorkspace(workspace);
  },
};

describe('fælles konkurrencer', () => {
  function setup() {
    const fixture = competitionWorkspace();
    const input = { name: 'Syntetisk mesterskab', date: null, choices: fixture.choices };
    const { workspace: base, competitionId } = createCompetition(fixture.workspace, fixture.planId, input, fixture.environment);
    const lock = (workspace: Workspace, stamp = '2026-11-03T11:00:00Z') => lockCompetition(
      workspace, fixture.planId, previewCompetitionLock(workspace, fixture.planId, competitionId),
      { ...fixture.environment, now: () => stamp },
    );
    return { ...fixture, base, input, competitionId, lock };
  }

  it('kræver ét valg for forskellige valg, også mellem fastlåst og planlagt', () => {
    const f = setup();
    const alternate = f.base.plans[0]!.trampet[1]!.id;
    const planned = updateCompetition(f.base, f.planId, f.competitionId, {
      ...f.input, choices: { ...f.choices, trampet: alternate },
    });
    const renamed = updateCompetition(f.base, f.planId, f.competitionId, { ...f.input, name: 'Ændret navn' });
    for (const other of [renamed, f.lock(f.base)]) for (const [left, right] of [[planned, other], [other, planned]] as const) {
      const analysis = mergeWorkspace(f.base, left, right, context);
      expect(analysis.status).toBe('blocked');
      expect(analysis.conflicts).toHaveLength(1);
      expect(analysis.conflicts[0]!.changeIds).toHaveLength(1);
      expect(analysis.changes[0]?.location).toMatchObject({ team: 'Syntetisk hold A', label: 'Konkurrence' });
      for (const side of ['local', 'remote'] as const) {
        const merged = valid(mergeWorkspace(f.base, left, right, context, choose(analysis, side)));
        expect(merged.plans[0]!.competitions).toEqual((side === 'local' ? left : right).plans[0]!.competitions);
      }
    }
  });

  it('samler ens fastlåsninger med det tidligste tidspunkt og adskiller forskellig historik', () => {
    const f = setup();
    const first = f.lock(f.base);
    const same = f.lock(f.base, '2026-11-03T12:00:00Z');
    const altered = structuredClone(f.base);
    altered.plans[0]!.tumbling[0]!.rounds[0].entries.reverse();
    const different = f.lock(altered);
    for (const [left, right] of [[first, same], [same, first]] as const) {
      const review = mergeWorkspace(f.base, left, right, context);
      expect(review.conflicts).toEqual([]);
      expect(valid(review).plans[0]!.competitions).toEqual(first.plans[0]!.competitions);
    }
    for (const [left, right] of [[first, different], [different, first]] as const) {
      const review = mergeWorkspace(f.base, left, right, context);
      expect(review.conflicts).toHaveLength(1);
      expect(review.changes.find((item) => item.location.competition)?.competitionScenarios?.local).toEqual({ tumbling: 'Bane A', trampet: 'Trampet A' });
      for (const side of ['local', 'remote'] as const) {
        const merged = valid(mergeWorkspace(f.base, left, right, context, choose(review, side)));
        expect(merged.plans[0]!.competitions).toEqual((side === 'local' ? left : right).plans[0]!.competitions);
      }
    }
  });

  it('kombinerer uafhængige konkurrencer med samme navn og scenarier i begge retninger', () => {
    const f = setup();
    const left = updateCompetition(f.base, f.planId, f.competitionId, { ...f.input, date: '2026-11-08' });
    const right = createCompetition(f.base, f.planId, f.input, f.environment);
    for (const [a, b] of [[left, right.workspace], [right.workspace, left]] as const) {
      const review = mergeWorkspace(f.base, a, b, context);
      expect(review.conflicts).toEqual([]);
      expect(valid(review).plans[0]!.competitions).toEqual([
        left.plans[0]!.competitions[0], right.workspace.plans[0]!.competitions[1],
      ]);
    }
  });

  it('bevarer en samtidig scenariesletning og nyt valg med kontekst i begge retninger', () => {
    const f = setup();
    const alternate = f.base.plans[0]!.tumbling[1]!;
    const selection = updateCompetition(f.base, f.planId, f.competitionId, {
      ...f.input, choices: { ...f.choices, tumbling: alternate.id },
    });
    const deleted = deleteScenario(f.base, f.planId, 'tumbling', alternate.id);
    for (const [left, right] of [[selection, deleted], [deleted, selection]] as const) {
      const review = mergeWorkspace(f.base, left, right, context);
      const result = valid(review);
      expect(review.conflicts).toEqual([]);
      expect(review.consequences).toContainEqual(expect.objectContaining({ location: expect.objectContaining({
        label: 'Scenarie mangler', competition: f.input.name, scenario: 'Bane B', discipline: 'tumbling', team: 'Syntetisk hold A',
      }) }));
      expect(result.plans[0]!.tumbling.map((item) => item.name)).toEqual(['Bane A']);
      expect(result.plans[0]!.competitions).toEqual(selection.plans[0]!.competitions);
    }
  });

  it('bevarer samtidige kildeændringer og historisk opstilling i begge retninger', () => {
    const f = setup();
    const locked = f.lock(f.base);
    let updated = updateAssessment(f.base, f.low, { stability: 5, assessedAt: '2026-11-09', note: '' }, f.environment);
    updated = deleteScenario(updated, f.planId, 'tumbling', f.choices.tumbling);
    updated = renameScenario(updated, f.planId, 'trampet', f.choices.trampet, 'Trampet nyere');
    for (const [left, right] of [[locked, updated], [updated, locked]] as const) {
      const review = mergeWorkspace(f.base, left, right, context);
      const result = valid(review);
      expect(review.conflicts).toEqual([]);
      expect(result.plans[0]!.competitions).toEqual(locked.plans[0]!.competitions);
      expect(result.plans[0]!.tumbling.map((item) => item.name)).toEqual(['Bane B']);
      expect(result.plans[0]!.trampet[0]!.name).toBe('Trampet nyere');
      expect(result.athleteSkills.find((item) => item.id === f.low)?.stability).toBe(5);
    }
  });
});
function valid(result: MergeResult): Workspace {
  expect(result.diagnostics).toEqual([]);
  if (result.status !== 'valid') throw Error('blocked');
  return result.candidate;
}
function choose(result: MergeResult, side: 'local' | 'remote') {
  return Object.fromEntries(result.conflicts.map((item) => [item.id, side]));
}
function fixture() {
  const f = syntheticWorkspace('1.0.0');
  return { ...f, b: f.workspace, l: structuredClone(f.workspace), r: structuredClone(f.workspace) };
}

describe('eksplicit schema- og politikdækning', () => {
  it('dækker alle aktuelle felter og indlejrede unioner', () => {
    expect(checkMergePolicy()).toEqual([]);
  });
  it('kræver politik også for et felt dybt i atomisk konkurrencehistorik', () => {
    const policy = structuredClone(workspaceMergePolicy);
    const competition = policy.fields!.plans!.element!.fields!.competitions!.element!;
    const spring = competition.variants![1]!.fields!.snapshot!.fields!.tumbling!.fields!
      .rounds!.items![0]!.fields!.reserves!.element!.fields!.spring!;
    delete spring.fields!.assessment!.fields!.assessedAt;
    expect(checkMergePolicy(policy)).toContain('workspace.plans[].competitions[]|1.snapshot.tumbling.rounds[0].reserves[].spring.assessment.assessedAt: manglende politik');
  });
  it.each(['top', 'nested', 'atomic', 'atomic-nested', 'union'])(
    'afviser manglende %s uden schemaændring',
    (kind) => {
      const p = structuredClone(workspaceMergePolicy);
      if (kind === 'top') delete p.fields!.athletes;
      if (kind === 'nested')
        delete p.fields!.plans!.element!.fields!.tumbling!.element!.fields!.rounds!.items![0]!.fields!
          .reserves;
      if (kind === 'atomic') delete p.fields!.athleteSkills!.element!.fields!.assessedAt!.group;
      if (kind === 'atomic-nested')
        delete p.fields!.skills!.element!.variants![1]!.fields!.jump!.fields!.landing;
      if (kind === 'union') p.fields!.athleteSkills!.element!.fields!.assessmentOrigin!.variants!.pop();
      expect(checkMergePolicy(p).length).toBeGreaterThan(0);
      expect(checkMergePolicy()).toEqual([]);
    },
  );
});

describe('fælles forbindelsesgodkendelse ved trevejsfletning', () => {
  function basis() {
    const { workspace } = syntheticWorkspace();
    const base = structuredClone(workspace);
    const skill = base.skills.find((item) => item.id === 'skill-tumbling')!;
    if (skill.discipline !== 'tumbling') throw Error('Syntetisk bane mangler');
    skill.elements.push(structuredClone(skill.elements[0]!));
    skill.connection = { kind: 'custom', transitions: ['direct'] };
    return validateWorkspace(base);
  }
  const directions = [false, true] as const;

  it.each(directions)('samler samtidige godkendelser af samme udførelse trods forskellig tid og note (%s)', (swap) => {
    const b = basis();
    const a = approveSharedConnection(b, 'skill-tumbling', 'Afprøvet på A', { id: crypto.randomUUID, now: () => '2026-11-08T10:00:00Z' });
    const c = approveSharedConnection(b, 'skill-tumbling', 'Afprøvet på B', { id: crypto.randomUUID, now: () => '2026-11-08T11:00:00Z' });
    const [local, remote] = swap ? [c, a] : [a, c];
    const review = mergeWorkspace(b, local, remote, context);
    expect(review.conflicts).toHaveLength(0);
    const result = valid(review);
    const skill = result.skills.find((item) => item.id === 'skill-tumbling')!;
    expect(skill.discipline === 'tumbling' && skill.sharedConnectionApproval?.executionIdentity).toBe(skillIdentity(skill));
    expect(result.skills).toHaveLength(b.skills.length);
  });

  it.each(directions)('kræver valg ved ændret udførelse eller arkivering samtidig med godkendelse (%s)', (swap) => {
    const b = basis();
    const approved = approveSharedConnection(b, 'skill-tumbling', 'Afprøvet', { id: crypto.randomUUID, now: () => '2026-11-08T10:00:00Z' });
    const edited = structuredClone(b);
    const skill = edited.skills.find((item) => item.id === 'skill-tumbling')!;
    if (skill.discipline !== 'tumbling') throw Error('Syntetisk bane mangler');
    skill.elements[1] = { ...skill.elements[1]!, bodyPositions: ['pike'] };
    for (const other of [validateWorkspace(edited), setArchived(b, 'skills', 'skill-tumbling', true)]) {
      const [local, remote] = swap ? [other, approved] : [approved, other];
      const review = mergeWorkspace(b, local, remote, context);
      expect(review.conflicts).toHaveLength(1);
      expect(review.conflicts[0]!.reason).toMatch(/godkendelse|Identitet/);
      for (const side of ['local', 'remote'] as const) {
        const merged = valid(mergeWorkspace(b, local, remote, context, choose(review, side)));
        const chosen = side === 'local' ? local : remote;
        expect(merged.skills.find((item) => item.id === 'skill-tumbling')).toEqual(chosen.skills.find((item) => item.id === 'skill-tumbling'));
      }
    }
  });
});

describe('trevejsmotor', () => {
  it('genberegner holdets gentagelser efter samtidige ændringer i forskellige omgange', () => {
    const builder = workspaceBuilder();
    const team = builder.team('Syntetisk flettegentagelse', { rulesetId: 'dk', packageVersion: '1.1.0', ageGroup: 'junior', teamType: 'girls' });
    const jump = (sourceId: string) => ({ id: `merge-${sourceId}`, name: `Syntetisk ${sourceId}`, archived: false,
      discipline: 'trampet' as const, jump: structuredClone(DK_SPRING_CATALOG.find((item) => item.referenceId === sourceId)!.execution) });
    const x = jump('a4-f-01');
    builder.fill(team.id, 'trampet', 0, Array.from({ length: 6 }, () => x));
    builder.fill(team.id, 'trampet', 1, ['a4-f-02', 'a4-f-03', 'a4-f-04', 'a4-f-05', 'a4-f-06', 'a4-f-07'].map(jump));
    builder.fill(team.id, 'trampet', 2, ['a4-f-08', 'a4-f-09', 'a4-f-10', 'a4-f-11', 'a4-f-12', 'a4-f-13'].map(jump));
    const b = builder.workspace;
    const l = structuredClone(b);
    const r = structuredClone(b);
    const rounds = b.plans[0]!.trampet[0]!.rounds;
    l.plans[0]!.trampet[0]!.rounds[1]!.entries[0]!.athleteSkillId = rounds[0]!.entries[0]!.athleteSkillId;
    r.plans[0]!.trampet[0]!.rounds[2]!.entries[1]!.athleteSkillId = rounds[0]!.entries[1]!.athleteSkillId;
    for (const [left, right] of [[l, r], [r, l]] as const) {
      const merged = valid(mergeWorkspace(b, left, right, context));
      const result = DK_V2.analyze(merged, team.id, 'trampet', merged.plans[0]!.trampet[0]!.id);
      expect(result.contributions.find((item) => item.id === 'C-GENTAG')?.decision.value?.toString()).toBe('2/5');
      expect(merged.plans[0]!.trampet[0]!.rounds[1]!.entries[0]!.athleteSkillId).toBe(rounds[0]!.entries[0]!.athleteSkillId);
      expect(merged.plans[0]!.trampet[0]!.rounds[2]!.entries[1]!.athleteSkillId).toBe(rounds[0]!.entries[1]!.athleteSkillId);
    }
  });
  it('genberegner rækkefølgefejl i hver omgang efter samtidige flytninger', () => {
    const builder = workspaceBuilder();
    const team = builder.team('Syntetisk fletterækkefølge', { rulesetId: 'dk', packageVersion: '1.1.0', ageGroup: 'junior', teamType: 'girls' });
    const jump = (sourceId: string) => ({ id: `order-${sourceId}`, name: `Syntetisk ${sourceId}`, archived: false,
      discipline: 'trampet' as const, jump: structuredClone(DK_SPRING_CATALOG.find((item) => item.referenceId === sourceId)!.execution) });
    const rising = ['a4-f-01', 'a4-f-02', 'a4-f-03', 'a4-f-06', 'a4-f-07', 'a4-f-08'].map(jump);
    for (const round of [0, 1, 2]) builder.fill(team.id, 'trampet', round, rising);
    const b = builder.workspace;
    const l = structuredClone(b);
    const r = structuredClone(b);
    const second = l.plans[0]!.trampet[0]!.rounds[1]!.entries;
    second.splice(0, 2, second[1]!, second[0]!);
    const third = r.plans[0]!.trampet[0]!.rounds[2]!.entries;
    third.unshift(third.pop()!);
    for (const [left, right] of [[l, r], [r, l]] as const) {
      const merged = valid(mergeWorkspace(b, left, right, context));
      const result = DK_V2.analyze(merged, team.id, 'trampet', merged.plans[0]!.trampet[0]!.id);
      expect(result.contributions.find((item) => item.id === 'C-ORDEN-2')?.decision.value?.toString()).toBe('1/10');
      expect(result.contributions.find((item) => item.id === 'C-ORDEN-3')?.decision.value?.toString()).toBe('1/2');
    }
  });
  it('fletter redskaber pr. omgang og kr?ver valg ved samtidig ?ndring af samme liste', () => {
    const { workspace, environment } = syntheticWorkspace();
    const plan = workspace.plans[0]!;
    const scenario = plan.trampet[0]!;
    const vault = { ...trampetSkill, id: 'flette-pegasus', jump: { ...trampetSkill.jump, apparatus: 'pegasus' as const } };
    const registered = registerAthleteSkill(workspace, workspace.athletes[0]!.id, vault, environment);
    const b = structuredClone(registered.workspace);
    const rounds = (w: typeof b) => w.plans[0]!.trampet[0]!.rounds;
    for (const round of rounds(b)) round.entries = [];
    const l = structuredClone(b);
    const r = structuredClone(b);
    const original = scenario.rounds[0]!.entries[0]!;
    const withVault = { ...original, athleteSkillId: registered.athleteSkillId };
    rounds(l)[0]!.entries = [withVault];
    rounds(r)[0]!.entries = [original];
    for (const [left, right] of [[l, r], [r, l]] as const) {
      const review = mergeWorkspace(b, left, right, context);
      expect(review.status).toBe('blocked');
      expect(review.conflicts).toHaveLength(1);
      expect(rounds(valid(mergeWorkspace(b, left, right, context, { [review.conflicts[0]!.id]: 'local' })))[0]!.entries).toEqual(rounds(left)[0]!.entries);
    }
    rounds(r)[0]!.entries = [];
    rounds(r)[1]!.entries = [{ ...original, id: 'flette-fri-anden' }];
    for (const [left, right] of [[l, r], [r, l]] as const) {
      const merged = valid(mergeWorkspace(b, left, right, context));
      expect(rounds(merged).map((round) => round.entries)).toEqual([[withVault], rounds(r)[1]!.entries, []]);
    }
  });

  it('blokerer en ny blanding fra definition og deltagerliste i begge fletteretninger', () => {
    const { workspace, environment } = syntheticWorkspace();
    const free = { ...trampetSkill, id: 'flette-fri', jump: { ...trampetSkill.jump, twistsHalfTurns: 4, twistDistribution: [4] } };
    const registered = registerAthleteSkill(workspace, workspace.athletes[1]!.id, free, environment);
    const b = structuredClone(registered.workspace);
    const round = (w: typeof b) => w.plans[0]!.trampet[0]!.rounds[0]!;
    const [first, second] = round(b).entries;
    round(b).entries = [first!];
    const l = structuredClone(b);
    const r = structuredClone(b);
    const definition = l.skills.find((skill) => skill.id === trampetSkill.id)!;
    if (definition.discipline !== 'trampet') throw new Error('Forkert testdefinition');
    definition.jump.apparatus = 'pegasus';
    round(r).entries.push({ ...second!, athleteSkillId: registered.athleteSkillId });
    const snapshot = JSON.stringify([b, l, r]);
    for (const [left, right] of [[l, r], [r, l]] as const) {
      const review = mergeWorkspace(b, left, right, context);
      expect(review.status).toBe('blocked');
      expect(review).not.toHaveProperty('candidate');
      expect(review.diagnostics.join(' ')).toContain('Pegasus');
      expect(review.diagnostics.join(' ')).toContain(first!.id);
      expect(review.diagnostics.join(' ')).toContain(second!.id);
    }
    expect(JSON.stringify([b, l, r])).toBe(snapshot);
  });
  it('bevarer ensidig/ens ændring og forskellige felter, er deterministisk og muterer intet', () => {
    const { b, l, r } = fixture();
    l.teams[0]!.name = 'Lokalt navn';
    r.teams[0]!.archived = true;
    l.athletes[0]!.name = r.athletes[0]!.name = 'Fælles navn';
    const inputs = JSON.stringify([b, l, r]);
    const result = mergeWorkspace(b, l, r, context);
    const w = valid(result);
    expect(w.teams[0]).toMatchObject({ name: 'Lokalt navn', archived: true });
    expect(result.conflicts).toEqual([]);
    expect(mergeWorkspace(b, l, r, context)).toEqual(result);
    expect(JSON.stringify([b, l, r])).toBe(inputs);
    expect(valid(mergeWorkspace(b, b, r, context))).toEqual(r);
  });
  it('tilføjer uafhængige identiteter og ignorerer gemmemetadata', () => {
    const b = createWorkspace({ id: () => 'workspace-test', now: () => '2026-10-25T12:00:00Z' });
    const l = createTeam(b, 'Lokalt hold', binding),
      r = createTeam(b, 'Eksternt hold', binding);
    r.revision = 9;
    const result = mergeWorkspace(b, l, r, context);
    const w = valid(result);
    expect(w.teams.map((t) => t.name).sort()).toEqual(['Eksternt hold', 'Lokalt hold']);
    expect(w.plans).toHaveLength(2);
    expect(w.revision).toBe(9);
    expect(result.changes.some((c) => c.path.includes('revision'))).toBe(false);
  });
  it('kræver blandede valg pr. atomisk vurdering og bevarer uafhængige noter', () => {
    const { b, l, r } = fixture();
    for (const i of [0, 3]) {
      l.athleteSkills[i]!.stability = 2;
      r.athleteSkills[i]!.stability = 4;
    }
    l.athleteSkills[0]!.note = 'Lokal note';
    r.athleteSkills[0]!.updatedAt = '2026-10-27T12:00:00Z';
    const review = mergeWorkspace(b, l, r, context);
    expect(review.status).toBe('blocked');
    expect('candidate' in review).toBe(false);
    expect(review.conflicts).toHaveLength(2);
    const choices = {
      [review.conflicts[0]!.id]: 'local' as const,
      [review.conflicts[1]!.id]: 'remote' as const,
    };
    const w = valid(mergeWorkspace(b, l, r, context, choices));
    expect(w.athleteSkills[0]!.stability).toBe(2);
    expect(w.athleteSkills[3]!.stability).toBe(4);
    expect(w.athleteSkills[0]!.note).toBe('Lokal note');
    expect(mergeWorkspace(b, l, r, context, { foreign: 'local' }).status).toBe('blocked');
    l.athleteSkills[0]!.note = 'Ny note';
    expect(mergeWorkspace(b, l, r, context, choices).status).toBe('blocked');
  });
  it('samme vurdering med forskellige opdateringstider kræver intet valg', () => {
    const { b, l, r } = fixture();
    for (const side of [l, r]) side.athleteSkills[0]!.stability = 3;
    l.athleteSkills[0]!.updatedAt = '2026-10-26T12:00:00Z';
    r.athleteSkills[0]!.updatedAt = '2026-10-27T12:00:00Z';
    expect(mergeWorkspace(b, l, r, context).conflicts).toEqual([]);
    expect(valid(mergeWorkspace(b, l, r, context)).athleteSkills[0]!.stability).toBe(3);
  });
  it('uafhængige omgange flettes, flytning mellem lister kræver samlet valg', () => {
    const { b, l, r } = fixture();
    l.plans[0]!.tumbling[0]!.rounds[0].entries.reverse();
    r.plans[0]!.tumbling[0]!.rounds[1].entries.reverse();
    expect(valid(mergeWorkspace(b, l, r, context)).plans[0]!.tumbling[0]!.rounds[1].entries).toEqual(
      r.plans[0]!.tumbling[0]!.rounds[1].entries,
    );
    const round = l.plans[0]!.tumbling[0]!.rounds[0];
    const removed = round.entries.shift()!;
    round.reserves.push({
      id: 'synthetic-reserve',
      athleteId: removed.athleteId!,
      athleteSkillId: removed.athleteSkillId,
    });
    r.plans[0]!.tumbling[0]!.rounds[0].entries.reverse();
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    expect(review.conflicts[0]!.changeIds).toHaveLength(2);
    const w = valid(mergeWorkspace(b, l, r, context, choose(review, 'local')));
    expect(w.plans[0]!.tumbling[0]!.rounds[0].reserves).toHaveLength(1);
  });
  it('sletning mod redigering og ens scenarienavne med forskellige id’er forklares', () => {
    const { b: initial } = fixture();
    const plan = initial.plans[0]!;
    const b = duplicateScenario(initial, plan.id, 'tumbling', plan.tumbling[0]!.id, 'Plan B');
    const l = deleteScenario(b, plan.id, 'tumbling', plan.tumbling[0]!.id);
    const r = renameScenario(b, plan.id, 'tumbling', plan.tumbling[0]!.id, 'Ændret A');
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    expect(
      valid(mergeWorkspace(b, l, r, context, choose(review, 'remote'))).plans[0]!.tumbling[0]!.name,
    ).toBe('Ændret A');
    const left = duplicateScenario(b, plan.id, 'tumbling', plan.tumbling[0]!.id, 'Samme navn');
    const right = duplicateScenario(b, plan.id, 'tumbling', plan.tumbling[0]!.id, 'Samme navn');
    const collision = mergeWorkspace(b, left, right, context);
    expect(collision.conflicts).toHaveLength(1);
    expect(
      valid(mergeWorkspace(b, left, right, context, choose(collision, 'local'))).plans[0]!.tumbling,
    ).toHaveLength(3);
  });
  it('afviser ukendt format, felter, identitet og ugyldigt afstemt resultat uden kandidat', () => {
    const { b } = fixture();
    for (const r of [
      { ...b, schemaVersion: 99 },
      { ...b, workspaceId: 'other' },
      { ...b, extra: 1 },
    ])
      expect(mergeWorkspace(b, b, r, context).status).toBe('blocked');
    const result = mergeWorkspace(b, b, b, { ...context, reconcile: (w) => ({ ...w, teams: [] }) });
    expect(result.status).toBe('blocked');
    expect('candidate' in result).toBe(false);
    const overridden = mergeWorkspace(b, b, b, {
      ...context,
      reconcile: (w) => {
        w.athleteSkills[0]!.note = 'Skjult ændring';
        return w;
      },
    });
    expect(overridden.status).toBe('blocked');
    if (result.status === 'blocked') {
      // @ts-expect-error En blokeret gennemgang må ikke kunne anvendes som kandidat.
      expect(result.candidate).toBeUndefined();
    }
  });
  it('ændret udførelse mod vurdering vælges samlet og valg kan ændres', () => {
    const { b, environment } = fixture();
    const old = b.skills[0]!;
    if (old.discipline !== 'tumbling') throw Error('fixture');
    const replacement = {
      ...old,
      id: 'replacement',
      elements: old.elements.map((e) => ({ ...e, twistsHalfTurns: 0, twistDistribution: [] })),
    };
    const id = b.athleteSkills[0]!.id;
    const l = replaceAthleteSkill(b, id, replacement, environment);
    const r = updateAssessment(
      b,
      id,
      { stability: 4, assessedAt: '2026-10-27', note: 'Ekstern note' },
      environment,
    );
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    const own = valid(mergeWorkspace(b, l, r, context, choose(review, 'local')));
    expect(own.athleteSkills[0]!.skillId).toBe('replacement');
    expect(own.athleteSkills[0]!.stability).toBeNull();
    expect(own.athleteSkills[0]!.note).toBe('Ekstern note');
    const other = valid(mergeWorkspace(b, l, r, context, choose(review, 'remote')));
    expect(other.athleteSkills[0]!.skillId).toBe(old.id);
    expect(other.athleteSkills[0]!.stability).toBe(4);
  });
  it('ens præcise spring og registreringer med forskellige id’er samles med referencer', () => {
    const { b, athleteA } = fixture();
    const old = b.skills[0]!;
    if (old.discipline !== 'tumbling') throw Error('fixture');
    const definition = {
      ...old,
      id: 'new-left',
      elements: old.elements.map((e) => ({ ...e, twistsHalfTurns: 0, twistDistribution: [] })),
    };
    const l = registerAthleteSkill(b, athleteA.id, definition).workspace;
    const r = registerAthleteSkill(b, athleteA.id, { ...definition, id: 'new-right' }).workspace;
    r.teams[1]!.name = 'Uafhængigt eksternt navn';
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    for (const side of ['local', 'remote'] as const) {
      const w = valid(mergeWorkspace(b, l, r, context, choose(review, side)));
      expect(w.skills).toHaveLength(b.skills.length + 1);
      expect(w.athleteSkills).toHaveLength(b.athleteSkills.length + 1);
      expect(w.teams[1]!.name).toBe('Uafhængigt eksternt navn');
    }
  });
  it('samme dobbeltspring registreret som in og out samtidig bevares som to spring i begge retninger', () => {
    const { b, athleteA } = fixture();
    const jump = (id: string, twistDistribution: number[]): SkillDefinition => ({
      id, name: `Syntetisk ${id}`, archived: false, discipline: 'trampet',
      jump: { family: 'salto', direction: 'forward', rotationQuarterTurns: 8, bodyPositions: ['tuck', 'tuck'], twistsHalfTurns: 1,
        twistDistribution, apparatus: 'trampet', takeoff: 'two-feet', landing: 'feet', variant: {} },
    });
    const l = registerAthleteSkill(b, athleteA.id, jump('syntetisk-in', [1, 0])).workspace;
    const r = registerAthleteSkill(b, athleteA.id, jump('syntetisk-out', [0, 1])).workspace;
    for (const [local, remote] of [[l, r], [r, l]] as const) {
      const merged = valid(mergeWorkspace(b, local, remote, context));
      const added = merged.skills.filter((skill) => skill.id === 'syntetisk-in' || skill.id === 'syntetisk-out');
      expect(added.map(skillIdentity)).toHaveLength(2);
      expect(new Set(added.map(skillIdentity)).size).toBe(2);
      expect(merged.athleteSkills.filter((item) => item.athleteId === athleteA.id && added.some((skill) => skill.id === item.skillId))).toHaveLength(2);
    }
  });
  it('forbindelsesbekræftelse mod udskiftet udførelse bliver ét forklarligt valg', () => {
    const { b, environment } = fixture();
    const old = b.skills[0]!;
    if (old.discipline !== 'tumbling') throw Error('fixture');
    const l = confirmConnection(b, b.athleteSkills[0]!.id, 'Syntetisk bekræftelse', environment);
    const r = replaceAthleteSkill(
      b,
      b.athleteSkills[0]!.id,
      {
        ...old,
        id: 'synthetic-replacement',
        elements: old.elements.map((e) => ({ ...e, twistsHalfTurns: 0, twistDistribution: [] })),
      },
      environment,
    );
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    const own = valid(mergeWorkspace(b, l, r, context, choose(review, 'local')));
    expect(own.athleteSkills[0]!.connectionConfirmation?.executionIdentity).toBe(skillIdentity(old));
    expect(own.athleteSkills[0]!.skillId).toBe(old.id);
    const other = valid(mergeWorkspace(b, l, r, context, choose(review, 'remote')));
    expect(other.athleteSkills[0]!.connectionConfirmation).toBeNull();
    expect(other.athleteSkills[0]!.skillId).toBe('synthetic-replacement');
  });
  it.each(['archive', 'move'])('%s mod planændring samles uden at afgøre en anden vurdering', (kind) => {
    const { b, environment, athleteA, teamB } = fixture();
    const l =
      kind === 'archive'
        ? setArchived(b, 'athletes', athleteA.id, true, environment)
        : moveAthlete(b, athleteA.id, teamB.id, environment);
    const r = structuredClone(b);
    r.plans[0]!.tumbling[0]!.rounds[0].entries.reverse();
    r.athleteSkills[3]!.stability = 2;
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    const w = valid(mergeWorkspace(b, l, r, context, choose(review, 'local')));
    expect(w.athleteSkills[3]!.stability).toBe(2);
    expect(w.plans[0]!.tumbling[0]!.rounds[0].entries).toEqual(b.plans[0]!.tumbling[0]!.rounds[0].entries);
  });
  it('sletning af hold skjuler holdet og flytter kun aktive gymnaster til Uden hold', () => {
    const { b, environment, teamA, athleteA, athleteB } = fixture();
    const deleted = deleteTeam(setArchived(b, 'athletes', athleteB.id, true, environment), teamA.id, environment);
    expect(deleted.teams.find((team) => team.id === teamA.id)!.archived).toBe(true);
    expect(deleted.athletes.find((item) => item.id === athleteA.id)!.teamId).toBeNull();
    expect(deleted.athletes.find((item) => item.id === athleteB.id)!.teamId).toBe(teamA.id);
    expect(deleted.plans).toEqual(b.plans);
  });
  it('sletning af hold fletter med uafhængige ændringer i begge retninger', () => {
    const { b, environment, teamA } = fixture();
    const l = deleteTeam(b, teamA.id, environment);
    const r = renameTeam(b, teamA.id, 'Syntetisk nyt navn', environment);
    r.athleteSkills[3]!.stability = 2;
    for (const [left, right] of [[l, r], [r, l]] as const) {
      const w = valid(mergeWorkspace(b, left, right, context));
      expect(w.teams.find((team) => team.id === teamA.id)).toMatchObject({ archived: true, name: 'Syntetisk nyt navn' });
      expect(w.athletes.every((athlete) => athlete.teamId === null)).toBe(true);
      expect(w.athleteSkills[3]!.stability).toBe(2);
    }
  });
  it.each(['new', 'plan'])('sletning af hold mod %s på holdet er ét samlet valg', (kind) => {
    const { b, environment, teamA } = fixture();
    const l = deleteTeam(b, teamA.id, environment);
    let r = structuredClone(b);
    if (kind === 'new') r = createAthlete(b, { name: 'Syntetisk ny gymnast', teamId: teamA.id }, environment);
    else r.plans[0]!.tumbling[0]!.rounds[0].entries.reverse();
    for (const [left, right, deletion, other] of [[l, r, 'local', 'remote'], [r, l, 'remote', 'local']] as const) {
      const review = mergeWorkspace(b, left, right, context);
      expect(review.conflicts).toHaveLength(1);
      const removed = valid(mergeWorkspace(b, left, right, context, choose(review, deletion)));
      expect(removed.teams.find((team) => team.id === teamA.id)!.archived).toBe(true);
      expect(removed.athletes.filter((athlete) => athlete.teamId === teamA.id)).toEqual([]);
      const kept = valid(mergeWorkspace(b, left, right, context, choose(review, other)));
      expect(kept.teams.find((team) => team.id === teamA.id)!.archived).toBe(false);
      expect(kept.athletes.filter((athlete) => athlete.teamId === teamA.id)).toHaveLength(r.athletes.length);
    }
  });
  it('arvekilde mod note afstemmes som følgevirkning, mod eget valg kræver konflikt', () => {
    const { b, environment } = fixture();
    const source = b.athleteSkills[0]!,
      target = b.athleteSkills[1]!;
    // Samme gymnast, begge spring i samme disciplin, præcise relationer uden regelregister.
    target.skillId = b.skills[0]!.id + '-short';
    const skill = structuredClone(b.skills[0]!);
    skill.id = target.skillId;
    if (skill.discipline !== 'tumbling') throw Error('fixture');
    skill.elements[0]!.twistsHalfTurns = 0;
    skill.elements[0]!.twistDistribution = [];
    b.skills.push(skill);
    // Oprindelig trampetregistrering skal ikke ligge på trampetpladser efter skiftet.
    for (const round of b.plans[0]!.trampet[0]!.rounds)
      for (const entry of round.entries) if (entry.athleteSkillId === target.id) entry.athleteSkillId = null;
    b.inheritanceRelations.push({
      sourceId: source.id,
      targetId: target.id,
      sourceIdentity: skillIdentity(b.skills[0]!),
      targetIdentity: skillIdentity(skill),
      catalogId: 'synthetic',
      catalogVersion: '1',
      relationId: 'shorter',
    });
    target.assessmentOrigin = { kind: 'inherited', sourceId: source.id, sourceChoice: null };
    target.stability = source.stability;
    target.assessedAt = source.assessedAt;
    validateWorkspace(b);
    const l = updateAssessment(
      b,
      source.id,
      { stability: 3, assessedAt: '2026-10-27', note: source.note },
      environment,
    );
    const r = structuredClone(b);
    r.athleteSkills[1]!.note = 'Uafhængig note';
    const result = mergeWorkspace(b, l, r, context);
    const w = valid(result);
    expect(w.athleteSkills[1]!.stability).toBe(3);
    expect(w.athleteSkills[1]!.note).toBe('Uafhængig note');
    expect(result.consequences).toHaveLength(1);
    const own = setOwnAssessment(
      b,
      target.id,
      { stability: 4, assessedAt: '2026-10-27', note: target.note },
      environment,
    );
    const review = mergeWorkspace(b, l, own, context);
    expect(review.conflicts).toHaveLength(1);
    expect(
      valid(mergeWorkspace(b, l, own, context, choose(review, 'remote'))).athleteSkills[1]!.stability,
    ).toBe(4);
    const excluded = setArchived(b, 'athleteSkills', target.id, true, environment);
    const excludedReview = mergeWorkspace(b, l, excluded, context);
    expect(excludedReview.conflicts).toHaveLength(1);
    const kept = valid(mergeWorkspace(b, l, excluded, context, choose(excludedReview, 'remote')));
    expect(kept.athleteSkills[1]!.archived).toBe(true);
    expect(kept.inheritanceExclusions).toHaveLength(1);
  });
  it('sletning mod ny reference kan vælges uden at fjerne andre ændringer', () => {
    const { b, l, r, athleteA } = fixture();
    for (const round of l.plans[0]!.tumbling[0]!.rounds)
      round.entries = round.entries.filter((e) => e.athleteId !== athleteA.id);
    for (const round of l.plans[0]!.trampet[0]!.rounds)
      round.entries = round.entries.filter((e) => e.athleteId !== athleteA.id);
    l.athleteSkills = l.athleteSkills.filter((item) => item.athleteId !== athleteA.id);
    l.athletes = l.athletes.filter((item) => item.id !== athleteA.id);
    r.plans[0]!.tumbling[0]!.rounds[0].entries.reverse();
    r.teams[1]!.name = 'Bevares';
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    for (const side of ['local', 'remote'] as const)
      expect(valid(mergeWorkspace(b, l, r, context, choose(review, side))).teams[1]!.name).toBe('Bevares');
  });
  it('modstridende scenarierækkefølger kræver valg, ensidige tilføjelser bevares', () => {
    const { b: initial, environment } = fixture();
    const plan = initial.plans[0]!;
    let b = duplicateScenario(initial, plan.id, 'tumbling', plan.tumbling[0]!.id, 'Plan B', environment);
    b = duplicateScenario(b, plan.id, 'tumbling', plan.tumbling[0]!.id, 'Plan C', environment);
    const l = structuredClone(b),
      r = structuredClone(b);
    l.plans[0]!.tumbling.reverse();
    const first = r.plans[0]!.tumbling.shift()!;
    r.plans[0]!.tumbling.push(first);
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    expect(
      valid(mergeWorkspace(b, l, r, context, choose(review, 'local'))).plans[0]!.tumbling.map((s) => s.id),
    ).toEqual(l.plans[0]!.tumbling.map((s) => s.id));
    const added = duplicateScenario(b, plan.id, 'tumbling', plan.tumbling[0]!.id, 'Kun lokalt', environment);
    expect(valid(mergeWorkspace(b, added, b, context)).plans[0]!.tumbling).toEqual(added.plans[0]!.tumbling);
  });
  describe('flytning af scenarier med moveScenario', () => {
    const sides = [['lokal', false], ['fil', true]] as const;
    function three() {
      const { b: initial, environment } = fixture();
      const plan = initial.plans[0]!;
      let b = duplicateScenario(initial, plan.id, 'tumbling', plan.tumbling[0]!.id, 'Plan B', environment);
      b = duplicateScenario(b, plan.id, 'tumbling', b.plans[0]!.tumbling[1]!.id, 'Plan C', environment);
      const [a, bb, c] = b.plans[0]!.tumbling.map((item) => item.id) as [string, string, string];
      return { b, environment, planId: plan.id, a, bb, c };
    }
    const ids = (w: Workspace) => w.plans[0]!.tumbling.map((item) => item.id);
    it.each(sides)('flytning og omdøbning af samme scenarie flettes uden valg (flytning %s)', (_side, swap) => {
      const { b, environment, planId, a } = three();
      const moved = moveScenario(b, planId, 'tumbling', a, 2, environment);
      const renamed = renameScenario(b, planId, 'tumbling', a, 'Omdøbt', environment);
      const [l, r] = swap ? [renamed, moved] : [moved, renamed];
      const w = valid(mergeWorkspace(b, l, r, context));
      expect(ids(w)).toEqual(ids(moved));
      expect(w.plans[0]!.tumbling[2]!.name).toBe('Omdøbt');
    });
    it.each(sides)('flytning og ændret omgang i samme scenarie flettes uden valg (flytning %s)', (_side, swap) => {
      const { b, environment, planId, a } = three();
      const moved = moveScenario(b, planId, 'tumbling', a, 1, environment);
      const edited = structuredClone(b);
      edited.plans[0]!.tumbling[0]!.rounds[0].entries.reverse();
      const [l, r] = swap ? [edited, moved] : [moved, edited];
      const w = valid(mergeWorkspace(b, l, r, context));
      expect(ids(w)).toEqual(ids(moved));
      expect(w.plans[0]!.tumbling[1]!.rounds[0].entries).toEqual(edited.plans[0]!.tumbling[0]!.rounds[0].entries);
    });
    it('ens flytninger giver ingen konflikt', () => {
      const { b, environment, planId, c } = three();
      const l = moveScenario(b, planId, 'tumbling', c, 0, environment);
      const r = moveScenario(b, planId, 'tumbling', c, 0, environment);
      expect(ids(valid(mergeWorkspace(b, l, r, context)))).toEqual(ids(l));
    });
    it.each(sides)('forskellige flytninger kræver ét valg af hele rækkefølgen (%s først)', (_side, swap) => {
      const { b, environment, planId, a, c } = three();
      const first = moveScenario(b, planId, 'tumbling', a, 2, environment);
      const second = moveScenario(b, planId, 'tumbling', c, 0, environment);
      const [l, r] = swap ? [second, first] : [first, second];
      const review = mergeWorkspace(b, l, r, context);
      expect(review.status).toBe('blocked');
      expect(review.conflicts).toHaveLength(1);
      expect(ids(valid(mergeWorkspace(b, l, r, context, choose(review, 'local'))))).toEqual(ids(l));
      expect(ids(valid(mergeWorkspace(b, l, r, context, choose(review, 'remote'))))).toEqual(ids(r));
    });
    it.each(sides)('flytning og nyt scenarie bevarer begge uden valg (flytning %s)', (_side, swap) => {
      const { b, environment, planId, a, bb } = three();
      const moved = moveScenario(b, planId, 'tumbling', a, 2, environment);
      const added = duplicateScenario(b, planId, 'tumbling', bb, 'Plan D', environment);
      const created = ids(added).find((id) => !ids(b).includes(id))!;
      const [l, r] = swap ? [added, moved] : [moved, added];
      const w = valid(mergeWorkspace(b, l, r, context));
      expect(new Set(ids(w))).toEqual(new Set([...ids(b), created]));
      expect(ids(w).filter((id) => id !== created)).toEqual(ids(moved));
    });
    it.each(sides)('flytning og sletning af et andet scenarie flettes uden valg (flytning %s)', (_side, swap) => {
      const { b, environment, planId, a, bb } = three();
      const moved = moveScenario(b, planId, 'tumbling', a, 2, environment);
      const deleted = deleteScenario(b, planId, 'tumbling', bb, environment);
      const [l, r] = swap ? [deleted, moved] : [moved, deleted];
      expect(ids(valid(mergeWorkspace(b, l, r, context)))).toEqual(ids(moved).filter((id) => id !== bb));
    });
  });
  describe('omgangenes rækkefølge med moveRound', () => {
    const sides = [['lokal', false], ['fil', true]] as const;
    const order = (w: Workspace) => w.plans[0]!.tumbling[0]!.rounds.map((round) => round.id);
    const limits = { counting: 6, extra: 2 };
    function setup() {
      const { b, environment } = fixture();
      const plan = b.plans[0]!, scenario = plan.tumbling[0]!;
      const move = (index: number, to: number) => moveRound(b, plan.id, 'tumbling', scenario.id, scenario.rounds[index]!.id, to, environment);
      return { b, plan, scenario, environment, move };
    }
    it.each(sides)('ny holdomgang og ændret deltagerliste flettes uden valg (flytning %s)', (_side, swap) => {
      const { b, plan, scenario, environment, move } = setup();
      const moved = move(2, 0);
      const round = scenario.rounds[2]!;
      const edited = setRoundEntries(b, plan.id, 'tumbling', scenario.id, round.id, [...round.entries].reverse(), limits, environment);
      const [l, r] = swap ? [edited, moved] : [moved, edited];
      const w = valid(mergeWorkspace(b, l, r, context));
      expect(order(w)).toEqual(order(moved));
      expect(w.plans[0]!.tumbling[0]!.rounds[0].entries).toEqual(edited.plans[0]!.tumbling[0]!.rounds[2].entries);
    });
    it('ens flytninger giver ingen konflikt', () => {
      const { b, move } = setup();
      expect(order(valid(mergeWorkspace(b, move(1, 0), move(1, 0), context)))).toEqual(order(move(1, 0)));
    });
    it.each(sides)('forskellige holdomgange kræver ét valg af hele rækkefølgen (%s først)', (_side, swap) => {
      const { b, move } = setup();
      const [l, r] = swap ? [move(2, 0), move(1, 0)] : [move(1, 0), move(2, 0)];
      const review = mergeWorkspace(b, l, r, context);
      expect(review.status).toBe('blocked');
      expect(review.conflicts).toHaveLength(1);
      expect(order(valid(mergeWorkspace(b, l, r, context, choose(review, 'local'))))).toEqual(order(l));
      expect(order(valid(mergeWorkspace(b, l, r, context, choose(review, 'remote'))))).toEqual(order(r));
    });
  });
  it('regelbinding/planfingerprint/revurdering mod ny vurdering vælges samlet', () => {
    const { b, l, r } = fixture();
    l.teams[0]!.rulesetBinding.teamType = 'mix';
    l.plans[0]!.bindingFingerprint = JSON.stringify(l.teams[0]!.rulesetBinding);
    l.athleteSkills[0]!.reviewRequiredFor = ['synthetic-new-binding'];
    r.athleteSkills[0]!.stability = 4;
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    const w = valid(mergeWorkspace(b, l, r, context, choose(review, 'remote')));
    expect(w.teams[0]!.rulesetBinding.teamType).toBe('girls');
    expect(w.athleteSkills[0]!.reviewRequiredFor).toEqual([]);
    expect(w.athleteSkills[0]!.stability).toBe(4);
  });
  it('DK-pakkeversionsskift og samtidig vurdering kræver ét eksplicit valg i begge fletteretninger', () => {
    const { b, l, r } = fixture();
    l.teams[0]!.rulesetBinding.packageVersion = '1.1.0';
    l.plans[0]!.bindingFingerprint = bindingFingerprint(l.teams[0]!.rulesetBinding);
    l.athleteSkills[0]!.reviewRequiredFor = [bindingFingerprint(l.teams[0]!.rulesetBinding)];
    r.athleteSkills[0]!.stability = 4;
    for (const [left, right] of [[l, r], [r, l]] as const) {
      const review = mergeWorkspace(b, left, right, context);
      expect(review.status).toBe('blocked');
      expect(review.conflicts).toHaveLength(1);
      const selected = valid(mergeWorkspace(b, left, right, context, choose(review, left === l ? 'remote' : 'local')));
      expect(selected.teams[0]!.rulesetBinding.packageVersion).toBe(b.teams[0]!.rulesetBinding.packageVersion);
      expect(selected.athleteSkills[0]!.stability).toBe(4);
    }
  });
  it('samtidigt skift til afklaret elementregel og ændret omgang kræver valg uden blandet C-grundlag', () => {
    const { b, l, r } = fixture();
    l.teams[0]!.rulesetBinding.packageVersion = '1.1.0';
    l.plans[0]!.bindingFingerprint = bindingFingerprint(l.teams[0]!.rulesetBinding);
    r.plans[0]!.tumbling[0]!.rounds[1]!.entries[0]!.athleteSkillId = null;
    for (const [left, right] of [[l, r], [r, l]] as const) {
      const review = mergeWorkspace(b, left, right, context);
      expect(review.status).toBe('blocked');
      expect(review.conflicts.length).toBeGreaterThan(0);
      const keepOld = valid(mergeWorkspace(b, left, right, context, choose(review, left === l ? 'remote' : 'local')));
      expect(keepOld.teams[0]!.rulesetBinding.packageVersion).toBe('1.0.0');
      expect(keepOld.plans[0]!.tumbling[0]!.rounds[1]!.entries[0]!.athleteSkillId).toBeNull();
      const scenarioId = keepOld.plans[0]!.tumbling[0]!.id;
      expect(DK_V1.analyze(keepOld, keepOld.teams[0]!.id, 'tumbling', scenarioId).contributions.find((item) => item.id === 'B-ELEMENT')?.decision.status).toBe('unresolved');
      const keepNew = valid(mergeWorkspace(b, left, right, context, choose(review, left === l ? 'local' : 'remote')));
      expect(keepNew.teams[0]!.rulesetBinding.packageVersion).toBe('1.1.0');
      expect(keepNew.plans[0]!.tumbling[0]!.rounds[1]!.entries[0]!.athleteSkillId).not.toBeNull();
      expect(DK_V2.analyze(keepNew, keepNew.teams[0]!.id, 'tumbling', scenarioId).contributions.find((item) => item.id === 'B-ELEMENT')?.decision.value?.toString()).toBe('0');
    }
  });
  it('samtidig plan og vurdering med uændret DK 1.1.0-binding bevarer fælles data', () => {
    const { b, l, r } = fixture();
    for (const workspace of [b, l, r]) {
      workspace.teams[0]!.rulesetBinding.packageVersion = '1.1.0';
      workspace.plans[0]!.bindingFingerprint = bindingFingerprint(workspace.teams[0]!.rulesetBinding);
    }
    l.plans[0]!.tumbling[0]!.rounds[1]!.entries[0]!.athleteSkillId = null;
    r.athleteSkills[0]!.stability = 4;
    for (const [left, right] of [[l, r], [r, l]] as const) {
      const merged = valid(mergeWorkspace(b, left, right, context));
      expect(merged.teams[0]!.rulesetBinding.packageVersion).toBe('1.1.0');
      expect(merged.plans[0]!.bindingFingerprint).toBe(bindingFingerprint(merged.teams[0]!.rulesetBinding));
      expect(merged.plans[0]!.tumbling[0]!.rounds[1]!.entries[0]!.athleteSkillId).toBeNull();
      expect(merged.athleteSkills[0]!.stability).toBe(4);
      expect(DK_V2.analyze(merged, merged.teams[0]!.id, 'tumbling', merged.plans[0]!.tumbling[0]!.id).discipline).toBe('tumbling');
    }
  });
  it('samtidigt skift fra DK til Regionsrækken og ændret omgang kræver ét valg uden blandet grundlag', () => {
    const { b, l, r } = fixture();
    l.teams[0]!.rulesetBinding = { rulesetId: 'reg', packageVersion: '1.0.0', ageGroup: 'junior', teamType: 'girls' };
    l.plans[0]!.bindingFingerprint = bindingFingerprint(l.teams[0]!.rulesetBinding);
    l.athleteSkills[0]!.reviewRequiredFor = [bindingFingerprint(l.teams[0]!.rulesetBinding)];
    r.plans[0]!.tumbling[0]!.rounds[1]!.entries[0]!.athleteSkillId = null;
    r.athleteSkills[0]!.stability = 4;
    for (const [left, right] of [[l, r], [r, l]] as const) {
      const review = mergeWorkspace(b, left, right, context);
      expect(review.status).toBe('blocked');
      expect(review.conflicts.length).toBeGreaterThan(0);
      const keepDk = valid(mergeWorkspace(b, left, right, context, choose(review, left === l ? 'remote' : 'local')));
      expect(keepDk.teams[0]!.rulesetBinding).toEqual(b.teams[0]!.rulesetBinding);
      expect(keepDk.plans[0]!.bindingFingerprint).toBe(b.plans[0]!.bindingFingerprint);
      expect(keepDk.plans[0]!.tumbling[0]!.rounds[1]!.entries[0]!.athleteSkillId).toBeNull();
      expect(keepDk.athleteSkills[0]!.stability).toBe(4);
      const keepReg = valid(mergeWorkspace(b, left, right, context, choose(review, left === l ? 'local' : 'remote')));
      expect(keepReg.teams[0]!.rulesetBinding.rulesetId).toBe('reg');
      expect(keepReg.plans[0]!.bindingFingerprint).toBe(bindingFingerprint(keepReg.teams[0]!.rulesetBinding));
      expect(keepReg.plans[0]!.tumbling[0]!.rounds[1]!.entries[0]!.athleteSkillId).not.toBeNull();
      // Afledte REG-værdier genberegnes fra den valgte plan; intet REG-tal er gemt.
      const scenarioId = keepReg.plans[0]!.tumbling[0]!.id;
      const analysis = REG_V1.analyze(keepReg, keepReg.teams[0]!.id, 'tumbling', scenarioId);
      expect(analysis.diagnostics.filter((item) => item.code === 'plan-context')).toEqual([]);
      expect(analysis.contributions.some((item) => item.id.startsWith('C-ORDEN'))).toBe(false);
    }
  });
  it('to samtidige domænekommandoer bevarer begge ændringer', () => {
    const { b, environment } = fixture();
    const l = renameTeam(b, b.teams[0]!.id, 'Lokalt hold', environment);
    const r = updateAssessment(
      b,
      b.athleteSkills[0]!.id,
      { stability: 3, assessedAt: '2026-10-27', note: 'Filens note' },
      environment,
    );
    const w = valid(mergeWorkspace(b, l, r, context));
    expect(w.teams[0]!.name).toBe('Lokalt hold');
    expect(w.athleteSkills[0]!.stability).toBe(3);
  });
});

describe('planlagt modtagning i trevejsfletning', () => {
  function spotSetup() {
    const f = fixture();
    const plan = f.b.plans[0]!, scenario = plan.tumbling[0]!;
    const spot = (workspace: Workspace, roundIndex: number, entryIndex: number, grade: 'support' | 'assist' | 'heavy') => {
      const round = workspace.plans[0]!.tumbling[0]!.rounds[roundIndex]!;
      return setPlannedSpot(workspace, plan.id, 'tumbling', scenario.id, round.id, round.entries[entryIndex]!.id, { grade }, f.environment);
    };
    const entry = (workspace: Workspace, roundIndex = 0, entryIndex = 0) => workspace.plans[0]!.tumbling[0]!.rounds[roundIndex]!.entries[entryIndex]!;
    return { ...f, plan, scenario, spot, entry };
  }
  const directions = [['lokal', false], ['fil', true]] as const;

  it.each(directions)('modtagning mod rækkefølgeskift i samme omgang giver ét valg (modtagning %s)', (_side, swap) => {
    const { b, spot, entry } = spotSetup();
    const spotted = spot(b, 0, 0, 'assist');
    const reordered = structuredClone(b);
    reordered.plans[0]!.tumbling[0]!.rounds[0].entries.reverse();
    const [l, r] = swap ? [reordered, spotted] : [spotted, reordered];
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    const kept = valid(mergeWorkspace(b, l, r, context, choose(review, swap ? 'remote' : 'local')));
    expect(entry(kept).plannedSpot?.grade).toBe('assist');
    expect(kept.plans[0]!.tumbling[0]!.rounds[0].entries.map((item) => item.id)).toEqual(b.plans[0]!.tumbling[0]!.rounds[0].entries.map((item) => item.id));
    const moved = valid(mergeWorkspace(b, l, r, context, choose(review, swap ? 'local' : 'remote')));
    expect(moved.plans[0]!.tumbling[0]!.rounds[0].entries.every((item) => item.plannedSpot === null)).toBe(true);
    expect(moved.plans[0]!.tumbling[0]!.rounds[0].entries[0]!.id).toBe(entry(b, 0, 5).id);
  });

  it.each(directions)('modtagninger i forskellige omgange flettes uden valg (lokal først: %s)', (_side, swap) => {
    const { b, spot, entry } = spotSetup();
    const first = spot(b, 0, 0, 'support'), second = spot(b, 1, 2, 'heavy');
    const w = valid(mergeWorkspace(b, swap ? second : first, swap ? first : second, context));
    expect(entry(w, 0, 0).plannedSpot?.grade).toBe('support');
    expect(entry(w, 1, 2).plannedSpot).toMatchObject({ grade: 'heavy', elementIndex: entry(second, 1, 2).plannedSpot!.elementIndex });
  });

  it.each(directions)('to forskellige modtagninger på samme plads kræver valg (%s)', (_side, swap) => {
    const { b, spot, entry } = spotSetup();
    const support = spot(b, 0, 0, 'support'), heavy = spot(b, 0, 0, 'heavy');
    const [l, r] = swap ? [heavy, support] : [support, heavy];
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    expect(review.status).not.toBe('valid');
    expect(entry(valid(mergeWorkspace(b, l, r, context, choose(review, 'local')))).plannedSpot?.grade).toBe(swap ? 'heavy' : 'support');
    expect(entry(valid(mergeWorkspace(b, l, r, context, choose(review, 'remote')))).plannedSpot?.grade).toBe(swap ? 'support' : 'heavy');
  });

  it('ens modtagninger på begge sider giver ingen konflikt', () => {
    const { b, spot, entry } = spotSetup();
    const l = spot(b, 0, 0, 'heavy'), r = spot(b, 0, 0, 'heavy');
    const w = valid(mergeWorkspace(b, l, r, context));
    expect(entry(w).plannedSpot).toEqual(entry(l).plannedSpot);
  });

  it.each(directions)('modtagning mod udskiftet spring giver gyldig kandidat med afledt nulstillet modtagning (%s)', (_side, swap) => {
    const { b, spot, entry, environment, teamA } = spotSetup();
    const registration = b.athleteSkills.find((item) => item.id === entry(b).athleteSkillId)!;
    const old = b.skills.find((skill) => skill.id === registration.skillId)!;
    if (old.discipline !== 'tumbling') throw Error('fixture');
    const replaced = replaceAthleteSkill(b, registration.id, { ...old, id: 'syntetisk-udskiftning', elements: old.elements.map((e) => ({ ...e, twistsHalfTurns: 0, twistDistribution: [] })) }, environment);
    const spotted = spot(b, 0, 0, 'heavy');
    const result = mergeWorkspace(b, swap ? spotted : replaced, swap ? replaced : spotted, context);
    const w = valid(result);
    expect(result.conflicts).toEqual([]);
    const merged = entry(w), mergedRegistration = w.athleteSkills.find((item) => item.id === registration.id)!;
    expect(mergedRegistration.skillId).toBe('syntetisk-udskiftning');
    expect(merged.plannedSpot?.skillId).toBe(old.id);
    expect(plannedSpotState(merged, mergedRegistration)).toBe('reset');
    const analysis = DK_V1.analyze(w, teamA.id, 'tumbling', w.plans[0]!.tumbling[0]!.id);
    const participant = analysis.rounds[0]!.entries.find((item) => item.entry.id === merged.id)!;
    expect(participant.plannedSpot).toBeNull();
    expect(participant.spotD).toEqual(participant.adjustedD);
    expect(analysis.rounds[0]!.plannedExecution.count).toBe(0);
    expect(analysis.rounds[0]!.difficulty).toEqual(analysis.rounds[0]!.unspottedDifficulty);
  });
});

describe('ambitioner i trevejsfletning', () => {
  const limits = { counting: 6, extra: 2 };
  const directions = [['lokal', false], ['fil', true]] as const;
  function ambitionSetup() {
    const f = fixture();
    const plan = f.b.plans[0]!, scenario = plan.trampet[0]!;
    const roundAt = (workspace: Workspace, index = 1) => workspace.plans[0]!.trampet[0]!.rounds[index]!;
    const trampetId = f.b.skills.find((skill) => skill.discipline === 'trampet')!.id;
    const definition = f.b.skills.find((skill) => skill.id === trampetId)!;
    const cleared = setRoundEntries(f.b, plan.id, 'trampet', scenario.id, roundAt(f.b).id, roundAt(f.b).entries.slice(0, 5), limits, f.environment);
    const added = addAmbition(cleared, plan.id, 'trampet', scenario.id, roundAt(f.b).id, definition, 5, limits, f.environment);
    const b = added.workspace, entryId = added.entryId;
    const registration = (workspace: Workspace, athleteIndex: number) =>
      workspace.athleteSkills.find((item) => item.athleteId === workspace.athletes[athleteIndex]!.id && item.skillId === trampetId)!.id;
    const fill = (workspace: Workspace, athleteIndex: number) =>
      fillAmbition(workspace, plan.id, 'trampet', scenario.id, roundAt(b).id, entryId, registration(workspace, athleteIndex), f.environment);
    const entry = (workspace: Workspace) => roundAt(workspace).entries.find((item) => item.id === entryId)!;
    const jump = (id: string): SkillDefinition => ({ ...definition, id, name: 'Syntetisk nyt ambitionsspring', jump: { ...(definition as { jump: object }).jump, twistsHalfTurns: 4, twistDistribution: [4] } } as SkillDefinition);
    const change = (workspace: Workspace, next: SkillDefinition) =>
      changeAmbitionSkill(workspace, plan.id, 'trampet', scenario.id, roundAt(b).id, entryId, next, limits, f.environment);
    return { ...f, b, plan, scenario, roundAt, entryId, fill, entry, registration, jump, change, trampetId };
  }

  it.each(directions)('antalblokke i samme omgang kræver samlet valg (%s)', (_side, swap) => {
    const { b, plan, scenario, roundAt, jump } = ambitionSetup();
    const first = addAmbitions(b, plan.id, 'trampet', scenario.id, roundAt(b).id, jump('blok-a'), 2, 0, limits).workspace;
    const secondJump = jump('blok-b');
    if (secondJump.discipline !== 'trampet') throw Error('fixture');
    secondJump.jump = { ...secondJump.jump, twistsHalfTurns: 6, twistDistribution: [6] };
    const second = addAmbitions(b, plan.id, 'trampet', scenario.id, roundAt(b).id, secondJump, 2, 0, limits).workspace;
    const [local, remote] = swap ? [second, first] : [first, second];
    const review = mergeWorkspace(b, local, remote, context);
    expect(review.conflicts).toHaveLength(1);
    for (const side of ['local', 'remote'] as const) {
      const merged = valid(mergeWorkspace(b, local, remote, context, choose(review, side)));
      expect(roundAt(merged).entries).toEqual(roundAt(side === 'local' ? local : remote).entries);
    }
  });

  it.each(directions)('antalblokke i forskellige omgange flettes uden valg (%s)', (_side, swap) => {
    const { b, plan, scenario, roundAt, jump } = ambitionSetup();
    const first = addAmbitions(b, plan.id, 'trampet', scenario.id, roundAt(b, 0).id, jump('samme-a'), 2, 0, limits).workspace;
    const next = jump('andet-b');
    if (next.discipline !== 'trampet') throw Error('fixture');
    next.jump = { ...next.jump, twistsHalfTurns: 6, twistDistribution: [6] };
    const second = addAmbitions(b, plan.id, 'trampet', scenario.id, roundAt(b, 2).id, next, 2, 0, limits).workspace;
    const merged = valid(mergeWorkspace(b, swap ? second : first, swap ? first : second, context));
    const before = b.skills.length;
    expect(merged.skills).toHaveLength(before + 2);
    expect(roundAt(merged, 0).entries.slice(0, 2).map((entry) => entry.plannedSkillId)).toEqual(['samme-a', 'samme-a']);
    expect(roundAt(merged, 2).entries.slice(0, 2).map((entry) => entry.plannedSkillId)).toEqual(['andet-b', 'andet-b']);
  });

  it.each(directions)('identiske nye definitioner i forskellige omgange kræver identitetsvalg (%s)', (_side, swap) => {
    const { b, plan, scenario, roundAt, jump } = ambitionSetup();
    const first = addAmbitions(b, plan.id, 'trampet', scenario.id, roundAt(b, 0).id, jump('samme-a'), 2, 0, limits).workspace;
    const second = addAmbitions(b, plan.id, 'trampet', scenario.id, roundAt(b, 2).id, jump('samme-b'), 2, 0, limits).workspace;
    const [local, remote] = swap ? [second, first] : [first, second];
    const review = mergeWorkspace(b, local, remote, context);
    expect(review.conflicts).toHaveLength(1);
    expect(review.conflicts[0]!.reason).toContain('Identitet og dens referencer');
    for (const side of ['local', 'remote'] as const) {
      const merged = valid(mergeWorkspace(b, local, remote, context, choose(review, side)));
      expect(merged.skills).toHaveLength(b.skills.length + 1);
      const chosen = side === 'local' ? local : remote;
      const chosenId = chosen.skills.at(-1)!.id;
      expect(merged.skills.at(-1)!.id).toBe(chosenId);
    }
  });

  it.each(directions)('samme ambition besat med forskellige gymnaster giver ét valg (%s)', (_side, swap) => {
    const { b, fill, entry } = ambitionSetup();
    const six = fill(b, 6), seven = fill(b, 7);
    const [l, r] = swap ? [seven, six] : [six, seven];
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    expect(entry(valid(mergeWorkspace(b, l, r, context, choose(review, 'local')))).athleteId).toBe(entry(l).athleteId);
    expect(entry(valid(mergeWorkspace(b, l, r, context, choose(review, 'remote')))).athleteId).toBe(entry(r).athleteId);
  });

  it('samme gymnast på samme ambition på begge sider giver ingen konflikt', () => {
    const { b, fill, entry } = ambitionSetup();
    const w = valid(mergeWorkspace(b, fill(b, 6), fill(b, 6), context));
    expect(entry(w)).toMatchObject({ athleteId: b.athletes[6]!.id, plannedSkillId: null });
  });

  it.each(directions)('skift af spring mod besættelse vælges samlet og giver aldrig en blandet plads (%s)', (_side, swap) => {
    const { b, fill, change, jump, entry } = ambitionSetup();
    const changed = change(b, jump('skill-nyt')), filled = fill(b, 6);
    const [l, r] = swap ? [filled, changed] : [changed, filled];
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    for (const side of ['local', 'remote'] as const) {
      const merged = entry(valid(mergeWorkspace(b, l, r, context, choose(review, side))));
      const wantFilled = (side === 'local') === swap;
      expect(merged).toMatchObject(wantFilled ? { athleteId: b.athletes[6]!.id, plannedSkillId: null } : { athleteId: null, plannedSkillId: 'skill-nyt' });
    }
  });

  it.each(directions)('besættelse mod reserve med samme gymnast kræver valg og kan ikke give dobbelt deltagelse (%s)', (_side, swap) => {
    const { b, plan, scenario, roundAt, fill, registration, entry } = ambitionSetup();
    const filled = fill(b, 6);
    const reserved = setRoundReserves(b, plan.id, 'trampet', scenario.id, roundAt(b).id, [{ id: 'reserve-samme', athleteId: b.athletes[6]!.id, athleteSkillId: registration(b, 6) }]);
    const [l, r] = swap ? [reserved, filled] : [filled, reserved];
    const review = mergeWorkspace(b, l, r, context);
    expect(review.status).not.toBe('valid');
    let validCount = 0;
    for (const side of ['local', 'remote'] as const) {
      const result = mergeWorkspace(b, l, r, context, choose(review, side));
      if (result.status !== 'valid') continue;
      validCount++;
      const round = roundAt(result.candidate);
      const ids = [...round.entries, ...round.reserves].map((item) => item.athleteId).filter((id) => id === b.athletes[6]!.id);
      expect(ids).toHaveLength(1);
      expect(entry(result.candidate).athleteId === null || round.reserves.length === 0).toBe(true);
    }
    expect(validCount).toBe(2);
  });

  it.each(directions)('samme nye spring defineret på begge sider samles, og ambitionen peger på den valgte definition (%s)', (_side, swap) => {
    const { b, change, jump, entry } = ambitionSetup();
    const left = change(b, jump('nyt-venstre')), right = change(b, jump('nyt-hoejre'));
    const [l, r] = swap ? [right, left] : [left, right];
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    for (const side of ['local', 'remote'] as const) {
      const w = valid(mergeWorkspace(b, l, r, context, choose(review, side)));
      expect(w.skills).toHaveLength(b.skills.length + 1);
      expect(w.skills.map((skill) => skill.id)).toContain(entry(w).plannedSkillId);
    }
  });

  it.each(directions)('arkiveret definition mod besættelse kræver ét valg; begge udfald er gyldige og forklarlige (%s)', (_side, swap) => {
    const { b, fill, entry, trampetId, teamA } = ambitionSetup();
    const archived = setArchived(b, 'skills', trampetId, true), filled = fill(b, 6);
    const [l, r] = swap ? [filled, archived] : [archived, filled];
    const review = mergeWorkspace(b, l, r, context);
    expect(review.conflicts).toHaveLength(1);
    const keepArchive = valid(mergeWorkspace(b, l, r, context, choose(review, swap ? 'remote' : 'local')));
    expect(keepArchive.skills.find((skill) => skill.id === trampetId)!.archived).toBe(true);
    expect(entry(keepArchive)).toMatchObject({ athleteId: null, plannedSkillId: trampetId });
    const participant = DK_V1.analyze(keepArchive, teamA.id, 'trampet', keepArchive.plans[0]!.trampet[0]!.id).rounds[1]!.entries.find((item) => item.entry.id === entry(b).id)!;
    expect(participant.diagnostics.map((item) => item.code)).toContain('skill-archived');
    const keepFill = valid(mergeWorkspace(b, l, r, context, choose(review, swap ? 'local' : 'remote')));
    expect(keepFill.skills.find((skill) => skill.id === trampetId)!.archived).toBe(false);
    expect(entry(keepFill).athleteId).toBe(b.athletes[6]!.id);
  });
});

describe('samlet ambitionsoprettelse og fælles godkendelse', () => {
  const limits = { counting: 6, extra: 2 };
  function basis() {
    const fixture = syntheticWorkspace();
    const b = structuredClone(fixture.workspace);
    const source = b.skills.find((skill) => skill.discipline === 'tumbling')!;
    if (source.discipline !== 'tumbling') throw Error('fixture');
    const definition: SkillDefinition = { ...structuredClone(source), id: 'faelles-ny-kaede', name: 'Syntetisk ny kæde', elements: [source.elements[0]!, source.elements[0]!], connection: { kind: 'custom', transitions: ['direct'] }, sharedConnectionApproval: null };
    b.skills.push(definition);
    const plan = b.plans[0]!, scenario = plan.tumbling[0]!;
    const add = (workspace: Workspace, index: number, note: string) => addAmbitions(workspace, plan.id, 'tumbling', scenario.id, scenario.rounds[index]!.id, definition, 2, 0, limits, note, fixture.environment).workspace;
    return { b: validateWorkspace(b), add };
  }
  it.each([false, true])('forskellige omgange samler begge blokke og samme kædegodkendelse (%s)', (swap) => {
    const { b, add } = basis();
    const first = add(b, 0, 'Træner A'), second = add(b, 1, 'Træner B');
    const merged = valid(mergeWorkspace(b, swap ? second : first, swap ? first : second, context));
    expect(merged.plans[0]!.tumbling[0]!.rounds.slice(0, 2).map((round) => round.entries.filter((entry) => entry.plannedSkillId === 'faelles-ny-kaede').length)).toEqual([2, 2]);
    const skill = merged.skills.find((item) => item.id === 'faelles-ny-kaede')!;
    expect(skill.discipline === 'tumbling' && skill.sharedConnectionApproval?.executionIdentity).toBe(skillIdentity(skill));
  });
  it.each([false, true])('samme omgang kræver samlet blokvalg trods ens godkendelse (%s)', (swap) => {
    const { b, add } = basis();
    const first = add(b, 0, 'Træner A'), second = add(b, 0, 'Træner B');
    const review = mergeWorkspace(b, swap ? second : first, swap ? first : second, context);
    expect(review.conflicts).toHaveLength(1);
    expect(review.conflicts[0]!.reason).toContain('samme data forskelligt');
  });
});
