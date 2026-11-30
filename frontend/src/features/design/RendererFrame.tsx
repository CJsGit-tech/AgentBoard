import { useEffect, useRef, useState } from "react";

/** The renderer runs sandboxed on the canvas-only origin. It draws each component from its own code. */
export const rendererOrigin = () => `${window.location.protocol}//${window.location.hostname}:8081`;

type Props = {
  url: string;
  title: string;
  mode: "screen" | "preview";
  screen?: string;
  state?: string;
  component?: string;
  highlight?: string | null;
  onSelect?: (component: string) => void;
  className?: string;
  style?: React.CSSProperties;
  /** Load immediately even when off screen (canvas artboards are placed by transform, so lazy loading never fires). */
  eager?: boolean;
};

export function RendererFrame({ url, title, mode, screen, state, component, highlight, onSelect, className, style, eager }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [message, setMessage] = useState("");
  const latest = useRef({ mode, screen, state, component, highlight });
  latest.current = { mode, screen, state, component, highlight };
  const select = useRef(onSelect);
  select.current = onSelect;

  const send = () => frame.current?.contentWindow?.postMessage(
    { source: "agentboard", type: "render", ...latest.current, values: {}, highlight: latest.current.highlight || null }, rendererOrigin());

  useEffect(() => {
    setStatus("loading");
    const timer = window.setTimeout(() => setStatus(s => s === "loading" ? "failed" : s), 20000);
    function receive(event: MessageEvent) {
      if (event.origin !== rendererOrigin() || event.source !== frame.current?.contentWindow) return;
      const data = event.data || {};
      if (data.source !== "agentboard-renderer") return;
      if (data.type === "ready") { setStatus("ready"); setMessage(""); send(); }
      else if (data.type === "select" && typeof data.component === "string") select.current?.(data.component);
      else if (data.type === "error") { setStatus("failed"); setMessage(String(data.message || "")); }
    }
    window.addEventListener("message", receive);
    return () => { window.clearTimeout(timer); window.removeEventListener("message", receive); };
  }, [url]);

  useEffect(() => { if (status === "ready") send(); }, [status, mode, screen, state, component, highlight]);

  return <div className={"design-frame " + (className || "")} style={style} aria-busy={status === "loading"}>
    {status === "loading" && <p className="design-frame-note" role="status">Loading…</p>}
    {status === "failed" && <p className="design-frame-note" role="alert">
      {message || "The renderer did not respond."}{" "}
      <button className="link" onClick={() => { setStatus("loading"); frame.current?.setAttribute("src", rendererOrigin() + url); }}>Retry</button>
    </p>}
    <iframe ref={frame} title={title} src={rendererOrigin() + url} loading={mode === "preview" && !eager ? "lazy" : "eager"}
      sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />
  </div>;
}
