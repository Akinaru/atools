"use client";

import { THEME_COOKIE, type Theme } from "./flow";

/** Changes the theme: the new one spreads from the button. */
function switchTheme(to: Theme, from: DOMRect, apply: () => void) {
  document.cookie = `${THEME_COOKIE}=${to}; path=/; max-age=31536000; samesite=lax`;
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();
  const x = from.left + from.width / 2;
  const y = from.top + from.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.documentElement.classList.add("bl-switching");
  const transition = document.startViewTransition(apply);
  transition.ready
    .then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 700, easing: "cubic-bezier(0.3, 0, 0.1, 1)", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    .catch(() => {});
  transition.finished.finally(() => document.documentElement.classList.remove("bl-switching"));
}

/** Dark or light, remembered. The theme is an attribute of .mn, first set by the server from the cookie. */
export function ThemeButton() {
  return (
    <button
      type="button"
      className="bl-round"
      aria-label="Changer de thème, clair ou sombre"
      title="Clair ou sombre"
      onClick={(event) => {
        const root = event.currentTarget.closest(".mn")!;
        const to = root.getAttribute("data-theme") === "clair" ? "sombre" : "clair";
        switchTheme(to, event.currentTarget.getBoundingClientRect(), () => root.setAttribute("data-theme", to));
      }}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
        <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
      </svg>
    </button>
  );
}
