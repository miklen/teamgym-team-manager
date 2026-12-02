import { workspaceV7 } from '../fixtures/legacy-workspace';
import { describe, expect, it } from 'vitest';
import { createCompetition, createTeam, createWorkspace, registerAthleteSkill, serializeWorkspace, skillIdentity, workspacePayload, renameScenario, setRoundReserves } from '@teamgym/domain';
import { syntheticWorkspace } from '../fixtures/synthetic-workspace';
import { scenarioWorkspace } from '../fixtures/scenario-workspace';
import { registerSpringBatch, springFoundation, springLibrary } from '../../apps/web/src/spring-library';
import { DK_V1 } from '@teamgym/rules';
import { DriveClient, WorkspaceSession, openLocalHandle, readLocalFile, serializeLocalWorkspace } from '@teamgym/drive';
import type { LocalHandle } from '@teamgym/drive';
import type { BrowserFetch } from '@teamgym/drive';

const binding = { rulesetId: 'dk', packageVersion: '1.0.0', ageGroup: 'junior', teamType: 'girls' };
function server() {
  let bytes = serializeWorkspace(createWorkspace());
  let version = 1;
  let writable = true;
  let status = 200;
  let puts = 0;
  let dropResponse = false;
  let afterPut: (() => Promise<void>) | undefined;
  let beforePut: (() => void) | undefined;
  let duringRead: (() => void) | undefined;
  const conditions: string[] = [];
  const fetcher: BrowserFetch = async (input, init) => {
    const url = new URL(String(input));
    if (status !== 200) return new Response('', { status });
    if (init?.method === 'PUT') {
      puts++;
      beforePut?.();
      beforePut = undefined;
      const condition = new Headers(init.headers).get('If-Match')!;
      conditions.push(condition);
      if (!writable) return new Response('', { status: 403 });
      if (condition !== `"${version}"`) return new Response('', { status: 412 });
      bytes = String(init.body);
      version++;
      await afterPut?.();
      if (dropResponse) {
        dropResponse = false;
        throw new TypeError('response lost');
      }
      return Response.json({ id: 'file' });
    }
    if (url.searchParams.get('alt') === 'media') {
      const result = bytes;
      duringRead?.();
      duringRead = undefined;
      return new Response(result);
    }
    return Response.json({
      id: 'file',
      title: 'Test.json',
      mimeType: 'application/json',
      etag: `"${version}"`,
      version: String(version),
      editable: writable,
      labels: { trashed: false },
      parents: [{ id: 'folder' }],
    });
  };
  const client = () => new DriveClient(() => 'synthetic-token', fetcher);
  return {
    replaceBytes(value: string) { bytes = value; version++; },
    touch() { version++; },
    client,
    conditions,
    get puts() {
      return puts;
    },
    get bytes() {
      return bytes;
    },
    get version() {
      return version;
    },
    setStatus(value: number) {
      status = value;
    },
    setWritable(value: boolean) {
      writable = value;
    },
    drop() {
      dropResponse = true;
    },
    afterPut(action: () => Promise<void>) {
      afterPut = action;
    },
    beforePut(action: () => void) {
      beforePut = action;
    },
    duringRead(action: () => void) {
      duringRead = action;
    },
    external(
      update = (workspace: ReturnType<typeof createWorkspace>) =>
        createTeam(workspace, 'Anden træners hold', binding),
    ) {
      bytes = serializeWorkspace(update(JSON.parse(bytes) as ReturnType<typeof createWorkspace>));
      version++;
    },
  };
}
async function open(source = server()) {
  const session = new WorkspaceSession(source.client());
  await session.open('file');
  return { source, session };
}
function add(session: WorkspaceSession, name = 'Junior') {
  session.edit(createTeam(session.snapshot().draft!, name, binding));
}
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('kladde uden filplacering', () => {
  it('kan redigeres og forbliver ugemt ved annulleret første gemning', () => {
    const source = server();
    const session = new WorkspaceSession(source.client());
    session.startNew(createWorkspace());
    add(session);
    const draft = session.exportDraft();
    expect(session.snapshot()).toMatchObject({ loaded: null, state: 'changed' });
    expect(session.dirty()).toBe(true);
    expect(session.snapshot().draft?.teams[0]?.name).toBe('Junior');
    expect(session.exportDraft()).toBe(draft);
    expect(source.puts).toBe(0);
    expect(() => session.startNew(createWorkspace())).toThrow('Bekræft kassation');
  });

  it('kan placeres efter redigering og får først da gemt-status', async () => {
    const source = server();
    const session = new WorkspaceSession(source.client());
    session.startNew(createWorkspace());
    add(session);
    await session.save();
    expect(session.snapshot().state).toBe('changed');
    expect(session.dirty()).toBe(true);
    source.replaceBytes(session.exportDraft());
    const created = await source.client().read('file');
    session.adopt(created);
    expect(session.snapshot().state).toBe('unchanged');
    expect(session.snapshot().draft?.teams[0]?.name).toBe('Junior');
    expect(session.dirty()).toBe(false);
  });
});

