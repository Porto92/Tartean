import type { CreatePatientBody, Patient, PatientStatus, UpdatePatientBody } from "@tartean/domain";
import type { ApiClient } from "./client";

/** Invitación tal como la devuelve la API al crearla o reenviarla. El token solo llega en esta respuesta. */
export interface InvitationInfo {
  invitationId: string;
  expiresAt: string;
  token: string;
}

export interface PatientsPage {
  items: Patient[];
  /** Ausente cuando no quedan más pacientes. */
  cursor?: string;
}

export interface ListPatientsParams {
  status?: PatientStatus;
  cursor?: string;
  limit?: number;
}

/** Enlace de activación que abre la app del paciente (ver apps/mobile). */
export const invitationLink = (token: string) => `tartean://invitacion?token=${encodeURIComponent(token)}`;

export function listPatients(api: ApiClient, params: ListPatientsParams = {}): Promise<PatientsPage> {
  const q = new URLSearchParams();
  if (params.status) q.set("status", params.status);
  if (params.cursor) q.set("cursor", params.cursor);
  if (params.limit) q.set("limit", String(params.limit));
  const qs = q.toString();
  return api.request<PatientsPage>("GET", `/patients${qs ? `?${qs}` : ""}`);
}

/** El body va sin tipar con z.input: `fictitious` es obligatorio en la práctica mientras el MVP sea solo ficticio. */
export function createPatient(api: ApiClient, body: CreatePatientBody): Promise<{ patient: Patient; invitation: InvitationInfo }> {
  return api.request("POST", "/patients", body);
}

export const getPatient = (api: ApiClient, id: string) => api.request<Patient>("GET", `/patients/${encodeURIComponent(id)}`);

export const updatePatient = (api: ApiClient, id: string, body: UpdatePatientBody) =>
  api.request<Patient>("PATCH", `/patients/${encodeURIComponent(id)}`, body);

export const dischargePatient = (api: ApiClient, id: string) =>
  api.request<Patient>("POST", `/patients/${encodeURIComponent(id)}/discharge`);

export const resendInvitation = (api: ApiClient, id: string) =>
  api.request<{ invitation: InvitationInfo }>("POST", `/patients/${encodeURIComponent(id)}/invitations`);
