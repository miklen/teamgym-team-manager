import { z } from 'zod';
import { needsTwistDistribution } from './twist';
import { canonicalJson } from './identity';

export const CURRENT_SCHEMA_VERSION = 8;
export const WORKSPACE_FORMAT = 'teamgym-team-manager';
export const idSchema = z.string().min(1).max(200).regex(/^[\w:.-]+$/);
const nameSchema = z.string().min(1).max(200).refine((value) => value.trim().length > 0);
const timestampSchema = z.iso.datetime({ offset: true });
export const dateSchema = z.iso.date().refine((value) => {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
});
export const stabilitySchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);
export type Stability = z.infer<typeof stabilitySchema>;

export const rulesetBindingSchema = z.strictObject({
  rulesetId: idSchema,
  packageVersion: z.string().min(1).max(80),
  ageGroup: z.string().min(1).max(80),
  teamType: z.string().min(1).max(80),
});
export type RulesetBinding = z.infer<typeof rulesetBindingSchema>;

export const elementExecutionSchema = z.strictObject({
  family: idSchema,
  direction: z.enum(['forward', 'backward', 'sideways']),
  rotationQuarterTurns: z.number().int().min(0).max(32),
  bodyPositions: z.array(z.enum(['tuck', 'pike', 'straight'])).min(1).max(8),
  twistsHalfTurns: z.number().int().min(0).max(100),
  twistDistribution: z.array(z.number().int().min(0).max(100)).max(8),
  apparatus: z.enum(['floor', 'trampet', 'pegasus']),
  takeoff: z.enum(['one-foot', 'two-feet', 'hands']),
  landing: z.enum(['feet', 'hands', 'seated', 'other']),
  variant: z.record(z.string(), z.union([z.string(), z.number().finite(), z.boolean()])),
}).superRefine((element, context) => {
  if (element.twistDistribution.length && element.twistDistribution.reduce((sum, value) => sum + value, 0) !== element.twistsHalfTurns) {
    context.addIssue({ code: 'custom', message: 'Skruefordeling skal svare til samlet skrueantal.', path: ['twistDistribution'] });
  }
});
export type ElementExecution = z.infer<typeof elementExecutionSchema>;

const skillFields = { id: idSchema, name: nameSchema, archived: z.boolean() };
export const sharedConnectionApprovalSchema = z.strictObject({
  executionIdentity: z.string().min(1),
  approvedAt: timestampSchema,
  note: z.string().min(1).max(2000),
});
const tumblingSkillV5Schema = z.strictObject({
  ...skillFields,
  discipline: z.literal('tumbling'),
  elements: z.array(elementExecutionSchema).min(1).max(30),
  connection: z.strictObject({ kind: z.enum(['standard', 'custom']), transitions: z.array(z.string().min(1).max(200)).max(29) }),
});
export const skillDefinitionV5Schema = z.discriminatedUnion('discipline', [
  tumblingSkillV5Schema,
  z.strictObject({ ...skillFields, discipline: z.literal('trampet'), jump: elementExecutionSchema }),
  z.strictObject({ ...skillFields, discipline: z.literal('rhythm'), momentId: idSchema,
    variant: z.record(z.string(), z.union([z.string(), z.number().finite(), z.boolean()])) }),
]);
const skillDefinitionUnion = z.discriminatedUnion('discipline', [
  z.strictObject({
    ...skillFields,
    discipline: z.literal('tumbling'),
    elements: z.array(elementExecutionSchema).min(1).max(30),
    connection: z.strictObject({ kind: z.enum(['standard', 'custom']), transitions: z.array(z.string().min(1).max(200)).max(29) }),
    sharedConnectionApproval: sharedConnectionApprovalSchema.nullable(),
  }),
  z.strictObject({ ...skillFields, discipline: z.literal('trampet'), jump: elementExecutionSchema }),
  z.strictObject({
    ...skillFields,
    discipline: z.literal('rhythm'),
    momentId: idSchema,
    variant: z.record(z.string(), z.union([z.string(), z.number().finite(), z.boolean()])),
  }),
]);
type SkillDefinitionShape = z.infer<typeof skillDefinitionUnion>;
function checkTransitions(skill: SkillDefinitionShape, context: z.RefinementCtx) {
  if (skill.discipline === 'tumbling' && skill.connection.transitions.length !== skill.elements.length - 1) {
    context.addIssue({ code: 'custom', message: 'Hver elementovergang skal være beskrevet.', path: ['connection', 'transitions'] });
  }
}
/** Format 6 tillod flersaltoer med skrue uden fordeling; migreringen til format 7 afklarer dem. */
export const skillDefinitionV6Schema = skillDefinitionUnion.superRefine(checkTransitions);
export const skillDefinitionSchema = skillDefinitionUnion.superRefine((skill, context) => {
  checkTransitions(skill, context);
  if (skill.discipline === 'rhythm') return;
  const elements = skill.discipline === 'trampet' ? [skill.jump] : skill.elements;
  elements.forEach((element, index) => {
    if (needsTwistDistribution(element))
      context.addIssue({ code: 'custom', message: 'Vælg hvor skruen sker i hver salto.',
        path: skill.discipline === 'trampet' ? ['jump', 'twistDistribution'] : ['elements', index, 'twistDistribution'] });
  });
});
export type SkillDefinition = z.infer<typeof skillDefinitionSchema>;
export type Discipline = SkillDefinition['discipline'];
export type SpringDiscipline = Exclude<Discipline, 'rhythm'>;

