import { t } from "../../i18n";
import { Button, TextInput } from "@mantine/core";
import { useState } from "react";

/** Name and one-line reason for the next saved version. */
export function SaveForm({ next, busy, onSave, onCancel }: { next: number; busy: boolean; onSave: (name: string, note: string) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [missing, setMissing] = useState("");
  return <form className="design-save" onSubmit={e => {
    e.preventDefault();
    if (!name.trim() || !note.trim()) { setMissing(t("Give the version a short name and a one-line reason.")); return; }
    onSave(name.trim(), note.trim());
  }}>
    <TextInput size="xs" placeholder={t("v{next} name, e.g. Softer controls", { next })} value={name} maxLength={80} aria-label={t("Version name")}
      onChange={e => { setName(e.currentTarget.value); setMissing(""); }} autoFocus />
    <TextInput size="xs" placeholder={t("Why? One line")} value={note} maxLength={500} aria-label={t("Reason for this version")}
      onChange={e => { setNote(e.currentTarget.value); setMissing(""); }} />
    <div className="design-actions">
      <Button size="xs" type="submit" loading={busy}>{t("Save v")}{next}</Button>
      <Button size="xs" variant="default" onClick={onCancel} disabled={busy}>{t("Cancel")}</Button>
    </div>
    {missing && <p className="design-error" role="alert">{missing}</p>}
  </form>;
}
