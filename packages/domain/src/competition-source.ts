import { skillIdentity } from './identity';
import type {
  CompetitionAthlete, CompetitionChoices, CompetitionScenario, HistoricalParticipant, HistoricalSpring,
  ReserveEntry, RoundEntry, SkillDefinition, SpringDiscipline, Workspace,
} from './schema';

type SpringDefinition = Exclude<SkillDefinition, { discipline: 'rhythm' }>;
export type CompetitionSpringName = (skill: SpringDefinition) => string;
export type CompetitionSelection = { [Discipline in keyof CompetitionChoices]: string | null };
export interface CompetitionSource {
  roster: CompetitionAthlete[];
  tumbling: CompetitionScenario | null;
  trampet: CompetitionScenario | null;
}

/** Bygger præcis det indhold, som en fastlåsning kan bevare, ud fra den aktuelle kladde. */
export function projectCompetitionSource(
  workspace: Workspace, planId: string, choices: CompetitionSelection,
  springName: CompetitionSpringName = (skill) => skill.name,
): CompetitionSource {
  const plan = workspace.plans.find((item) => item.id === planId);
  if (!plan) throw new Error('Den valgte holdplan findes ikke.');
  const athletes = new Map(workspace.athletes.map((athlete) => [athlete.id, athlete]));
  const registrations = new Map(workspace.athleteSkills.map((registration) => [registration.id, registration]));
  const skills = new Map(workspace.skills.map((skill) => [skill.id, skill]));
  const displayAthlete = ({ id, name, discriminator }: CompetitionAthlete) => ({ id, name, discriminator });

  function participant(id: string): HistoricalParticipant {
    const athlete = athletes.get(id);
    if (!athlete) return { id, name: 'Ukendt gymnast', discriminator: '', status: 'unavailable' };
    const status = athlete.archived ? 'archived' : athlete.teamId === plan!.teamId ? 'active' : 'moved';
    return { ...displayAthlete(athlete), status };
  }

  function springFor(entry: RoundEntry | ReserveEntry, discipline: SpringDiscipline): HistoricalSpring | null {
    const registration = entry.athleteSkillId ? registrations.get(entry.athleteSkillId) : undefined;
    const skillId = 'plannedSkillId' in entry && entry.plannedSkillId ? entry.plannedSkillId : registration?.skillId;
    const skill = skillId ? skills.get(skillId) : undefined;
    if (!skill || skill.discipline !== discipline) return null;
    const status = skill.archived || registration?.archived ? 'unavailable' : 'available';
    let assessment: HistoricalSpring['assessment'] = null;
    if (status === 'available' && registration?.stability && registration.assessedAt) {
      const origin = registration.assessmentOrigin;
      const sourceRegistration = origin.kind === 'inherited' && origin.sourceId ? registrations.get(origin.sourceId) : undefined;
      const source = sourceRegistration ? skills.get(sourceRegistration.skillId) : undefined;
      assessment = {
        stability: registration.stability, assessedAt: registration.assessedAt,
        origin: sourceRegistration && source && source.discipline !== 'rhythm'
          ? { kind: 'inherited', sourceId: sourceRegistration.id, sourceName: springName(source) }
          : { kind: 'own' },
      };
    }
    return {
      id: skill.id, discipline, name: springName(skill), executionIdentity: skillIdentity(skill),
      registrationId: registration?.id ?? null, status, assessment,
    };
  }

  function scenarioFor(discipline: SpringDiscipline): CompetitionScenario | null {
    const scenario = plan![discipline].find((item) => item.id === choices[discipline]);
    if (!scenario) return null;
    const rounds = scenario.rounds.map((round) => ({
      id: round.id,
      entries: round.entries.map((entry) => ({
        id: entry.id, role: entry.role, athlete: entry.athleteId === null ? null : participant(entry.athleteId),
        spring: springFor(entry, discipline),
      })),
      reserves: round.reserves.map((entry) => ({
        id: entry.id, role: 'reserve' as const, athlete: participant(entry.athleteId),
        spring: springFor(entry, discipline),
      })),
    }));
    return { id: scenario.id, name: scenario.name, discipline, rounds: [rounds[0]!, rounds[1]!, rounds[2]!] };
  }

  return {
    roster: workspace.athletes.filter((athlete) => !athlete.archived && athlete.teamId === plan.teamId).map(displayAthlete),
    tumbling: scenarioFor('tumbling'), trampet: scenarioFor('trampet'),
  };
}