describe('lokal kopi med fælles Drive-basis', () => {
  it('opgraderer en lokal format 7-kopi og fletter mod den præcise kilde uden upload før Gem', async () => {
    const source = server();
    const base = scenarioWorkspace();
    const plan = base.plans[0]!;
    const draft = renameScenario(base, plan.id, 'tumbling', plan.tumbling[1]!.id, 'Plan B lokalt');
    const original = JSON.stringify({
      format: 'teamgym-local-copy', version: 1, workspace: workspaceV7(draft),
      origin: { fileId: 'file', base: workspaceV7(base) },
    }, null, 2);
    const remote = createCompetition(base, plan.id, { name: 'Syntetisk stævne', date: null,
      choices: { tumbling: plan.tumbling[0]!.id, trampet: plan.trampet[0]!.id } }).workspace;
    source.replaceBytes(serializeWorkspace(remote));
    const session = new WorkspaceSession(source.client());
    session.startNew(createWorkspace());
    const previous = session.exportDraft();
    const local = await readLocalFile(new File([original], 'lokal.json'));
    session.adoptLocal(local, true);
    expect(session.exportOriginal()).toBe(original);
    session.cancelMigration();
    expect(session.exportDraft()).toBe(previous);
    session.adoptLocal(local, true);
    session.acceptMigration(true);
    expect(session.snapshot().local?.origin?.base).toEqual(base);
    await session.beginCopyReview(await source.client().read('file'));
    expect(session.snapshot().review?.result?.status).toBe('valid');
    expect(await session.applyReview()).toBe(true);
    expect(session.snapshot().draft?.plans[0]).toMatchObject({
      tumbling: [{ name: 'Plan A' }, { name: 'Plan B lokalt' }], competitions: remote.plans[0]!.competitions,
    });
    expect(source.puts).toBe(0);
    await session.save();
    expect(source.puts).toBe(1);
    expect((await source.client().read('file')).workspace.plans[0]!.tumbling[1]!.name).toBe('Plan B lokalt');
  });
  it('gennemgår uafhængige ændringer og skifter først til Drive-kladde efter anvendelse', async () => {
    const source = server();
    const target = await source.client().read('file');
    const base = target.workspace;
    const local = createTeam(base, 'Lokalt hold', binding);
    const copy = await readLocalFile(new File([serializeLocalWorkspace(local, { fileId: 'file', base })], 'lokal.json'));
    const session = new WorkspaceSession(source.client());
    session.adoptLocal(copy);
    source.replaceBytes(serializeWorkspace(createTeam(base, 'Drive-hold', binding)));
    await session.beginCopyReview(target);
    expect(session.snapshot().review?.result?.status).toBe('valid');
    expect(source.puts).toBe(0);
    expect(session.snapshot().local?.name).toBe('lokal.json');
    expect(await session.applyReview()).toBe(true);
    expect(session.snapshot().local).toBeNull();
    expect(session.snapshot().loaded?.basis.fileId).toBe('file');
    expect(session.snapshot().draft?.teams.map((team) => team.name).sort()).toEqual(['Drive-hold', 'Lokalt hold']);
    expect(source.puts).toBe(0);
    await session.save();
    expect(source.puts).toBe(1);
  });

  it('afviser forkert kildefil og manglende basis uden at miste lokal kladde', async () => {
    const source = server();
    const target = await source.client().read('file');
    const session = new WorkspaceSession(source.client());
    session.adoptLocal(await readLocalFile(new File([serializeWorkspace(target.workspace)], 'lokal.json')));
    await expect(session.beginCopyReview(target)).rejects.toMatchObject({ code: 'format' });
    const copy = await readLocalFile(new File([serializeLocalWorkspace(target.workspace, { fileId: 'other', base: target.workspace })], 'lokal.json'));
    session.adoptLocal(copy);
    await expect(session.beginCopyReview(target)).rejects.toMatchObject({ code: 'format' });
    expect(session.snapshot().draft?.workspaceId).toBe(target.workspace.workspaceId);
    expect(source.puts).toBe(0);
  });

  it('kræver valg ved forskellige rækkefølger i samme omgang', async () => {
    const source = server();
    const base = scenarioWorkspace();
    source.replaceBytes(serializeWorkspace(base));
    const target = await source.client().read('file');
    const local = structuredClone(base);
    local.plans[0]!.tumbling[0]!.rounds[0].entries.reverse();
    const remote = structuredClone(base);
    const moved = remote.plans[0]!.tumbling[0]!.rounds[0].entries.shift()!;
    remote.plans[0]!.tumbling[0]!.rounds[0].entries.push(moved);
    source.replaceBytes(serializeWorkspace(remote));
    const session = new WorkspaceSession(source.client());
    session.adoptLocal(await readLocalFile(new File([serializeLocalWorkspace(local, { fileId: 'file', base })], 'lokal.json')));
    await session.beginCopyReview(target);
    expect(session.snapshot().review?.result?.status).toBe('blocked');
    expect(session.snapshot().review?.result?.conflicts).toHaveLength(1);
    expect(await session.applyReview()).toBe(false);
    expect(session.snapshot().local?.name).toBe('lokal.json');
    expect(source.puts).toBe(0);
  });

  it('afviser en forældet gennemgang, når Drive ændres efter sammenligning', async () => {
    const source = server();
    const target = await source.client().read('file');
    const base = target.workspace;
    const session = new WorkspaceSession(source.client());
    session.adoptLocal(await readLocalFile(new File([serializeLocalWorkspace(createTeam(base, 'Lokalt', binding), { fileId: 'file', base })], 'lokal.json')));
    await session.beginCopyReview(target);
    source.external();
    expect(await session.applyReview()).toBe(false);
    expect(session.snapshot().review?.status).toBe('stale');
    expect(session.snapshot().draft?.teams.map((team) => team.name)).toEqual(['Lokalt']);
    expect(source.puts).toBe(0);
  });

  it('afviser en forældet gennemgang, når den lokale kladde ændres efter sammenligning', async () => {
    const source = server();
    const target = await source.client().read('file');
    const base = target.workspace;
    const session = new WorkspaceSession(source.client());
    session.adoptLocal(await readLocalFile(new File([serializeLocalWorkspace(base, { fileId: 'file', base })], 'lokal.json')));
    await session.beginCopyReview(target);
    add(session, 'Ny lokal ændring');
    expect(await session.applyReview()).toBe(false);
    expect(session.snapshot().draft?.teams.map((team) => team.name)).toEqual(['Ny lokal ændring']);
    expect(source.puts).toBe(0);
  });
});

