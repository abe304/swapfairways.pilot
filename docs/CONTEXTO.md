# Contexto del proyecto SWF (SwapFairways)

Resumen para retomar el trabajo en una sesión nueva de Claude sin perder el hilo. No contiene claves ni secretos.

## Qué es
Piloto web para que socios de clubes de golf en México intercambien salidas (tee times) usando créditos. UI en español. Paleta: verde `#0E2B20`, dorado `#C5A059`, crema `#FAF8F5`.

## Stack y dónde vive
- Next.js 16 (App Router) + TypeScript + Tailwind v4. **Esta versión de Next tiene cambios incompatibles con lo que Claude sabe**: lee `node_modules/next/dist/docs/` antes de escribir código nuevo (ver `AGENTS.md`).
- Supabase (Postgres, Auth email+contraseña, RLS, Storage). Las migraciones están en `supabase/migrations/` (0001–0028) y **se corren a mano** en el SQL Editor de Supabase.
- Despliegue en Vercel: https://swapfairways-pilot.vercel.app
- Repo: github.com/abe304/swapfairways.pilot (rama `master`).
- Modo demo: si falta `NEXT_PUBLIC_SUPABASE_URL` (o es un placeholder), la app usa un backend simulado en `lib/mock/*`. Usuario demo: `test@test.com` / `testtest`.

## Estado actual
- Migraciones corridas en la base real: **hasta la 0028** (0028 el 2026-12-03) (0023–0025 verificadas el 2026-11-21). La 0023 agrega `profiles.correos_seguimiento`; la 0024 y la 0025 son las reglas de créditos en clubes con green fee (ver Niveles de club). La 0022 crea `correos_enviados` (registro de correos automáticos). La 0020 exige haber publicado una ronda propia antes de solicitar; la 0021 activa los 3 créditos de bienvenida al publicar la primera oferta. La 0018 es el ajuste de niveles del 2026-11-12: 14 clubes suben a Premium, Cuernavaca y Hacienda San Gaspar bajan a Silver; reaplica nivel, acceso y tipo de todo el catálogo. La 0019 agrega 6 clubes: Oleada, Los Cedros, Erandeni, Nueve Almas, Punta Brava y PGA Riviera Maya; el catálogo queda en 249; además Atlas, Bosque Real, Los Encinos y Guadalajara CC pasan a green fee y Tapalpa a abierto/Silver. La `0014_invitaciones_telefono.sql` agrega `telefono` a `codigos_invitacion`; la `0015_admin_usuarios.sql` da la lista de usuarios en `/admin/usuarios`.
- Datos de prueba borrados el 2026-11-11 con `supabase/scripts/limpieza_*.sql`: solo quedan Abraham, Iván y Druso, sin rondas.
- Funciones hechas: home pública con buscador, directorio de 254 clubes con estados corregidos, ofertas con varias fechas y pases por fecha, costos desglosados (carrito y caddie compartidos se dividen a la mitad para el invitado), solicitudes/aprobación, créditos, códigos de invitación (usuario y fundador) con recompensa por referido, panel `/admin` (clubes, documentos, invitaciones), candado de seguridad sobre `profiles`.
- **Código en GitHub y Vercel:** el commit `22f8657` (home, invitaciones, admin, migraciones 0012/0013) se subió el 2026-11-09 y Vercel lo desplegó en producción. El push se hace con `gh` autenticado (`gh auth login`).
- **Niveles de club (nov 2026):** cada club tiene `nivel` (premium 3 créditos / gold 2 / silver 1) y `acceso` (pase / green_fee / abierto; `abierto` se muestra como **Público** desde el 2026-11-21). En clubes green_fee o públicos **el invitado siempre paga el green fee** y la ronda le cuesta 1 crédito; el anfitrión nunca lo cubre (migración 0025, corrida el 2026-11-21). En Premium con green fee el anfitrión recibe 2; en Premium público, solo 1 (migraciones 0024 y 0025; `requests.creditos_anfitrion`, ese crédito extra se crea, no sale de nadie). En todo lo demás el anfitrión recibe lo mismo que paga el invitado. `green_fee_paga` queda siempre en `'invitado'`. La evaluación revisada está en `docs/evaluacion-clubes.xlsx` (y en Google Drive); el mapa por club en `lib/data/clubs-niveles.ts`; reglas en `lib/niveles.ts`. Migración 0016 corrida y desplegada (commit `5d667b2`).
- `invite_required` está en `false` (registro abierto) hasta repartir los códigos de fundador. Al activarlo, quien entra a `/registro` sin código ve que es solo por invitación y deja sus datos (`lista_espera`, migración 0017); el admin los ve en `/admin/lista-espera` y les crea el código con un clic (correo + botón de WhatsApp). La lógica compartida para crear códigos de fundador está en `lib/fundadores.ts`.

