import { NavLink, Outlet } from "react-router-dom";
import { BookOpenIcon, ChatBubbleLeftRightIcon, UsersIcon } from "@heroicons/react/24/outline";
import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../theme/useTheme";
import { Button } from "../ui";
import { BrandLogo } from "../ui/BrandLogo";

const NAV = [
  { to: "/pacientes", label: "Pacientes", Icon: UsersIcon },
  { to: "/ejercicios", label: "Ejercicios", Icon: BookOpenIcon },
  { to: "/mensajes", label: "Mensajes", Icon: ChatBubbleLeftRightIcon },
];

export function AppLayout() {
  const { me, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const name = me?.professional?.name ?? "Profesional";
  const clinic = me?.tenant.name ?? "Tu consulta";

  return (
    <div className="shell">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <aside className="sidebar">
        <BrandLogo className="sidebar-logo" />
        <nav aria-label="Principal">
          <ul className="nav-list">
            {NAV.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} className={({ isActive }) => (isActive ? "nav-link nav-link-active" : "nav-link")}>
                  <item.Icon width={24} height={24} aria-hidden="true" />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="topbar-who">
            <p className="topbar-name">{name}</p>
            <p className="topbar-clinic">{clinic}</p>
          </div>
          <div className="topbar-actions">
            <Button variant="ghost" onClick={toggle} aria-label={theme === "light" ? "Cambiar a tema oscuro" : "Cambiar a tema claro"}>
              {theme === "light" ? "Tema oscuro" : "Tema claro"}
            </Button>
            <Button variant="secondary" onClick={signOut}>
              Cerrar sesión
            </Button>
          </div>
        </header>
        <main id="contenido" className="content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
