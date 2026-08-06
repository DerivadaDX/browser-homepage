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
- `npm run version`: genera una versión usando `commit-and-tag-version` sin crear el commit ni el tag.

Para el versionado se tiene que ejecutar `version` y hacer un commit con título `chore(release): x.y.z`. Después se
tiene que taggear el commit con `git tag vx.y.z` y pushearlo `git push --tags`.

## Estructura

```
├── assets/favicons/   # Íconos locales
├── index.html         # Plantilla principal
├── main.js            # Renderizado de accesos
├── sites-data.js      # Configuración de enlaces
├── styles.css         # Estilos y layout
└── package.json       # Scripts utilitarios opcionales
```