- **Video de créditos (2026-11-21):** `public/video/swf-creditos.mp4` (69 s, con voz desde el 2026-11-24) con su portada; el explicativo `swf-explicativo.mp4` (41 s) también tiene voz; se muestra en la home (`#video-creditos`, junto al video explicativo) y en `/creditos` (`components/VideoCreditos.tsx`). Si cambian las reglas de créditos hay que rehacerlo.
- **Créditos de bienvenida (migración 0021, corrida el 2026-11-19):** los 3 créditos ya no se dan al registrarse; se activan al publicar la primera oferta (trigger en `tee_time_offers`). Quien ya los tenía los conserva.
- **Correos de ciclo de vida:** mapa y textos en `docs/correos-ciclo-de-vida.md`. Programados (2026-11-19): T1 bienvenida, T2 créditos activados, T4 solicitud sin respuesta, T7 ronda mañana y T8 después de la ronda (`lib/correos/`, `/api/cron/correos`, Vercel Cron diario a las 8:00 de CDMX). Migración 0022 corrida y `CRON_SECRET` configurada en Vercel; desplegado el 2026-11-19 (commit `bd167e6`).
- **Correos de seguimiento S1–S3 (2026-11-20):** S1 día 7 sin ofertas, S2 primer hosteo, S3 primera salida como invitado; salen en la misma revisión diaria. Llevan enlace de baja firmado (`/correos/baja`, `lib/correos/baja.ts`) y respetan `profiles.correos_seguimiento` (migración 0023, corrida). S0 (2026-11-24): a partir del día 2 sin club en el perfil, explica cómo funciona y sugiere elegir un campo Público por ahora. Faltan T6, T9 y S4.
- **Alerta de correos (2026-12-03):** la revisión diaria junta lo que falló (Resend rechazó, no se pudo registrar en `correos_enviados`, se cayó una parte de la revisión) más un chequeo de salud (registros y primeras ofertas de las últimas ~24 h sin T1/T2) y, si hay algo, manda **una** alerta a `NEXT_PUBLIC_CONTACT_EMAIL` (`lib/correos/alertas.ts`). Antes, un error al registrar el envío contaba como "ya enviado" y por eso la caída del 19–25 nov pasó sin aviso. Si Resend es lo que falla, la alerta tampoco sale y queda en los logs de Vercel como `[ALERTA correos]`.
- `docs/contactos-clubes.xlsx` (directores, correos y teléfonos de clubes) **no se sube**: el repo es público. Está en `.gitignore`.

