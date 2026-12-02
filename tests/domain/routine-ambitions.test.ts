import { describe, expect, it } from 'vitest';
import {
  addAmbition, addAmbitions, changeAmbitionSkill, duplicateScenario, fillAmbition, insertReserve, migrateWorkspace, moveRoundFirst, registerAthleteSkill,
  roundApparatus, roundStability, serializeWorkspace, setArchived, setPlannedSpot, setRoundEntries, setRoundReserves, switchRoundApparatus, validateWorkspace, workspacePayload,
} from '@teamgym/domain';
import type { SkillDefinition, Workspace } from '@teamgym/domain';
import v1 from '../../examples/arbejdsrum-v1.json';
import v2 from '../../examples/arbejdsrum-v2.json';
import v3 from '../../examples/arbejdsrum-v3.json';
import v4 from '../../examples/arbejdsrum-v4.json';
import { limits, salto, syntheticWorkspace, trampetSkill } from '../fixtures/synthetic-workspace';

const newJump: Extract<SkillDefinition, { discipline: 'trampet' }> = { id: 'skill-ny-ambition', name: 'Syntetisk ambitionsspring', archived: false, discipline: 'trampet', jump: { ...salto, apparatus: 'trampet', twistsHalfTurns: 4, twistDistribution: [4] } };
const pegasus = { ...newJump, id: 'skill-test-pegasus', jump: { ...newJump.jump, apparatus: 'pegasus' as const } };

function setup() {
  const base = syntheticWorkspace();
  const plan = base.workspace.plans[0]!;
  const scenario = plan.trampet[0]!;
  const round = scenario.rounds[1]!;
  const at = (workspace: Workspace) => workspace.plans[0]!.trampet[0]!.rounds[1]!;
  // Ryd én tællende plads, så der er plads til en ambition.
  const workspace = setRoundEntries(base.workspace, plan.id, 'trampet', scenario.id, round.id, round.entries.slice(0, 5), limits, base.environment);
  const add = (current: Workspace, definition: SkillDefinition = trampetSkill, position = 5) =>
    addAmbition(current, plan.id, 'trampet', scenario.id, round.id, definition, position, limits, base.environment);
  const fill = (current: Workspace, entryId: string, registrationId: string) => fillAmbition(current, plan.id, 'trampet', scenario.id, round.id, entryId, registrationId, base.environment);
  const registrationOf = (current: Workspace, athleteIndex: number, skillId = trampetSkill.id) =>
    current.athleteSkills.find((item) => item.athleteId === current.athletes[athleteIndex]!.id && item.skillId === skillId)!.id;
  return { ...base, workspace, plan, scenario, round, at, add, fill, registrationOf };
}

