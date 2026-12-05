# Grabadora Avanzada (Plugin de Voz para Obsidian)

Plugin de grabación de audio para **Obsidian (escritorio)** que permite grabar notas de voz directamente desde la barra lateral, con guardado continuo en disco para evitar pérdida de datos, controles en vivo en un panel flotante e inserción automática en la nota activa.

---

## Características principales

### 1. Inicio rápido desde la barra lateral (Ribbon)
- Añade un ícono de **micrófono** en la barra lateral izquierda de Obsidian.
- **Un clic cuando está inactivo**: solicita permiso de micrófono e inicia la grabación de inmediato.
- **Un clic durante la grabación**: abre o cierra el panel flotante de controles (también se cierra haciendo clic fuera de él).

### 2. Indicadores visuales de estado
El ícono del micrófono en la barra lateral cambia de apariencia según el estado actual:
- **Inactivo**: apariencia normal (`Iniciar grabación`).
- **Grabando**: color **rojo** con animación de pulso continuo (`Grabando... (clic para controles)`).
- **Pausada**: color **amarillo/ámbar** fijo (`Grabación pausada (clic para controles)`).

### 3. Panel flotante de controles y cronómetro en vivo
Mientras grabas o estás en pausa, el panel flotante ofrece:
- **Cronómetro en vivo (`HH:MM:SS`)**: cuenta el tiempo efectivo de grabación (se detiene automáticamente durante las pausas).
- **Pausar / Reanudar**: pausa la captura de audio sin cerrar el archivo y permite reanudarla en cualquier momento.
- **Detener y guardar**: finaliza la grabación y abre el diálogo para asignarle nombre.
- **Descartar grabación**: abre un diálogo de confirmación (*"¿Descartar grabación actual?"*) con las opciones **Seguir grabando** o **Eliminar grabación** para evitar borrados accidentales. Al confirmar, elimina el archivo temporal del disco.

### 4. Guardado continuo en disco (anti-pérdida)
- Al iniciar una grabación, el plugin crea automáticamente la carpeta `Grabaciones/` en la raíz de tu bóveda (si no existe).
- Escribe el audio directamente a disco en bloques cada **2 segundos** en un archivo temporal (`Grabaciones/REC_EN_CURSO_YYYY-MM-DD_HH-MM-SS.webm`), evitando acumular toda la grabación en memoria y protegiendo el audio ante cierres o reinicios inesperados.
- Graba en formato **WebM** (`audio/webm;codecs=opus` por defecto, o `audio/webm` como respaldo).

### 5. Nombrado personalizado, protección contra sobrescritura e inserción en notas
Al detener y guardar la grabación:
- Se abre una ventana para elegir el nombre del archivo, prellenada con un nombre por defecto (`Grabación YYYY-MM-DD HH-MM-SS`) listo para editar o confirmar con `Enter`.
- Si cierras el diálogo sin confirmar o dejas el campo vacío, se guarda con el nombre predeterminado.
- Limpia automáticamente caracteres no válidos en nombres de archivo (`\ / : * ? " < > |` se reemplazan por `-`).
- **Sin sobrescrituras**: si ya existe un archivo con el mismo nombre en `Grabaciones/`, añade un sufijo numérico incremental (`nombre (1).webm`, `nombre (2).webm`, etc.).
- **Incrustación automática**: si tienes una nota Markdown abierta y activa, inserta automáticamente `![[Grabaciones/nombre.webm]]` en la posición actual del cursor.
- Si ocurriera un error al renombrar, el archivo temporal se conserva intacto dentro de `Grabaciones/`.

---

## Requisitos y compatibilidad

- **Solo escritorio** (`isDesktopOnly: true`): utiliza APIs de sistema de archivos de Node.js (`fs`, `path`) para el guardado continuo en disco.
- **Versión mínima de Obsidian**: `1.0.0`.
- Requiere permisos de acceso al micrófono del sistema operativo.

---

## Instalación manual en una bóveda

1. Copia los archivos `manifest.json`, `main.js` y `styles.css` dentro de la carpeta de plugins de tu bóveda:
   ```text
   <TuBóveda>/.obsidian/plugins/grabadora-avanzada/
   ```
2. En Obsidian, ve a **Configuración → Plugins de la comunidad**, recarga la lista y activa **Grabadora Avanzada**.