describe('lokal sessionsgemning', () => {
  it('holder en redigering under skrivning ugemt, selv efter filens efterlæsning', async () => {
    let bytes = serializeWorkspace(createWorkspace());
    const entered = deferred();
    const release = deferred();
    const handle: LocalHandle = {
      name: 'syntetisk.json',
      async getFile() { return new File([bytes], this.name); },
      async queryPermission() { return 'granted'; },
      async createWritable() {
        let next = '';
        return {
          async write(value: string) { next = value; },
          async close() { entered.resolve(); await release.promise; bytes = next; },
        };
      },
    };
    const session = new WorkspaceSession(server().client());
    session.adoptLocal(await openLocalHandle(handle));
    add(session, 'Første hold');
    const saving = session.save();
    await entered.promise;
    add(session, 'Andet hold');
    release.resolve();
    await saving;
    expect(session.snapshot().state).toBe('changed');
    expect(session.snapshot().draft?.teams).toHaveLength(2);
    expect(JSON.parse(bytes).teams).toHaveLength(1);
    await session.save();
    expect(session.snapshot().state).toBe('saved');
    expect(JSON.parse(bytes).teams).toHaveLength(2);
  });
});

function withoutAmbitions(workspace: ReturnType<typeof createWorkspace>) {
  const strip = (scenarios: typeof workspace.plans[number]['tumbling']) =>
    scenarios.map((scenario) => ({ ...scenario, rounds: scenario.rounds.map((round) => ({ ...round, entries: round.entries.map(({ plannedSkillId: _planned, ...entry }) => { void _planned; return entry; }) })) }));
  const legacy = workspaceV7(workspace);
  return { ...legacy, skills: legacySkills(workspace), schemaVersion: 4, plans: legacy.plans.map((plan) => ({ ...plan, tumbling: strip(plan.tumbling), trampet: strip(plan.trampet) })) };
}

function legacySkills(workspace: ReturnType<typeof createWorkspace>) {
  return workspace.skills.map((skill) => {
    if (skill.discipline !== 'tumbling') return skill;
    const { sharedConnectionApproval: _approval, ...old } = skill;
    void _approval;
    return old;
  });
}

function withoutSpots(workspace: ReturnType<typeof createWorkspace>) {
  const strip = (scenarios: typeof workspace.plans[number]['tumbling']) =>
    scenarios.map((scenario) => ({ ...scenario, rounds: scenario.rounds.map((round) => ({ ...round, entries: round.entries.map(({ plannedSpot: _spot, plannedSkillId: _planned, ...entry }) => { void _spot; void _planned; return entry; }) })) }));
  const legacy = workspaceV7(workspace);
  return { ...legacy, skills: legacySkills(workspace), schemaVersion: 3, plans: legacy.plans.map((plan) => ({ ...plan, tumbling: strip(plan.tumbling), trampet: strip(plan.trampet) })) };
}

