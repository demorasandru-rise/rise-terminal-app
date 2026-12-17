# Encargo para una sesión de Claude Code en el ordenador

Hola. Trabajo en **Rise Terminal**, la app de lanzamiento de nuestra comunidad de trading RISE (Telegram). Habla conmigo en español y con pasos sencillos: no soy técnico.

**Contexto.** La app ya está hecha y subida a GitHub: https://github.com/demorasandru-rise/rise-terminal-app (rama `main`). Es una app web instalable en el móvil (Node.js + Express). La terminal "se carga" del 0 al 100 % del 18 de diciembre al 1 de enero, con módulos por días, tarjeta de trader, llave de fundador, avisos push y un panel de administración. Lee el `README.md` del repositorio antes de empezar. El instalador para el servidor es `deploy/instalar.sh`.

**Lo que necesito que hagas, en este orden:**

1. **Ver la app en mi ordenador.** Clona el repositorio en una carpeta de este ordenador, ejecuta `npm install` y `npm start`, y ábreme http://localhost:3000 en el navegador. Déjala funcionando para que vaya viendo los cambios.

2. **Conectar con mi VPS de Contabo (Ubuntu) por SSH con una clave.** Pídeme la IP del VPS. Comprueba si ya tengo una clave SSH; si no, créala. Para copiarla al VPS hará falta la contraseña de root una sola vez:
   - No me pidas la contraseña en el chat. Dime exactamente qué comando pegar en la terminal de VS Code y yo la escribiré ahí.
   - En Windows no existe `ssh-copy-id`: usa `type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh root@IP "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"`.
   - Después comprueba que `ssh root@IP` entra sin contraseña.

3. **Instalar la app en el VPS.** Primero mira por SSH qué hay instalado y si algo usa los puertos 80 o 443. Si hay otra web, para y explícamelo antes de tocar nada. Si están libres, ejecuta como root:
   ```
   curl -fsSL https://raw.githubusercontent.com/demorasandru-rise/rise-terminal-app/main/deploy/instalar.sh -o instalar.sh
   bash instalar.sh IP-CON-GUIONES.sslip.io https://github.com/demorasandru-rise/rise-terminal-app.git
   ```
   (por ejemplo, para la IP 5.189.12.34 el dominio es `5-189-12-34.sslip.io`). Si pido usar mi dominio, primero ayúdame a crear el registro A y espera a que resuelva.

4. **Comprobar que funciona.** Que `https://IP-CON-GUIONES.sslip.io` cargue, que `/api/state` responda y que el servicio `rise-terminal` esté activo. Si algo falla, revisa `journalctl -u rise-terminal -n 50` y arréglalo; si el arreglo es del código, haz el cambio, súbelo a `main` y vuelve a ejecutar el instalador.

5. **Avisarme cuando esté lista**, con la dirección pública y cómo instalarla en el móvil (en iPhone: Safari → Compartir → Añadir a pantalla de inicio). La contraseña de administración está en `/etc/rise-terminal.env` del VPS: no la muestres en el chat; dime dónde está y cómo usarla.

**Reglas.** No borres nada del VPS ni cambies su configuración de red sin preguntarme antes. No pegues contraseñas ni claves privadas en el chat. Antes de cada paso importante, dime en una frase qué vas a hacer.