export const teamSchema = z.strictObject({ id: idSchema, name: nameSchema, archived: z.boolean(), rulesetBinding: rulesetBindingSchema });
export const athleteSchema = z.strictObject({
  id: idSchema, name: nameSchema, discriminator: z.string().max(160), teamId: idSchema.nullable(), archived: z.boolean(),
  mixCategory: z.enum(['girl', 'boy']).nullable(),
});
export const athleteSkillV1Schema = z.strictObject({
  id: idSchema, athleteId: idSchema, skillId: idSchema, archived: z.boolean(), stability: stabilitySchema.nullable(),
  assessedAt: dateSchema.nullable(), updatedAt: timestampSchema, note: z.string().max(2000),
  connectionConfirmation: z.strictObject({ executionIdentity: z.string().min(1), confirmedAt: timestampSchema, note: z.string().min(1).max(2000) }).nullable(),
  reviewRequiredFor: z.array(z.string().min(1)).max(100),
}).superRefine((registration, context) => {
  if ((registration.stability === null) !== (registration.assessedAt === null)) {
    context.addIssue({ code: 'custom', message: 'En stabilitetsvurdering skal have vurderingsdato; ikke vurderet har ingen vurderingsdato.', path: ['assessedAt'] });
  }
});
export const roundEntryV3Schema = z.strictObject({ id: idSchema, athleteId: idSchema, athleteSkillId: idSchema.nullable(), role: z.enum(['counting', 'extra']) });
export const spotGradeSchema = z.enum(['support', 'assist', 'heavy']);
export type SpotGrade = z.infer<typeof spotGradeSchema>;
/** Planlagt modtagning er en trænerbeslutning på pladsen; `skillId` er springet, den blev planlagt for. */
export const plannedSpotSchema = z.strictObject({ grade: spotGradeSchema, skillId: idSchema, elementIndex: z.number().int().nonnegative().max(29).nullable() });
export type PlannedSpot = z.infer<typeof plannedSpotSchema>;
export const roundEntryV4Schema = roundEntryV3Schema.safeExtend({ plannedSpot: plannedSpotSchema.nullable() });
/** En ambition er en plads uden gymnast med et planlagt spring; en besat plads har aldrig et planlagt spring. */
export const roundEntrySchema = z.strictObject({
  id: idSchema, athleteId: idSchema.nullable(), athleteSkillId: idSchema.nullable(), role: z.enum(['counting', 'extra']),
  plannedSpot: plannedSpotSchema.nullable(), plannedSkillId: idSchema.nullable(),
}).superRefine((entry, context) => {
  if ((entry.athleteId === null) === (entry.plannedSkillId === null)) {
    context.addIssue({ code: 'custom', message: 'En plads har enten en gymnast eller et planlagt spring.', path: ['plannedSkillId'] });
  }
  if (entry.athleteId === null && (entry.athleteSkillId !== null || entry.plannedSpot !== null)) {
    context.addIssue({ code: 'custom', message: 'En ambition har hverken registrering eller modtagning.', path: ['athleteSkillId'] });
  }
});
export const roundV2Schema = z.strictObject({ id: idSchema, entries: z.array(roundEntryV3Schema).max(100) });
export const routinePlanV2Schema = z.strictObject({
  id: idSchema, teamId: idSchema, bindingFingerprint: z.string().min(1),
  tumbling: z.tuple([roundV2Schema, roundV2Schema, roundV2Schema]),
  trampet: z.tuple([roundV2Schema, roundV2Schema, roundV2Schema]),
});
export const reserveEntrySchema = z.strictObject({ id: idSchema, athleteId: idSchema, athleteSkillId: idSchema.nullable() });
export const roundV3Schema = z.strictObject({ id: idSchema, entries: z.array(roundEntryV3Schema).max(100), reserves: z.array(reserveEntrySchema) });
export const roundV4Schema = z.strictObject({ id: idSchema, entries: z.array(roundEntryV4Schema).max(100), reserves: z.array(reserveEntrySchema) });
export const roundSchema = z.strictObject({ id: idSchema, entries: z.array(roundEntrySchema).max(100), reserves: z.array(reserveEntrySchema) });
const scenarioName = nameSchema.refine((value) => value === value.trim());
export const scenarioV3Schema = z.strictObject({ id: idSchema, name: scenarioName, rounds: z.tuple([roundV3Schema, roundV3Schema, roundV3Schema]) });
export const scenarioV4Schema = z.strictObject({ id: idSchema, name: scenarioName, rounds: z.tuple([roundV4Schema, roundV4Schema, roundV4Schema]) });
export const scenarioSchema = z.strictObject({ id: idSchema, name: scenarioName, rounds: z.tuple([roundSchema, roundSchema, roundSchema]) });
export const routinePlanV3Schema = z.strictObject({
  id: idSchema, teamId: idSchema, bindingFingerprint: z.string().min(1),
  tumbling: z.array(scenarioV3Schema).min(1), trampet: z.array(scenarioV3Schema).min(1),
});
export const routinePlanV4Schema = z.strictObject({
  id: idSchema, teamId: idSchema, bindingFingerprint: z.string().min(1),
  tumbling: z.array(scenarioV4Schema).min(1), trampet: z.array(scenarioV4Schema).min(1),
});
const routinePlanV7Schema = z.strictObject({
  id: idSchema, teamId: idSchema, bindingFingerprint: z.string().min(1),
  tumbling: z.array(scenarioSchema).min(1), trampet: z.array(scenarioSchema).min(1),
});
export const competitionChoicesSchema = z.strictObject({ tumbling: idSchema, trampet: idSchema });
const competitionFields = { id: idSchema, name: scenarioName, date: dateSchema.nullable() };
export const competitionAthleteSchema = z.strictObject({
  id: idSchema, name: nameSchema, discriminator: z.string().max(160),
});
const historicalParticipantSchema = z.strictObject({
  ...competitionAthleteSchema.shape,
  status: z.enum(['active', 'moved', 'archived', 'unavailable']),
});
export const historicalAssessmentSchema = z.strictObject({
  stability: stabilitySchema,
  assessedAt: dateSchema,
  origin: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('own') }),
    z.strictObject({ kind: z.literal('inherited'), sourceId: idSchema, sourceName: z.string().min(1) }),
  ]),
});
export const historicalSpringSchema = z.strictObject({
  id: idSchema,
  discipline: z.enum(['tumbling', 'trampet']),
  name: z.string().min(1),
  executionIdentity: z.string().min(1),
  registrationId: idSchema.nullable(),
  status: z.enum(['available', 'unavailable']),
  assessment: historicalAssessmentSchema.nullable(),
});
const historicalPlaceFields = {
  id: idSchema, athlete: historicalParticipantSchema.nullable(), spring: historicalSpringSchema.nullable(),
};
const historicalRoundSchema = z.strictObject({
  id: idSchema,
  entries: z.array(z.strictObject({ ...historicalPlaceFields, role: z.enum(['counting', 'extra']) })).max(100),
  reserves: z.array(z.strictObject({ ...historicalPlaceFields, athlete: historicalParticipantSchema, role: z.literal('reserve') })),
});
export const competitionScenarioSchema = z.strictObject({
  id: idSchema, name: scenarioName,
  discipline: z.enum(['tumbling', 'trampet']),
  rounds: z.tuple([historicalRoundSchema, historicalRoundSchema, historicalRoundSchema]),
});
export const competitionSnapshotSchema = z.strictObject({
  roster: z.array(competitionAthleteSchema),
  tumbling: competitionScenarioSchema,
  trampet: competitionScenarioSchema,
}).superRefine((snapshot, context) => {
  const invalid = (path: (string | number)[], message: string) => context.addIssue({ code: 'custom', path, message });
  const roster = new Map(snapshot.roster.map((athlete) => [athlete.id, athlete]));
  if (roster.size !== snapshot.roster.length) invalid(['roster'], 'Den historiske holdliste indeholder dubletter.');
  const ids = new Set(roster.keys());
  const historicalAthletes = new Map<string, string>();
  const historicalSprings = new Map<string, string>();
  const historicalRegistrations = new Map<string, string>();
  const unique = (id: string, path: (string | number)[]) => {
    if (ids.has(id)) invalid(path, 'Den historiske identitet er gentaget.');
    ids.add(id);
  };
  const consistent = (values: Map<string, string>, id: string, fields: unknown, path: (string | number)[]) => {
    const current = canonicalJson(fields);
    const previous = values.get(id);
    if (previous !== undefined && previous !== current) invalid(path, 'Den historiske identitet bruges med forskelligt indhold.');
    values.set(id, current);
  };
  for (const discipline of ['tumbling', 'trampet'] as const) {
    const scenario = snapshot[discipline];
    if (scenario.discipline !== discipline) invalid([discipline, 'discipline'], 'Scenariet har forkert disciplin.');
    unique(scenario.id, [discipline, 'id']);
    for (const [roundIndex, round] of scenario.rounds.entries()) {
      const path = [discipline, 'rounds', roundIndex];
      unique(round.id, [...path, 'id']);
      const participants = new Set<string>();
      for (const list of ['entries', 'reserves'] as const) {
        for (const [index, place] of round[list].entries()) {
          const placePath = [...path, list, index];
          unique(place.id, [...placePath, 'id']);
          const { athlete, spring } = place;
          if (athlete) {
            const member = roster.get(athlete.id);
            if (participants.has(athlete.id) || (athlete.status === 'active') !== !!member ||
                (member && (athlete.name !== member.name || athlete.discriminator !== member.discriminator)))
              invalid([...placePath, 'athlete'], 'Pladsens gymnast stemmer ikke med den historiske holdliste eller omgang.');
            participants.add(athlete.id);
            consistent(historicalAthletes, athlete.id, athlete, [...placePath, 'athlete']);
          }
          if (!athlete && !spring) invalid(placePath, 'En ubesat plads skal have et planlagt spring.');
          if (spring && (spring.discipline !== discipline || (spring.registrationId !== null) !== !!athlete ||
              (spring.assessment && (spring.status !== 'available' || !athlete))))
            invalid([...placePath, 'spring'], 'Pladsens spring eller vurdering stemmer ikke med den historiske opstilling.');
          if (spring) {
            consistent(historicalSprings, spring.id, [spring.discipline, spring.name, spring.executionIdentity], [...placePath, 'spring']);
            if (spring.registrationId)
              consistent(historicalRegistrations, spring.registrationId,
                [athlete?.id ?? null, spring.id, spring.status, spring.assessment], [...placePath, 'spring', 'registrationId']);
            const origin = spring.assessment?.origin;
            if (origin?.kind === 'inherited' && origin.sourceId === spring.registrationId)
              invalid([...placePath, 'spring', 'assessment', 'origin'], 'En vurdering kan ikke arves fra samme registrering.');
          }
        }
      }
    }
  }
});
export const competitionSchema = z.discriminatedUnion('status', [
  z.strictObject({ ...competitionFields, status: z.literal('planned'), choices: competitionChoicesSchema }),
  z.strictObject({
    ...competitionFields, status: z.literal('locked'),
    lockedAt: timestampSchema.refine((value) => Number.isFinite(Date.parse(value))), snapshot: competitionSnapshotSchema,
  }),
]);
export const routinePlanSchema = routinePlanV7Schema.safeExtend({ competitions: z.array(competitionSchema) });
export const assessmentOriginSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('own') }),
  z.strictObject({ kind: z.literal('inherited'), sourceId: idSchema.nullable(),
    sourceChoice: z.strictObject({ sourceId: idSchema, context: z.string().min(1) }).nullable() }),
]);
export const athleteSkillSchema = athleteSkillV1Schema.safeExtend({ assessmentOrigin: assessmentOriginSchema });
export const inheritanceRelationSchema = z.strictObject({
  sourceId: idSchema, targetId: idSchema, sourceIdentity: z.string().min(1), targetIdentity: z.string().min(1),
  catalogId: idSchema, catalogVersion: z.string().min(1), relationId: idSchema,
});
export const inheritanceExclusionSchema = z.strictObject({ athleteId: idSchema, targetIdentity: z.string().min(1) });
const workspaceFields = {
  format: z.literal(WORKSPACE_FORMAT),
  workspaceId: idSchema, revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), updatedAt: timestampSchema,
  recentOperations: z.array(z.strictObject({ id: idSchema, payloadHash: z.string().regex(/^[a-f0-9]{64}$/), revision: z.number().int().nonnegative(), savedAt: timestampSchema })).max(30),
  teams: z.array(teamSchema), athletes: z.array(athleteSchema), skills: z.array(skillDefinitionV5Schema),
};
export const workspaceV1Schema = z.strictObject({ ...workspaceFields, plans: z.array(routinePlanV2Schema), schemaVersion: z.literal(1), athleteSkills: z.array(athleteSkillV1Schema) });
export const workspaceV2Schema = z.strictObject({ ...workspaceFields, plans: z.array(routinePlanV2Schema), schemaVersion: z.literal(2),
  athleteSkills: z.array(athleteSkillSchema), inheritanceRelations: z.array(inheritanceRelationSchema), inheritanceExclusions: z.array(inheritanceExclusionSchema) });