describe.each([1, 2, 3, 4, 5, 7])('format %i migration på den faktisk læste basis', (version) => {
  function legacy() {
    const source = server();
    const fixture = syntheticWorkspace();
    const { inheritanceRelations: _relations, inheritanceExclusions: _exclusions, ...rest } = withoutSpots(fixture.workspace);
    void _relations; void _exclusions;
    const legacyV1 = { ...rest, plans: rest.plans.map((plan) => ({ ...plan, tumbling: plan.tumbling[0]!.rounds.map(({ reserves: _reserves, ...round }) => { void _reserves; return round; }), trampet: plan.trampet[0]!.rounds.map(({ reserves: _reserves, ...round }) => { void _reserves; return round; }) })), schemaVersion: 1, athleteSkills: rest.athleteSkills.map(({ assessmentOrigin: _origin, ...item }) => { void _origin; return item; }) };
    const original = JSON.stringify(version === 1 ? legacyV1 : version === 2 ? { ...withoutSpots(fixture.workspace), schemaVersion: 2, plans: legacyV1.plans } : version === 3 ? withoutSpots(fixture.workspace) : version === 4 ? withoutAmbitions(fixture.workspace) : version === 5 ? { ...workspaceV7(fixture.workspace), schemaVersion: 5, skills: legacySkills(fixture.workspace) } : workspaceV7(fixture.workspace));
    source.replaceBytes(original);
    return { source, original };
  }
  it('tilbyder, annullerer og accepterer uden upload; bevarer original, ETag, hash og revision', async () => {
    const { source, original } = legacy();
    const session = new WorkspaceSession(source.client());
    await session.open('file');
    expect(session.snapshot().draft).toBeNull();
    expect(session.snapshot().migration?.originalBytes).toBe(original);
    const basis = session.snapshot().migration!.basis;
    expect(basis).toMatchObject({ version: '2', etag: '"2"', workspaceRevision: 0 });
    expect(basis.contentHash).toHaveLength(64);
    expect(session.exportOriginal()).toBe(original);
    session.cancelMigration(); expect(session.snapshot().draft).toBeNull();
    await session.open('file'); session.acceptMigration();
    expect(session.snapshot().draft?.schemaVersion).toBe(8);
    expect(session.snapshot().draft?.plans.flatMap((plan) => [...plan.tumbling, ...plan.trampet]).flatMap((scenario) => scenario.rounds).flatMap((round) => round.entries).every((entry) => entry.plannedSpot === null && entry.plannedSkillId === null && entry.athleteId !== null)).toBe(true);
    expect(session.snapshot().loaded?.basis).toEqual(basis);
    expect(session.dirty()).toBe(true);
    expect(source.puts).toBe(0); expect(source.bytes).toBe(original);
    await session.save();
    expect(source.conditions).toEqual(['"2"']);
    expect(JSON.parse(source.bytes).schemaVersion).toBe(8);
    expect(session.dirty()).toBe(false);
  });
  it('annulleret migration og afvist nyere/beskadiget fil bevarer en eksisterende kladde', async () => {
    const { source, session } = await open(); add(session);
    const draft = session.exportDraft();
    const { original } = legacy(); source.replaceBytes(original);
    await session.open('file', true); session.cancelMigration();
    expect(session.exportDraft()).toBe(draft);
    for (const bytes of ['{', JSON.stringify({ ...createWorkspace(), schemaVersion: 9 }), JSON.stringify({ ...createWorkspace(), schemaVersion: 99 })]) {
      source.replaceBytes(bytes); await session.open('file', true); expect(session.exportDraft()).toBe(draft);
    }
    expect(source.puts).toBe(0);
  });
  it('migration med læseadgang kan eksporteres, men ikke overskrive originalen', async () => {
    const { source, original } = legacy(); source.setWritable(false);
    const session = new WorkspaceSession(source.client()); await session.open('file'); session.acceptMigration();
    expect(JSON.parse(session.exportDraft()).schemaVersion).toBe(8);
    expect(session.exportOriginal()).toBe(original);
    await session.save(); expect(source.puts).toBe(0); expect(source.bytes).toBe(original);
  });
  it('konkurrerende gemning efter migration afviser den gamle basis', async () => {
    const { source } = legacy(); const session = new WorkspaceSession(source.client()); await session.open('file'); session.acceptMigration();
    source.replaceBytes(serializeWorkspace(createWorkspace())); const newer = source.bytes;
    await session.save(); expect(session.snapshot().state).toBe('conflict'); expect(source.bytes).toBe(newer); expect(session.dirty()).toBe(true);
  });
  it('mistet uploadsvar og senere lokale ændringer afstemmes uden tab af arv/fravalg', async () => {
    const { source } = legacy(); const session = new WorkspaceSession(source.client()); await session.open('file'); session.acceptMigration();
    const draft = session.snapshot().draft!; const full = springLibrary(DK_V1, draft).find((item) => item.id === 'common-rf-full')!.definition;
    const excluded = [skillIdentity(springFoundation(full, DK_V1)[0]!.definition)];
    session.edit(registerSpringBatch(draft, draft.athletes[0]!.id, [{ definition: full, stability: 4, confirmed: true }], DK_V1, { includeShorter: true, assessedAt: '2026-10-26', excluded }));
    source.drop(); await session.save(); expect(session.snapshot().state).toBe('error');
    add(session, 'Ny lokal ændring'); await session.save();
    expect(source.puts).toBe(1); expect(session.dirty()).toBe(true);
    expect(session.snapshot().draft?.inheritanceRelations).toHaveLength(4);
    await session.save(); expect(source.puts).toBe(2);
    const reopened = await source.client().read('file'); expect(reopened.workspace.inheritanceRelations).toHaveLength(4);
    expect(reopened.workspace.inheritanceExclusions).toEqual([{ athleteId: draft.athletes[0]!.id, targetIdentity: excluded[0] }]);
    expect(reopened.workspace.athleteSkills.some((item) => item.assessmentOrigin.kind === 'inherited')).toBe(true);
  });
});

