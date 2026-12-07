# Verificación de GHIN: investigación de fuentes (2026-12-06)

## Quién publica qué
- **Digital Golf Tour (DGT)** es una empresa argentina (términos regidos por leyes de Argentina). Opera micrositios por asociación. En México el único activo es **agvm.digitalgolftour.com** (Asociación de Golf del Valle de México). `mx.digitalgolftour.com` existe pero su certificado HTTPS está vencido (sitio abandonado). No hay subdominios para Norte, Occidente, Sur, Sureste, Centro, Pacífico (no resuelven en DNS; lista de certificados: agvm, ar, br, co, es, mx, pe).
- **FMG** (`fmg.org.mx/es/federacion/asociaciones`) solo lista 9 asociaciones con enlaces a sus sitios propios (agvm.mx, acgn.com.mx, gado.com.mx, zonacentro.org, golfsur.com.mx, golfsureste.org, amfg.org.mx, pgam.com.mx). No enlaza a DGT. El handicap oficial vive en GHIN (ghin.com, requiere login).
- Las listas "por club" (p. ej. `/cgolfchapultepec`) son el **ranking del Digital Golf Tour** de AGVM: solo aparecen golfistas que han jugado fechas del tour. Unos 9,300 caballeros + damas en ~27 clubes del Valle de México.

## Estructura técnica (todo responde sin sesión)
- Página del club: HTML vacío; las tablas se llenan con `POST /get-ranking` (JSON) `{subdomain:"agvm", category:"caballeros-a-5-6-a-9-5", startRow, endRow, club?:1199}`. Devuelve `GolferName, HandicapIndex, ClubID, ClubName, ProfileUrl:"/golfista/<GHIN>"`. **El número en la URL de la ficha es el GHIN**, así que no hace falta abrir cada ficha.
- Categorías: caballeros camp, aa, a, b, c, d, e (7) y damas a/b/c (3). Con `endRow` grande trae toda la categoría en una sola llamada: ~10 peticiones cubren todo AGVM.
- `POST /search-golfers {subdomain, filterBy:"<GHIN o nombre>"}` devuelve nombre y club de cualquier golfista registrado (aunque no esté en el ranking), pero **sin handicap**.
- Ficha `/golfista/<GHIN>`: nombre, GHIN y club; el handicap completo pide registro.
- `robots.txt`: no existe en agvm.digitalgolftour.com (404). FMG tiene robots.txt estándar de Drupal (irrelevante: no usaríamos FMG).

## Términos de uso de DGT (`/terminos-y-condiciones`)
No mencionan robots ni scraping, pero:
- La licencia es "para su uso personal, no comercial"; "no tiene derechos para copiar o reproducir en todo o en parte alguna porción del Servicio".
- "no copiar, vender, distribuir o de algún modo transferir Contenido... para cualquier propósito empresarial, comercial o público".
- Pie de página: "Queda prohibida la reproducción, distribución o transmisión de cualquier información... sin permiso previo por escrito de Digital Golf Tour".

**Conclusión:** no prohíben el scraping con esas palabras, pero sí prohíben el uso comercial y la reproducción sin permiso escrito. SwapFairways es un servicio comercial, así que usar sus datos para verificar socios cae en lo que los términos prohíben.

## Limitaciones aunque se apruebe
- Solo cubre socios de clubes del Valle de México que juegan el tour DGT. Socios de Monterrey, Guadalajara, Querétaro, etc. nunca se verificarán con esta fuente.
- El handicap viene de un ranking de torneo, no del GHIN oficial; puede tener días de retraso.

## Opciones
A. Pedir permiso escrito a DGT/AGVM (contacto en el sitio) antes de construir. Lo más limpio.
B. Construir con huella mínima: solo buscar el GHIN de cada socio (unas decenas de peticiones a la semana), guardar solo los datos de nuestros socios y nunca mostrar ni republicar las listas. Sigue siendo uso comercial, pero no reproduce el contenido.
C. Construir todo (migración, cron, palomita) con la fuente detrás de un interruptor apagado hasta tener el permiso; mientras tanto el admin puede verificar a mano.

## Lo que se construyó (opción C, decidida el 2026-12-06)
- **Migración `0030_verificacion_ghin.sql`** (corrida en Supabase el 2026-12-06): en `profiles` agrega `ghin_estado` (pendiente / verificado / no_encontrado / no_coincide), `ghin_fuente` (dgt / admin), `handicap_verificado`, `ghin_verificado_at` y `ghin_revisado_at`. No están en las columnas que el usuario puede editar. Un trigger le quita la verificación al socio si cambia su `ghin_id`. Tablas `ghin_jugadores` (caché: solo los GHIN que coinciden con un socio) y `ghin_corridas` (registro de cada revisión), con RLS solo para admins.
- **`lib/ghin/fuentes.ts`**: la fuente DGT (ranking de AGVM por categoría en lotes de 500, 2 s entre peticiones, y búsqueda por GHIN para quien no sale en el ranking) y una fuente simulada para el modo demo.
- **`lib/ghin/nombres.ts`**: el nombre es compatible si coinciden dos palabras (nombre y un apellido), sin acentos ni partículas; o una, si el socio solo escribió una.
- **`lib/ghin/verificar.ts`**: reglas de la revisión. Verificado = GHIN en la fuente con nombre compatible (se guarda su handicap index si viene). Si ya estaba verificado y deja de aparecer, se conserva. Lo verificado a mano por un admin no se pierde por un nombre distinto. Máximo 80 búsquedas individuales y ~4 min por corrida; lo que falte queda para la siguiente.
- **Cron** `/api/cron/ghin` los lunes a las 6:00 am de CDMX (`0 12 * * 1` en `vercel.json`), con `CRON_SECRET`. Si falla, manda la alerta de siempre a `NEXT_PUBLIC_CONTACT_EMAIL`.
- **`/admin/ghin`**: estado de la fuente, últimas corridas, botón "Correr revisión ahora" y verificación a mano (con handicap opcional).
- **Perfil** (`/perfil` y `/perfil/[id]`): handicap con la palomita "GHIN verificado" y la fecha de la última actualización (`components/HandicapGhin.tsx`). Si no está verificado se muestra el handicap capturado.