describe('ambitioner i arbejdsrummet', () => {
  it('afleder typen fra ekstra pladser og ambitioner og læser en gammel blanding uden omskrivning', () => {
    const s = setup();
    const { workspace, entryId } = s.add(s.workspace);
    const entries = s.at(workspace).entries;
    expect(roundApparatus(workspace, []).type).toBeNull();
    expect(roundApparatus(workspace, entries).type).toBe('trampet');
    const legacy = structuredClone(workspace);
    legacy.skills.push(pegasus);
    const extra = s.at(legacy).entries.find((entry) => entry.id === entryId)!;
    Object.assign(extra, { role: 'extra', plannedSkillId: pegasus.id });
    const restored = validateWorkspace(JSON.parse(serializeWorkspace(legacy)));
    expect(serializeWorkspace(restored)).toBe(serializeWorkspace(legacy));
    const mixed = roundApparatus(restored, s.at(restored).entries);
    expect(mixed.type).toBe('mixed');
    expect(mixed.placements.get(entryId)).toBe('pegasus');
    const repaired = setRoundEntries(restored, s.plan.id, 'trampet', s.scenario.id, s.round.id, s.at(restored).entries.filter((entry) => entry.id !== entryId), limits, s.environment);
    expect(roundApparatus(repaired, s.at(repaired).entries).type).toBe('trampet');
  });

  it('afviser blandede ændringer atomisk fra pladser, ambitioner, besættelse og reserve', () => {
    const s = setup();
    const registered = registerAthleteSkill(s.workspace, s.workspace.athletes[6]!.id, pegasus, s.environment);
    const { workspace, entryId } = s.add(registered.workspace);
    const target = s.at(workspace).entries[0]!;
    const reserve = { id: 'reserve-pegasus', athleteId: workspace.athletes[6]!.id, athleteSkillId: registered.athleteSkillId };
    const withReserve = setRoundReserves(workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, [reserve], s.environment);
    const before = serializeWorkspace(withReserve);
    expect(() => setRoundEntries(workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, [...s.at(workspace).entries, reserve], limits, s.environment)).toThrow(/Skift redskab/);
    expect(() => s.add(s.workspace, pegasus)).toThrow(/Skift redskab/);
    expect(s.workspace.skills.some((skill) => skill.id === pegasus.id)).toBe(false);
    expect(() => changeAmbitionSkill(workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, entryId, pegasus, limits, s.environment)).toThrow(/Skift redskab/);
    expect(() => fillAmbition(workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, entryId, registered.athleteSkillId, { ...s.environment, springIdentity: () => 'fælles' })).toThrow(/Skift redskab/);
    expect(() => insertReserve(withReserve, s.plan.id, 'trampet', s.scenario.id, s.round.id, reserve.id, target.id, workspacePayload(withReserve), limits, s.environment)).toThrow(/Skift redskab/);
    expect(serializeWorkspace(withReserve)).toBe(before);
    const inserted = insertReserve(withReserve, s.plan.id, 'trampet', s.scenario.id, s.round.id, reserve.id, target.id, workspacePayload(withReserve), limits, s.environment, { athleteSkillId: null });
    expect(s.at(inserted).entries[0]).toMatchObject({ id: target.id, athleteId: reserve.athleteId, athleteSkillId: null });
  });

  it('forhåndsviser og bekræfter redskabsskift med eksplicitte valg og frisk basis', () => {
    const s = setup();
    const withAmbition = s.add(s.workspace);
    const first = s.at(withAmbition.workspace).entries[0]!;
    const registered = registerAthleteSkill(withAmbition.workspace, first.athleteId!, pegasus, s.environment);
    const workspace = setPlannedSpot(registered.workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, first.id, { grade: 'support' }, s.environment);
    const before = serializeWorkspace(workspace);
    const entries = s.at(workspace).entries;
    const basis = workspacePayload(workspace);
    const choices = Object.fromEntries(entries.map((entry) => [entry.id, entry.athleteId === null ? { kind: 'remove-ambition' as const } : entry.id === first.id ? { kind: 'registration' as const, registrationId: registered.athleteSkillId } : { kind: 'later' as const }]));
    const apply = (current: Workspace, selected: Parameters<typeof switchRoundApparatus>[5] = choices) =>
      switchRoundApparatus(current, s.plan.id, s.scenario.id, s.round.id, 'pegasus', selected, basis, s.environment);
    expect(() => apply(workspace, {})).toThrow(/hver berørt plads/);
    const preview = apply(workspace);
    expect(serializeWorkspace(workspace)).toBe(before);
    expect(s.at(preview).entries.map(({ id, athleteId, role }) => ({ id, athleteId, role }))).toEqual(entries.filter((entry) => entry.athleteId !== null).map(({ id, athleteId, role }) => ({ id, athleteId, role })));
    expect(s.at(preview).entries[0]).toMatchObject({ athleteSkillId: registered.athleteSkillId, plannedSpot: null });
    expect(s.at(preview).reserves).toEqual(s.at(workspace).reserves);
    expect(preview.plans[0]!.trampet[0]!.rounds[0]).toEqual(workspace.plans[0]!.trampet[0]!.rounds[0]);
    expect(apply(workspace)).toEqual(preview);
    const replacement = { ...pegasus, id: 'test-ny-pegasus', jump: { ...pegasus.jump, twistsHalfTurns: 6, twistDistribution: [6] } };
    const retained = apply(workspace, { ...choices, [withAmbition.entryId]: { kind: 'ambition', definition: replacement } });
    expect(s.at(retained).entries.at(-1)).toMatchObject({ id: withAmbition.entryId, plannedSkillId: replacement.id });
    expect(retained.skills).toContainEqual(replacement);
    expect(serializeWorkspace(workspace)).toBe(before);
    const changed = structuredClone(workspace);
    changed.teams[0]!.name = 'Ændret testhold';
    expect(() => apply(changed)).toThrow(/Data er ændret/);
  });
  it('opretter 2 + 2 + 2 og 3 + 3 som atomiske blokke med selvstændige plads-id’er', () => {
    const s = setup();
    const empty = setRoundEntries(s.workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, [], limits, s.environment);
    const second: SkillDefinition = { ...newJump, id: 'syntetisk-anden', jump: { ...newJump.jump, twistsHalfTurns: 6, twistDistribution: [6] } };
    const third: SkillDefinition = { ...newJump, id: 'syntetisk-tredje', jump: { ...newJump.jump, twistsHalfTurns: 8, twistDistribution: [8] } };
    for (const counts of [[2, 2, 2], [3, 3]]) {
      let current = empty;
      const definitions = [newJump, second, third];
      const blocks: string[][] = [];
      for (const [index, count] of counts.entries()) {
        const result = addAmbitions(current, s.plan.id, 'trampet', s.scenario.id, s.round.id, definitions[index]!, count!, s.at(current).entries.length, limits, null, s.environment);
        current = result.workspace;
        blocks.push(result.entryIds);
      }
      const entries = s.at(current).entries;
      expect(entries.map((item) => item.id)).toEqual(blocks.flat());
      expect(new Set(entries.map((item) => item.id)).size).toBe(6);
      expect(entries.map((item) => item.plannedSkillId)).toEqual(counts.flatMap((count, index) => Array(count).fill(definitions[index]!.id)));
      expect(entries.every((item) => item.athleteId === null && item.athleteSkillId === null && item.plannedSpot === null)).toBe(true);
      expect(current.plans[0]!.tumbling).toEqual(empty.plans[0]!.tumbling);
    }
    const before = serializeWorkspace(empty);
    expect(() => addAmbitions(empty, s.plan.id, 'trampet', s.scenario.id, s.round.id, newJump, 9, 0, limits, null, s.environment)).toThrow();
    expect(serializeWorkspace(empty)).toBe(before);
    expect(empty.skills.find((item) => item.id === newJump.id)).toBeUndefined();
    const beforeExisting = s.at(s.workspace).entries.map((item) => item.id);
    const withOne = addAmbitions(s.workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, newJump, 1, beforeExisting.length, limits, null, s.environment).workspace;
    expect(s.at(withOne).entries.slice(0, beforeExisting.length).map((item) => item.id)).toEqual(beforeExisting);
    expect(() => addAmbitions(s.workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, newJump, 4, beforeExisting.length, limits, null, s.environment)).toThrow();
    // Rollen følger positionen: sidst tilføjede tæller, og de første ud over seks bliver ekstra.
    const appended = addAmbitions(s.workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, newJump, 3, beforeExisting.length, limits, null, s.environment).workspace;
    expect(s.at(appended).entries.map((item) => item.role)).toEqual(['extra', 'extra', ...Array(6).fill('counting')]);
    expect(s.at(appended).entries.slice(0, 2).map((item) => item.id)).toEqual(beforeExisting.slice(0, 2));
    const extras = addAmbitions(s.workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, newJump, 2, 0, limits, null, s.environment).workspace;
    expect(s.at(extras).entries.map((item) => item.role)).toEqual(['extra', ...Array(6).fill('counting')]);
  });
  it('validering afviser ambitioner med registrering, modtagning, ukendt eller forkert spring og reserver uden gymnast', () => {
    const s = setup();
    const { workspace, entryId } = s.add(s.workspace);
    type Loose = Record<string, unknown>;
    const roundOf = (copy: Workspace) => copy.plans[0]!.trampet[0]!.rounds[1]! as unknown as { entries: Loose[]; reserves: Loose[] };
    const mutate = (change: (copy: Workspace) => void) => {
      const copy = structuredClone(workspace);
      change(copy);
      return () => validateWorkspace(copy);
    };
    const ambition = (copy: Workspace) => roundOf(copy).entries.find((item) => item.id === entryId)!;
    expect(() => validateWorkspace(structuredClone(workspace))).not.toThrow();
    expect(mutate((copy) => { ambition(copy).athleteSkillId = s.registrationOf(workspace, 6); })).toThrow();
    expect(mutate((copy) => { ambition(copy).plannedSpot = { grade: 'heavy', elementIndex: null }; })).toThrow();
    expect(mutate((copy) => { ambition(copy).plannedSkillId = 'ukendt-spring'; })).toThrow();
    expect(mutate((copy) => { ambition(copy).plannedSkillId = 'skill-tumbling'; })).toThrow();
    expect(mutate((copy) => { ambition(copy).plannedSkillId = null; })).toThrow();
    expect(mutate((copy) => { roundOf(copy).reserves.push({ id: 'reserve-uden', athleteId: null, athleteSkillId: null }); })).toThrow();
  });

  it('migrering af format 1-4 bevarer id\'er og tilføjer plannedSkillId: null; forkert versionsmærkning afvises', () => {
    for (const example of [v1, v2, v3, v4]) {
      const migrated = migrateWorkspace(structuredClone(example));
      expect(migrated.schemaVersion).toBe(8);
      const entries = migrated.plans.flatMap((plan) => [...plan.tumbling, ...plan.trampet].flatMap((scenario) => scenario.rounds.flatMap((round) => round.entries)));
      expect(entries.every((entry) => entry.plannedSkillId === null && entry.athleteId !== null)).toBe(true);
      expect(migrated.athletes.map((item) => item.id)).toEqual((example as { athletes: { id: string }[] }).athletes.map((item) => item.id));
    }
    expect(() => migrateWorkspace({ ...v4, schemaVersion: 7 })).toThrow();
  });

  it('addAmbition genbruger en definition med samme identitet, opretter ellers én og overholder grænserne', () => {
    const s = setup();
    const skills = s.workspace.skills.length;
    const reused = s.add(s.workspace, { ...trampetSkill, id: 'kopi-fra-katalog', name: 'Andet navn' });
    const entry = s.at(reused.workspace).entries.find((item) => item.id === reused.entryId)!;
    expect(entry).toMatchObject({ athleteId: null, athleteSkillId: null, plannedSpot: null, plannedSkillId: trampetSkill.id, role: 'counting' });
    expect(reused.workspace.skills).toHaveLength(skills);
    const created = s.add(s.workspace, newJump);
    expect(created.workspace.skills.map((item) => item.id)).toContain(newJump.id);
    const extra = s.add(reused.workspace, trampetSkill, 0);
    expect(s.at(extra.workspace).entries[0]).toMatchObject({ id: extra.entryId, role: 'extra' });
    const full = s.add(extra.workspace).workspace;
    expect(() => s.add(full)).toThrow('højst 2 ekstra');
  });

  it('afviser et spring, hvis den præcise definition er arkiveret', () => {
    const s = setup();
    const archived = setArchived(s.workspace, 'skills', trampetSkill.id, true, s.environment);
    expect(() => s.add(archived)).toThrow(/fjernet fra kartoteket/);
  });

  it('changeAmbitionSkill skifter spring og rolle, men aldrig på en besat plads', () => {
    const s = setup();
    const { workspace, entryId } = s.add(s.workspace);
    const changed = changeAmbitionSkill(workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, entryId, newJump, limits, s.environment);
    expect(s.at(changed).entries.find((item) => item.id === entryId)!.plannedSkillId).toBe(newJump.id);
    const filledId = s.at(workspace).entries[0]!.id;
    expect(() => changeAmbitionSkill(workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, filledId, newJump, limits, s.environment)).toThrow(/besat/);
  });

  it('fillAmbition bevarer id, rolle og position og fjerner det planlagte spring', () => {
    const s = setup();
    const { workspace, entryId } = s.add(s.workspace, trampetSkill, 2);
    const filled = s.fill(workspace, entryId, s.registrationOf(workspace, 6));
    const entries = s.at(filled).entries;
    expect(entries[2]).toEqual({ id: entryId, athleteId: filled.athletes[6]!.id, athleteSkillId: s.registrationOf(workspace, 6), role: 'counting', plannedSpot: null, plannedSkillId: null });
    expect(() => s.fill(filled, entryId, s.registrationOf(workspace, 7))).toThrow(/besat/);
  });

  it('fillAmbition afviser forkert spring, gymnast i omgangen eller reserverne og arkiveret gymnast', () => {
    const s = setup();
    const { workspace, entryId } = s.add(s.workspace);
    const other = registerAthleteSkill(workspace, workspace.athletes[6]!.id, newJump, s.environment);
    expect(() => s.fill(other.workspace, entryId, other.athleteSkillId)).toThrow(/ikke ambitionens spring/);
    expect(() => s.fill(workspace, entryId, s.registrationOf(workspace, 0))).toThrow(/allerede med/);
    const withReserve = setRoundReserves(workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, [{ id: 'reserve-1', athleteId: workspace.athletes[6]!.id, athleteSkillId: s.registrationOf(workspace, 6) }], s.environment);
    expect(() => s.fill(withReserve, entryId, s.registrationOf(workspace, 6))).toThrow(/allerede med/);
    const archived = setArchived(workspace, 'athletes', workspace.athletes[7]!.id, true, s.environment);
    expect(() => s.fill(archived, entryId, s.registrationOf(workspace, 7))).toThrow();
  });

  it('setRoundEntries kan ikke omdanne en plads mellem ambition og besat', () => {
    const s = setup();
    const { workspace, entryId } = s.add(s.workspace);
    const entries = s.at(workspace).entries;
    const set = (next: typeof entries) => () => setRoundEntries(workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, next, limits, s.environment);
    expect(set(entries.map((entry) => entry.id === entryId ? { ...entry, athleteId: workspace.athletes[6]!.id, athleteSkillId: s.registrationOf(workspace, 6), plannedSkillId: null } : entry))).toThrow();
    expect(set(entries.map((entry, index) => index === 0 ? { ...entry, athleteId: null, athleteSkillId: null, plannedSkillId: trampetSkill.id } : entry))).toThrow();
    expect(set([entries[5]!, ...entries.slice(0, 5)])).not.toThrow();
  });

  it('modtagning og reserveindsættelse afviser ambitioner', () => {
    const s = setup();
    const { workspace, entryId } = s.add(s.workspace);
    expect(() => setPlannedSpot(workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, entryId, { grade: 'heavy' }, s.environment)).toThrow();
    const withReserve = setRoundReserves(workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, [{ id: 'reserve-1', athleteId: workspace.athletes[6]!.id, athleteSkillId: s.registrationOf(workspace, 6) }], s.environment);
    expect(() => insertReserve(withReserve, s.plan.id, 'trampet', s.scenario.id, s.round.id, 'reserve-1', entryId, workspacePayload(withReserve), limits, s.environment)).toThrow();
  });

  it('kopiering af scenarie og flytning af omgang bevarer ambitioner', () => {
    const s = setup();
    const { workspace, entryId } = s.add(s.workspace);
    const copied = duplicateScenario(workspace, s.plan.id, 'trampet', s.scenario.id, 'Kopi', s.environment);
    const copy = copied.plans[0]!.trampet.at(-1)!;
    expect(copy.rounds[1]!.entries.filter((entry) => entry.athleteId === null)).toEqual([expect.objectContaining({ plannedSkillId: trampetSkill.id })]);
    expect(copy.rounds[1]!.entries.some((entry) => entry.id === entryId)).toBe(false);
    const moved = moveRoundFirst(workspace, s.plan.id, 'trampet', s.scenario.id, s.round.id, s.environment);
    expect(moved.plans[0]!.trampet[0]!.rounds[0]!.entries.find((entry) => entry.id === entryId)).toMatchObject({ athleteId: null, plannedSkillId: trampetSkill.id });
    expect(serializeWorkspace(validateWorkspace(JSON.parse(serializeWorkspace(moved))))).toBe(serializeWorkspace(moved));
  });

  it('sikkerheden tæller ambitionen som ubesat', () => {
    const s = setup();
    const { workspace } = s.add(s.workspace);
    const stability = roundStability(workspace, s.at(workspace).entries, limits, s.workspace.teams[0]!.id).counting;
    expect(stability).toMatchObject({ requiredCount: 6, filledCount: 5, complete: false });
  });
});
