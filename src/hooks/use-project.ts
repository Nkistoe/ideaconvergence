/**
 * Tracks which project the project-scoped pages (/ide, /flow, /activity) are
 * acting on. The choice is persisted so reloading a page keeps context, and it
 * self-heals when the stored id no longer exists.
 */
import { useCallback, useEffect, useState } from "react";
import { listProjects } from "@/lib/api";
import { useAsync, type AsyncState } from "@/hooks/use-omni";
import type { Project } from "@shared/types";

const STORAGE_KEY = "omni.activeProjectId";

export interface ActiveProjectState {
  projects: AsyncState<Project[]>;
  activeId: string | null;
  activeProject: Project | null;
  setActiveId: (id: string | null) => void;
  reload: () => void;
}

export function useActiveProject(): ActiveProjectState {
  const projects = useAsync<Project[]>((signal) => listProjects(signal), []);
  const [activeId, setActiveIdState] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const setActiveId = useCallback((id: string | null) => {
    setActiveIdState(id);
    try {
      if (id) localStorage.setItem(STORAGE_KEY, id);
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* storage unavailable — selection stays in-memory */
    }
  }, []);

  const list = projects.data ?? [];

  useEffect(() => {
    if (list.length === 0) return;
    if (!activeId || !list.some((project) => project.id === activeId)) {
      setActiveId(list[0].id);
    }
  }, [list, activeId, setActiveId]);

  const activeProject = list.find((project) => project.id === activeId) ?? null;

  return { projects, activeId, activeProject, setActiveId, reload: projects.reload };
}
