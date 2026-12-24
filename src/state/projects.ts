import { buildProject, closeProject, PROJECT_STATUS_TEXT } from "@/domain/actions";
import { capitalize } from "@/domain/text";
import type { AppState, Core } from "./types";

type Projects = Pick<AppState, "acceptProject" | "addProject" | "editProject" | "changeProject">;

export function projectsSlice({ get, tools, commit, newTask }: Core): Projects {
  return {
    acceptProject(projectId) {
      const project = get().snapshot.projects[projectId];
      if (!project) return;
      const tasks = Object.fromEntries(project.firstSteps.map((title) => newTask(title, { projectId, example: project.example })).map((task) => [task.id, task]));
      commit({ projects: { [projectId]: { ...project, status: "active", firstSteps: [] } }, tasks }, { summary: `Creaste el proyecto «${project.name}»`, why: "Aceptaste la propuesta.", toast: "Proyecto creado con sus primeras tareas." });
    },
    addProject(name) {
      const title = capitalize(name.replace(/\s+/g, " ").trim()).slice(0, 120);
      if (!title) return null;
      const project = buildProject(title, {}, get().snapshot, tools());
      commit({ projects: { [project.id]: project } }, { summary: `Creaste el proyecto «${title}»`, why: "Lo creaste tú.", toast: "Proyecto creado." });
      return project.id;
    },
    editProject(projectId, patch, summary) {
      const project = get().snapshot.projects[projectId];
      if (project) commit({ projects: { [projectId]: { ...project, ...patch } } }, { summary: `${summary} en «${project.name}»`, why: "Lo cambiaste tú." });
    },
    changeProject(projectId, status, open = "keep") {
      const project = get().snapshot.projects[projectId];
      if (!project) return;
      commit(closeProject(project, status, open, get().snapshot, tools().now.toISOString()), { summary: `«${project.name}» pasó a ${PROJECT_STATUS_TEXT[status].toLowerCase()}`, why: "Lo cambiaste tú.", ...(status === "done" ? { moment: "project" as const } : {}), toast: { proposed: "Hecho.", active: "Proyecto activo.", paused: "En pausa. Sus tareas esperan, sin cambiar.", done: "Proyecto terminado.", archived: "Archivado. Puedes recuperarlo en Terminadas." }[status] });
    },
  };
}
