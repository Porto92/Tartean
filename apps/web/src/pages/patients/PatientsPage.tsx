import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { PlusIcon } from "@heroicons/react/24/outline";
import type { Patient, PatientStatus } from "@tartean/domain";
import { listPatients } from "../../api/patients";
import { useAuth } from "../../auth/AuthContext";
import { Button, Chip } from "../../ui";
import { EmptyState } from "../EmptyState";
import { errorMessage, StatusBadge } from "./shared";
import "./patients.css";

type Filter = "todos" | PatientStatus;
const FILTERS: { id: Filter; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "invitado", label: "Invitados" },
  { id: "activo", label: "Activos" },
  { id: "alta", label: "De alta" },
];

const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function PatientsPage() {
  const { api } = useAuth();
  const [filter, setFilter] = useState<Filter>("todos");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<Patient[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const page = await listPatients(api, { status: filter === "todos" ? undefined : filter });
      setItems(page.items);
      setCursor(page.cursor);
    } catch (err) {
      setError(errorMessage(err, "No hemos podido cargar tus pacientes."));
    } finally {
      setLoading(false);
    }
  }, [api, filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = async () => {
    setLoadingMore(true);
    setError(null);
    try {
      const page = await listPatients(api, { status: filter === "todos" ? undefined : filter, cursor });
      setItems((prev) => [...prev, ...page.items]);
      setCursor(page.cursor);
    } catch (err) {
      setError(errorMessage(err, "No hemos podido cargar más pacientes."));
    } finally {
      setLoadingMore(false);
    }
  };

  const visible = useMemo(() => {
    const q = normalize(search.trim());
    return q ? items.filter((p) => normalize(p.name).includes(q)) : items;
  }, [items, search]);

  return (
    <>
      <div className="page-head">
        <h1 className="title-lg page-title">Pacientes</h1>
        <Link to="/pacientes/nuevo" className="tt-btn tt-btn-primary tt-btn-md link-button">
          <PlusIcon width={24} height={24} aria-hidden="true" />
          Nuevo paciente
        </Link>
      </div>

      <div className="toolbar">
        <div className="field toolbar-search">
          <label className="body" htmlFor="buscar-paciente">
            Buscar por nombre
          </label>
          <input id="buscar-paciente" type="search" className="input" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div role="group" aria-label="Filtrar por estado" className="chips">
          {FILTERS.map((f) => (
            <Chip key={f.id} selected={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </Chip>
          ))}
        </div>
      </div>

      {loading ? (
        <p role="status" className="body">
          Cargando tus pacientes…
        </p>
      ) : error && items.length === 0 ? (
        <section className="empty" role="alert">
          <h2 className="title-md empty-title">No hemos podido cargar los pacientes</h2>
          <p className="body-lg empty-text">{error} Puede ser un fallo puntual. Inténtalo de nuevo en unos segundos.</p>
          <Button variant="secondary" onClick={() => void load()}>
            Reintentar
          </Button>
        </section>
      ) : items.length === 0 ? (
        <EmptyState title={filter === "todos" ? "Aún no hay pacientes" : "No hay pacientes con este estado"}>
          {filter === "todos"
            ? "Cuando des de alta a tu primer paciente, aparecerá aquí con su pauta y su evolución."
            : "Prueba con otro filtro para ver al resto."}
        </EmptyState>
      ) : (
        <>
          {visible.length === 0 ? (
            <EmptyState title="Nadie coincide con tu búsqueda">
              Revisa el nombre o pulsa "Cargar más" por si el paciente aún no se ha cargado.
            </EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="patients-table">
                <caption className="sr-only">Lista de pacientes</caption>
                <thead>
                  <tr>
                    <th scope="col">Nombre</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Adherencia de la última semana</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((p) => (
                    <tr key={p.patientId}>
                      <td>
                        <Link to={`/pacientes/${p.patientId}`} className="patient-link">
                          {p.name}
                        </Link>
                      </td>
                      <td>
                        <StatusBadge status={p.status} />
                      </td>
                      {/* TODO(#16): mostrar la adherencia real cuando exista la API de seguimiento. */}
                      <td className="muted">Sin datos todavía</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          {cursor ? (
            <Button variant="secondary" onClick={() => void loadMore()} disabled={loadingMore} className="load-more">
              {loadingMore ? "Cargando…" : "Cargar más"}
            </Button>
          ) : null}
        </>
      )}
    </>
  );
}
