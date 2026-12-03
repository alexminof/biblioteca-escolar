# Biblioteca Escolar

Inventario y préstamos para una biblioteca escolar. Funciona **sin conexión**, en **Windows**, abriendo un solo archivo. No requiere instalar nada ni tener internet.

![Vista previa de la aplicación](docs/preview.png)

## Requerimientos

### Requerimientos funcionales

| ID | Requerimiento |
| --- | --- |
| RF-01 | Mantener un inventario de libros con título, autor, categoría, editorial, año y cantidad de ejemplares. |
| RF-02 | Buscar por título, autor o categoría, sin distinguir mayúsculas ni acentos. |
| RF-03 | Filtrar por categoría y disponibilidad, y ordenar por título, autor o cantidad de ejemplares. |
| RF-04 | Registrar qué alumno pidió cada libro, con curso, fecha de préstamo y fecha de devolución. |
| RF-05 | Calcular automáticamente cuántos ejemplares quedan disponibles y detectar préstamos vencidos. |
| RF-06 | Registrar la devolución de un libro y volver a sumar su ejemplar. |
| RF-07 | Agregar, editar y eliminar libros del inventario. |
| RF-08 | Descargar una copia de seguridad completa y exportar el inventario y los préstamos a CSV. |
| RF-09 | Cargar un catálogo inicial de 2.215 títulos y 7.877 ejemplares desde la planilla 2025. |

### Requerimientos no funcionales

| ID | Requerimiento |
| --- | --- |
| RNF-01 | Funcionar sin conexión a internet. |
| RNF-02 | Ejecutarse en Windows sin instalador, servidor ni permisos de administrador. |
| RNF-03 | Tener una interfaz simple para personas sin conocimientos técnicos. |
| RNF-04 | No enviar datos a servidores externos ni hacer peticiones de red. |
| RNF-05 | No incluir datos sensibles del establecimiento ni de alumnos en el repositorio. |
| RNF-06 | Guardar los cambios automáticamente en el equipo. |
| RNF-07 | Permitir mover o restaurar los datos entre computadoras mediante un archivo de respaldo. |

### Requisitos técnicos para usarla

- Windows 10 u 11 (también funciona en cualquier sistema con un navegador moderno).
- Microsoft Edge, Google Chrome o Mozilla Firefox actualizados.
- Alrededor de 1 MB de espacio libre.
- No requiere internet, instalador, Node.js ni Python.

## Qué hace

- Catálogo inicial de **2.215 títulos** y **7.877 ejemplares**, extraído de la planilla de inventario 2025.
- Búsqueda por **título, autor, categoría, editorial o año**, sin distinguir mayúsculas ni acentos.
- Filtros por categoría y disponibilidad, y orden por título, autor o cantidad de ejemplares.
- Registro de **préstamos por alumno** con curso, fecha de préstamo y fecha de devolución.
- Devoluciones con un clic y detección automática de **préstamos vencidos**.
- Alta, edición y eliminación de libros, con control de ejemplares disponibles.
- **Copias de seguridad** en JSON y exportación a CSV para Excel.
- Todo se guarda automáticamente en el equipo. No se envía nada a internet.

## Instalación en Windows

1. Descarga el proyecto: botón **Code → Download ZIP** en GitHub (o clona el repositorio).
2. Descomprime la carpeta en un lugar fijo, por ejemplo `C:\Biblioteca`.
3. Haz doble clic en **`index.html`**. Se abre con Edge, Chrome o Firefox.
4. Opcional: crea un acceso directo a `index.html` en el escritorio.

No hace falta servidor, instalador ni conexión. La aplicación usa solo archivos locales.

## Dónde se guardan los datos

Los datos se guardan en el **almacenamiento local del navegador** (`localStorage`), en esa computadora y en ese navegador.

- No se suben a ningún servidor.
- Si se borran los datos del navegador, se pierden.
- Si se cambia de computadora o de navegador, no aparecen automáticamente.
- La forma segura de mover o recuperar la información es **Respaldo → Descargar copia** y luego **Restaurar copia** en el otro equipo.

> Consejo: descarga una copia al terminar cada jornada y guárdala en un pendrive o en la nube institucional.

## Pasos de uso

### 1. Primer inicio

1. Descarga y descomprime el proyecto en una carpeta fija, por ejemplo `C:\Biblioteca`.
2. Haz doble clic en **`index.html`**.
3. Si se abre con otro programa, haz clic derecho → **Abrir con** → **Microsoft Edge** o **Google Chrome**.
4. Opcional: crea un acceso directo a `index.html` en el escritorio.

La aplicación arranca con el catálogo ya cargado. No hace falta iniciar sesión ni conectarse a internet.

### 2. Buscar y filtrar libros

1. En la pestaña **Inventario**, escribe en el buscador parte del **título**, del **autor** o de la **categoría**. También busca por editorial y año.
2. La búsqueda no distingue mayúsculas ni acentos: `jardin` encuentra «El jardín del abuelo».
3. Usa los selectores para filtrar por **Categoría** y **Disponibilidad**, y para ordenar por título, autor o cantidad de ejemplares.
4. El contador indica cuántos libros coinciden. Si hay varias páginas, usa **Anterior** y **Siguiente**.

### 3. Prestar un libro

1. Busca el libro en **Inventario**.
2. Pulsa **Prestar** en la fila del libro.
3. Completa:
   - **Nombre del alumno** (obligatorio).
   - **Curso / división** (opcional, por ejemplo `6.º A`).
   - **Fecha de préstamo** (por defecto, hoy).
   - **Devolución pactada** (por defecto, dentro de 14 días).
4. Pulsa **Registrar préstamo**.

El ejemplar se descuenta automáticamente. Si no quedan ejemplares, el botón **Prestar** aparece deshabilitado.

