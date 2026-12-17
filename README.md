# Rise Terminal · app de lanzamiento

App web instalable (se añade a la pantalla de inicio del móvil con su icono) para la campaña de lanzamiento de Rise Terminal del 18 de diciembre al 1 de enero.

## Qué hace
- **Carga del 0 al 100 %** según el calendario de `public/schedule.json` (hora de Madrid).
- **Módulos** que se desbloquean cada día, con texto y, si se añade, un vídeo vertical (campo `video` de cada módulo).
- **Tarjeta de trader**: test de 6 preguntas; genera una imagen para compartir.
- **Llave de fundador**: 3 misiones (tarjeta, avisos activados, invitar a alguien con su enlace personal). Máximo 500 llaves.
- **Avisos push** en el móvil a la hora de cada paso del calendario (en iPhone, solo si la app se ha añadido a la pantalla de inicio, iOS 16.4 o superior).
- Funciona sin conexión una vez abierta.

## Ponerla en marcha
Necesita un servidor con Node 18 o superior y **disco persistente** (los datos se guardan en `data/db.json`), con HTTPS y un dominio, por ejemplo `terminal.risecomunidad.com`. Sirven Render, Railway o cualquier VPS.

```bash
npm install
npx web-push generate-vapid-keys
```

Variables de entorno:

| Variable | Para qué |
|---|---|
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Las dos claves que genera el comando anterior. Sin ellas no hay avisos push. |
| `VAPID_CONTACT` | `mailto:` de contacto del equipo. |
| `ADMIN_TOKEN` | Contraseña larga para las acciones de administración. |
| `DATA_FILE` | Ruta del archivo de datos en el disco persistente (por defecto `data/db.json`). |
| `MAX_KEYS` | Número de llaves de fundador (por defecto 500). |
| `PORT` | Puerto (lo pone el proveedor). |

```bash
npm start
```

## Administración durante la campaña
Adelantar la carga cuando la comunidad supera un reto (ejemplo: 40 % y módulo 2 desbloqueado):

```bash
curl -X POST https://TU-DOMINIO/api/admin/override -H "x-admin-token: TU_TOKEN" -H "content-type: application/json" -d '{"pct":40,"unlock":[0,1]}'
```

Enviar un aviso a todos los móviles:

```bash
curl -X POST https://TU-DOMINIO/api/admin/push -H "x-admin-token: TU_TOKEN" -H "content-type: application/json" -d '{"title":"En directo","body":"Entramos en 10 minutos","url":"/"}'
```

Ver cifras (tarjetas, llaves, suscritos):

```bash
curl https://TU-DOMINIO/api/admin/stats -H "x-admin-token: TU_TOKEN"
```

Los avisos del calendario se envían solos cada minuto si su hora ha llegado en la última hora.

## Instalar en un VPS (Contabo u otro con Ubuntu)
1. Apunta un subdominio (por ejemplo `terminal.risecomunidad.com`) a la IP del VPS con un registro A. Sin dominio, sirve `1-2-3-4.sslip.io` con los números de tu IP.
2. Entra al VPS por SSH como root y ejecuta:

```bash
curl -fsSL https://raw.githubusercontent.com/USUARIO/rise-terminal-app/main/deploy/instalar.sh -o instalar.sh
```

```bash
bash instalar.sh terminal.risecomunidad.com https://github.com/USUARIO/rise-terminal-app.git
```

El script instala Node.js y Caddy (HTTPS automático), crea el servicio `rise-terminal`, genera las claves de avisos y muestra la contraseña de administración. Ejecutarlo otra vez actualiza la app sin borrar los datos.
