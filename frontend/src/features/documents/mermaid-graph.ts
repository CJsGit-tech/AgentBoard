// Pure helpers for Mermaid blocks in the document reader. Kept free of
// React and of the mermaid library so they can be unit-tested in Node.

export function isMermaidBlock(info?: string): boolean {
  return (info || "").trim().split(/\s+/)[0].toLowerCase() === "mermaid";
}

const kinds: [RegExp, string][] = [
  [/^(flowchart|graph)\b/, "Flowchart"],
  [/^stateDiagram(-v2)?\b/, "State diagram"],
  [/^sequenceDiagram\b/, "Sequence diagram"],
  [/^classDiagram(-v2)?\b/, "Class diagram"],
  [/^erDiagram\b/, "Entity relationship diagram"],
  [/^gantt\b/, "Gantt chart"],
  [/^journey\b/, "User journey"],
  [/^pie\b/, "Pie chart"],
  [/^mindmap\b/, "Mind map"],
  [/^timeline\b/, "Timeline"],
  [/^C4\w*\b/, "C4 diagram"],
  [/^architecture(-beta)?\b/, "Architecture diagram"],
];

/** Accessible name for a rendered graph: its accTitle if given, else its kind, plus the section it sits in. */
export function graphLabel(source: string, context?: string, translateKind: (kind: string) => string = kind => kind): string {
  const title = /^\s*accTitle\s*:\s*(.+)$/m.exec(source)?.[1].trim();
  const body = source.replace(/^\s*---\r?\n[\s\S]*?\r?\n---\s*(\r?\n|$)/, "");
  const first = body.split(/\r?\n/).map(l => l.trim()).find(l => l && !l.startsWith("%%")) || "";
  const kind = kinds.find(([pattern]) => pattern.test(first))?.[1] || "Diagram";
  const name = title || translateKind(kind);
  return context ? `${context}: ${name}` : name;
}
