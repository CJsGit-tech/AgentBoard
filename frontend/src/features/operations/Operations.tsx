import { t } from "../../i18n";
import { useSyncExternalStore } from "react";
import { blocks, conflicts, inFlight, operations, type OperationStore } from "./operation-store";
import "./operations.css";

export function useOperations(store = operations) { return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot); }
export function useOperationLock(resources: string[]) { return useOperations().some(op => blocks(op) && conflicts(op.resources, resources)); }
export function OperationFeedback({ store = operations }: { store?: OperationStore }) {
  const items = useOperations(store);
  return <section className="operation-feedback" aria-label={t("Pending changes")} aria-live="polite" aria-relevant="additions text">
    {items.map(op => <div key={op.id} className="operation-notice" data-phase={op.phase} data-pending={inFlight(op)}>
      <span className="operation-mark" aria-hidden="true">{inFlight(op) ? "◌" : "!"}</span>
      <span><strong>{op.label}</strong><span role={op.phase === "failed" || op.phase === "sync-failed" || op.phase === "uncertain" ? "alert" : "status"}>{op.phase === "sync-failed"
        ? t("{result}; refresh failed. Retry sync to load the latest data.", {result:t(op.completed)})
        : op.phase === "failed" && op.message.startsWith(op.label + " failed. ")
          ? t("{label} failed. {error}", {label:op.label, error:t(op.message.slice((op.label + " failed. ").length))})
          : t(op.message)}</span></span>
      {!inFlight(op) && (blocks(op)
        ? <button type="button" onClick={() => void store.retry(op.id)}>{op.phase === "uncertain" ? t("Check saved state") : t("Retry sync")}</button>
        : <button type="button" aria-label={t("Dismiss operation error")} onClick={() => store.dismiss(op.id)}>{t("Dismiss")}</button>)}
    </div>)}
  </section>;
}
