import { t } from "./i18n";
import { useState } from "react";
import { projectTags, type Row, type Workspace } from "./model";

const coreDocuments = [
  { title: "Product Brief", type: "product-vision", titles: ["product brief", "product vision"] },
  { title: "User Experiences", type: "user-story", titles: ["user experiences"] },
  { title: "Technical Stack", type: "architecture-topic", titles: ["technical stack", "tech stack"] },
  { title: "Design Profile", type: "design-topic", titles: ["design profile"] },
];
const defaultRoles = ["Product Manager", "Solution Architect", "Product Designer", "Frontend Programmer", "Backend Programmer", "Code Reviewer"];

export function ProjectResources({ db, project }: { db: Workspace; project: string }) {
  const [tag, setTag] = useState("");
  const documents = db.documents.filter(row => row.project === project);
  const roles = db.roles.filter(row => row.project === project);
  const missing = defaultRoles.filter(name => !roles.some(row => row.name.trim().toLowerCase() === name.toLowerCase()));
  const catalog = projectTags(documents);
  const entry = catalog.find(item => item.id === tag);
  const tickets = db.tickets.filter(row => row.project === project);
  const related = (rows: Row[], kind: "documents" | "tickets") => rows.filter(row => row.tags?.includes(tag))
    .map(row => <li key={row.id}><a href={`#${kind}/${row.id}`}>{row.name}</a> <small>{kind === "tickets" ? t("Ticket") : row.document_type === "screen-inventory" ? t("Visuals") : t("Document")}</small></li>);
  const matches = tag ? [...related(documents, "documents"), ...related(tickets, "tickets")] : [];
  return <section className="project-resources">
    <h2>{t("Project setup")}</h2>
    <dl>{coreDocuments.map(core => {
      const rows = documents.filter(row => row.document_type === core.type && core.titles.includes(row.name.trim().toLowerCase()));
      return <div key={core.title}><dt>{t(core.title)}</dt><dd>{rows.length ? rows.map(row =>
        <a key={row.id} href={`#documents/${row.id}`}>{rows.length === 1 ? t("Open document") : t("{name} · Revision {revision}", { name: row.name, revision: row.revision })}</a>) : t("Missing")}</dd></div>;
    })}</dl>
    <details><summary>{t("Default roles · {ready} of 6 ready", { ready: 6 - missing.length })}</summary>
      {missing.length > 0 && <p>{t("Missing: {names}.", { names: missing.map(name => t(name)).join(", ") })}</p>}
      <ul>{roles.map(row => <li key={row.id}><a href={`#roles/${row.id}`}>{row.name}</a></li>)}</ul>
    </details>
    {catalog.length > 0 && <details><summary>{t("Find related work by tag")}</summary>
      <label>{t("Project tag")} <select value={tag} onChange={event => setTag(event.target.value)}>
        <option value="">{t("Choose a tag")}</option>
        {catalog.map(item => <option value={item.id} key={item.id}>{item.label}{item.state === "Retired" ? t(" (retired)") : ""}</option>)}
      </select></label>
      {entry && <><p>{entry.meaning || entry.id}</p>{matches.length ? <ul>{matches}</ul> : <p>{t("No records use this tag yet.")}</p>}</>}
    </details>}
  </section>;
}
