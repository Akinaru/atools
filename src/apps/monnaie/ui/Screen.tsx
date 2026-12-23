import { Archivo } from "next/font/google";
import { cookies } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { THEME_COOKIE } from "./blocs/flow";
import { ThemeButton } from "./blocs/theme";
import { Icon } from "./icons";
import { BASE } from "./kit";
import { LinkPending, RouteTransition, TopBar } from "./motion";
import "./monnaie.css";
import "./blocs/blocs.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin", "latin-ext"], axes: ["wdth"] });

const NAV = [
  { key: "mois", label: "Mois", href: BASE },
  { key: "annee", label: "Année", href: `${BASE}/annee` },
  { key: "epargne", label: "Épargne", href: `${BASE}/epargne` },
  { key: "lignes", label: "Lignes", href: `${BASE}/lignes` },
  { key: "objectifs", label: "Objectifs", href: `${BASE}/objectifs` },
  { key: "reglages", label: "Réglages", href: `${BASE}/reglages` },
] as const;

export type Section = (typeof NAV)[number]["key"];

/** What surrounds every screen: the theme, the rail (a bottom bar on a phone) and the page. */
export async function Frame({ section, children }: { section: Section; children: ReactNode }) {
  const theme = (await cookies()).get(THEME_COOKIE)?.value === "clair" ? "clair" : "sombre";
  return (
    <main className={`${archivo.variable} mn`} data-theme={theme}>
      <TopBar />
      <nav className="bl-rail" aria-label="Sections">
        <span className="bl-logo" aria-hidden>
          <i />
          <i />
          <i />
        </span>
        {NAV.map((item) => (
          <Link key={item.key} href={item.href} aria-current={item.key === section ? "page" : undefined}>
            <Icon name={item.key} size={22} />
            <span>{item.label}</span>
            <LinkPending />
          </Link>
        ))}
      </nav>
      <div className="bl-page">
        <RouteTransition>{children}</RouteTransition>
      </div>
    </main>
  );
}

/** A screen with its title. `nav` (previous, next) sits before the title. */
export function Screen({ section, title, subtitle, nav, children }: { section: Section; title: ReactNode; subtitle?: ReactNode; nav?: ReactNode; children: ReactNode }) {
  return (
    <Frame section={section}>
      <header className="bl-top">
        {nav}
        <h1>{title}</h1>
        {subtitle && <div className="bl-status">{subtitle}</div>}
        <div className="bl-tools">
          <ThemeButton />
        </div>
      </header>
      {children}
    </Frame>
  );
}
