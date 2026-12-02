import Link from "next/link";
import { Crown, UserRound } from "lucide-react";
import { HeaderTools } from "@/components/portal/header-tools";
import { ThemeToggle } from "@/components/portal/theme-toggle";
import { currentUser } from "@/lib/auth";

const portalLinks = [
  ["Inicio", "/"],
  ["Jugadores", "/players"],
  ["Rankings", "/rankings"],
  ["Torneos", "/tournaments"],
  ["Calendario", "/calendar"],
  ["Estadísticas", "/statistics"],
];

function Brand({ href, section }: { href: string; section: string }) {
  return (
    <Link href={href} className="brand">
      <span className="mark">
        <Crown size={25} aria-hidden="true" />
      </span>
      <span>
        Chess Club<small>{section}</small>
      </span>
    </Link>
  );
}

async function AccessLinks() {
  const user = await currentUser();
  return (
    <>
      {user && (
        <Link
          className="flex items-center gap-1.5 px-2 text-sm font-medium whitespace-nowrap"
          href="/account"
          title="Mi cuenta"
        >
          <UserRound size={16} aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Mi cuenta</span>
        </Link>
      )}
      <Link className="access" href={user ? "/admin" : "/login"} prefetch={false}>
        Admin
      </Link>
    </>
  );
}

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="mast">
        <div className="bar">
          <Brand href="/" section="Caribe Media" />
          <nav aria-label="Portal público">
            {portalLinks.map(([label, href]) => (
              <Link href={href} key={href}>
                {label}
              </Link>
            ))}
          </nav>
          <div className="tools">
            <HeaderTools />
            <ThemeToggle />
            <AccessLinks />
          </div>
        </div>
      </header>
      <main id="main" className="shell">
        {children}
      </main>
      <footer>
        <span>♞　Caribe Media Chess Club</span>
        <Link href="/hall-of-fame">Salón de la fama</Link>
        <Link href="/compare">Comparar jugadores</Link>
      </footer>
    </>
  );
}

export function WorkspaceShell({
  section,
  home,
  children,
}: {
  section: string;
  home: "/admin" | "/account" | "/";
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="mast workspace-mast">
        <div className="bar">
          <Brand href={home} section={section} />
          <nav aria-label={section}>
            <Link href="/">Portal público</Link>
            {home === "/admin" && <Link href="/account">Mi cuenta</Link>}
          </nav>
          <div className="tools">
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" className="shell">
        {children}
      </main>
    </>
  );
}
