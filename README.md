# Birthday Experience

Una experiencia de cumpleaños privada para una sola persona: una URL personalizada,
un código compartido, y tres páginas — bienvenida, playlist de Spotify y una
carta — cargadas desde archivos Markdown.

Sin base de datos, sin CMS, sin backend aparte. Un solo proyecto de Next.js
que se despliega en Vercel como funciones serverless.

---

## Stack

| Pieza | Elección |
|---|---|
| Framework | Next.js 16 (App Router) |
| Lenguaje | TypeScript en modo estricto |
| Estilos | Tailwind CSS v4 (tokens en `app/globals.css`) |
| Animación | Framer Motion + animaciones CSS |
| Contenido | Markdown con frontmatter (`gray-matter`, `remark`, `rehype`) |
| Sesiones | Cookie firmada con HMAC-SHA256 |
| Rate limiting | Upstash Redis REST (compatible con Vercel KV) |
| Despliegue | Vercel |

---

## Puesta en marcha

```bash
npm install
cp .env.example .env.local

# Genera el hash y la sal del código de acceso:
npm run hash-code -- "el código que quieras"

# Genera el secreto de sesión:
openssl rand -hex 32

npm run dev
```

Abre <http://localhost:3000>/<slug>. La raíz (`/`) muestra un 404 a propósito:
el enlace completo es la única forma de entrar.

El código de ejemplo en `.env.local` es `prueba-dev-123`; cámbialo antes de
desplegar.

---

## Variables de entorno

| Variable | Obligatoria | Descripción |
|---|---|---|
| `ACCESS_CODE_HASH` | Sí | Digest SHA-256 (hex) de la clave derivada con scrypt. Nunca el código en claro. |
| `ACCESS_CODE_SALT` | Sí | Sal (hex) usada para derivar la clave. |
| `SESSION_SECRET` | Sí | Secreto de al menos 32 caracteres con el que se firma la cookie de sesión. |
| `RECIPIENT_SLUG` | Sí | Clave aleatoria de 8 caracteres. Debe coincidir con el nombre de un archivo de `content/` (sin la extensión). |
| `NEXT_PUBLIC_SITE_URL` | No | Origen público del despliegue. |
| `UPSTASH_REDIS_REST_URL` | **En producción** | Endpoint REST de Upstash Redis. Sin él, el endpoint de acceso no está limitado. |
| `UPSTASH_REDIS_REST_TOKEN` | **En producción** | Token del endpoint REST. |
| `NEXT_PUBLIC_GTM_ID` | No | ID del contenedor de Google Tag Manager (`GTM-XXXXXXX`). Sin él no se carga GTM ni se amplía la CSP. Se incrusta al compilar: hay que volver a desplegar tras cambiarlo. |

La configuración se valida con `zod` al arrancar (`lib/config/env.ts`). Si falta
o es inválida una variable, la aplicación falla al inicio indicando el nombre
de la variable — no cuando alguien intenta entrar.

### Generar el hash del código

```bash
npm run hash-code -- "mi código secreto"
# ACCESS_CODE_HASH=...
# ACCESS_CODE_SALT=...

npm run hash-code            # sin argumentos: lo pregunta sin mostrarlo
```

El código en claro nunca se escribe en disco ni se vuelve a imprimir.

### Rotar el código

1. `npm run hash-code -- "el código nuevo"` para obtener hash y sal nuevos.
2. Sustituye `ACCESS_CODE_HASH` y `ACCESS_CODE_SALT` en `.env.local` y en las
   variables de Vercel.
3. Despliega. Las sesiones antiguas siguen siendo válidas hasta que expiran
   (7 días); si quieres invalidarlas de inmediato, regenera también
   `SESSION_SECRET`.

---

## Rutas

| Ruta | Descripción |
|---|---|
| `/` | Muestra la página de «no encontrado». No redirige a nada: la raíz es un callejón sin salida a propósito. |
| `/[slug]` | Pantalla del código de acceso. |
| `/[slug]/bienvenida` | Bienvenida personalizada. |
| `/[slug]/playlist` | Playlist de Spotify incrustada. |
| `/[slug]/carta` | La carta. |
| `POST /api/access` | Verifica el código y emite la cookie de sesión. |
| `POST /api/logout` | Borra la cookie de sesión. |

---

## Escribir el contenido

Cada destinatario tiene su propio archivo Markdown en `content/`:

```text
content/
  8efyvkwz.md
```

El nombre del archivo **es** el slug de la URL. Se genera aleatorio para que
la dirección no se pueda adivinar:

```bash
npm run generate-slug -- --rename <slug-anterior>
```

```markdown
---
title: "Una sorpresa para ti"
recipient: "Ana"
dateLabel: "Tu día especial"
subtitle: "Algo que preparé con mucho cariño, solo para ti."
spotifyUrl: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M"
---

Hay días que merecen algo más que un mensaje.

**Feliz cumpleaños.** ❤️
```

### Frontmatter