describe('produktionsadapterens konsistente læsning og skrivebetingelse', () => {
  it('kontoskift under rettighedskontrol kan ikke sende gammel kladde med den nye kontos token', async () => {
    let generation = 0;
    const held = deferred();
    const entered = deferred();
    const requests: string[] = [];
    const fetcher: BrowserFetch = async (_url, init) => {
      requests.push(init?.method ?? 'GET');
      entered.resolve();
      await held.promise;
      return Response.json({
        id: 'file',
        title: 'Test.json',
        mimeType: 'application/json',
        etag: '"1"',
        version: '1',
        editable: true,
        labels: { trashed: false },
      });
    };
    const client = new DriveClient(
      () => `synthetic-account-${generation}`,
      fetcher,
      undefined,
      () => generation,
    );
    const uploading = client.upload(
      { fileId: 'file', etag: '"1"', version: '1', contentHash: 'unused', workspaceRevision: 0 },
      { ...createWorkspace(), revision: 1 },
    );
    await entered.promise;
    generation++;
    held.resolve();
    await expect(uploading).rejects.toMatchObject({ code: 'cancelled' });
    expect(requests).toEqual(['GET']);
  });
  it('gentager når filen ændres under læsning og holder version som opaque streng', async () => {
    const source = server();
    source.duringRead(() => source.external());
    const loaded = await source.client().read('file');
    expect(loaded.workspace.teams).toHaveLength(1);
    expect(loaded.basis.version).toBe('2');
    expect(loaded.basis.etag).toBe('"2"');
    expect(loaded.basis.contentHash).toHaveLength(64);
  });
  it('ændrer ikke forkert/nyere fil og opretter intet erstatningsarbejdsrum', async () => {
    // Direkte respons bruges, fordi simulatorens normale ekstern-redigering også validerer.
    const fetcher: BrowserFetch = async (input) =>
      String(input).includes('alt=media')
        ? new Response('{"format":"teamgym-team-manager","schemaVersion":99}')
        : Response.json({
            id: 'file',
            title: 'Ny.json',
            mimeType: 'application/json',
            etag: '"1"',
            version: '1',
            editable: true,
            labels: { trashed: false },
          });
    await expect(new DriveClient(() => 'synthetic-token', fetcher).read('file')).rejects.toMatchObject({
      code: 'newer-schema',
    });
  });
  it('bevarer If-Match fra den oprindelige basis i kapløbet efter forkontrol', async () => {
    const { source, session } = await open();
    add(session);
    source.beforePut(() => source.external());
    await session.save();
    expect(source.conditions).toEqual(['"1"']);
    expect(session.snapshot().state).toBe('conflict');
    expect(session.snapshot().draft!.teams[0]!.name).toBe('Junior');
    expect(JSON.parse(source.bytes).teams[0].name).toBe('Anden træners hold');
  });
  it('to sessioner fra samme basis kan i simulatoren kun gemme én gang', async () => {
    const source = server();
    const a = (await open(source)).session;
    const b = (await open(source)).session;
    add(a, 'A');
    add(b, 'B');
    await Promise.all([a.save(), b.save()]);
    expect([a.snapshot().state, b.snapshot().state].sort()).toEqual(['conflict', 'saved']);
    expect(source.version).toBe(2);
    expect(source.puts).toBeLessThanOrEqual(2);
    expect(b.exportDraft()).toContain('B');
  });
});

