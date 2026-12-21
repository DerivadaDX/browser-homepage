<h1 align="center">Browser Homepage</h1>

<p align="center">
  <a href="https://github.com/DerivadaDX/browser-homepage/releases/latest">
    <img src="https://img.shields.io/github/v/release/DerivadaDX/browser-homepage" alt="Última versión">
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-GPL--3.0--only-blue" alt="Licencia GPL-3.0-only">
  </a>
</p>

Browser Homepage es una página de inicio para navegadores de escritorio. Se abre desde un archivo local, sin necesidad
de instalar una extensión ni de ejecutar un servidor.

- Accesos directos a sitios web y archivos locales con íconos automáticos o personalizados.
- Cuadrícula configurable con espacios libres y organización mediante arrastrar y soltar.
- Copias de seguridad en formato JSON para trasladar los accesos y su distribución a otro navegador o equipo.

## Vista previa

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/browser-homepage-dark.webp">
    <img src="docs/browser-homepage-light.webp" alt="Cuadrícula de accesos directos con el menú contextual abierto en un espacio libre y el submenú de temas desplegado">
  </picture>
</p>

## Instalación y configuración del navegador

1. En la [última versión publicada](https://github.com/DerivadaDX/browser-homepage/releases/latest), descargar el archivo
   `browser-homepage-vX.Y.Z.zip` de la sección **Assets**.
2. Extraer todo el contenido en una carpeta permanente. Mantener `index.html` junto con los demás archivos y carpetas.
3. Abrir `index.html` en el navegador y copiar la dirección completa de la barra de direcciones, incluido `file:///`.
4. En la configuración del navegador, seleccionar la opción de página de inicio personalizada y pegar la dirección,
   si se admiten archivos locales.

En algunos navegadores, el botón de inicio y las páginas que se abren al iniciar el navegador se configuran por
separado. Para que la cuadrícula aparezca al arrancar, añadir la misma dirección a las páginas de arranque.

## Gestión de accesos directos

Para crear el primer acceso, **hacer clic derecho en un espacio vacío de la cuadrícula** y seleccionar **Add**.

1. Escribir el nombre en **Name** y la dirección en **URL**. Se admiten direcciones `https://`, `http://` y `file://`,
   así como rutas absolutas de Windows y Linux.
2. Para usar un ícono propio, hacer clic en la vista previa y seleccionar una imagen PNG, JPEG, WebP, GIF, ICO o SVG de
   hasta 2 MiB.
3. Seleccionar **Save**. El acceso ocupará la primera posición libre.

Con un clic se abre el destino. Con un clic derecho sobre el acceso se muestran las opciones **Edit** para modificarlo
y **Remove** para eliminarlo sin confirmación. Para volver al ícono automático, seleccionar **Edit**, pulsar la **×**
del ícono personalizado y guardar los cambios.

## Arrastrar y soltar en la cuadrícula

Al arrastrar un acceso a una celda vacía y soltarlo, queda libre la posición original. Si la celda ya contiene otro
acceso, ambos intercambian sus posiciones.

Para ajustar la cuadrícula, hacer clic derecho en ella, seleccionar **Grid settings** y guardar con **Save**.
Ambos campos admiten valores enteros de 1 a 100:

- **Columns**: número de columnas. Al cambiarlo, se redistribuyen los accesos.
- **Minimum rows**: número mínimo de filas. Se añaden más filas cuando hacen falta.

Si la ventana es más pequeña que la cuadrícula, se puede desplazar la vista sin alterar la distribución.

## Deshacer y rehacer

Con **Ctrl+Z** se puede deshacer la creación, edición, eliminación o reubicación de un acceso, un cambio en los
ajustes de la cuadrícula o la importación de una colección completa. **Ctrl+Y** rehace el último cambio deshecho.
En los campos de texto, ambos atajos conservan su función habitual.

El historial conserva hasta 50 cambios en memoria.

## Almacenamiento y copias de seguridad

Los accesos, sus íconos y posiciones y los ajustes de la cuadrícula se guardan en el almacenamiento local del
navegador (`localStorage`). No se guardan en la carpeta de instalación.

**Antes de actualizar, mover la carpeta, cambiar de perfil o borrar los datos del navegador, conviene exportar una
copia.** El acceso a los datos de un archivo local puede depender del navegador, del perfil y de la ruta de `index.html`.

Con un clic derecho en un espacio vacío de la cuadrícula se accede a las siguientes opciones:

- **Export**: descarga un archivo `browser-homepage-shortcuts-AAAA-MM-DD.json` con los accesos, los íconos, las
  posiciones y los ajustes de la cuadrícula.
- **Import**: permite seleccionar una copia JSON. Tras validar el archivo, se solicita confirmación.
  **La importación reemplaza los accesos actuales, no combina las dos colecciones.** Si la copia incluye ajustes
  de la cuadrícula, también se reemplazan. En caso contrario, se conservan los ajustes actuales.

## Privacidad de los íconos

Al crear un acceso web sin ícono propio, cambiar su URL sin un ícono personalizado o volver al ícono automático,
se solicita el ícono a Icon Horse. La solicitud incluye el nombre del servidor, sin la ruta ni los parámetros de la
URL. Por ejemplo, para `https://example.org/carpeta?pagina=2` se consulta `https://icon.horse/icon/example.org`.

El ícono obtenido se guarda con el acceso. Si no se obtiene una imagen, se muestra la inicial del nombre.
Para evitar la consulta, se puede elegir un ícono propio antes de guardar. Los accesos `file://` no generan
solicitudes a Icon Horse.

## Desarrollo local

Se necesitan Node.js y npm. Desde la raíz del repositorio, ejecutar:

```sh
npm ci
npm run build
npm run lint
```

`npm ci` instala las dependencias según `package-lock.json`. `npm run build` genera la página en `dist/`.
Para revisar el resultado, abrir `dist/index.html` en el navegador. `npm run lint` analiza el código con ESLint.

## Licencia

Copyright (c) 2025-2026 Iván Fernández (DerivadaDX)

Se permite redistribuir y modificar Browser Homepage bajo los términos de la
[Licencia Pública General de GNU](LICENSE), exclusivamente en su versión 3 (`GPL-3.0-only`).

Los íconos de Lucide, incluidos los derivados de Feather, conservan sus
[avisos de autoría y licencias ISC y MIT](src/components/shortcuts/icons/lucide-LICENSE.txt).
