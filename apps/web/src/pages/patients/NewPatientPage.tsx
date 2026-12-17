import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { Patient } from "@tartean/domain";
import { createPatient, type InvitationInfo } from "../../api/patients";
import { useAuth } from "../../auth/AuthContext";
import { Button } from "../../ui";
import { errorMessage, InvitationPanel } from "./shared";
import "./patients.css";

interface Errors {
  name?: string;
  email?: string;
  birthYear?: string;
}

export function validateNewPatient(v: { name: string; email: string; birthYear: string }): Errors {
  const errors: Errors = {};
  if (!v.name.trim()) errors.name = "Escribe el nombre del paciente.";
  else if (v.name.trim().length > 120) errors.name = "El nombre es demasiado largo (máximo 120 caracteres).";
  if (!v.email.trim()) errors.email = "Escribe el email al que enviaremos la invitación.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) errors.email = "Revisa el email: parece que le falta algo.";
  if (v.birthYear.trim()) {
    const y = Number(v.birthYear);
    if (!Number.isInteger(y) || y < 1900 || y > new Date().getFullYear()) errors.birthYear = "Escribe un año de nacimiento válido, por ejemplo 1980.";
  }
  return errors;
}

export function NewPatientPage() {
  const { api } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [fictitious, setFictitious] = useState(true);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<{ patient: Patient; invitation: InvitationInfo } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateNewPatient({ name, email, birthYear });
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      setCreated(
        await createPatient(api, {
          name: name.trim(),
          email: email.trim(),
          ...(birthYear.trim() ? { birthYear: Number(birthYear) } : {}),
          fictitious,
        }),
      );
    } catch (err) {
      setFormError(errorMessage(err, "No hemos podido dar de alta al paciente. Inténtalo de nuevo."));
    } finally {
      setSaving(false);
    }
  };

  if (created) {
    return (
      <>
        <h1 className="title-lg page-title">Paciente creado</h1>
        <p className="body-lg">{created.patient.name} ya está en tu lista como invitado. Envíale la invitación para que active su cuenta.</p>
        <InvitationPanel invitation={created.invitation} patientName={created.patient.name} />
        <div className="actions">
          <Link to={`/pacientes/${created.patient.patientId}`} className="tt-btn tt-btn-primary tt-btn-md link-button">
            Ir a la ficha
          </Link>
          <Link to="/pacientes" className="tt-btn tt-btn-secondary tt-btn-md link-button">
            Volver a la lista
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <h1 className="title-lg page-title">Nuevo paciente</h1>
      <form className="form-card" onSubmit={submit} noValidate>
        <div className="field">
          <label className="body" htmlFor="np-nombre">
            Nombre
          </label>
          <input id="np-nombre" className="input" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} aria-describedby={errors.name ? "np-nombre-err" : undefined} autoComplete="off" />
          {errors.name ? (
            <p id="np-nombre-err" className="form-error">
              {errors.name}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label className="body" htmlFor="np-email">
            Email
          </label>
          <input id="np-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} aria-describedby={errors.email ? "np-email-err" : "np-email-hint"} autoComplete="off" />
          <p id="np-email-hint" className="field-hint">
            Aquí le llegará la invitación para activar su cuenta.
          </p>
          {errors.email ? (
            <p id="np-email-err" className="form-error">
              {errors.email}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label className="body" htmlFor="np-anio">
            Año de nacimiento (opcional)
          </label>
          <input id="np-anio" inputMode="numeric" className="input" value={birthYear} onChange={(e) => setBirthYear(e.target.value)} aria-invalid={!!errors.birthYear} aria-describedby={errors.birthYear ? "np-anio-err" : undefined} autoComplete="off" />
          {errors.birthYear ? (
            <p id="np-anio-err" className="form-error">
              {errors.birthYear}
            </p>
          ) : null}
        </div>
        <div className="field check-field">
          <label className="check-label" htmlFor="np-ficticio">
            <input id="np-ficticio" type="checkbox" checked={fictitious} onChange={(e) => setFictitious(e.target.checked)} />
            Paciente ficticio
          </label>
          <p className="field-hint">En esta fase de pruebas solo se admiten pacientes inventados, sin datos reales. Déjala marcada.</p>
        </div>
        {formError ? (
          <p className="form-error" role="alert">
            {formError}
          </p>
        ) : null}
        <div className="actions">
          <Button type="submit" disabled={saving}>
            {saving ? "Creando…" : "Crear paciente e invitar"}
          </Button>
          <Link to="/pacientes" className="tt-btn tt-btn-ghost tt-btn-md link-button">
            Cancelar
          </Link>
        </div>
      </form>
    </>
  );
}
