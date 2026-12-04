"use client";
import { useEffect } from "react";

/** Si la URL apunta a un <details> (#anotar, #pantallazos), lo abre y lo muestra. */
export function AbrirAncla() {
  useEffect(() => {
    const abrir = () => {
      const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (el instanceof HTMLDetailsElement) {
        el.open = true;
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
    abrir();
    window.addEventListener("hashchange", abrir);
    return () => window.removeEventListener("hashchange", abrir);
  }, []);
  return null;
}
