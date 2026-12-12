/* Ruta Verde · ESP/ENG
   La app se escribe en español; en modo inglés esta capa traduce lo que se pinta en pantalla
   (textos, placeholder, title, aria-label y el título de la pestaña). Nombres de paradas y líneas no se tocan. */
(function () {
  let LANG = 'es';
  try { LANG = localStorage.getItem('rv-lang') === 'en' ? 'en' : 'es'; } catch { }
  window.LANG = LANG;
  document.documentElement.lang = LANG;

  const EXACT = {
    // Navegación y cabecera
    'Ruta': 'Route', 'Líneas': 'Lines', 'Mapa': 'Map', 'Paradas': 'Stops', 'Más': 'More', 'no oficial': 'unofficial',
    'Volver': 'Back', 'Parada': 'Stop', 'Estación': 'Station', 'Ruta combinada': 'Combined route', 'Buses directos': 'Direct buses',
    'Paradas y estaciones': 'Stops and stations', 'Favoritos': 'Favourites', 'Más información': 'More information',
    // Formulario de ruta
    '¿A dónde quieres ir?': 'Where do you want to go?', 'Tu ruta en transporte público por Sevilla y su área 🌿': 'Your public transport route around Seville and its area 🌿',
    'Desde': 'From', 'Hasta': 'To', 'Destino': 'Destination', 'Origen': 'Origin', 'Cómo llegas a la parada y desde la última (tiempo máximo)': 'How you get to the stop and from the last one (maximum time)',
    '🚶 Andando': '🚶 Walking', '🚲 En bici': '🚲 By bike', '＋ Añadir una parada intermedia': '＋ Add a stop on the way',
    'Salir a las': 'Leave at', 'Llegar antes de': 'Arrive by', 'Sin hora': 'Any time', 'Cómo llegar': 'Get directions',
    'Hoy': 'Today', 'Mañana': 'Tomorrow', 'Mi ubicación': 'My location', '📍 Mi ubicación': '📍 My location',
    'Buscando tu ubicación…': 'Finding your location…', 'Tiempo en la parada intermedia': 'Time at the stop on the way',
    'Parada / punto de paso': 'Stop / waypoint', 'Sin parar': 'No stop', 'Solo pasar': 'Just pass through',
    'Escribe el sitio al que vas: un hospital, una universidad, una calle, una parada o un pueblo. Por defecto sales desde tu ubicación, pero puedes cambiarlo. Te propongo rutas combinando buses del Consorcio, TUSSAM, Metro y Cercanías, con transbordos, tramos a pie y mapa.':
      'Type where you are going: a hospital, a university, a street, a stop or a town. By default you leave from your location, but you can change it. I suggest routes combining Consorcio buses, TUSSAM, Metro and Cercanías trains, with transfers, walking sections and a map.',
    '¿Cómo funciona?': 'How does it work?', 'Rutas recientes': 'Recent routes', 'Destinos recientes': 'Recent destinations', 'Ejemplos': 'Examples',
    'Elige el destino de la lista': 'Choose the destination from the list', 'Escribe a dónde quieres ir': 'Type where you want to go',
    'Elige desde dónde sales': 'Choose where you are leaving from', 'Elige la parada intermedia de la lista': 'Choose the stop on the way from the list',
    // Resultados
    'Fuera de horario.': 'No service.', 'Fuera de horario:': 'No service:', '‹ Antes': '‹ Earlier', 'Más tarde ›': 'Later ›', 'Compartir': 'Share',
    '⬇︎ PDF': '⬇︎ PDF', 'Llegada': 'Arrival', 'Bájate aquí': 'Get off here', 'Directo': 'Direct', 'Directo en bici': 'Straight there by bike', 'Directo andando': 'Straight there on foot',
    'Andando': 'Walking', 'abrir en Google Maps ↗': 'open in Google Maps ↗', 'ver en Google Maps ↗': 'see in Google Maps ↗', 'ruta en bici (Google Maps) ↗': 'cycling route (Google Maps) ↗', 'ruta a pie ↗': 'walking route ↗',
    '¿Muy tarde o sin opciones?': 'Too late or no options?', 'Buscando…': 'Searching…',
    'Busco paradas más lejanas: a veces el metro o el tren te deja a un paseo o a unos minutos en bici (p. ej. de San Juan o Mairena a Gelves).': 'Looking at stops further away: sometimes the metro or train leaves you a short walk or bike ride away (e.g. from San Juan or Mairena to Gelves).',
    'Tampoco hay nada mejor con paradas más lejanas.': 'Nothing better with stops further away either.',
    'Últimos que han salido hoy': 'Last ones that left today', 'Próximos hoy': 'Next today', 'Primeros de mañana': 'First ones tomorrow',
    'No hay más salidas ese día': 'No more departures that day', 'No hay salidas antes': 'No earlier departures',
    'No reconozco el origen, el destino o la parada intermedia. Vuelve a elegirlos de la lista.': "I don't recognise the origin, destination or stop on the way. Choose them again from the list.",
    'Horario programado: puede que aún no haya pasado': 'Scheduled time: it may not have passed yet',
    // Taxi y otras zonas
    'Pide un taxi': 'Call a taxi', 'Taxi': 'Taxi', '🚕 Sin transporte público: pide un taxi': '🚕 No public transport: call a taxi', '🚕 ¿Tienes prisa? Pide un taxi': '🚕 In a hurry? Call a taxi',
    '🚕 Hoy ya no hay transporte público: pide un taxi': '🚕 No more public transport today: call a taxi',
    'Taxi adaptado (movilidad reducida)': 'Accessible taxi (reduced mobility)',
    'Teléfonos de la web de turismo de Sevilla. En los pueblos suele haber parada de taxi junto al ayuntamiento.': "Numbers from Seville's tourism website. In towns there is usually a taxi rank next to the town hall.",
    'Ruta Verde todavía está preparando el transporte urbano y metropolitano de esta zona. De momento te llevo en tren o autobús interurbano hasta la estación o parada más cercana; para moverte por allí consulta:':
      "Ruta Verde is still preparing this area's city and metropolitan transport. For now I take you by train or intercity bus to the nearest station or stop; to get around there, check:",
    'Ruta Verde ya calcula cómo llegar a Sevilla desde el resto de Andalucía en tren (Renfe) y autobús (ALSA). El transporte dentro de las otras áreas está en preparación; mientras, consulta sus webs oficiales:':
      'Ruta Verde already works out how to reach Seville from the rest of Andalusia by train (Renfe) and bus (ALSA). Transport within the other areas is being prepared; meanwhile, check their official websites:',
    'Otras provincias (en preparación)': 'Other provinces (in preparation)', 'Web oficial ↗': 'Official website ↗',
    'Aún no se incluyen empresas que no publican sus horarios en abierto (por ejemplo, Damas en Huelva).': "Companies that don't publish open timetables aren't included yet (for example, Damas in Huelva).",
    // Líneas
    'Buscar línea': 'Search line', 'Número, pueblo, calle u operador': 'Number, town, street or operator', 'Todas': 'All', 'Consorcio': 'Consorcio',
    'Cercanías': 'Cercanías', 'Tranvía': 'Tram', 'Tren': 'Train', 'Interurbano': 'Intercity bus', 'Metro': 'Metro',
    'Bus Consorcio': 'Consorcio bus', 'Bus urbano TUSSAM': 'TUSSAM city bus', 'Tranvía Metrocentro': 'Metrocentro tram', 'Cercanías Renfe': 'Renfe Cercanías',
    'Tren Renfe (AVE, Larga y Media Distancia)': 'Renfe train (AVE, long and medium distance)', 'Autobús interurbano ALSA': 'ALSA intercity bus',
    'Renfe (AVE, Larga y Media Distancia)': 'Renfe (AVE, long and medium distance)',
    'Horario': 'Timetable', 'Tabla': 'Table', 'Horas en una parada': 'Times at a stop', 'Día': 'Day', 'Dirección': 'Direction', 'Sentido': 'Direction', 'Ida': 'Outbound', 'Vuelta': 'Return',
    'Frecuencia': 'Frequency', 'Obs.': 'Notes', 'Localidades': 'Towns', 'Próximas salidas': 'Next departures', 'Próximas salidas ›': 'Next departures ›',
    'Lunes': 'Monday', 'Martes': 'Tuesday', 'Miércoles': 'Wednesday', 'Jueves': 'Thursday', 'Viernes': 'Friday', 'Sábado': 'Saturday', 'Domingo': 'Sunday', 'Festivo': 'Public holiday',
    'Sábados': 'Saturdays', 'Domingos y Festivos': 'Sundays and public holidays', 'Lunes a Viernes': 'Monday to Friday', 'Todos los días': 'Every day',
    'Resaltada: próxima salida.': 'Highlighted: next departure.', 'Horario programado (no en tiempo real).': 'Scheduled timetable (not real time).',
    'Horario programado, no en tiempo real. Las salidas en gris de los últimos 15 min puede que aún no hayan pasado.': 'Scheduled timetable, not real time. Greyed-out departures from the last 15 min may not have passed yet.',
    'Horarios oficiales del Consorcio': 'Official Consorcio timetables', 'Horario oficial de buses directos del Consorcio': 'Official timetable of direct Consorcio buses',
    '⬇︎ PDF oficial': '⬇︎ Official PDF', 'PDF resumido': 'Summary PDF', 'Generando…': 'Generating…',
    'Cargando línea…': 'Loading line…', 'Cargando mapa…': 'Loading map…', 'Cargando paradas…': 'Loading stops…', 'Cargando…': 'Loading…', 'Cargando la red de transporte…': 'Loading the transport network…',
    'Consultando al Consorcio…': 'Asking the Consorcio…', 'Dibujando la línea…': 'Drawing the line…', 'Reintentar': 'Retry',
    'Línea no encontrada.': 'Line not found.', 'No hay horarios publicados para esta línea.': 'No timetables published for this line.', 'No hay servicios este día.': 'No services this day.',
    'Sin salidas.': 'No departures.', 'No hay horarios para esa fecha': 'No timetables for that date', 'No se pudieron cargar los horarios': 'The timetables could not be loaded',
    'Próximo autobús': 'Next bus', 'Próximo metro': 'Next metro', 'Próximo tren': 'Next train', 'Próximo tranvía': 'Next tram',
    'Parada más cercana': 'Nearest stop', 'Elegir la parada más cercana': 'Choose the nearest stop',
    // Mapa
    'Todas las paradas — elige una línea…': 'All stops — choose a line…', 'Acércate para ver las paradas, o elige una línea arriba.': 'Zoom in to see the stops, or choose a line above.',
    'Acércate para ver las paradas.': 'Zoom in to see the stops.', 'Toca una parada para ver sus próximas salidas.': 'Tap a stop to see its next departures.',
    'Ver todas las paradas en el mapa ›': 'See all stops on the map ›', 'Ir hasta aquí': 'Go here', 'Salir desde aquí': 'Leave from here', 'Me quedo': 'Stay here',
    // Paradas
    'Buscar parada': 'Search stop', 'Parada, estación, calle o pueblo': 'Stop, station, street or town', 'Cerca de mí': 'Near me', 'Paradas cerca de mí': 'Stops near me',
    'Paradas más cercanas a ti:': 'Stops nearest to you:', 'Líneas que paran aquí': 'Lines that stop here',
    'Incluye las paradas con el mismo nombre en ambas aceras/andenes.': 'Includes stops with the same name on both sides of the street/platforms.',
    'Parada no encontrada en los horarios actuales.': 'Stop not found in the current timetables.',
    // Más
    'Rutas favoritas': 'Favourite routes', '★ Rutas favoritas': '★ Favourite routes', '★ Líneas favoritas': '★ Favourite lines', '★ Paradas favoritas': '★ Favourite stops',
    'Aún no tienes ninguno. Toca ☆ para guardar.': "You don't have any yet. Tap ☆ to save.", '★ Favoritos': '★ Favourites', 'Aún no tienes ninguno. Toca ☆ en una ruta, línea o parada para tenerla aquí a mano.': "You don't have any yet. Tap ☆ on a route, line or stop to keep it handy here.", 'Enlaces oficiales': 'Official links', 'Instalar en el móvil': 'Install on your phone',
    'Se abre como una app y funciona sin conexión con lo último que consultaste.': 'It opens like an app and works offline with the last things you checked.',
    'En el navegador: menú ⋮ o Compartir → «Añadir a pantalla de inicio».': 'In your browser: menu ⋮ or Share → "Add to Home Screen".',
    'App no oficial': 'Unofficial app', 'enlaces oficiales y taxi': 'official links and taxi', 'Instalar': 'Install',
    'Datos abiertos de la Red de Consorcios de Transporte de Andalucía, TUSSAM, Metro de Sevilla y Renfe Cercanías, que se actualizan solos cada día. Horarios programados, no en tiempo real: ante cualquier duda, confirma en las webs oficiales. Los favoritos se guardan solo en este dispositivo.':
      'Open data from the Andalusian Transport Consortia Network, TUSSAM, Metro de Sevilla and Renfe Cercanías, updated automatically every day. Scheduled timetables, not real time: if in doubt, check the official websites. Favourites are only saved on this device.',
    'Consorcio de Transportes del Área de Sevilla': 'Seville Area Transport Consortium', 'Consorcio (metropolitano)': 'Consorcio (metropolitan)', 'TUSSAM (urbano)': 'TUSSAM (city)',
    'TUSSAM · autobús urbano y tranvía': 'TUSSAM · city bus and tram', 'Autobús a otras provincias': 'Bus to other provinces', 'trenes de Renfe': 'Renfe trains',
    'EMT Málaga (bus urbano)': 'EMT Málaga (city bus)', 'Metro de Málaga': 'Málaga Metro',
    ', creada por un amante de la naturaleza y del transporte público, para que moverse por Sevilla y su área en bus, metro y tren sea más fácil.': ', made by a lover of nature and public transport, to make getting around Seville and its area by bus, metro and train easier.',
    '🌿 Ruta Verde es una app no oficial, creada por un amante de la naturaleza y del transporte público ·': '🌿 Ruta Verde is an unofficial app, made by a lover of nature and public transport ·',
    // Avisos
    'Guardado en favoritos': 'Saved to favourites', 'Quitado de favoritos': 'Removed from favourites', 'Enlace copiado': 'Link copied', 'Copia el enlace:': 'Copy the link:',
    'Favorito': 'Favourite', 'Guardar en favoritos': 'Save to favourites', 'Intercambiar': 'Swap', 'Intercambiar origen y destino': 'Swap origin and destination',
    'Usar mi ubicación como origen': 'Use my location as origin', 'Quitar parada': 'Remove stop', 'Quitar parada intermedia': 'Remove stop on the way',
    'Parada intermedia': 'Stop on the way', 'Sitio intermedio (opcional)': 'Place on the way (optional)', 'Un sitio, calle, parada o pueblo': 'A place, street, stop or town',
    'Pueblo, parada o dirección': 'Town, stop or address', 'Hora de salida': 'Departure time', 'Cómo llegas a la parada': 'How you get to the stop',
    'Distancia máxima hasta la parada': 'Maximum distance to the stop', 'Hasta la primera parada y desde la última hasta tu destino': 'To the first stop and from the last stop to your destination',
    'No se pudo obtener tu ubicación': 'Could not get your location', 'Permiso de ubicación denegado': 'Location permission denied', 'Tu navegador no permite la ubicación': "Your browser doesn't allow location",
    'No se pudo conectar con el Consorcio; algunas funciones no estarán.': "Couldn't connect to the Consorcio; some features won't be available.",
    'No se pudo cargar una librería (¿sin conexión?)': 'A library could not be loaded (offline?)',
    'Ruta Verde · transporte público en Sevilla': 'Ruta Verde · public transport in Seville',
    '🌙 Si se te pasa el último': '🌙 If you miss the last one', 'Volver a casa': 'Go home', 'Tu casa': 'Your home', 'A casa ›': 'Home ›', '🏠 Volver a casa': '🏠 Go home', '🏠 Tu casa': '🏠 Your home', '🏠 Mi casa': '🏠 My home', '🏠 A casa': '🏠 Home',
    'Busca tu casa como destino y toca 🏠 en el resultado para guardarla. Después, con un toque, tendrás la vuelta desde donde estés.': "Search for your home as a destination and tap 🏠 on the result to save it. Then, with one tap, you'll get the way back from wherever you are.",
    'Busca tu casa como destino y toca 🏠 en el resultado para guardarla.': 'Search for your home as a destination and tap 🏠 on the result to save it.',
    'Quitar': 'Remove', 'Casa quitada': 'Home removed', 'Guardado como tu casa': 'Saved as your home', 'Es tu casa (toca para quitarla)': 'This is your home (tap to remove)', 'Guardar el destino como mi casa': 'Save the destination as my home',
    '⏰ Últimos de hoy': "⏰ Today's last departures", 'Calculando…': 'Calculating…', 'Horario programado: deja margen.': 'Scheduled times: leave some margin.',
    'Hoy ya no queda ninguno · mira los primeros de mañana': "None left today · see tomorrow's first ones",
    'Metro, tren o bus hasta lo más cerca posible y el resto andando (p. ej. del metro de Cavaleri o San Juan Bajo a Gelves, o desde Triana por el Puente de Hierro).': 'Metro, train or bus as close as possible and walk the rest (e.g. from Cavaleri or San Juan Bajo metro to Gelves, or from Triana over the Puente de Hierro).',
    'Tampoco hay nada mejor caminando más.': 'Nothing better walking further either.', 'máx. 90 min': 'max. 90 min',
    'Paradas cerca de… (pueblo, calle o sitio)': 'Stops near… (town, street or place)', 'Buscar un sitio para ver sus paradas cercanas': 'Search a place to see its nearest stops', 'Ver paradas cercanas': 'See nearest stops',
    'Buscando paradas cercanas…': 'Looking for nearby stops…', 'No encuentro ese sitio. Prueba a escribirlo de otra forma o elígelo de la lista.': "I can't find that place. Try writing it differently or pick it from the list.",
    'No encuentro ese sitio. Prueba a escribirlo de otra forma.': "I can't find that place. Try writing it differently.", 'Próximas salidas ›': 'Next departures ›', 'Cerrar': 'Close',
    'Plegar todo': 'Collapse all', '1 línea encontrada': '1 line found', 'Desplegar todo': 'Expand all', 'Elegir línea': 'Choose a line', 'Todas las paradas': 'All stops', 'Todas las paradas — elige una línea': 'All stops — choose a line',
    'Buscar línea, pueblo o calle': 'Search line, town or street', 'Elige el recorrido:': 'Choose the route:', 'Esta línea tiene varios recorridos u horarios. Elige uno:': 'This line has several routes or timetables. Choose one:',
    '★ Tus líneas': '★ Your lines', 'TUSSAM (bus urbano)': 'TUSSAM (city bus)', 'Tren a otras provincias': 'Train to other provinces', 'Autobús a otras provincias': 'Bus to other provinces', 'Ninguna línea coincide.': 'No line matches.',
    'Saltar al contenido': 'Skip to content', 'Inicio (recargar)': 'Home (reload)', 'Ver estaciones de Sevici': 'Show Sevici stations', 'Fuera de servicio': 'Out of service',
    'Datos en tiempo real de CityBikes': 'Real-time data from CityBikes', 'No se pudieron cargar las estaciones de Sevici': 'Could not load the Sevici stations',
    '⏱️ El tiempo real de TUSSAM (lo que marcan los paneles de las paradas) solo está en su app oficial, AppTUSSAM: no lo publican en abierto.': "⏱️ TUSSAM's real-time times (what the stop displays show) are only in their official app, AppTUSSAM: they don't publish them openly.",
    'Secciones': 'Sections', 'Sitios de interés por tipo': 'Places of interest by type', 'Sitios de interés en el mapa': 'Places of interest on the map',
    'Elige qué tipos de sitio quieres ver. Toca uno en el mapa para ver cómo llegar.': 'Choose which types of place to show. Tap one on the map to get directions.', 'Todos': 'All', 'Si te apetece caminar': 'If you fancy a walk', 'Ocultar': 'Hide', 'Ideas para salir': 'Ideas for going out', 'Parques, paseos, miradores y sitios para fotos, con cómo llegar en transporte público.': 'Parks, walks, viewpoints and photo spots, with how to get there by public transport.',
    'Parques': 'Parks', 'Pasear': 'Walks', 'Fotografía': 'Photography', 'Miradores': 'Viewpoints', 'Naturaleza': 'Nature', 'Historia': 'History', 'Con niños': 'With kids', 'Mapa': 'Map',
    'Selección de Ruta Verde. Antes de ir, consulta horarios y si alguno es de pago en su web oficial.': 'Selected by Ruta Verde. Before going, check opening times and whether any charge entry on their official website.', 'Más alternativas': 'More alternatives', 'Mueve el mapa hasta tu casa': 'Move the map to your home', 'La casa queda en el centro de la pantalla. Acércate todo lo que puedas.': 'Your home goes in the centre of the screen. Zoom in as much as you can.', 'Cancelar': 'Cancel', 'Mueve el mapa hasta el sitio': 'Move the map to the place', 'El punto queda en el centro de la pantalla. Acércate todo lo que puedas.': 'The point goes in the centre of the screen. Zoom in as much as you can.', 'Elegir aquí': 'Choose here', 'Marcar en el mapa': 'Mark on the map', '(cualquier dirección o punto)': '(any address or point)', 'Punto del mapa': 'Point on the map', 'Acércate más para marcar el sitio con precisión': 'Zoom in more to mark the place precisely', 'Ir a mi ubicación': 'Go to my location', 'Guardar aquí': 'Save here',
    'Acércate más para marcar tu casa con precisión': 'Zoom in more to mark your home precisely', 'Guárdala y, con un toque, tendrás la vuelta desde donde estés.': "Save it and you'll get the way back from wherever you are with one tap.",
    'Estoy en casa: usar mi ubicación': "I'm home: use my location", 'Elegir en el mapa': 'Choose on the map', 'Aún no la has guardado.': "You haven't saved it yet.", 'Usar mi ubicación': 'Use my location', 'Cambiar a mi ubicación': 'Change to my location', 'Cambiar en el mapa': 'Change on the map', 'Mi casa': 'My home', 'Preferencias': 'Preferences', 'Sugerir rutas caminando más («Si te apetece caminar»)': 'Suggest routes with more walking (“If you fancy a walk”)', 'Sugerencias para caminar activadas': 'Walking suggestions on', 'Sugerencias para caminar desactivadas': 'Walking suggestions off', 'No volver a mostrar': "Don't show again", 'Puedes volver a activarlo en Más': 'You can turn it back on in More',
    'Transporte hasta lo más cerca posible y el resto andando, aunque tardes un poco más. Útil si el bus que te deja en la puerta tarda o no pasa.': "Transport as close as possible and walk the rest, even if it takes a bit longer. Handy when the bus to your door is late or doesn't come.",
    'Hora punta: el autobús puede ir con retraso': 'Rush hour: the bus may be delayed', '🧭 Seguir la ruta': '🧭 Follow the route', 'Buscando tu ubicación…': 'Finding your location…', '◎ Centrar': '◎ Centre', 'Terminar': 'Finish', 'Paso anterior': 'Previous step', 'Paso siguiente': 'Next step',
    'Mantén esta pantalla abierta: con el móvil bloqueado el navegador no da la ubicación. Horarios programados, no en tiempo real.': "Keep this screen open: with the phone locked the browser doesn't share your location. Scheduled times, not real time.",
    'Sin permiso de ubicación': 'No location permission', 'No consigo tu ubicación': "Can't get your location", 'Activa la ubicación para esta web en los ajustes del navegador.': 'Turn on location for this site in your browser settings.',
    'Prueba al aire libre o espera unos segundos.': 'Try outdoors or wait a few seconds.', 'Toca «Terminar» para cerrar el seguimiento.': 'Tap "Finish" to stop following.', 'Este navegador no permite usar la ubicación': "This browser can't use your location", 'Espera a que cargue el mapa': 'Wait for the map to load', 'Pantalla completa': 'Full screen', 'Salir de pantalla completa': 'Exit full screen', 'Buscar un sitio': 'Search a place', '🗺️ Ruta completa en Google Maps ↗': '🗺️ Full route in Google Maps ↗',
    'Google Maps calcula su propia combinación en transporte público; puede no ser exactamente esta.': 'Google Maps works out its own public transport combination; it may not be exactly this one.',
    'Google Maps calcula su propia combinación en transporte público; puede no ser exactamente esta y no incluye la parada intermedia.': "Google Maps works out its own public transport combination; it may not be exactly this one and it doesn't include the stop on the way.", 'Mostrar también las paradas de bus, metro y tren': 'Also show bus, metro and train stops', 'Quitar todo': 'Clear all', 'Ver en el mapa': 'Show on map',
    'Hay muchos sitios: acércate para verlos todos': 'Lots of places: zoom in to see them all', 'Ver ruta y cómo llegar ›': 'See route and directions ›', 'Salud': 'Health', 'Educación': 'Education', 'Servicios públicos': 'Public services', 'Deporte': 'Sport',
    'Naturaleza y ocio': 'Nature and leisure', 'Cultura y turismo': 'Culture and tourism', 'Compras y otros': 'Shopping and other', 'Rutas verdes': 'Green routes', 'Ver todos en el mapa': 'See all on the map', 'Cómo llegar ›': 'Directions ›', 'Fuente oficial': 'Official source', '☆ Guardar': '☆ Save', '★ Guardado': '★ Saved', 'Recomendada': 'Recommended', 'Tus sitios': 'Your places', 'Añadir un sitio': 'Add a place', 'Quitar': 'Remove', 'Marca el sitio y ponle nombre': 'Mark the place and name it', 'Ponle nombre para guardarlo (opcional)': 'Name it to save it (optional)', 'Cómo llegar al inicio ›': 'Directions to the start ›', 'Paradas cerca del inicio:': 'Stops near the start:',
    'Inicio': 'Start', 'Ver ruta': 'See route', 'Google Maps ↗': 'Google Maps ↗', '¿No hay autobuses o tienes que esperar demasiado?': 'No buses, or too long a wait?',
    'El próximo sale dentro de 1 hora o más. ¿Quieres pedir un taxi?': 'The next one leaves in 1 hour or more. Do you want to call a taxi?', '¿Quieres ver cómo llegar andando o en bici?': 'Do you want to see how to get there on foot or by bike?', 'Tiempos aproximados; Google Maps te da el camino exacto.': 'Approximate times; Google Maps gives you the exact way.',
    'No encuentro transporte público para este viaje. ¿Quieres pedir un taxi?': "I can't find public transport for this trip. Do you want to call a taxi?", 'Hoy ya no queda transporte público para este viaje. ¿Quieres pedir un taxi?': 'No more public transport today for this trip. Do you want to call a taxi?',
    'En los pueblos suele haber también parada de taxi junto al ayuntamiento.': 'In towns there is usually also a taxi rank next to the town hall.', '💶 Precio aproximado: suma de cada tramo con las tarifas oficiales del Consorcio por saltos de zona. Con la tarjeta, los transbordos pueden salir más baratos.': '💶 Approximate price: sum of each leg using the official Consorcio fares by zone hops. With the card, transfers may be cheaper.',
    'Sevilla (centro)': 'Sevilla (centre)', 'ahora': 'now', 'dirección': 'direction', 'hacia': 'towards', 'ruta combinada': 'combined route',
    '⬇︎ Horario PDF': '⬇︎ Timetable PDF', '⬇︎ PDF resumido': '⬇︎ Summary PDF', '🚶 Cómo llegar': '🚶 Directions', 'Sin parar (solo paso)': 'No stop (just pass through)'
  };
  // Los textos que llevaban un emoji delante ahora llevan un icono aparte: también se buscan sin él
  for (const [k, v] of Object.entries(EXACT)) { const k2 = k.replace(/^[^\p{L}\p{N}¿¡«"(]+/u, ''), v2 = v.replace(/^[^\p{L}\p{N}¿¡«"(]+/u, ''); if (k2 !== k && k2 && EXACT[k2] == null) EXACT[k2] = v2; }
  Object.assign(EXACT, { 'Precio': 'Price', 'según Renfe/ALSA': 'set by Renfe/ALSA', 'A casa': 'Home', 'Ruta Verde es una app no oficial, creada por un amante de la naturaleza y del transporte público ·': 'Ruta Verde is an unofficial app, made by a lover of nature and public transport ·',
    'Tu ruta en transporte público por Sevilla y su área': 'Your public transport route around Seville and its area',
    'Precio aproximado: suma de cada tramo con las tarifas oficiales del Consorcio por saltos de zona. Con la tarjeta, los transbordos pueden salir más baratos.': 'Approximate price: sum of each leg using the official Consorcio fares by zone hops. With the card, transfers may be cheaper.' });
  const WD = { dom: 'Sun', lun: 'Mon', mar: 'Tue', 'mié': 'Wed', jue: 'Thu', vie: 'Fri', 'sáb': 'Sat' };
  const WDL = { lunes: 'Monday', martes: 'Tuesday', 'miércoles': 'Wednesday', jueves: 'Thursday', viernes: 'Friday', 'sábado': 'Saturday', domingo: 'Sunday', festivo: 'public holiday' };
  const NOUNS = { 'autobús': 'buses', metro: 'metros', tren: 'trains', 'tranvía': 'trams' };
  const pl = (n, w) => n + ' ' + w + (+n === 1 ? '' : 's');
  const RULES = [
    [/Traslado urbano ~(\d+) min \(([^)]+)\) hasta el destino: en bus urbano, taxi o a pie \(tiempo estimado\)/g, 'Local transfer ~$1 min ($2) to your destination: by city bus, taxi or on foot (estimated time)'],
    [/Traslado urbano ~(\d+) min \(([^)]+)\) hasta (.+?): en bus urbano, taxi o a pie \(tiempo estimado, este transporte aún no está en Ruta Verde\)/g, 'Local transfer ~$1 min ($2) to $3: by city bus, taxi or on foot (estimated time, this transport is not in Ruta Verde yet)'],
    [/Transbordo: camina (\d+) min \(([^)]+)\) hasta /g, 'Transfer: walk $1 min ($2) to '],
    [/Camina (\d+) min \(([^)]+)\) hasta el destino/g, 'Walk $1 min ($2) to your destination'], [/Camina (\d+) min \(([^)]+)\) hasta /g, 'Walk $1 min ($2) to '],
    [/Camina (\d+) min hasta el destino/g, 'Walk $1 min to your destination'], [/Camina (\d+) min hasta /g, 'Walk $1 min to '],
    [/En bici (\d+) min \(([^)]+)\) hasta el destino/g, 'Cycle $1 min ($2) to your destination'], [/En bici (\d+) min \(([^)]+)\) hasta /g, 'Cycle $1 min ($2) to '],
    [/En bici (\d+) min hasta /g, 'Cycle $1 min to '],
    [/(\d+) transbordos?/g, (_, n) => pl(n, 'transfer')], [/(\d+) paradas? · /g, (_, n) => pl(n, 'stop') + ' · '], [/(\d+) paradas?$/g, (_, n) => pl(n, 'stop')],
    [/(\d+) min a pie/g, '$1 min walk'], [/(\d+) min en bici/g, '$1 min by bike'], [/(\d+) min andando/g, '$1 min walking'],
    [/sube en (.+?) a las (\d+:\d\d)/g, 'board at $1 at $2'],
    [/Hasta (\d+) min andando/g, 'Up to $1 min walking'], [/Andando hasta (\d+) min/g, 'Walking up to $1 min'], [/En bici hasta (\d+) min/g, 'By bike up to $1 min'], [/En bici \(hasta (\d+) min\)/g, 'By bike (up to $1 min)'],
    [/sin esperas ni transbordos/g, 'no waiting or transfers'],
    [/^Directo · /g, 'Direct · '],
    [/salida desde las/g, 'departing from'], [/llegada antes de las/g, 'arriving by'],
    [/sin hora: últimos, próximos y primeros de mañana/g, "any time: latest, next and tomorrow's first"], [/sin hora: primeros del día/g, 'any time: first of the day'],
    [/No encuentro ninguna combinación que llegue antes de las (\S+)/g, "I can't find any combination arriving by $1"], [/No encuentro ninguna combinación desde las (\S+)/g, "I can't find any combination from $1"],
    [/No hay paradas de transporte público cerca de (.*?)\. Prueba con una calle o una parada concreta\./g, 'There are no public transport stops near $1. Try a street or a specific stop.'],
    [/Para (.+?) calculo hasta el centro\. Escribe una calle, barrio, parada o sitio para afinar\./g, 'For $1 I calculate to the centre. Type a street, neighbourhood, stop or place to be more precise.'],
    [/Llegas a las (\S+) · te quedas (.+?) · sigues a las (\S+)/g, 'You arrive at $1 · stay $2 · continue at $3'],
    [/ · (\d+ (?:h|min)[^·]*?) en /g, ' · $1 at '],
    [/^Parada en /g, 'Stop at '], [/ · parada en /g, ' · stop at '], [/^(\d+(?: h)?(?: \d+)?(?: min)?) en (.+)$/g, '$1 at $2'],
    [/^en (\d+) min$/g, 'in $1 min'], [/^en (\d+) h (\d+)$/g, 'in $1 h $2'], [/hace (\d+) min · ¿aún no pasó\?/g, '$1 min ago · not passed yet?'],
    [/salió hace (\d+) min \(puede que aún no haya pasado\)/g, 'left $1 min ago (it may not have passed yet)'], [/salió hace (\d+) min/g, 'left $1 min ago'],
    [/^sale en (.+)$/g, 'leaves in $1'], [/^sal ahora$/g, 'leave now'], [/^sale ahora$/g, 'leaving now'],
    [/Mañana el primero pasa a las (\S+?)\.?$/g, 'Tomorrow the first one passes at $1.'], [/Mañana el primero pasa a las/g, 'Tomorrow the first one passes at'],
    [/hoy ya no pasa ningún (\S+) por aquí/g, (_, n) => 'no more ' + (NOUNS[n] || n) + ' pass here today'], [/\(el último pasó a las (\S+)\)/g, '(the last one passed at $1)'],
    [/^y llega a las (\S+)/g, 'and arrives at $1'], [/La primera opción (.+?) sale a las/g, 'The first option on $1 leaves at'], [/Ver rutas de (.+) ›/g, 'See routes for $1 ›'],
    [/Horarios actualizados el (\S+) a las (\S+) con datos abiertos del Consorcio de Transportes, TUSSAM, Metro de Sevilla, Renfe y ALSA\. Horarios programados, no en tiempo real\./g, 'Timetables updated on $1 at $2 with open data from the Transport Consortium, TUSSAM, Metro de Sevilla, Renfe and ALSA. Scheduled times, not real time.'],
    [/Ver todos los buses directos del Consorcio entre (.+) y (.+) \(horario oficial\) ›/g, 'See all direct Consorcio buses between $1 and $2 (official timetable) ›'],
    [/No hay líneas directas del Consorcio entre estas localidades\. Prueba la/g, 'There are no direct Consorcio lines between these towns. Try the'],
    [/Busca entre (\d+) paradas y estaciones o toca 📍 para ver las cercanas\./g, 'Search among $1 stops and stations or tap 📍 to see the nearby ones.'],
    [/^(\d+) líneas?$/g, (_, n) => pl(n, 'line')], [/^Línea /g, 'Line '], [/^Dirección /g, 'To '], [/^Hacia /g, 'Towards '], [/^Sentido /g, 'Direction '],
    [/Localidad · zona/g, 'Town · zone'], [/^Consorcio de Transportes · Área de (.+)$/g, 'Transport Consortium · $1 area'], [/^Consorcio de Transportes ·/g, 'Transport Consortium ·'],
    [/^Área de (.+)$/g, '$1 area'], [/Origen: Área de (.+)$/g, 'Origin: $1 area'], [/Destino: Área de (.+)$/g, 'Destination: $1 area'],
    [/Atención al usuario:/g, 'Customer service:'], [/Información:/g, 'Information:'], [/Teléfono:/g, 'Phone:'],
    [/máx\. (\d+) min/g, 'max. $1 min'], [/^Bus Consorcio · /g, 'Consorcio bus · '],
    [/No se pudo cargar el mapa \((.*)\)\.?/g, 'The map could not be loaded ($1).'], [/No se pudo cargar: /g, 'Could not load: '], [/No se pudo cargar una librería \(¿sin conexión\?\)/g, 'A library could not be loaded (offline?)'],
    [/Buses directos del Consorcio · /g, 'Direct Consorcio buses · '],
    [/\b(\d+) min · /g, '$1 min · '],
    [/^\+1 día$/g, '+1 day'], [/ \+1 día/g, ' +1 day'],
    [/Mapa © Esri · datos ©/g, 'Map © Esri · data ©'], [/datos ©/g, 'data ©'],
    [/ (mañana|hoy)\.$/g, (_, d) => d === 'hoy' ? ' today.' : ' tomorrow.'], [/\(centro\)/g, '(centre)'],
    [/desde (\d+\/\d+\/\d+)/g, 'from $1'], [/(\d+) salidas? (lunes|martes|miércoles|jueves|viernes|sábado|domingo|festivo)/g, (_, n, d) => n + ' departures ' + WDL[d]],
    [/^Último: sale a las (\S+) \((?:en )?(.+?)\) · /g, (_, a, b) => 'Last one: leaves at ' + a + ' (' + (b === 'ahora' ? 'now' : 'in ' + b) + ') · '],
    [/^(Última posible|Próxima): (.+)$/g, (_, a, b) => (a === 'Próxima' ? 'Next' : 'Latest possible') + ': ' + b], [/ y (\d+(?: h)?(?: \d+)?(?: min)?) andando$/g, ' and $1 walking'],
    [/^Directo en bici: /g, 'Straight there by bike: '], [/^Directo andando: /g, 'Straight there on foot: '], [/ · ruta en Google Maps$/g, ' · route in Google Maps'],
    [/^Paradas más cercanas a (.+)$/g, 'Stops nearest to $1'], [/~(\d+) min andando/g, '~$1 min walk'], [/^🗺️ Ver en el mapa las paradas cerca de «(.+)» ›$/g, '🗺️ See stops near "$1" on the map ›'],
    [/^(\d+) líneas encontradas$/g, '$1 lines found'], [/^(\d+) líneas en (\d+) grupos$/g, '$1 lines in $2 groups'], [/^(\d+) variantes( ›)?$/g, '$1 variants$2'], [/^(\d+) recorridos$/g, '$1 routes'],
    [/^Línea (\S+)$/g, 'Line $1'], [/^Sábados,? domingos y festivos$/gi, 'Saturdays, Sundays and public holidays'], [/^Sentido ([AB])$/g, 'Direction $1'],
    [/^💶 ~(.+) con tarjeta · (.+) en billete(.*)$/g, '💶 ~$1 with card · $2 single ticket$3'], [/^💶 precio según Renfe\/ALSA$/g, '💶 price set by Renfe/ALSA'],
    [/^coge una en (.+) \((\d+) bicis, a (.+)\) y déjala en (.+) \((\d+) huecos, a (.+) de la parada\)\.$/g, 'take one at $1 ($2 bikes, $3 away) and leave it at $4 ($5 free docks, $6 from the stop).'],
    [/^Sevici: (\d+) estaciones \(rojo: con bicis, naranja: sin bicis\)$/g, 'Sevici: $1 stations (red: bikes available, orange: none)'], [/(\d+) bicis · 🅿️ (\d+) huecos/g, '$1 bikes · 🅿️ $2 free docks'],
    [/^⚠️ Los horarios llevan (\d+) días sin actualizarse: puede haber cambios\. Confírmalos en las webs oficiales\.$/g, "⚠️ The timetables haven't been updated for $1 days: there may be changes. Check the official websites."],
    [/^Andando: (.+)$/g, 'On foot: $1'], [/^En bici: (.+)$/g, 'By bike: $1'],
    [/^· (\d+) líneas, (\d+) recorridos$/g, '· $1 lines, $2 routes'], [/(\d+) líneas, (\d+) recorridos/g, '$1 lines, $2 routes'],
    [/ (\d[\d,.]* (?:k?m)) de ti$/g, ' $1 from you'], [/ (\d[\d,.]* (?:k?m)) del centro de (.+)$/g, ' $1 from the centre of $2'],
    [/^(\d+) resultados: (.+)$/g, '$1 results: $2'], [/^Ruta en bici · (.+) km en el mapa$/g, 'Cycling route · $1 km on the map'], [/^Sendero · (.+) km en el mapa$/g, 'Walking trail · $1 km on the map'],
    [/ · empieza a /g, ' · starts '], [/^Ruta en bici$/g, 'Cycling route'], [/Vía verde \(a pie y en bici\)/g, 'Greenway (walking and cycling)'], [/^Sendero$/g, 'Walking trail'],
    [/^Camina hasta (.+)$/g, 'Walk to $1'], [/^Ve en bici hasta (.+)$/g, 'Cycle to $1'], [/^Sube al (\S+) en (.+)$/g, 'Board the $1 at $2'], [/^Has llegado a (.+)$/g, "You've arrived at $1"],
    [/^Bájate en la /g, 'Get off at the '], [/^próxima$/g, 'next one'], [/^Bájate en /g, 'Get off in '], [/^(\d+) paradas$/g, '$1 stops'], [/^¡Bájate aquí!$/g, 'Get off here!'],
    [/sale a las (\S+) \(en (.+?)\)/g, 'leaves at $1 (in $2)'], [/ · el (\S+) sale a las (\S+)/g, ' · the $1 leaves at $2'], [/(\d+) min de margen/g, '$1 min to spare'], [/^¡date prisa!$/g, 'hurry up!'], [/^vas justo \((\d+) min de margen\)$/g, "you're cutting it close ($1 min to spare)"],
    [/llegada prevista (\S+)/g, 'expected arrival $1'], [/ · paso (\d+) de (\d+)/g, ' · step $1 of $2'], [/ · dirección /g, ' · towards '], [/ · bájate en /g, ' · get off at '],
    [/^~(.+) con tarjeta · (.+) en billete(.*)$/g, '~$1 with card · $2 single ticket$3'], [/^Sevici:$/g, 'Sevici:'],
    [/^Ver en el mapa las paradas cerca de «(.+)» ›$/g, 'See stops near "$1" on the map ›'], [/^(\d+) bicis · $/g, '$1 bikes · '], [/^(\d+) huecos$/g, '$1 free docks'],
    [/^Si se te pasa el último$/g, 'If you miss the last one'], [/^Los horarios llevan (\d+) días sin actualizarse: puede haber cambios\. Confírmalos en las webs oficiales\.$/g, "The timetables haven't been updated for $1 days: there may be changes. Check the official websites."],
    [/^bájate en (.+) y (.+) andando \((.+)\)$/g, 'get off at $1 and walk $2 ($3)'],
    [/^Casa guardada: (.+)$/g, 'Home saved: $1'], [/^También puedes buscar tu calle como destino y tocar$/g, 'You can also search for your street as a destination and tap'], [/^en el resultado\.$/g, 'on the result.'],
    // Fechas y días
    [/\b(dom|lun|mar|mié|jue|vie|sáb) (\d+\/\d+)/g, (_, d, n) => WD[d] + ' ' + n],
    [/\((lunes|martes|miércoles|jueves|viernes|sábado|domingo|festivo)\)/g, (_, d) => '(' + WDL[d] + ')'],
    [/^Hoy ya no hay más\. /g, 'No more today. '], [/^Hoy\b/g, 'Today'], [/^Mañana\b/g, 'Tomorrow'], [/Primeros de (.+)$/g, (_, d) => 'First ones ' + (/^mañana$/i.test(d) ? 'tomorrow' : 'on ' + d)],
    [/Hoy ya no hay más\. /g, 'No more today. '], [/^Y los /g, 'And the '],
    [/^Ruta Verde · /g, 'Ruta Verde · '], [/ · Ruta Verde$/g, ' · Ruta Verde']
  ];
  function tr(s) {
    if (LANG !== 'en' || !s) return s;
    const t = s.trim(); if (!t) return s;
    if (EXACT[t] != null) return s.replace(t, EXACT[t]);
    let o = t; for (const [re, rep] of RULES) { if (re.global) re.lastIndex = 0; o = o.replace(re, rep); }
    o = o.replace(/^(Today|Tomorrow|Hoy|Mañana) · /, m => m.replace('Hoy', 'Today').replace('Mañana', 'Tomorrow'));
    return o === t ? s : s.replace(t, o);
  }
  window.tr = tr;

  // Botón ESP/ENG en la cabecera
  function addSwitch() {
    const h = document.querySelector('header.top'); if (!h || h.querySelector('.langsw')) return;
    const b = document.createElement('button'); b.className = 'langsw'; b.type = 'button';
    b.setAttribute('aria-label', LANG === 'en' ? 'Cambiar a español' : 'Switch to English');
    b.innerHTML = `<span class="${LANG === 'es' ? 'on' : ''}">ESP</span><span class="${LANG === 'en' ? 'on' : ''}">ENG</span>`;
    b.onclick = () => { try { localStorage.setItem('rv-lang', LANG === 'en' ? 'es' : 'en'); } catch { } location.reload(); };
    const tag = h.querySelector('.tagnf'); h.insertBefore(b, tag || null);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addSwitch); else addSwitch();
  if (LANG !== 'en') return;

  const done = new WeakMap();
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const skip = el => el && el.closest && el.closest('script,style,.leaflet-tile-pane,textarea,[contenteditable],.notr');
  function doText(n) { const v = n.nodeValue; if (done.get(n) === v) return; const o = tr(v); done.set(n, o); if (o !== v) n.nodeValue = o; }
  function doEl(el) { for (const a of ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v) { const o = tr(v); if (o !== v) el.setAttribute(a, o); } } }
  function walk(root) {
    if (root.nodeType === 3) { if (!skip(root.parentElement)) doText(root); return; }
    if (root.nodeType !== 1 || skip(root)) return;
    doEl(root); root.querySelectorAll && root.querySelectorAll('[placeholder],[title],[aria-label]').forEach(e => skip(e) || doEl(e));
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (!skip(n.parentElement)) doText(n);
  }
  let lastTitle = '';
  function fixTitle() { let v = document.title; if (v === lastTitle) return; let o = tr(v); const m = / · Ruta Verde$/.exec(v); if (o === v && m) o = tr(v.slice(0, m.index)) + ' · Ruta Verde'; lastTitle = o; if (o !== v) document.title = o; }
  const mo = new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'characterData') { if (!skip(m.target.parentElement)) doText(m.target); }
      else if (m.type === 'attributes') { if (!skip(m.target)) doEl(m.target); }
      else m.addedNodes.forEach(walk);
    }
  });
  const start = () => { walk(document.body); fixTitle(); mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    const t = document.querySelector('title'); if (t) new MutationObserver(fixTitle).observe(t, { childList: true, characterData: true, subtree: true }); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  const p = window.prompt; window.prompt = (m, d) => p.call(window, tr(m), d);
})();
