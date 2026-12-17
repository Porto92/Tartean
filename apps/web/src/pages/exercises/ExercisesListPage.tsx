import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRightIcon, MagnifyingGlassIcon, PlusIcon } from "@heroicons/react/24/outline";
import type { Material } from "@tartean/domain";
import { useAuth } from "../../auth/AuthContext";
import { listExercises, type ExerciseDto, type ExerciseSource } from "../../api/exercises";
import { Button, Chip, ExerciseCard } from "../../ui";
import { EmptyState } from "../EmptyState";
import { DIFFICULTIES, DIFFICULTY_LABELS, MATERIALS, MATERIAL_LABELS, ZONES, formatDuration } from "./labels";

const SOURCES: { value: ExerciseSource; label: string }[] = [
  { value: "own", label: "Míos" },
  { value: "catalog", label: "Catálogo" },
  { value: "all", label: "Todos" },
];

type Load = { status: "loading" } | { status: "error" } | { status: "ready" };

export function ExercisesListPage() {
  const { api } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;

  const [source, setSource] = useState<ExerciseSource>("all");
  const [zone, setZone] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<string | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [draftQuery, setDraftQuery] = useState("");
  const [query, setQuery] = useState("");

  const [items, setItems] = useState<ExerciseDto[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [moreFailed, setMoreFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoad({ status: "loading" });
    setMoreFailed(false);
    listExercises(api, { source, zone: zone ?? undefined, q: query || undefined })
      .then((page) => {
        if (!alive) return;
        setItems(page.items);
        setCursor(page.cursor);
        setLoad({ status: "ready" });
      })
      .catch(() => alive && setLoad({ status: "error" }));
    return () => {
      alive = false;
    };
  }, [api, source, zone, query, attempt]);

  const loadMore = useCallback(async () => {
    if (!cursor) return;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const page = await listExercises(api, { source, zone: zone ?? undefined, q: query || undefined, cursor });
      setItems((prev) => [...prev, ...page.items]);
      setCursor(page.cursor);
    } catch {
      setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }, [api, cursor, source, zone, query]);

  // La API no filtra por dificultad ni por material: se hace aquí sobre lo ya cargado.
  const visible = useMemo(
    () =>
      items.filter(
        (e) => (!difficulty || e.difficulty === difficulty) && materials.every((m) => e.materials.includes(m)),
      ),
    [items, difficulty, materials],
  );
  const filtered = zone !== null || query !== "" || difficulty !== null || materials.length > 0 || source !== "all";

  const toggleMaterial = (m: Material) => setMaterials((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));
  const clearFilters = () => {
    setSource("all");
    setZone(null);
    setDifficulty(null);
    setMaterials([]);
    setDraftQuery("");
    setQuery("");
  };

  return (
    <>
      <div className="page-head">
        <h1 className="title-lg page-title">Ejercicios</h1>
        <Link to="/ejercicios/nuevo" className="tt-btn tt-btn-primary tt-btn-md link-btn">
          <PlusIcon width={24} height={24} aria-hidden="true" />
          Nuevo ejercicio
        </Link>
      </div>

      {notice ? (
        <p role="status" className="form-notice">
          {notice}
        </p>
      ) : null}

      <section aria-label="Filtros" className="filters">
        <form
          role="search"
          className="search-row"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(draftQuery.trim());
          }}
        >
          <div className="field search-field">
            <label htmlFor="busqueda">Buscar por título</label>
            <input id="busqueda" className="input" type="search" value={draftQuery} onChange={(e) => setDraftQuery(e.target.value)} />
          </div>
          <Button type="submit" variant="secondary">
            <MagnifyingGlassIcon width={24} height={24} aria-hidden="true" />
            Buscar
          </Button>
        </form>

        <FilterGroup label="Origen">
          {SOURCES.map((s) => (
            <Chip key={s.value} selected={source === s.value} onClick={() => setSource(s.value)}>
              {s.label}
            </Chip>
          ))}
        </FilterGroup>
        <FilterGroup label="Zona">
          <Chip selected={zone === null} onClick={() => setZone(null)}>
            Todas
          </Chip>
          {ZONES.map((z) => (
            <Chip key={z} selected={zone === z} onClick={() => setZone(z)}>
              {z}
            </Chip>
          ))}
        </FilterGroup>
        <FilterGroup label="Dificultad">
          <Chip selected={difficulty === null} onClick={() => setDifficulty(null)}>
            Todas
          </Chip>
          {DIFFICULTIES.map((d) => (
            <Chip key={d} selected={difficulty === d} onClick={() => setDifficulty(d)}>
              {DIFFICULTY_LABELS[d]}
            </Chip>
          ))}
        </FilterGroup>
        <FilterGroup label="Material">
          {MATERIALS.map((m) => (
            <Chip key={m} selected={materials.includes(m)} onClick={() => toggleMaterial(m)}>
              {MATERIAL_LABELS[m]}
            </Chip>
          ))}
        </FilterGroup>
      </section>

      {load.status === "loading" ? (
        <p role="status" className="body">
          Cargando ejercicios…
        </p>
      ) : load.status === "error" ? (
        <section role="alert" className="empty">
          <h2 className="title-md empty-title">No hemos podido cargar los ejercicios</h2>
          <p className="body-lg empty-text">Puede ser un fallo de conexión. Inténtalo de nuevo en un momento.</p>
          <Button className="empty-action" onClick={() => setAttempt((n) => n + 1)}>
            Reintentar
          </Button>
        </section>
      ) : (
        <>
          {visible.length === 0 ? (
            filtered ? (
              <EmptyState title="Ningún ejercicio coincide con estos filtros">
                Prueba a quitar algún filtro o a cambiar la búsqueda.
              </EmptyState>
            ) : (
              <EmptyState title="Tu biblioteca está vacía">
                Crea tu primer ejercicio o copia uno del catálogo común para empezar.
              </EmptyState>
            )
          ) : (
            <>
              <p className="field-hint" role="status">
                {visible.length === 1 ? "1 ejercicio" : `${visible.length} ejercicios`}
              </p>
              <ul className="exercise-grid">
                {visible.map((e) => {
                  const video = e.media.find((m) => m.kind === "video");
                  return (
                    <li key={`${e.source}-${e.exerciseId}`}>
                      <ExerciseCard
                        tone="light"
                        title={e.title}
                        zone={`${e.bodyZone} · ${e.source === "catalog" ? "Catálogo" : "Mío"}`}
                        duration={video?.kind === "video" ? formatDuration(video.durationSeconds) : undefined}
                        dose={`Dificultad ${DIFFICULTY_LABELS[e.difficulty].toLowerCase()}`}
                        materials={e.materials.map((m) => MATERIAL_LABELS[m])}
                        actionLabel={`Ver ${e.title}`}
                        actionIcon={<ArrowRightIcon width={24} height={24} aria-hidden="true" />}
                        onStart={() => navigate(`/ejercicios/${e.exerciseId}`)}
                      />
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {cursor ? (
            <div className="row-actions">
              <Button variant="secondary" onClick={() => void loadMore()} disabled={loadingMore}>
                {loadingMore ? "Cargando…" : "Cargar más"}
              </Button>
              {moreFailed ? (
                <p role="alert" className="form-error">
                  No hemos podido cargar más. Inténtalo de nuevo.
                </p>
              ) : null}
            </div>
          ) : null}
          {filtered ? (
            <div>
              <Button variant="ghost" onClick={clearFilters}>
                Quitar filtros
              </Button>
            </div>
          ) : null}
        </>
      )}
    </>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="filter-group">
      <span className="filter-label">{label}</span>
      <div className="chip-row">{children}</div>
    </div>
  );
}