- **Fecha concreta, cancelación y medio crédito (2026-12-03, migración 0028 corrida el 2026-12-03):**
  - En ofertas "fecha a coordinar", el invitado propone fecha y hora al solicitar. El anfitrión la acepta o propone 2 opciones (`proponer_fechas`, estado `contrapropuesta`); el invitado elige una (`elegir_fecha`) y queda confirmada. La fecha vive en `requests.fecha/hora`; las solicitudes anteriores no tienen fecha.
  - Cancelar (`cancel_request`): el invitado cancela sin costo con más de 24 h; con menos de 24 h se le cobran los créditos y los recibe el anfitrión. El anfitrión cancela sin costo. Al cancelar una confirmada se libera el pase.
  - Sábado y domingo de 7:00 a 11:00 en Gold y Premium la ronda vale ½ crédito más (paga el invitado y lo recibe el anfitrión). Los créditos pasan a `numeric(8,1)`.
  - Las reglas están en `creditos_ronda` (SQL) y en `creditosRonda` en `lib/niveles.ts`; los avisos por correo, en `lib/rondas.ts`.
- **Correos excluidos:** Iván Betancourt es admin solo para marketing y no recibe ningún correo de la app (`lib/correos/excluidos.ts`).
- **Equipo y tablero (2026-11-25):** organigrama, KPIs y registro de actividades en `docs/equipo-propuesta.md`. Páginas `/equipo` (mi semana, pipeline, finanzas) y `/admin/equipo` (tablero del fundador con KPIs reales). Correos internos E1 (lunes, check-in), E2 (martes, resumen al fundador) y E3 (compromiso vencido) en la misma revisión diaria. Por ahora los roles los ejecutan **agentes de IA** (`lib/agentes/`, cron `/api/cron/agentes` 9:00 CDMX, AI SDK + AI Gateway con Claude): trabajan solos con los datos reales y las directrices del fundador, y lo externo queda en una cola de aprobación en `/admin/equipo`. Las migraciones 0026 y 0027 ya están corridas. **Los agentes no corren porque AI Gateway está en el plan gratuito, que no incluye Claude: hay que cargar créditos en Vercel → AI Gateway** (cada corrida queda en `agente_corridas` con el error).

## Pendientes de lanzamiento (los hace el dueño; detalle en `docs/LANZAMIENTO.md`)
1. ~~Subir el código a GitHub y confirmar que Vercel despliegue.~~ Hecho (2026-11-09).
2–6. ~~Administrador, prueba de PDF, dominio, correo y Resend, códigos de fundador.~~ El dueño confirmó el 2026-11-20 que todos están hechos.
7. Opcional después del piloto: web instalable (PWA), páginas de privacidad/términos, y publicación en tiendas (cuentas de desarrollador de Apple y Google; Apple suele rechazar envoltorios web sin funciones nativas). **No hace falta Wix.**

## Cosas no obvias que conviene recordar
- PostgREST: `.insert().select().order(col)` aplica el ORDER BY al INSERT y falla (42703). No usar `.order()` ahí.
- Costos: los conceptos se guardan completos; carrito/caddie compartidos se dividen a la mitad para el invitado; `costo_estimado` es el total del invitado.
- Seguridad: los usuarios solo pueden actualizar `nombre, club_id, handicap_manual, foto_url, ghin_id, bio` en `profiles` (permisos por columna). `correos_seguimiento` (0023) a propósito no está en esa lista: solo la cambia el servidor desde el enlace firmado. No ampliar sin pensarlo: antes de la 0012 cualquiera podía editar su propio `creditos_balance` e `is_admin`.
- Limitaciones conocidas: la recompensa por referido se puede abusar con cuentas falsas; el rol admin es global (no por club); `npm run simulate:live` falla al crear usuarios cuando `invite_required` es `true`.
- Comandos: `npm run dev`, `npm run audit:clubs` (revisa estados/ubicaciones con geocodificación), `npm run simulate` (simulación sobre el mock).
- Los secretos viven solo en `.env.local` / `.env.live` (ignorados por git) y en Vercel. Nunca pegarlos en el chat.

## Cómo retomar con Claude
Abre la carpeta del proyecto con Claude Code (app de escritorio o `claude` en la terminal). Este archivo y `AGENTS.md` se cargan solos a través de `CLAUDE.md`. Para continuar, di qué sigue (por ejemplo: "Estado: lee docs/CONTEXTO.md; quiero hacer la PWA").
