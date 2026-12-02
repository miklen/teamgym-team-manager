import { createScenario, moveAthlete, renameScenario, setOwnAssessment, validateWorkspace } from '@teamgym/domain';
import { syntheticWorkspace, trampetSkill, tumblingSkill } from './synthetic-workspace';

export function competitionWorkspace() {
  const fixture = syntheticWorkspace();
  const { planId, athleteA, athleteB, teamB, environment } = fixture;
  const initial = fixture.workspace.plans[0]!;
  const choices = { tumbling: initial.tumbling[0]!.id, trampet: initial.trampet[0]!.id };
  let workspace = renameScenario(fixture.workspace, planId, 'tumbling', choices.tumbling, 'Bane A', environment);
  workspace = renameScenario(workspace, planId, 'trampet', choices.trampet, 'Trampet A', environment);
  workspace = createScenario(workspace, planId, 'tumbling', choices.tumbling, 'Bane B', environment);
  workspace = createScenario(workspace, planId, 'trampet', choices.trampet, 'Trampet B', environment);
  const firstBane = workspace.plans[0]!.tumbling[0]!;
  const firstTrampet = workspace.plans[0]!.trampet[0]!;
  const registration = (athleteId: string, skillId: string) =>
    workspace.athleteSkills.find((item) => item.athleteId === athleteId && item.skillId === skillId)!;
  const low = registration(athleteA.id, tumblingSkill.id).id;
  const lowReserve = registration(athleteA.id, trampetSkill.id).id;
  const reserve = workspace.athletes[6]!;
  const absent = workspace.athletes[7]!;
  const moved = workspace.athletes[5]!;
  const unassessed = workspace.athletes[2]!;
  const unavailable = workspace.athletes[3]!;
  const modified = (round: typeof firstBane.rounds[number], count: number) => round.entries.slice(0, count);
  firstBane.rounds[0].entries = modified(firstBane.rounds[0], 6);
  firstBane.rounds[1].entries = modified(firstBane.rounds[1], 3);
  firstBane.rounds[1].entries[0]!.role = 'extra';
  firstBane.rounds[2].entries = firstBane.rounds[2].entries.filter((place) => place.athleteId === athleteB.id);
  firstBane.rounds[2].entries.push({ id: 'competition-ambition', athleteId: null, athleteSkillId: null,
    role: 'counting', plannedSpot: null, plannedSkillId: tumblingSkill.id });
  firstBane.rounds[2].reserves.push({ id: 'competition-reserve', athleteId: reserve.id, athleteSkillId: null });
  firstTrampet.rounds[0].entries = modified(firstTrampet.rounds[0], 4).slice(1);
  firstTrampet.rounds[0].reserves.push({ id: 'competition-low-reserve', athleteId: athleteA.id, athleteSkillId: lowReserve });
  firstTrampet.rounds[1].entries = modified(firstTrampet.rounds[1], 2);
  firstTrampet.rounds[1].entries[0]!.athleteSkillId = null;
  firstTrampet.rounds[2].entries = [];
  registration(unavailable.id, trampetSkill.id).archived = true;
  workspace = setOwnAssessment(workspace, low, { stability: 2, assessedAt: '2026-10-25', note: '' }, environment);
  workspace = setOwnAssessment(workspace, registration(unassessed.id, trampetSkill.id).id, { stability: null, assessedAt: null, note: '' }, environment);
  workspace = moveAthlete(workspace, moved.id, teamB.id, environment);
  return { ...fixture, workspace: validateWorkspace(workspace), choices, low, reserve, absent, moved, unassessed, unavailable };
}