export const workspaceV3Schema = z.strictObject({ ...workspaceFields, plans: z.array(routinePlanV3Schema), schemaVersion: z.literal(3),
  athleteSkills: z.array(athleteSkillSchema), inheritanceRelations: z.array(inheritanceRelationSchema), inheritanceExclusions: z.array(inheritanceExclusionSchema) });
export const workspaceV4Schema = z.strictObject({ ...workspaceFields, plans: z.array(routinePlanV4Schema), schemaVersion: z.literal(4),
  athleteSkills: z.array(athleteSkillSchema), inheritanceRelations: z.array(inheritanceRelationSchema), inheritanceExclusions: z.array(inheritanceExclusionSchema) });
export const workspaceV5Schema = z.strictObject({ ...workspaceFields, plans: z.array(routinePlanV7Schema), schemaVersion: z.literal(5),
  athleteSkills: z.array(athleteSkillSchema), inheritanceRelations: z.array(inheritanceRelationSchema), inheritanceExclusions: z.array(inheritanceExclusionSchema) });
export const workspaceV6Schema = z.strictObject({ ...workspaceFields, skills: z.array(skillDefinitionV6Schema), plans: z.array(routinePlanV7Schema), schemaVersion: z.literal(6),
  athleteSkills: z.array(athleteSkillSchema), inheritanceRelations: z.array(inheritanceRelationSchema), inheritanceExclusions: z.array(inheritanceExclusionSchema) });