describe('basis, snapshot, kladde og uklart svar', () => {
  it('ignorerer en ny Drive-version med uændret indhold og bevarer den lokale kladde', async () => {
    const { source, session } = await open();
    add(session);
    const draft = workspacePayload(session.snapshot().draft!);
    source.touch();
    await session.checkRemote();
    expect(session.snapshot()).toMatchObject({ state: 'changed', newer: false });
    expect(session.snapshot().loaded!.basis.version).toBe('2');
    expect(workspacePayload(session.snapshot().draft!)).toBe(draft);
    await session.save();
    expect(source.conditions).toEqual(['"2"']);
    expect(session.snapshot()).toMatchObject({ state: 'saved', newer: false });
  });
  it('opdaterer basis ved gemning, hvis Drive-metadata er ændret siden sidste kontrol', async () => {
    const { source, session } = await open();
    add(session);
    source.touch();
    await session.save();
    expect(source.conditions).toEqual(['"2"']);
    expect(session.snapshot()).toMatchObject({ state: 'saved', newer: false });
  });
  it('behandler ændret formattering som uændret arbejdsrumsindhold', async () => {
    const { source, session } = await open();
    source.replaceBytes(JSON.stringify(JSON.parse(source.bytes), null, 2));
    await session.checkRemote();
    expect(session.snapshot()).toMatchObject({ state: 'unchanged', newer: false });
    expect(session.snapshot().loaded!.basis.version).toBe('2');
  });
  it('opdager ekstern format-6-filændring og genåbner med ny Drive-basis', async () => {
    const source = server();
    const original = syntheticWorkspace().workspace;
    source.replaceBytes(serializeWorkspace(original));
    const session = new WorkspaceSession(source.client());
    await session.open('file');
    const firstBasis = structuredClone(session.snapshot().loaded!.basis);
    const external = structuredClone(original);
    external.athleteSkills[0]!.note = 'Syntetisk ekstern note.';
    external.athleteSkills[0]!.updatedAt = '2026-11-10T12:00:00.000Z';
    external.revision += 1;
    external.updatedAt = '2026-11-10T12:00:00.000Z';
    source.replaceBytes(serializeWorkspace(external));
    await session.checkRemote();
    expect(session.snapshot()).toMatchObject({ state: 'conflict', newer: true });
    expect(session.snapshot().loaded!.basis).toEqual(firstBasis);
    await session.open('file');
    expect(session.snapshot().loaded!.basis).not.toEqual(firstBasis);
    expect(session.snapshot().draft!.athleteSkills[0]!.note).toBe('Syntetisk ekstern note.');
    expect(session.snapshot().draft!.recentOperations).toEqual(original.recentOperations);
    expect(session.dirty()).toBe(false);
  });
  it('serialiserer dobbeltklik og bevarer redigering under upload', async () => {
    const { source, session } = await open();
    const held = deferred();
    const entered = deferred();
    source.afterPut(async () => {
      entered.resolve();
      await held.promise;
    });
    add(session);
    const first = session.save();
    expect(session.save()).toBe(first);
    await entered.promise;
    add(session, 'Nyere lokal');
    held.resolve();
    await first;
    expect(session.snapshot().state).toBe('changed');
    expect(session.snapshot().draft!.teams).toHaveLength(2);
    expect(JSON.parse(source.bytes).teams).toHaveLength(1);
    expect(source.puts).toBe(1);
    await session.save();
    expect(session.snapshot().state).toBe('saved');
    expect(source.puts).toBe(2);
  });
  it('genkender operationen efter mistet svar uden endnu en upload', async () => {
    const { source, session } = await open();
    add(session);
    source.drop();
    await session.save();
    expect(session.snapshot().state).toBe('error');
    await session.save();
    expect(session.snapshot().state).toBe('saved');
    expect(source.puts).toBe(1);
    expect(session.snapshot().loaded!.workspace.recentOperations).toHaveLength(1);
  });
  it('genkender gennemført operation men giver aldrig gammel kladde en nyere basis', async () => {
    const { source, session } = await open();
    add(session);
    source.drop();
    await session.save();
    source.external();
    await session.save();
    expect(session.snapshot()).toMatchObject({ state: 'conflict', operationCompleted: true, newer: true });
    expect(session.snapshot().loaded!.basis.version).toBe('1');
    expect(session.snapshot().draft!.teams).toHaveLength(1);
    await session.save();
    expect(source.puts).toBe(1);
  });
  it('nyttelast-hash omfatter ingen afledte revisionsfelter', async () => {
    const { session } = await open();
    add(session);
    const original = workspacePayload(session.snapshot().draft!);
    await session.save();
    expect(workspacePayload(session.snapshot().draft!)).toBe(original);
    expect(session.snapshot().draft!.recentOperations[0]!.payloadHash).toMatch(/^[a-f0-9]{64}$/);
  });
  it('bevarer en ugemt kladde og dens status, når adgang udløber før upload', async () => {
    const { source, session } = await open();
    add(session);
    const draft = session.snapshot().draft;
    source.setStatus(401);
    await session.checkRemote();
    await session.save();
    expect(session.snapshot()).toMatchObject({ state: 'changed', message: '', newer: false });
    expect(session.snapshot().draft).toBe(draft);
    expect(source.puts).toBe(0);
  });
  it('afstemmer en gennemført upload, når adgang udløb før bekræftelsen', async () => {
    const { source, session } = await open();
    add(session);
    source.afterPut(async () => { source.setStatus(401); });
    await session.save();
    expect(session.snapshot()).toMatchObject({ state: 'error', newer: false });
    expect(session.snapshot().message).toContain('afventer kontrol');
    source.setStatus(200);
    await session.checkRemote();
    expect(session.snapshot()).toMatchObject({ state: 'saved', operationCompleted: true, newer: false });
    expect(source.puts).toBe(1);
  });
  it.each([403, 404])('bevarer kladde og sandfærdig fejl ved HTTP %i', async (status) => {
    const { source, session } = await open();
    add(session);
    const draft = session.exportDraft();
    source.setStatus(status);
    await session.save();
    expect(session.snapshot().state).toBe('error');
    expect(session.exportDraft()).toBe(draft);
    expect(source.puts).toBe(0);
  });
  it('kræver bevidst kassation før genindlæsning og gemmer aldrig i læsetilstand', async () => {
    const { source, session } = await open();
    add(session);
    source.external();
    await session.checkRemote();
    await expect(session.open('file')).rejects.toMatchObject({ code: 'cancelled' });
    expect(session.snapshot().draft!.teams[0]!.name).toBe('Junior');
    await session.open('file', true);
    expect(session.snapshot().draft!.teams[0]!.name).toBe('Anden træners hold');
    source.setWritable(false);
    await session.checkRemote();
    expect(() => add(session)).toThrow('læseadgang');
  });
  it('sent uploadsvar kan ikke genoprette et ryddet arbejdsrum', async () => {
    const { source, session } = await open();
    const held = deferred();
    const entered = deferred();
    source.afterPut(async () => {
      entered.resolve();
      await held.promise;
    });
    add(session);
    const save = session.save();
    await entered.promise;
    session.clear();
    held.resolve();
    await save;
    expect(session.snapshot().draft).toBeNull();
    expect(JSON.parse(source.bytes).teams).toHaveLength(1);
  });
});


