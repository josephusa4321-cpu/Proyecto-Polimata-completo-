"use client";
import { Suspense, useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { entrar, recuperar, registrarse } from "@/app/acciones";

type Estado = { error?: string; ok?: string } | undefined;
type Modo = "entrar" | "registro" | "recuperar";

const ACCION = { entrar, registro: registrarse, recuperar };
const BOTON = { entrar: "Entrar", registro: "Crear cuenta", recuperar: "Enviarme el enlace" };

export default function Login() {
  return <Suspense><FormLogin /></Suspense>;
}

function FormLogin() {
  const [modo, setModo] = useState<Modo>("entrar");
  const enlaceMalo = useSearchParams().get("error") === "enlace";
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(ACCION[modo], undefined);

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="tarjeta w-full max-w-sm">
        <h1 className="text-2xl font-bold text-marca">Polímata</h1>
        <p className="mb-5 text-sm text-zinc-500">
          {modo === "recuperar" ? "Escribe tu correo y te mando un enlace para poner una contraseña nueva." : "Finanzas, hábitos y estudio en un solo lugar."}
        </p>
        {enlaceMalo && !estado && (
          <p className="mb-3 text-sm text-red-600">El enlace venció o se abrió en otro navegador. Pide uno nuevo y ábrelo en este mismo navegador.</p>
        )}
        <form action={accion} className="space-y-3">
          <div>
            <label className="etiqueta" htmlFor="email">Correo</label>
            <input id="email" name="email" type="email" required autoComplete="email" className="campo" />
          </div>
          {modo !== "recuperar" && (
            <div>
              <label className="etiqueta" htmlFor="password">Contraseña</label>
              <input id="password" name="password" type="password" required minLength={8}
                autoComplete={modo === "entrar" ? "current-password" : "new-password"} className="campo" />
            </div>
          )}
          {estado?.error && <p className="text-sm text-red-600">{estado.error}</p>}
          {estado?.ok && <p className="text-sm text-marca">{estado.ok}</p>}
          <button className="boton w-full" disabled={pendiente}>{pendiente ? "Un momento…" : BOTON[modo]}</button>
        </form>
        <div className="mt-4 space-y-2 text-center text-sm text-zinc-500">
          {modo === "entrar" && (
            <button onClick={() => setModo("recuperar")} className="block w-full hover:text-marca">¿Olvidaste tu contraseña?</button>
          )}
          <button onClick={() => setModo(modo === "entrar" ? "registro" : "entrar")} className="block w-full hover:text-marca">
            {modo === "entrar" ? "¿Primera vez? Crea tu cuenta" : "← Volver a entrar"}
          </button>
        </div>
      </div>
    </main>
  );
}
