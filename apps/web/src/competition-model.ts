import { projectCompetitionSource } from '@teamgym/domain';
import type {
  Competition, CompetitionScenario, CompetitionSelection, CompetitionSpringName, HistoricalSpring,
  Workspace,
} from '@teamgym/domain';

export const springDisciplines = ['tumbling', 'trampet'] as const;
export const disciplineNames = { tumbling: 'Bane', trampet: 'Trampet' };
export const competitionRoles = { counting: 'Tællende', extra: 'Ekstra', reserve: 'Reserve' };
export const participantStatuses = {
  moved: 'Gymnasten er flyttet fra holdet', archived: 'Gymnasten er arkiveret', unavailable: 'Gymnasten er utilgængelig',
};
export type CompetitionPlace = CompetitionScenario['rounds'][number]['entries'][number] |
  CompetitionScenario['rounds'][number]['reserves'][number];
export type CompetitionSort = 'performance' | 'safety';

export function safetyText(spring: HistoricalSpring | null) {
  if (!spring) return 'Spring mangler';
  if (spring.status === 'unavailable') return 'Spring utilgængeligt';
  return spring.assessment ? `Sikkerhed ${spring.assessment.stability} af 5` : 'Ikke vurderet';
}

export function isLowSafety(spring: HistoricalSpring | null) {
  return spring?.status === 'available' && (spring.assessment?.stability === 1 || spring.assessment?.stability === 2);
}

export function formatCompetitionDate(date: string) {
  return new Intl.DateTimeFormat('da-DK', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}

export function sortCompetitions(competitions: Competition[]) {
  return competitions.toSorted((a, b) => (b.date ?? '').localeCompare(a.date ?? '') ||
    a.name.localeCompare(b.name, 'da') || a.id.localeCompare(b.id));
}

export function projectCompetitionOverview(
  workspace: Workspace, planId: string, selection: CompetitionSelection | Competition, springName?: CompetitionSpringName,
) {
  const source = 'status' in selection && selection.status === 'locked' ? selection.snapshot
    : projectCompetitionSource(workspace, planId, 'status' in selection ? selection.choices : selection, springName);
  return summarizeCompetition(source);
}

export function summarizeCompetition(source: ReturnType<typeof projectCompetitionSource>) {
  const rounds = springDisciplines.flatMap((discipline) => [0, 1, 2].map((index) => {
    const round = source[discipline]?.rounds[index] ?? null;
    const placements = new Map<string, CompetitionPlace>();
    for (const place of [...round?.entries ?? [], ...round?.reserves ?? []]) {
      if (place.athlete?.status === 'active') placements.set(place.athlete.id, place);
    }
    return { discipline, number: index + 1, round, placements };
  }));
  const nameCount = new Map<string, number>();
  const discriminatorCount = new Map<string, number>();
  for (const athlete of source.roster) {
    const name = athlete.name.toLocaleLowerCase('da');
    const pair = `${name}\u0000${athlete.discriminator.toLocaleLowerCase('da')}`;
    nameCount.set(name, (nameCount.get(name) ?? 0) + 1);
    discriminatorCount.set(pair, (discriminatorCount.get(pair) ?? 0) + 1);
  }
  const rows = source.roster.map((athlete) => {
    const name = athlete.name.toLocaleLowerCase('da');
    const pair = `${name}\u0000${athlete.discriminator.toLocaleLowerCase('da')}`;
    const distinguish = (nameCount.get(name) ?? 0) > 1 && (!athlete.discriminator || (discriminatorCount.get(pair) ?? 0) > 1);
    const discriminator = [athlete.discriminator, distinguish ? athlete.id : ''].filter(Boolean).join(' · ');
    const places = rounds.map(({ placements }) => placements.get(athlete.id) ?? null);
    const performing = places.filter((place) => place && place.role !== 'reserve');
    return {
      ...athlete, discriminator, places, performance: performing.length,
      safety: performing.filter((place) => isLowSafety(place!.spring)).length,
    };
  });
  return { source, rounds, rows, complete: !!source.tumbling && !!source.trampet };
}

export type CompetitionOverviewModel = ReturnType<typeof summarizeCompetition>;
export type CompetitionRow = CompetitionOverviewModel['rows'][number];

export function sortCompetitionRows(rows: CompetitionRow[], sort: CompetitionSort) {
  return rows.toSorted((a, b) => b[sort] - a[sort] ||
    a.name.localeCompare(b.name, 'da') || a.discriminator.localeCompare(b.discriminator, 'da') || a.id.localeCompare(b.id));
}