| Campo | Obligatorio | Descripción |
|---|---|---|
| `title` | Sí | Titular de la bienvenida y de la carta. |
| `recipient` | Sí | Nombre de la persona destinataria. |
| `dateLabel` | Sí | Línea corta sobre la ocasión, p. ej. «Tu día especial». |
| `subtitle` | No | Una línea bajo el titular. |
| `spotifyUrl` | No | URL de la playlist. Se acepta la forma normal y la de *embed*. |
| `playlistId` | No | Id de la playlist. Tiene prioridad sobre `spotifyUrl`. |
| `tracks` | No | Canciones propias, en orden de reproducción: `title`, `artist` y `file` (nombre del MP3 en el Blob privado). Si existen, la página usa su propio reproductor y Spotify queda como enlace. |

### Canciones propias

El reproductor de Spotify solo reproduce canciones completas a quien tiene la
sesión iniciada en Spotify en ese navegador; al resto le da avances de 30
segundos. Por eso la playlist puede llevar sus propias canciones.

Los MP3 viven en un **Blob privado** de Vercel (`bday-experience-audio`), bajo
`playlist/`. Nunca van al repositorio, que es público. La ruta
`/api/audio/<slug>/<n>` comprueba la sesión y redirige a una URL firmada de
dos horas para esa única canción; la CDN de Blob atiende las peticiones
`Range` que el navegador necesita para avanzar y que Safari en iOS exige.

Para añadir o cambiar una canción, súbela con el SDK (necesita
`BLOB_READ_WRITE_TOKEN`, que ya está en `.env.local`) y añádela a `tracks`:

```bash
set -a && source .env.local && set +a
node --input-type=module -e '
import { put } from "@vercel/blob";
import { readFile } from "node:fs/promises";
await put("playlist/cancion.mp3", await readFile("cancion.mp3"), {
  access: "private", addRandomSuffix: false, allowOverwrite: true,
  contentType: "audio/mpeg",
});'
```

No uses `vercel blob put`: añade un sufijo aleatorio al nombre aunque se le
pida que no lo haga, y `file` solo admite nombres `kebab-case.mp3`.

### Markdown

Se admiten títulos, énfasis, listas, citas, enlaces, código, líneas separadoras
y saltos de línea. **El HTML en crudo se descarta** y la salida se sanea con
una lista blanca antes de insertarse en la página, así que un archivo de
contenido no puede inyectar scripts.

### Añadir otro destinatario

1. Genera el slug y el archivo: `npm run generate-slug -- --rename <slug-anterior>`.
2. Si es el predeterminado, cambia `RECIPIENT_SLUG` en `.env.local` y en Vercel.

No hace falta tocar el código ni crear una tabla en ninguna base de datos.

### Si un archivo no es válido

| Problema | Qué ocurre |
|---|---|
| Frontmatter ausente o inválido | Se registra el detalle en el servidor y se muestra una página amable. Nunca se muestra el error en crudo. |
| HTML inválido | Se descarta y el resto de la carta se muestra igual. |
| Sin `spotifyUrl` | La página de la playlist muestra un marcador en lugar del reproductor. |
| Archivo inexistente | La ruta responde con un «no encontrado» elegante. |

---

## Seguridad

- **El código nunca llega al cliente.** Solo se guarda su hash con sal derivado
  con `crypto.scrypt`; la comparación es de tiempo constante.
- **Sesiones sin estado.** Cookie `bday_session` firmada con HMAC-SHA256:
  `HttpOnly`, `SameSite=Lax`, `Secure` en producción, `Path=/` y con caducidad
  (7 días). El payload incluye el slug, así que una sesión no sirve para otro
  destinatario.
- **Errores genéricos.** Un slug desconocido, un código incorrecto y un hash
  corrupto devuelven exactamente la misma respuesta, byte a byte.
- **Todas las páginas privadas se validan en el servidor.** La comprobación
  ocurre *antes* de leer el contenido, de modo que nada privado llega a la
  respuesta de un visitante sin sesión.
- **El código no va en la URL.** El formulario solo se habilita tras la
  hidratación, para que un envío nativo no lo dejara en la barra de
  direcciones ni en el historial.
- **Content-Security-Policy con nonce.** `proxy.ts` genera un nonce por
  respuesta; Next.js lo aplica a sus scripts. `script-src` no incluye
  `'unsafe-inline'`, así que un script inyectado no puede ejecutarse ni aunque
  se saltara el saneador del Markdown.
- **Sin indexación.** La experiencia entera es privada, y hay tres capas
  independientes para que ningún buscador la indexe:
  - `X-Robots-Tag: noindex, nofollow, noarchive` en **todas** las respuestas,
    incluidas las privadas, los iconos y las rutas inexistentes.
  - `<meta name="robots" content="noindex, nofollow, nocache">` en el HTML,
    más la variante específica para `googleBot` (con `noimageindex`).
  - `robots.txt` con `Disallow: /` para todos los rastreadores.

  Un rastreador que haga caso a uno de los tres se queda fuera; uno que los
  ignore los tres se encuentra igualmente el `noindex` en los otros dos.
