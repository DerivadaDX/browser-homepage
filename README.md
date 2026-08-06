# Browser Homepage

Página de inicio para mi browser de escritorio. Contiene accesos directos a los sitios web que necesito.

## Características

- Grilla fija de 6 accesos por fila.
- Favicons almacenados en `assets/favicons/` para que use los que quiero.
- Datos de accesos centralizados en `sites-data.js`.

## Uso rápido

Editar `sites-data.js` para agregar, quitar o reordenar accesos. Asegurarse de copiar el ícono correspondiente dentro
de `assets/favicons/`. Si no se copia un ícono, se usa la primera letra del nombre del sitio como fallback.

Scripts disponibles:

- `npm run format`: formatea HTML/CSS/JS/JSON/Markdown con Prettier.
- `npm run lint`: ejecuta ESLint en el proyecto.
- `npm run release`: incrementa la versión, crea el commit y el tag, los publica y crea el release en GitHub.
- `npm run version`: genera una versión usando `commit-and-tag-version` sin crear el commit ni el tag.

Para publicar una versión se necesita GitHub CLI (`gh`) instalado y autenticado. Con la rama `main` actualizada y el
árbol de trabajo limpio, ejecutar `npm run release`. El script calcula el próximo número según los commits
convencionales, actualiza `package.json`, `package-lock.json` y `CHANGELOG.md`, crea el commit `chore(release): vx.y.z`,
crea y publica el tag, y genera el release de GitHub con las notas del changelog.

`npm run release` publica cambios reales en el repositorio remoto. `npm run version` queda disponible como comando de
bajo nivel para generar únicamente los archivos de versión.

## Estructura

```
├── assets/favicons/   # Íconos locales
├── index.html         # Plantilla principal
├── main.js            # Renderizado de accesos
├── sites-data.js      # Configuración de enlaces
├── styles.css         # Estilos y layout
├── tools/release.sh   # Publicación de versiones y releases de GitHub
└── package.json       # Scripts utilitarios opcionales
```
