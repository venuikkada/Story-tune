import type { ReactNode } from "react";
import { useT } from "../lib/i18n";
import { VoiceNotes } from "./VoiceNotes";

interface Props {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  example?: string;
  optional?: boolean;
  multiline?: boolean;
  /** if set, shows a "record voice note" button saved under this key */
  voiceKey?: string;
  type?: string;
  maxLength?: number;
  placeholder?: string;
  list?: string;
  children?: ReactNode;
}

/** A labelled text box with an example underneath and an optional voice note. */
export function Field({ id, label, value, onChange, example, optional, multiline, voiceKey, type = "text", maxLength, placeholder, list, children }: Props) {
  const t = useT();
  return (
    <div className="field">
      <label htmlFor={id}>
        {label} {optional && <span className="optional-tag">({t("optional")})</span>}
      </label>
      {multiline ? (
        <textarea
          id={id}
          className="textarea"
          value={value}
          maxLength={maxLength ?? 4000}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          id={id}
          className="input"
          type={type}
          value={value}
          maxLength={maxLength ?? 200}
          placeholder={placeholder}
          list={list}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {example && <div className="hint">{example}</div>}
      {voiceKey && <VoiceNotes voiceKey={voiceKey} />}
      {children}
    </div>
  );
}
