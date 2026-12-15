import { t } from "../../i18n";
import { useEffect, useId, useState, type CSSProperties } from "react";
import { graphLabel } from "./mermaid-graph";

type MermaidApi = typeof import("mermaid").default;
let loader: Promise<MermaidApi> | undefined;

// Load and configure Mermaid once, on first use, so pages without graphs never fetch it.
function loadMermaid(): Promise<MermaidApi> {
  loader ??= import("mermaid").then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict", // document text is user data: no scripts, no HTML labels, sanitized output
      suppressErrorRendering: true,
      theme: "neutral",
      fontFamily: "Inter, system-ui, sans-serif",
      // Draw at natural size; the reader frame scrolls wide graphs instead of shrinking their text.
      ...Object.fromEntries(["flowchart", "state", "sequence", "architecture", "class", "er", "gantt", "journey", "c4", "pie", "mindmap", "timeline"]
        .map(kind => [kind, { useMaxWidth: false }])),
    });
    return mermaid;
  }).catch(error => { loader = undefined; throw error; });
  return loader;
}

type GraphState = { status: "loading" } | { status: "ready"; svg: string } | { status: "failed" };

export function MermaidGraph({ source, line, info, context }: { source: string; line: number; info?: string; context?: string }) {
  const id = "md-graph-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [state, setState] = useState<GraphState>({ status: "loading" });

  useEffect(() => {
    let live = true;
    setState({ status: "loading" });
    loadMermaid()
      .then(async mermaid => {
        await mermaid.parse(source); // throws on invalid syntax before anything touches the DOM
        const { svg } = await mermaid.render(id, source);
        if (live) setState({ status: "ready", svg });
      })
      .catch(() => { if (live) setState({ status: "failed" }); });
    return () => { live = false; };
  }, [id, source]);

  if (state.status === "ready") {
    // The natural width lets CSS shrink a wide graph only so far before the frame scrolls.
    const width = Number(/^<svg\b[^>]*?\swidth="([\d.]+)"/.exec(state.svg)?.[1]) || undefined;
    // Mermaid's strict security level sanitizes the SVG it returns.
    return <figure className="reader-graph" data-md-line={line} data-md-info={info} tabIndex={0} role="img"
      aria-label={graphLabel(source, context, t)} style={width ? { "--graph-width": width + "px" } as CSSProperties : undefined}
      dangerouslySetInnerHTML={{ __html: state.svg }}/>;
  }
  const failed = state.status === "failed";
  const code = <pre data-md-line={failed ? undefined : line} data-md-info={failed ? undefined : info} tabIndex={0} aria-label={t("Code example")} aria-busy={state.status === "loading" || undefined}><code>{source}</code></pre>;
  if (state.status === "loading") return code;
  return <div className="reader-graph-fallback" data-md-line={line} data-md-info={info}>
    <p className="reader-graph-note" role="note">{t("Graph could not be drawn. Showing its source.")}</p>
    {code}
  </div>;
}
