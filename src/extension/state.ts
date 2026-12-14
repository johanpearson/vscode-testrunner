import type { HelperEvent, PanelState, TestProject } from "../shared/messages.js";

type TestsState = Extract<PanelState, { kind: "tests" }>;

export const loadingState: TestsState = { kind: "tests", loading: true, problems: [], projects: [] };

export function applyEvent(state: PanelState, event: HelperEvent): PanelState {
  if (state.kind !== "tests") return state;
  switch (event.kind) {
    case "project":
      return { ...state, projects: withProject(state.projects, event.project) };
    case "loaded":
      return { ...state, loading: false };
    case "problem":
      return state.problems.includes(event.message)
        ? state
        : { ...state, problems: [...state.problems, event.message] };
    default: {
      const _exhaustive: never = event;
      return _exhaustive;
    }
  }
}

function withProject(projects: TestProject[], project: TestProject): TestProject[] {
  const known = projects.some((other) => other.path === project.path);
  return known ? projects.map((other) => (other.path === project.path ? project : other)) : [...projects, project];
}
