import type { Workspace, WorkspaceV7 } from '@teamgym/domain';

export function workspaceV7(workspace: Workspace): WorkspaceV7 {
  const copy = structuredClone(workspace);
  return {
    ...copy, schemaVersion: 7,
    plans: copy.plans.map(({ competitions, ...plan }) => {
      void competitions;
      return plan;
    }),
  };
}