export const workspaceV7Schema = z.strictObject({ ...workspaceFields, skills: z.array(skillDefinitionSchema), plans: z.array(routinePlanV7Schema), schemaVersion: z.literal(7),
  athleteSkills: z.array(athleteSkillSchema), inheritanceRelations: z.array(inheritanceRelationSchema), inheritanceExclusions: z.array(inheritanceExclusionSchema) });
export const workspaceSchema = z.strictObject({ ...workspaceFields, skills: z.array(skillDefinitionSchema), plans: z.array(routinePlanSchema), schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  athleteSkills: z.array(athleteSkillSchema), inheritanceRelations: z.array(inheritanceRelationSchema), inheritanceExclusions: z.array(inheritanceExclusionSchema) });
export type WorkspaceV1 = z.infer<typeof workspaceV1Schema>;
export type WorkspaceV2 = z.infer<typeof workspaceV2Schema>;
export type WorkspaceV3 = z.infer<typeof workspaceV3Schema>;
export type WorkspaceV4 = z.infer<typeof workspaceV4Schema>;
export type WorkspaceV5 = z.infer<typeof workspaceV5Schema>;
export type WorkspaceV6 = z.infer<typeof workspaceV6Schema>;
export type WorkspaceV7 = z.infer<typeof workspaceV7Schema>;
export type Competition = z.infer<typeof competitionSchema>;
export type CompetitionChoices = z.infer<typeof competitionChoicesSchema>;
export type CompetitionSnapshot = z.infer<typeof competitionSnapshotSchema>;
export type CompetitionAthlete = z.infer<typeof competitionAthleteSchema>;
export type CompetitionScenario = z.infer<typeof competitionScenarioSchema>;
export type HistoricalSpring = z.infer<typeof historicalSpringSchema>;
export type HistoricalParticipant = z.infer<typeof historicalParticipantSchema>;
export type ReserveEntry = z.infer<typeof reserveEntrySchema>;
export type Scenario = z.infer<typeof scenarioSchema>;
export type InheritanceRelation = z.infer<typeof inheritanceRelationSchema>;

export type Workspace = z.infer<typeof workspaceSchema>;
export type Team = z.infer<typeof teamSchema>;
export type Athlete = z.infer<typeof athleteSchema>;
export type AthleteSkill = z.infer<typeof athleteSkillSchema>;
export type RoundEntry = z.infer<typeof roundEntrySchema>;
/** Pladsændringer udleder modtagningen fra den eksisterende plads; kun modtagningskommandoerne sætter den.
 * `plannedSkillId` udelades for en plads med gymnast. Rollen udledes altid af positionen; en angivet rolle ignoreres. */
export type RoundEntryInput = Omit<RoundEntry, 'plannedSpot' | 'plannedSkillId' | 'role'> & { role?: RoundEntry['role']; plannedSpot?: PlannedSpot | null; plannedSkillId?: string | null };
export type Round = z.infer<typeof roundSchema>;
export type RoutinePlan = z.infer<typeof routinePlanSchema>;