describe('samlet scenariesamling med reserver', () => {
  async function scenarios() {
    const source = server(); source.replaceBytes(serializeWorkspace(scenarioWorkspace()));
    const session = new WorkspaceSession(source.client()); await session.open('file');
    return { source, session };
  }
  it('gemmer, eksporterer og genåbner hele samlingen med prioriterede reserver', async () => {
    const { source, session } = await scenarios(); const workspace = session.snapshot().draft!;
    const plan = workspace.plans[0]!; const scenario = plan.tumbling[0]!; const round = scenario.rounds[0];
    session.edit(setRoundReserves(workspace, plan.id, 'tumbling', scenario.id, round.id, [...round.reserves].reverse()));
    const expected = session.snapshot().draft!;
    expect(JSON.parse(session.exportDraft()).plans).toEqual(expected.plans);
    await session.save(); const reopened = await source.client().read('file');
    expect(reopened.workspace.plans).toEqual(expected.plans); expect(reopened.workspace.athleteSkills).toEqual(expected.athleteSkills);
  });
  it('bevarer nyere Plan B-redigering under upload af Plan A og genkender tabt svar', async () => {
    const { source, session } = await scenarios(); const workspace = session.snapshot().draft!; const plan = workspace.plans[0]!;
    session.edit(renameScenario(workspace, plan.id, 'tumbling', plan.tumbling[0]!.id, 'A ændret'));
    const held = deferred(); const entered = deferred();
    source.afterPut(async () => { entered.resolve(); await held.promise; });
    const save = session.save(); await entered.promise;
    session.edit(renameScenario(session.snapshot().draft!, plan.id, 'tumbling', plan.tumbling[1]!.id, 'B ændret'));
    held.resolve(); await save;
    expect(session.dirty()).toBe(true); expect(JSON.parse(source.bytes).plans[0].tumbling[1].name).toBe('Plan B');
    source.drop(); await session.save(); expect(session.snapshot().state).toBe('error');
    const count = source.puts; await session.save(); expect(source.puts).toBe(count);
    expect(session.dirty()).toBe(false); expect((await source.client().read('file')).workspace.plans[0]!.tumbling.map((item) => item.name)).toEqual(['A ændret', 'B ændret']);
  });
  it('nyere fil giver konflikt uden tab af kladdens scenarier og reserver', async () => {
    const { source, session } = await scenarios(); const workspace = session.snapshot().draft!; const plan = workspace.plans[0]!;
    session.edit(renameScenario(workspace, plan.id, 'tumbling', plan.tumbling[1]!.id, 'B lokalt'));
    const draft = session.exportDraft(); source.external(); const newer = source.bytes;
    await session.save(); expect(session.snapshot().state).toBe('conflict'); expect(session.exportDraft()).toBe(draft); expect(source.bytes).toBe(newer);
  });
  it.each([3, 4, 7])('gennemgang fletter en nyere fil i format %i mod den migrerede basis og gemmer format 8', async (version) => {
    const { source, session } = await scenarios(); const workspace = session.snapshot().draft!; const plan = workspace.plans[0]!;
    session.edit(renameScenario(workspace, plan.id, 'tumbling', plan.tumbling[1]!.id, 'B lokalt'));
    const remote = renameScenario(workspace, plan.id, 'tumbling', plan.tumbling[0]!.id, 'A eksternt');
    source.replaceBytes(JSON.stringify(version === 3 ? withoutSpots(remote) : version === 4 ? withoutAmbitions(remote) : workspaceV7(remote))); const legacy = source.bytes;
    await session.beginReview();
    expect(session.snapshot().review?.result?.status).toBe('valid');
    expect(await session.applyReview()).toBe(true);
    expect(session.snapshot().draft?.plans[0]!.tumbling.map((item) => item.name).slice(0, 2)).toEqual(['A eksternt', 'B lokalt']);
    expect(session.snapshot().state).toBe('changed'); expect(source.puts).toBe(0); expect(source.bytes).toBe(legacy);
    await session.save();
    expect(JSON.parse(source.bytes).schemaVersion).toBe(8); expect(session.dirty()).toBe(false);
  });
  it('gennemgang fletter en ekstern format 6-fil med uafklaret skruefordeling som out', async () => {
    const { source, session } = await scenarios(); const workspace = session.snapshot().draft!; const plan = workspace.plans[0]!;
    session.edit(renameScenario(workspace, plan.id, 'tumbling', plan.tumbling[1]!.id, 'B lokalt'));
    const jump = { family: 'salto', direction: 'forward' as const, rotationQuarterTurns: 8, bodyPositions: ['tuck' as const, 'tuck' as const], twistsHalfTurns: 1,
      twistDistribution: [1, 0], apparatus: 'trampet' as const, takeoff: 'two-feet' as const, landing: 'feet' as const, variant: {} };
    const remote = registerAthleteSkill(workspace, workspace.athletes[0]!.id,
      { id: 'syntetisk-dobbelt-180', name: 'Syntetisk dobbelt 180', archived: false, discipline: 'trampet', jump }).workspace;
    source.replaceBytes(JSON.stringify({ ...workspaceV7(remote), schemaVersion: 6,
      skills: remote.skills.map((skill) => skill.id === 'syntetisk-dobbelt-180' && skill.discipline === 'trampet' ? { ...skill, jump: { ...skill.jump, twistDistribution: [] } } : skill) }));
    await session.beginReview();
    expect(session.snapshot().review?.result?.status).toBe('valid');
    expect(await session.applyReview()).toBe(true);
    const merged = session.snapshot().draft!;
    const skill = merged.skills.find((item) => item.id === 'syntetisk-dobbelt-180')!;
    expect(skill.discipline === 'trampet' && skill.jump.twistDistribution).toEqual([0, 1]);
    expect(merged.plans[0]!.tumbling[1]!.name).toBe('B lokalt');
    await session.save();
    expect(JSON.parse(source.bytes).schemaVersion).toBe(8);
  });
  it('gennemgang afviser en nyere fil i format 1 eller 2 uden at ændre kladden', async () => {
    const { source, session } = await scenarios(); add(session); const draft = session.exportDraft();
    const legacy = withoutSpots(session.snapshot().loaded!.workspace);
    source.replaceBytes(JSON.stringify({ ...legacy, schemaVersion: 2, plans: legacy.plans.map((plan) => ({ ...plan, tumbling: plan.tumbling[0]!.rounds.map(({ reserves: _reserves, ...round }) => { void _reserves; return round; }), trampet: plan.trampet[0]!.rounds.map(({ reserves: _reserves, ...round }) => { void _reserves; return round; }) })) }));
    await session.beginReview();
    expect(session.snapshot().review).toMatchObject({ status: 'error', message: 'Den nyeste fil kræver migration og kan ikke flettes.' });
    expect(session.exportDraft()).toBe(draft); expect(source.puts).toBe(0);
  });
});
