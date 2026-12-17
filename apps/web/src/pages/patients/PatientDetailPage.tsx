import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeftIcon, EnvelopeIcon } from "@heroicons/react/24/outline";
import type { Patient } from "@tartean/domain";
import { dischargePatient, getPatient, resendInvitation, updatePatient, type InvitationInfo } from "../../api/patients";
import { ApiError } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { Button } from "../../ui";
import { EmptyState } from "../EmptyState";
import { ConfirmDialog } from "./ConfirmDialog";
import { errorMessage, formatDate, InvitationPanel, StatusBadge } from "./shared";
import "./patients.css";

const TABS = [
  { id: "pauta", label: "Pauta", title: "Aún no hay una pauta", text: "Cuando prepares la pauta de este paciente, la verás aquí." }, // TODO(#13): leer GET /patients/{id}/plans/current
  { id: "seguimiento", label: "Seguimiento", title: "Todavía no hay seguimiento", text: "Cuando el paciente empiece a registrar sus sesiones, verás aquí su evolución." },
  { id: "historia", label: "Historia clínica", title: "La historia clínica está en camino", text: "Aquí podrás consultar y ampliar las notas de este paciente." },
  { id: "mensajes", label: "Mensajes", title: "No hay mensajes todavía", text: "Las conversaciones con este paciente aparecerán aquí." },
] as const;

