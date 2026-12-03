# Biblioteca Escolar

Inventario y préstamos para una biblioteca escolar. Funciona **sin conexión**, en **Windows**, abriendo un solo archivo. No requiere instalar nada ni tener internet.

![Vista previa de la aplicación](docs/preview.png)

## Qué hace

- Catálogo inicial de **2.215 títulos** y **7.877 ejemplares**, extraído de la planilla de inventario 2025.
- Búsqueda por **título, autor, categoría, editorial o año**, sin distinguir mayúsculas ni acentos.
- Filtros por categoría y disponibilidad, y orden por título, autor o cantidad de ejemplares.
- Registro de **préstamos por alumno** con curso, fecha de préstamo y fecha de devolución.
- Devoluciones con un clic y detección automática de **préstamos vencidos**.
- Alta, edición y eliminación de libros, con control de ejemplares disponibles.
- **Copias de seguridad** en JSON y exportación a CSV para Excel.
- Todo se guarda automáticamente en el equipo. No se envía nada a internet.

## Cómo usarla en Windows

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

## Primeros pasos

1. **Buscar un libro**: escribe parte del título, del autor o de la categoría en el buscador.
2. **Prestar**: pulsa **Prestar** en la fila del libro, escribe el nombre del alumno y confirma.
3. **Devolver**: entra en **Préstamos**, busca el préstamo y pulsa **Devolver**.
4. **Agregar un libro**: pulsa **Agregar libro**, completa los datos y guarda.
5. **Cambiar una categoría**: pulsa **Editar** en el libro y modifica el campo Categoría.
6. **Hacer una copia**: entra en **Respaldo** y pulsa **Descargar copia**.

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
