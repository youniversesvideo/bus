/* Ruta Verde · Lugares recomendados para salir: parques, paseos, fotografía, miradores…
   Selección propia. Coordenadas tomadas de OpenStreetMap. Descripciones breves, sin precios ni horarios (pueden cambiar). */
const LUGARES_TEMAS = [
  ['parque', 'Parques', 'tree'], ['pasear', 'Pasear', 'walk'], ['foto', 'Fotografía', 'camera'], ['mirador', 'Miradores', 'mountain'],
  ['naturaleza', 'Naturaleza', 'leaf'], ['historia', 'Historia', 'castle'], ['ninos', 'Con niños', 'kids']
];
const LUGARES = [
  { n: 'Parque de María Luisa', t: 'Sevilla', la: 37.37109, lo: -5.98922, k: ['parque', 'pasear', 'foto', 'naturaleza'], d: 'El gran parque histórico de Sevilla: glorietas, estanques, aves y mucha sombra, junto a la Plaza de España.' },
  { n: 'Plaza de España', t: 'Sevilla', la: 37.37657, lo: -5.98630, k: ['foto', 'pasear', 'historia'], d: 'Uno de los rincones más fotografiados de la ciudad, con su canal, sus puentes y los bancos de azulejos de las provincias.' },
  { n: 'Parque de los Príncipes', t: 'Sevilla (Los Remedios)', la: 37.37393, lo: -6.00608, k: ['parque', 'pasear', 'ninos'], d: 'Parque de barrio grande y tranquilo, con lago, zonas de juegos y espacio para caminar o correr.' },
  { n: 'Parque del Alamillo', t: 'Sevilla', la: 37.41823, lo: -5.99574, k: ['parque', 'naturaleza', 'pasear', 'ninos'], d: 'Enorme parque junto al río, con caminos para andar, correr o ir en bici y zonas de picnic.' },
  { n: 'Jardines de Murillo', t: 'Sevilla (Santa Cruz)', la: 37.38356, lo: -5.98791, k: ['pasear', 'foto', 'historia'], d: 'Paseo con ficus enormes junto a las murallas del barrio de Santa Cruz y el monumento a Colón.' },
  { n: 'Jardines de la Buhaira', t: 'Sevilla (Nervión)', la: 37.38282, lo: -5.97874, k: ['parque', 'historia'], d: 'Jardín histórico con restos de un antiguo palacio almohade, un oasis tranquilo en Nervión.' },
  { n: 'Parque de Miraflores', t: 'Sevilla', la: 37.41450, lo: -5.95868, k: ['parque', 'naturaleza', 'pasear'], d: 'Parque amplio con huertos urbanos, zonas verdes y caminos para pasear.' },
  { n: 'Parque Infanta Elena', t: 'Sevilla (Sevilla Este)', la: 37.39343, lo: -5.92924, k: ['parque', 'ninos', 'pasear'], d: 'Parque grande de Sevilla Este con zonas de juegos y espacio para pasear.' },
  { n: 'Parque Tamarguillo', t: 'Sevilla', la: 37.41050, lo: -5.91347, k: ['parque', 'pasear'], d: 'Zona verde amplia para pasear y hacer deporte al aire libre.' },
  { n: 'Parque Riberas del Guadaíra', t: 'Sevilla', la: 37.36194, lo: -5.95057, k: ['naturaleza', 'pasear'], d: 'Caminos junto al río Guadaíra para pasear con calma y desconectar.' },
  { n: 'Torre del Oro y paseo del río', t: 'Sevilla', la: 37.38240, lo: -5.99632, k: ['foto', 'pasear', 'historia'], d: 'Paseo a orillas del Guadalquivir junto a la torre; al atardecer, buenas vistas de Triana.' },
  { n: 'Calle Betis', t: 'Sevilla (Triana)', la: 37.38480, lo: -6.00120, k: ['foto', 'pasear'], d: 'Fachadas de colores frente al río, con vistas a la Torre del Oro y a la Giralda.' },
  { n: 'Setas de Sevilla', t: 'Sevilla', la: 37.39316, lo: -5.99191, k: ['foto', 'mirador'], d: 'La gran estructura de madera de la Encarnación, con una pasarela-mirador sobre los tejados.' },
  { n: 'Puente del Alamillo', t: 'Sevilla', la: 37.41336, lo: -5.99181, k: ['foto'], d: 'El puente atirantado de la Expo 92, muy fotogénico desde la orilla y el parque cercano.' },
  { n: 'Parque Vega de Triana', t: 'Sevilla (Triana)', la: 37.38095, lo: -6.01758, k: ['parque', 'pasear', 'naturaleza'], d: 'Zona verde junto al río; desde aquí se puede cruzar a pie hacia San Juan de Aznalfarache.' },
  { n: 'Mirador de San Juan de Aznalfarache', t: 'San Juan de Aznalfarache', la: 37.36366, lo: -6.02614, k: ['mirador', 'foto'], d: 'Vistas de Sevilla y del río desde la cornisa del Aljarafe.' },
  { n: 'Parque Mirador del Carambolo', t: 'Camas', la: 37.38924, lo: -6.03889, k: ['mirador', 'foto', 'historia'], d: 'Mirador sobre Sevilla junto al yacimiento donde apareció el Tesoro del Carambolo.' },
  { n: 'Mirador de Santa Brígida', t: 'Camas', la: 37.41155, lo: -6.04158, k: ['mirador', 'foto'], d: 'Otro balcón del Aljarafe con vistas a la vega del Guadalquivir y a Sevilla.' },
  { n: 'Parque Periurbano Porzuna', t: 'Mairena del Aljarafe', la: 37.34030, lo: -6.04194, k: ['parque', 'naturaleza', 'ninos', 'pasear'], d: 'Pinar con caminos, sombra y zonas de juegos, ideal para salir al aire libre en el Aljarafe.' },
  { n: 'Parque Central', t: 'Mairena del Aljarafe', la: 37.34657, lo: -6.05098, k: ['parque', 'pasear', 'ninos'], d: 'Parque grande en el centro de Mairena, cerca de Ciudad Expo, para pasear y hacer deporte.' },
  { n: 'Conjunto Arqueológico de Itálica', t: 'Santiponce', la: 37.44172, lo: -6.04562, k: ['historia', 'foto'], d: 'Restos de la ciudad romana, con su gran anfiteatro y mosaicos.' },
  { n: 'Castillo de Alcalá de Guadaíra', t: 'Alcalá de Guadaíra', la: 37.33534, lo: -5.85552, k: ['historia', 'mirador', 'pasear', 'foto'], d: 'Fortaleza almohade sobre el río Guadaíra, con paseos y vistas del entorno.' }
];