- **Sin fugas en los registros.** Los detalles de los fallos se registran solo
  en el servidor.

### Limitación de intentos

El endpoint de acceso está limitado por IP y por slug mediante un contador
compartido en Upstash Redis (5 intentos por cada 15 minutos). Un contador en
memoria no serviría: en Vercel cada función es una instancia distinta y se
reinicia en cada arranque en frío.

Sin `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` la aplicación
funciona, pero **no está limitada** y avisa por consola al arrancar.

---

## Analítica (Google Tag Manager)

Con `NEXT_PUBLIC_GTM_ID` definido, el layout raíz carga el contenedor con el
nonce de la CSP, y `proxy.ts` añade a la política solo los orígenes de Google
Tag Manager y GA4 (`lib/analytics/gtm.ts`). Sin la variable, ni el script ni
esos orígenes aparecen.

- **Etiquetas de otros proveedores**: la CSP las bloqueará. Añade sus orígenes
  a `GTM_CSP_SOURCES` en `lib/analytics/gtm.ts`.
- **HTML personalizado en GTM**: solo se ejecuta si lleva el nonce; no se
  permite `'unsafe-inline'`.
- **Privacidad**: Google recibe las URLs, que incluyen el slug. El código de
  acceso nunca va en una URL, y el formulario vacía el campo al entrar, porque
  GTM guarda una referencia al formulario en `dataLayer`.

## Despliegue en Vercel

1. Sube el repositorio a GitHub y conéctalo en Vercel.
2. Añade **Upstash Redis** desde el Marketplace de Vercel: rellena
   `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` automáticamente.
3. Añade el resto de variables (`ACCESS_CODE_HASH`, `ACCESS_CODE_SALT`,
   `SESSION_SECRET`, `RECIPIENT_SLUG`).
4. Despliega.
5. **Comprueba que una página privada carga.** Es la única forma de confirmar
   que el directorio `content/` se ha copiado al bundle de la función; los
   archivos se cargan desde disco en tiempo de ejecución y `next.config.ts` los
   incluye explícitamente con `outputFileTracingIncludes`.

### Regla de firewall recomendada

Como segunda capa, añade en Vercel → Firewall → Rate Limit una regla para la
ruta `POST /api/access` (5 peticiones por minuto y IP). Vive en la
configuración del proyecto, no en el repositorio, por lo que no sustituye al
limitador de la aplicación: sirve de red de seguridad.

---

## Verificación

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm run test        # vitest
npm run build       # next build
```

### Iconos

El favicon se genera desde código, sin herramientas de imagen:

```bash
npm run generate-favicon
```

Escribe `app/favicon.ico` (16, 32 y 48 px), `app/apple-icon.png` (180 px) y
comparte el diseño con `app/icon.svg`, que es el icono vectorial que usan los
navegadores modernos. `app/icon.svg` se edita a mano; si lo cambias, vuelve a
ejecutar el script para que los tres queden iguales.

Para las comprobaciones que un test unitario no puede hacer —hidratación,
violaciones de CSP, animaciones, legibilidad en distintos tamaños— hay un
script que conduce un Chrome real:

```bash
npm run build
npm run start                       # en otra terminal
ACCESS_CODE="prueba-dev-123" node scripts/verify-visual.mjs
```

Guarda las capturas en `.verification/`.

---

## Estructura

```text
app/
  api/access/route.ts           # verificación del código
  api/logout/route.ts           # cierre de sesión
  icon.svg                      # icono vectorial (favicon moderno)
  favicon.ico                   # 16/32/48 px, generado
  apple-icon.png                # 180 px, generado
  robots.ts                     # robots.txt con Disallow: /
  [slug]/page.tsx                # pantalla del código
  [slug]/(protected)/            # páginas privadas (guard de sesión)
    layout.tsx                   # guard + navegación
    bienvenida/page.tsx
    playlist/page.tsx
    carta/page.tsx
components/
  access/AccessGate.tsx          # formulario del código
  ambient/AmbientBackground.tsx  # fondo ambiental (CSS, sin imágenes)
  motion/                        # Reveal, PageTransition, MotionProvider
  layout/                        # navegación y pie
content/
  8efyvkwz.md                   # contenido por destinatario (nombre = slug)
lib/
  auth/                          # hash, sesión, cookies, guard
  content/                       # esquema, carga y renderizado del Markdown
  config/env.ts                  # configuración validada
  rate-limit/limiter.ts          # limitador compartido
  slug.ts                        # validación y rutas seguras
  spotify/url.ts                 # normalización de la URL de Spotify
proxy.ts                         # Content-Security-Policy con nonce
scripts/
  hash-code.mjs                  # genera hash y sal
  generate-slug.mjs              # genera el slug aleatorio y renombra el contenido
  generate-favicon.mjs           # genera favicon.ico y apple-icon.png
  verify-visual.mjs              # comprobaciones en un navegador real
tests/                           # vitest
```
