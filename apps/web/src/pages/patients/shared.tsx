import { useState } from "react";
import { ClipboardDocumentIcon, CheckIcon } from "@heroicons/react/24/outline";
import type { PatientStatus } from "@tartean/domain";
import { invitationLink, type InvitationInfo } from "../../api/patients";
import { Button } from "../../ui";
import "./patients.css";

export const STATUS_LABEL: Record<PatientStatus, string> = { invitado: "Invitado", activo: "Activo", alta: "De alta" };

/** El estado siempre va con texto; el color solo refuerza. */
export function StatusBadge({ status }: { status: PatientStatus }) {
  return <span className={`status status-${status}`}>{STATUS_LABEL[status]}</span>;
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
}

export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="field">
      <label className="body" htmlFor={`copy-${label}`}>
        {label}
      </label>
      <div className="copy-row">
        <input id={`copy-${label}`} className="input copy-input" readOnly value={value} onFocus={(e) => e.currentTarget.select()} />
        <Button variant="secondary" onClick={copy} aria-label={`Copiar ${label.toLowerCase()}`}>
          {copied ? <CheckIcon width={24} height={24} aria-hidden="true" /> : <ClipboardDocumentIcon width={24} height={24} aria-hidden="true" />}
          {copied ? "Copiado" : "Copiar"}
        </Button>
      </div>
    </div>
  );
}

/** Se muestra una sola vez: el servidor no guarda el token, solo su huella. */
export function InvitationPanel({ invitation, patientName }: { invitation: InvitationInfo; patientName: string }) {
  return (
    <section className="invitation" aria-labelledby="invitacion-titulo">
      <h2 id="invitacion-titulo" className="title-md">
        Invitación para {patientName}
      </h2>
      <p className="body" role="alert">
        Cópiala ahora: por seguridad solo se muestra esta vez. Caduca el {formatDate(invitation.expiresAt)}. Si se pierde, puedes reenviar otra desde la ficha.
      </p>
      <CopyField label="Enlace de invitación" value={invitationLink(invitation.token)} />
      <CopyField label="Código de invitación" value={invitation.token} />
    </section>
  );
}