export function PatientDetailPage() {
  const { id = "" } = useParams();
  const { api } = useAuth();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("pauta");

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [invitation, setInvitation] = useState<InvitationInfo | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      setPatient(await getPatient(api, id));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else setError(errorMessage(err, "No hemos podido cargar la ficha."));
    } finally {
      setLoading(false);
    }
  }, [api, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const back = (
    <Link to="/pacientes" className="back-link">
      <ArrowLeftIcon width={24} height={24} aria-hidden="true" />
      Volver a pacientes
    </Link>
  );

  if (loading)
    return (
      <p role="status" className="body">
        Cargando la ficha…
      </p>
    );
  if (notFound || !patient)
    return (
      <>
        {back}
        {notFound ? (
          <EmptyState title="No encontramos a este paciente">Puede que el enlace no sea correcto. Vuelve a la lista y búscalo por su nombre.</EmptyState>
        ) : (
          <section className="empty" role="alert">
            <h2 className="title-md empty-title">No hemos podido cargar la ficha</h2>
            <p className="body-lg empty-text">{error} Inténtalo de nuevo en unos segundos.</p>
            <Button variant="secondary" onClick={() => void load()}>
              Reintentar
            </Button>
          </section>
        )}
      </>
    );

  const startEdit = () => {
    setName(patient.name);
    setEmail(patient.email ?? "");
    setBirthYear(patient.birthYear ? String(patient.birthYear) : "");
    setEditError(null);
    setSaved(null);
    setEditing(true);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setEditError(null);
    if (!name.trim()) return setEditError("El nombre no puede quedar vacío.");
    const body: { name?: string; email?: string; birthYear?: number } = {};
    if (name.trim() !== patient.name) body.name = name.trim();
    if (patient.status === "invitado" && email.trim() !== (patient.email ?? "")) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setEditError("Revisa el email: parece que le falta algo.");
      body.email = email.trim();
    }
    if (birthYear.trim() !== (patient.birthYear ? String(patient.birthYear) : "") && birthYear.trim()) {
      const y = Number(birthYear);
      if (!Number.isInteger(y) || y < 1900 || y > new Date().getFullYear()) return setEditError("Escribe un año de nacimiento válido, por ejemplo 1980.");
      body.birthYear = y;
    }
    if (Object.keys(body).length === 0) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      setPatient(await updatePatient(api, patient.patientId, body));
      setEditing(false);
      setSaved("Hemos guardado los cambios.");
    } catch (err) {
      setEditError(
        err instanceof ApiError && err.status === 409
          ? "El email ya no se puede cambiar porque el paciente ha activado su cuenta. Puedes cambiar el resto de datos."
          : errorMessage(err, "No hemos podido guardar los cambios. Inténtalo de nuevo."),
      );
    } finally {
      setSaving(false);
    }
  };

  const resend = async () => {
    setBusy(true);
    setActionError(null);
    try {
      setInvitation((await resendInvitation(api, patient.patientId)).invitation);
    } catch (err) {
      setActionError(
        err instanceof ApiError && err.status === 409
          ? "Este paciente ya no está pendiente de invitación, así que no hace falta reenviarla."
          : errorMessage(err, "No hemos podido reenviar la invitación."),
      );
    } finally {
      setBusy(false);
    }
  };

  const discharge = async () => {
    setBusy(true);
    setActionError(null);
    try {
      setPatient(await dischargePatient(api, patient.patientId));
      setInvitation(null);
      setConfirming(false);
      setSaved("El alta clínica está registrada.");
    } catch (err) {
      setConfirming(false);
      setActionError(errorMessage(err, "No hemos podido registrar el alta. Inténtalo de nuevo."));
    } finally {
      setBusy(false);
    }
  };

  const current = TABS.find((t) => t.id === tab)!;

  return (
    <>
      {back}
      <header className="patient-head">
        <div>
          <h1 className="title-lg page-title">{patient.name}</h1>
          <p className="patient-state">
            <StatusBadge status={patient.status} />
          </p>
        </div>
        <div className="actions">
          {patient.status === "invitado" ? (
            <Button variant="secondary" onClick={() => void resend()} disabled={busy}>
              <EnvelopeIcon width={24} height={24} aria-hidden="true" />
              Reenviar invitación
            </Button>
          ) : null}
          {patient.status !== "alta" ? (
            <Button variant="secondary" onClick={() => setConfirming(true)} disabled={busy}>
              Dar de alta clínica
            </Button>
          ) : null}
        </div>
      </header>

      {saved ? (
        <p className="form-notice" role="status">
          {saved}
        </p>
      ) : null}
      {actionError ? (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      ) : null}
      {invitation ? <InvitationPanel invitation={invitation} patientName={patient.name} /> : null}

      {editing ? (
        <form className="form-card" onSubmit={save} noValidate aria-label="Editar datos de contacto">
          <div className="field">
            <label className="body" htmlFor="ed-nombre">
              Nombre
            </label>
            <input id="ed-nombre" className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label className="body" htmlFor="ed-email">
              Email
            </label>
            <input id="ed-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} disabled={patient.status !== "invitado"} aria-describedby="ed-email-hint" />
            <p id="ed-email-hint" className="field-hint">
              {patient.status === "invitado" ? "Si lo cambias, reenvía la invitación a la nueva dirección." : "Solo se puede cambiar mientras el paciente no haya activado su cuenta."}
            </p>
          </div>
          <div className="field">
            <label className="body" htmlFor="ed-anio">
              Año de nacimiento
            </label>
            <input id="ed-anio" inputMode="numeric" className="input" value={birthYear} onChange={(e) => setBirthYear(e.target.value)} />
          </div>
          {editError ? (
            <p className="form-error" role="alert">
              {editError}
            </p>
          ) : null}
          <div className="actions">
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando…" : "Guardar cambios"}
            </Button>
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <section className="summary" aria-label="Datos del paciente">
          <dl className="facts">
            <div>
              <dt>Email</dt>
              <dd>{patient.email ?? "Sin email"}</dd>
            </div>
            <div>
              <dt>Año de nacimiento</dt>
              <dd>{patient.birthYear ?? "Sin indicar"}</dd>
            </div>
            <div>
              <dt>Alta en Tartean</dt>
              <dd>{formatDate(patient.createdAt)}</dd>
            </div>
            {patient.dischargedAt ? (
              <div>
                <dt>Alta clínica</dt>
                <dd>{formatDate(patient.dischargedAt)}</dd>
              </div>
            ) : null}
          </dl>
          <Button variant="ghost" onClick={startEdit}>
            Editar contacto
          </Button>
        </section>
      )}

      <div>
        <div role="tablist" aria-label="Secciones de la ficha" className="tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="panel-ficha"
              tabIndex={tab === t.id ? 0 : -1}
              className={tab === t.id ? "tab tab-active" : "tab"}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => {
                const i = TABS.findIndex((x) => x.id === tab);
                const next = e.key === "ArrowRight" ? (i + 1) % TABS.length : e.key === "ArrowLeft" ? (i + TABS.length - 1) % TABS.length : -1;
                if (next >= 0) {
                  e.preventDefault();
                  setTab(TABS[next]!.id);
                  document.getElementById(`tab-${TABS[next]!.id}`)?.focus();
                }
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="panel-ficha" aria-labelledby={`tab-${tab}`} className="tabpanel">
          <EmptyState title={current.title}>{current.text}</EmptyState>
        </div>
      </div>

      {confirming ? (
        <ConfirmDialog title={`Dar de alta a ${patient.name}`} confirmLabel="Sí, dar de alta" busy={busy} onConfirm={() => void discharge()} onCancel={() => setConfirming(false)}>
          Se registrará el alta clínica y el paciente pasará a "De alta". Su historia se conserva y no se borra nada.
        </ConfirmDialog>
      ) : null}
    </>
  );
}