## El interruptor
La fuente DGT está **apagada** mientras no exista `GHIN_DGT_ACTIVO=1` en Vercel. Apagada, el cron solo registra una corrida "apagada" y no consulta ningún sitio. Encenderla solo con el permiso escrito de Digital Golf Tour / AGVM. Opcional: `GHIN_USER_AGENT` para identificarse ante DGT.

## Pruebas (2026-12-06)
- Búsqueda real por GHIN en AGVM: 635237 → JUAN CARLOS YSITA MUNIZ y 631041 → JOAQUIN FORTUN BASAURI (Club de Golf Chapultepec); un GHIN inexistente → no encontrado.
- Lectura del ranking con una respuesta real guardada de `/get-ranking` (Chapultepec, categoría A): nombre, club, handicap index y GHIN correctos; paginación OK. Una corrida completa son ~20 peticiones (~45 s).
- Demo (`swf-demo`): verificado con handicap de la fuente, palomita en ambos perfiles, cambio de GHIN reinicia el estado, nombre que no coincide, verificación a mano.
- Limitación de la demo: `/api/cron/ghin` abierto en el navegador usa otra copia del backend simulado que las páginas; para ver el efecto en la demo, usar el botón de `/admin/ghin`.

## Primera corrida real (2026-12-06)
Con la fuente encendida solo para esa corrida (`scripts/verificar-ghin.ts`, lee `.env.live`): de 10 socios con GHIN, 2 quedaron verificados (Abraham Neme 19.6, Andrés Moreno Korb 15.8) y 8 no aparecen en AGVM. Los GHIN de 8 dígitos parecen de clubes fuera del Valle de México.

## Otras fuentes revisadas en FMG (2026-12-07)
- `fmg.org.mx/cnij/ranking`: ranking nacional **infantil y juvenil** (CNIJ). Lo carga desde un flujo de Power Automate con una llave pública; trae nombre, club, zona, categoría, edad y fecha de nacimiento, **sin GHIN**. No sirve para socios adultos y son datos de menores: no se usa.
- `fmg.org.mx/es/competencia/resultados?section_origin=jugadores`: archivo de campeonatos que enlaza a leaderboards de Golf Genius. Solo jugadores de campeonatos y **sin GHIN**. No se usa.
- Conclusión: no hay una lista pública nacional con GHIN. Para socios fuera del Valle de México se usa la tarjeta GHIN.

## Verificación con la tarjeta GHIN (migración 0032, corrida el 2026-12-07)
El socio sube desde `/perfil` una captura de su tarjeta de handicap USGA GHIN (la imagen se reduce en el navegador a JPEG de máximo 2000 px). Se guarda en el bucket privado `tarjetas-ghin` y en la tabla `ghin_tarjetas`.
- **Lectura:** con IA vía AI Gateway (`TARJETAS_MODELO`, o el modelo de los agentes). Mientras AI Gateway no tenga créditos para Claude, la lectura falla y la tarjeta queda **en revisión**: un admin la ve en `/admin/ghin`, copia los datos y la evalúa con las mismas reglas.
- **Reglas** (`evaluarTarjeta` en `lib/ghin/tarjetas.ts`): el nombre es compatible con el del perfil; el GHIN es el del perfil (si el socio no lo había puesto, se toma de la tarjeta); trae un handicap index válido; la fecha ("Current date") es de los últimos 30 días; tiene al menos 4 jugadas en los últimos 12 meses (se cuentan los meses del Score History); el GHIN no está verificado en otra cuenta.
- **Resultado:** si pasa, palomita con `ghin_fuente = 'tarjeta'` y el handicap de la tarjeta. Si no, se rechaza y el socio ve los motivos; el admin puede corregir lo leído o "Aprobar aunque no pase". La revisión semanal de DGT no le quita la palomita a quien la ganó con su tarjeta. Máximo 5 tarjetas por socio al día.
- **Limitación:** una captura se puede editar. Las reglas detectan tarjetas viejas, ajenas o sin jugadas, pero no una imagen alterada con cuidado; para eso hace falta la API de GHIN.
- **Demo:** la lectura se simula con los datos del perfil; si el archivo se llama `*manual*`, la lectura "falla" y la tarjeta pasa a revisión.