También puedes iniciar un préstamo desde **Préstamos → Nuevo préstamo**, buscar el libro y elegirlo de la lista.

### 4. Devolver un libro

1. Entra en **Préstamos**.
2. Busca al alumno o el libro con el buscador.
3. Pulsa **Devolver** en el préstamo correspondiente.
4. Confirma la **fecha de devolución**.

El ejemplar vuelve a quedar disponible y el préstamo pasa al historial como **Devuelto**.

### 5. Agregar un libro

1. Pulsa **Agregar libro**.
2. Completa al menos el **Título** y la **cantidad de ejemplares**. Los demás campos son opcionales.
3. Pulsa **Agregar libro** para guardarlo.

El libro aparece inmediatamente en el inventario y se puede buscar, prestar o editar como cualquier otro.

### 6. Editar o eliminar un libro

1. Busca el libro y pulsa **Editar**.
2. Modifica los datos y pulsa **Guardar cambios**.
3. Para eliminarlo, usa **Eliminar libro** dentro de la edición y confirma.

No se puede eliminar un libro que tenga préstamos activos. Tampoco se puede reducir la cantidad de ejemplares por debajo de los préstamos activos.

### 7. Trabajar con categorías

Las categorías iniciales son una sugerencia automática: `Literatura`, `Cuentos y relatos`, `Textos escolares`, `Referencia`, `Poesía`, `Teatro` y `Novela`.

Para cambiar la categoría de un libro:

1. Pulsa **Editar**.
2. Escribe la categoría nueva en el campo **Categoría**.
3. Guarda los cambios.

La categoría nueva aparece automáticamente en el filtro y en el buscador.

### 8. Hacer una copia de seguridad

1. Entra en **Respaldo**.
2. Pulsa **Descargar copia**.
3. Guarda el archivo `.json` en un pendrive, en el escritorio o en la nube institucional.

La copia incluye libros, préstamos y configuración. Conviene descargarla al terminar cada jornada o antes de mover la aplicación a otra computadora.

### 9. Restaurar una copia

1. Entra en **Respaldo**.
2. Pulsa **Restaurar copia**.
3. Elige el archivo `.json` que descargaste antes.
4. Confirma la restauración.

Se reemplazan todos los datos actuales por los del archivo. Esta acción no se puede deshacer.

### 10. Exportar a Excel

En **Respaldo** tienes dos exportaciones:

- **Inventario (CSV)**: título, autor, categoría, editorial, año, ejemplares totales, disponibles, en préstamo y notas.
- **Préstamos (CSV)**: libro, autor, alumno, curso, fechas, estado y devolución.

Los archivos se abren con Excel, LibreOffice o Google Sheets y conservan los acentos.

### 11. Imprimir el inventario

1. En **Inventario**, aplica los filtros que quieras.
2. Pulsa **Imprimir listado**.
3. Se imprime el listado completo de los libros filtrados, sin botones ni menús.

## Sobre el catálogo inicial

- Los datos provienen de la planilla **«Inventario de libros 2025»**.
- Se agruparon los ejemplares repetidos por título y autor. Por ejemplo, «Lobo Hambriento» quedó con 210 ejemplares.
- Las **categorías son una sugerencia automática** a partir del título. Se pueden corregir libro por libro.
- El repositorio **no incluye el PDF original** ni datos de identificación del establecimiento. Solo contiene información bibliográfica (títulos, autores, editoriales y cantidades).

## Privacidad

- Sin servidores, sin analítica, sin fuentes ni recursos externos.
- La aplicación no hace ninguna petición de red.
- Los nombres de alumnos que se carguen quedan únicamente en el equipo donde se usa la aplicación.

## Estructura del proyecto

```
biblioteca-escolar/
├── index.html              Interfaz principal
├── assets/
│   ├── styles.css          Estilos
│   ├── core.js             Lógica pura (búsqueda, fechas, validaciones)
│   ├── app.js              Interfaz, almacenamiento y eventos
│   └── seed.js             Catálogo inicial generado
├── tests/
│   ├── core.test.js        Pruebas de la lógica
│   └── seed.test.js        Pruebas del catálogo
├── tools/
│   └── build_seed.py       Regenera seed.js desde el PDF (opcional)
└── docs/preview.png        Captura de pantalla
```

## Desarrollo

No hay paso de compilación: son HTML, CSS y JavaScript clásicos que funcionan desde `file://`.

```bash
# Pruebas de lógica y datos (Node.js 20+)
node --test tests/*.test.js
```

Para regenerar el catálogo desde la planilla original:

```bash
python3 -m venv .venv
.venv/bin/pip install pdfplumber
.venv/bin/python tools/build_seed.py "ruta/al/Inventario de LIBROS 2025.pdf"
```

El PDF no se distribuye con el proyecto.

## Problemas frecuentes

- **`index.html` se abre en el Bloc de notas u otro programa**: haz clic derecho sobre el archivo → **Abrir con** → Microsoft Edge o Google Chrome.
- **No aparecen los datos en otra computadora**: los datos no se sincronizan solos. Usa **Respaldo → Descargar copia** en el equipo original y **Restaurar copia** en el nuevo.
- **Se borraron los datos del navegador**: restaura la última copia `.json` desde **Respaldo**.
- **El navegador muestra una advertencia al abrir el archivo**: es una página local, no un instalador. Verifica que provenga de este repositorio y que no tenga conexión a internet.

## Limitaciones

- Está pensada para **un equipo a la vez**. No sincroniza datos entre computadoras.
- Si se usa en varias máquinas, hay que exportar e importar la copia de seguridad.
- Requiere un navegador moderno (Edge, Chrome o Firefox actualizados).

## Licencia

MIT. Consulta [LICENSE](LICENSE).
