import { t } from "./i18n";
import { useMemo, useState } from "react";
import { Button, SegmentedControl, TextInput } from "@mantine/core";
import "./features/library/cards.css";
import { Icon } from "./Common";
import { InfoHelp } from "./features/help/InfoHelp";
import { ago, perDay, SparkColumns, StatusBar, StatusLegend } from "./features/charts/primitives";
import {
  type Row,
  type Workspace,
  type ProjectSummary,
} from "./model";

type Props = {
  db: Workspace;
  portfolio?: () => void;
  openProject: (id: string) => void;
  editProject: (row?: Row) => void;
};

type Sort = "Recent" | "Name" | "Progress";
const progress = (project: Row) => {
  const total = totalTickets(project.summary);
  return total ? (project.summary?.statuses.Done || 0) / total : -1;
};

export function Projects({ db, openProject, editProject, portfolio }: Props) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("Recent");
  const matches = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    const found = db.projects.filter((project) =>
      !term || `${project.name}\n${project.description || ""}`.toLocaleLowerCase().includes(term),
    );
    return [...found].sort((a, b) => sort === "Name" ? a.name.localeCompare(b.name)
      : sort === "Progress" ? progress(b) - progress(a)
      : (Date.parse(b.summary?.last_activity || "") || 0) - (Date.parse(a.summary?.last_activity || "") || 0));
  }, [db.projects, query, sort]);
  const completed = matches.reduce((n, project) => n + (project.summary?.statuses.Done || 0), 0);
  const total = matches.reduce((n, project) => n + totalTickets(project.summary), 0);
  const blockerProjects = matches.filter(project => project.summary?.statuses.Blocked).length;
  if (!db.projects.length) return <section className="first-project" aria-labelledby="start-title">
    <div className="first-project-art">
      <img width="1280" height="1280" src="/project-layers.png" alt="" draggable={false} />
    </div>
    <h1 id="start-title">{t("Create your first project")}</h1>
    <p>{t("Start with an idea. Bring it to life with your team and AI.")}</p>
    <button className="first-project-button" onClick={() => editProject()}>
      <Icon page="plus" />{t("New project")}
    </button>
  </section>;

  return (
    <>
      <header className="heading projects-heading">
        <div>
          <div className="with-info"><h1>{t("Projects")}</h1><InfoHelp label={t("projects")}>{t("Choose a project to open its workspace.")}</InfoHelp></div>
          {total > 0 && <p aria-live="polite">
            <b>{completed}</b> {t("of {total} tickets done across {count} {unit}", { total, count: matches.length, unit: matches.length === 1 ? "project" : "projects" })}
            {blockerProjects ? <> · <b className="warn">{blockerProjects}</b> {t("with blockers")}</> : null}
          </p>}
        </div>
        <div className="projects-actions">
          {portfolio && <Button variant="default" onClick={portfolio}>{t("Portfolio report")}</Button>}
        <Button className="mast-action" leftSection={<Icon page="plus" />} onClick={() => editProject()}>
          {t("New project")}
        </Button>
        </div>
      </header>

      {(db.projects.length > 1 || query) && <div className="folder-tools">
        <TextInput
          type="search"
          aria-label={t("Search projects")}
          placeholder={t("Search projects…")}
          leftSection={<Icon page="search" />}
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
        <SegmentedControl className="folder-sort" size="xs" radius="xl" value={sort} onChange={(value) => setSort(value as Sort)}
          data={["Recent", "Name", "Progress"].map(value => ({ value, label: t(value) }))} aria-label={t("Sort projects")} />
      </div>}

      {matches.length ? (
        <>
          <div className="folders project-index" aria-label={t("Projects")}>
            {matches.map((project) => (
              <ProjectFolder
                key={project.id}
                project={project}
                open={() => openProject(project.id)}
                edit={() => editProject(project)}
              />
            ))}
          </div>
          {total > 0 && <div className="folder-legend"><StatusLegend /></div>}
        </>
      ) : (
        <div className="folder-empty">
          <h2>{t("No matching projects")}</h2>
          <button className="link" onClick={() => setQuery("")}>{t("Clear search")}</button>
        </div>
      )}
    </>
  );
}

function totalTickets(summary?: ProjectSummary) {
  return Object.values(summary?.statuses || {}).reduce((n, count) => n + count, 0);
}

function ProjectFolder({ project, open, edit }: {
  project: Row;
  open: () => void;
  edit: () => void;
}) {
  const counts = project.summary?.statuses || {};
  const total = totalTickets(project.summary);
  const blocked = counts.Blocked || 0;
  const completed = counts.Done || 0;
  const days = perDay(project.summary?.recent_done || []);
  const week = days.reduce((a, b) => a + b, 0);
  const milestones = project.summary?.milestones || 0;
  return (
    <article className="folder v5-project" data-health={!total ? "pending" : blocked ? "blocked" : "clear"}>
      <div className="folder-body">
        <div className="v5-project__top">
          <span className="index-symbol"><Icon page="folder" /></span>
          {milestones > 0 && <span className="index-count">{t(milestones === 1 ? "{count} milestone" : "{count} milestones", { count: milestones })}</span>}
          {blocked ? <span className="v5-chip" data-tone="amber"><span aria-hidden="true">◆</span> {t("{count} blocked", { count: blocked })}</span> : null}
          <button
            type="button"
            className="folder-settings"
            title={t("Project settings")}
            aria-label={t("{name} project settings", { name: project.name })}
            onClick={edit}
          >
            <Icon page="edit" />
          </button>
        </div>
        <h2>
          <button className="folder-title" title={project.name} onClick={open}>
            {project.name}
          </button>
        </h2>
        {project.description
          ? <p className="folder-description">{project.description}</p>
          : <button type="button" className="link v5-project__add" onClick={edit}>{t("Add description")}</button>}
        {total > 0 && <div className="v5-project__progress">
          <div className="v5-project__figure">
            <b>{total ? `${Math.round(100 * completed / total)}%` : "—"}</b>
            <span>{total ? t("{completed} of {total} done · {planned} planned", { completed, total, planned: counts.Planned || 0 }) : t("Progress pending")}</span>
          </div>
          <StatusBar counts={counts} label={t("{name} ticket status", { name: project.name })} />
        </div>}
        <footer className="v5-project__foot">
          {total > 0 && <span className="v5-project__spark">
            <SparkColumns values={days} label={t("{name} tickets done per day, last 7 days", { name: project.name })} />
            <span><b>{week}</b> {t("done this week")}</span>
          </span>}
          <span>{ago(project.summary?.last_activity)}</span>
        </footer>
      </div>
    </article>
  );
}
