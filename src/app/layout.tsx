import type { Metadata } from "next";
import Link from "next/link";
import { Crown } from "lucide-react";
import { HeaderTools } from "@/components/portal/header-tools";
import "@fontsource-variable/geist";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Caribe Media Chess Club", template: "%s · Chess Club" },
  description: "Portal del Caribe Media Chess Club.",
};
const links = [
  ["Inicio", "/"],
  ["Jugadores", "/players"],
  ["Rankings", "/rankings"],
  ["Torneos", "/tournaments"],
  ["Calendario", "/calendar"],
  ["Estadísticas", "/statistics"],
];
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <a className="skip" href="#main">
          Saltar al contenido
        </a>
        <header className="mast">
          <div className="bar">
            <Link href="/" className="brand">
              <span className="mark">
                <Crown size={25} />
              </span>
              <span>
                Chess Club<small>CARIBE MEDIA</small>
              </span>
            </Link>
            <nav aria-label="Principal">
              {links.map(([label, url]) => (
                <Link href={url} key={url}>
                  {label}
                </Link>
              ))}
            </nav>
            <HeaderTools />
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
      </body>
    </html>
  );
}
