# Bus Metropolitano Sevilla (no oficial)

Web app pensada para el móvil que mejora la consulta de horarios del Consorcio de Transportes del Área de Sevilla.

- **Viaje**: dices de dónde sales y a dónde vas (pueblo o parada, o tu ubicación con 📍). Te enseña los buses directos ordenados por hora, cuánto falta, cuánto tardan, en qué parada subir y bajar y, si no hay bus directo, combinaciones con **un transbordo**.
- **Líneas**: un buscador por número, pueblo u operador. Cada línea tiene su horario (tabla u horas en una parada concreta), filtrado por día y con la próxima salida resaltada. También muestra las paradas en orden, el **mapa del recorrido** y la descarga del **horario en PDF**.
- **Paradas**: un buscador y la opción «cerca de mí». Cada parada muestra los próximos buses programados y enlaza a «cómo llegar» andando.
- **Favoritos y recientes**: se guardan en el móvil. Se puede instalar como app con «Añadir a pantalla de inicio» y funciona sin conexión con lo último que consultaste.

Todos los datos salen en directo de la API abierta de la Red de Consorcios de Transporte de Andalucía (`https://api.ctan.es/v1/Consorcios/1/…`), que permite llamadas desde cualquier web. No hace falta servidor ni base de datos.

## Publicar en GitHub Pages (5 minutos)

1. Crea un repositorio nuevo en GitHub (por ejemplo `bus-sevilla`).
2. Sube estos archivos a la raíz: `index.html`, `manifest.webmanifest`, `sw.js`, `icon.svg`, `.nojekyll` y `README.md`. Se puede hacer desde la web con «Add file → Upload files».
3. Ve a **Settings → Pages**, elige *Deploy from a branch*, rama `main` y carpeta `/ (root)`, y guarda.
4. Al cabo de un minuto la app estará en `https://TU-USUARIO.github.io/bus-sevilla/`. Ábrela en el móvil y añádela a la pantalla de inicio.

Con la terminal:

```bash
git init && git add . && git commit -m "Bus Sevilla"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/bus-sevilla.git
git push -u origin main
```

## Ajustes

Están al principio del `<script>` en `index.html`:

- `CONSORCIO = 1` es el Área de Sevilla. Cambiándolo, la app funciona con otro consorcio andaluz: 2 Bahía de Cádiz, 3 Granada, 4 Málaga, 5 Campo de Gibraltar, 6 Almería, 7 Jaén, 8 Córdoba y 9 Huelva.
- `MIN_TRANSBORDO` son los minutos mínimos para cambiar de bus.
- `HUB_PREFERIDO` es el núcleo que se prueba primero para los transbordos (Sevilla).

Si cambias `index.html` después de publicar, sube también el número de `VERSION` en `sw.js` para que los móviles cojan la versión nueva.

## Limitaciones

- Los horarios son los **programados**, no en tiempo real: la API no ofrece posición de los buses.
- El planificador trabaja por localidad (núcleo), igual que la web oficial. Los transbordos los calcula la app y pueden implicar cambiar de parada dentro del pueblo o la ciudad; la app lo avisa.
- Los mapas usan teselas de OpenStreetMap, que vale para uso personal. Si la app tuviera mucho tráfico habría que usar un proveedor de teselas con clave.
- Esta app no es oficial. Ante cualquier duda, consulta https://siu.ctas.ctan.es o llama al 955 038 665.
