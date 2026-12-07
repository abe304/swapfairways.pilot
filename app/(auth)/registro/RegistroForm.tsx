"use client";

import { useActionState } from "react";
import { signUp } from "../actions";
import { Button } from "@/components/ui/Button";
import { FormField, Input } from "@/components/ui/Field";
import { Card } from "@/components/ui/Card";

export function RegistroForm({
  codigoInicial,
  codigoRequerido,
}: {
  codigoInicial: string;
  codigoRequerido: boolean;
}) {
  const [state, action, pending] = useActionState(signUp, undefined);

  return (
    <Card>
      <form action={action} className="space-y-4">
        <FormField
          label={codigoRequerido ? "Código de invitación" : "Código de invitación (opcional)"}
          htmlFor="codigo"
        >
          <Input
            id="codigo"
            name="codigo"
            defaultValue={codigoInicial}
            placeholder="SWF-XXXXXX"
            autoCapitalize="characters"
            autoComplete="off"
            required={codigoRequerido}
            className="font-mono uppercase tracking-wider"
          />
        </FormField>
        <FormField label="Nombre completo" htmlFor="nombre">
          <Input id="nombre" name="nombre" autoComplete="name" required />
        </FormField>
        <FormField label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </FormField>
        <FormField label="Contraseña" htmlFor="password">
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </FormField>
        <label className="flex items-start gap-2 text-sm text-swf-verde">
          <input type="checkbox" name="terminos" required className="mt-1" />
          <span>
            Acepto los{" "}
            <a href="/terminos" target="_blank" className="underline">
              Términos y condiciones
            </a>
            , las{" "}
            <a href="/reglas" target="_blank" className="underline">
              Reglas de las salidas
            </a>{" "}
            y el{" "}
            <a href="/privacidad" target="_blank" className="underline">
              Aviso de privacidad
            </a>
            .
          </span>
        </label>
        {state?.error ? <p className="text-sm text-red-700">{state.error}</p> : null}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Creando cuenta..." : "Crear cuenta"}
        </Button>
      </form>
    </Card>
  );
}
