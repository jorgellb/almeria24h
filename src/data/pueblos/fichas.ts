/**
 * La presentación de cada pueblo en su sección (/seccion/<pueblo>, 26-dic).
 *
 * De dónde sale cada cosa: habitantes, padrón del INE a 1 de enero de 2026;
 * superficie y alturas, medidas sobre la linde de OpenStreetMap y el relieve de
 * Copernicus (alturas redondeadas a la decena); historia y patrimonio,
 * contrastados con las fichas municipales, la Diputación y el archivo del
 * periódico. Cada enero toca poner al día `habitantes` y `PADRON`.
 *
 * `texto` son dos párrafos: el segundo va detrás de «Más sobre <pueblo>». En el
 * móvil van los dos, para no alejar las noticias.
 */
export const PADRON = 2026;

export interface FichaDePueblo {
  /** Una frase, la que se le diría a alguien que no ha estado. */
  lema: string;
  texto: [string, string];
  habitantes: number;
  /** Kilómetros cuadrados. */
  superficie: number;
  /** Metros: lo más bajo y lo más alto del término. */
  alturas: [number, number];
  gentilicio: string;
  /** Lo que se levanta en el mapa, para quien no lo ve. */
  mapa: string;
}

export const FICHAS: Record<string, FichaDePueblo> = {
  antas: {
    lema: 'Aquí está El Argar, el poblado que dio nombre a toda una cultura.',
    texto: [
      'A un paso del pueblo, junto al río Antas, los hermanos Siret excavaron en el siglo XIX un poblado de la Edad del Bronce. Se llamaba El Argar, y desde entonces se llama argárica la cultura que hace cuatro mil años dominó el sureste de la península.',
      'Al sur asoma el Cabezo María, que fue un volcán submarino y hoy lleva en lo alto la ermita de la Virgen de la Cabeza. Al oeste, la sierra Lisbona pasa de los seiscientos metros. En medio, naranjos: el cultivo que más tierra ocupa en Antas.',
    ],
    habitantes: 3562, superficie: 99.1, alturas: [50, 610], gentilicio: 'antuso, antusa',
    mapa: 'una copa argárica sobre El Argar y la ermita del Cabezo María',
  },
  arboleas: {
    lema: 'El Almanzora por en medio y un museo tallado en olivo.',
    texto: [
      'Arboleas es largo y estrecho, y el río Almanzora lo cruza por la mitad. Al norte quedan los yesos de Limaria, donde crecen plantas que solo se dan en ese suelo; al sur, las primeras cuestas de la sierra de los Filabres.',
      'De aquí era Pedro Gilabert, que se puso a tallar madera de olivo ya jubilado y acabó teniendo museo en su pueblo. Abrió en 2003 y guarda 142 esculturas. El nombre de Arboleas, según una de las teorías, viene del árabe y significa «la torrecilla».',
    ],
    habitantes: 4333, superficie: 66, alturas: [250, 720], gentilicio: 'arboleano, arboleana',
    mapa: 'un olivo junto al pueblo, a la orilla del río Almanzora',
  },
  bedar: {
    lema: 'Un pueblo blanco en alto, hecho por el hierro.',
    texto: [
      'Bédar vivió de sus minas de hierro y plomo. En 1888 el mineral empezó a bajar por un cable aéreo hasta el puerto de Garrucha; en 1896 lo relevó un tren de vía estrecha, que cargaba en Los Tres Amigos. La Serena, que fue pueblo aparte, se unió a Bédar en 1575.',
      'El incendio de julio de 2026 quemó más del ochenta por ciento del término y costó vidas. Bédar se está rehaciendo, y aquí se cuenta cómo.',
    ],
    habitantes: 948, superficie: 46.7, alturas: [140, 770], gentilicio: 'bedarense',
    mapa: 'las casas blancas del pueblo y el cable minero de Los Tres Amigos',
  },
  carboneras: {
    lema: 'Ocho de cada diez hectáreas son parque natural.',
    texto: [
      'Carboneras nació al abrigo del castillo de San Andrés y no ha dejado de mirar al mar: pueblo de pescadores, diecisiete kilómetros de costa y una isla volcánica enfrente que es monumento natural. En Mesa Roldán, un faro y una torre vigía se reparten el acantilado.',
      'La playa de los Muertos debe su nombre a los náufragos que las corrientes dejaban en la orilla. En la del Algarrobico se rodó «Lawrence de Arabia». Y en las fiestas mandan los moros y cristianos.',
    ],
    habitantes: 8523, superficie: 95.6, alturas: [0, 570], gentilicio: 'carbonero, carbonera',
    mapa: 'el castillo de San Andrés en el pueblo y el faro de Mesa Roldán sobre el mar',
  },
  'cuevas-del-almanzora': {
    lema: 'Plata en la sierra, casas en la roca y un castillo en el centro.',
    texto: [
      'En 1838 apareció en el barranco del Jaroso, en Sierra Almagrera, un filón de plomo y plata que cambió la comarca. La costa se llenó de fundiciones, y sus chimeneas siguen en pie. El pueblo creció alrededor del castillo del Marqués de los Vélez y dentro de la roca, en casas-cueva.',
      'El término llega al mar por Palomares y Villaricos, donde los fenicios dejaron una necrópolis. Entre la sierra y la playa baja el Almanzora, que solo da apellido al pueblo desde 1930: antes se llamaba Cuevas de Vera.',
    ],
    habitantes: 16246, superficie: 264.3, alturas: [0, 710], gentilicio: 'cuevano, cuevana',
    mapa: 'el castillo del Marqués de los Vélez y una chimenea minera en Sierra Almagrera',
  },
  garrucha: {
    lema: 'Poca tierra, buen puerto y mejor gamba.',
    texto: [
      'Garrucha cabe en menos de ocho kilómetros cuadrados y vive de cara al puerto. De su lonja sale la gamba roja que ha llevado el nombre del pueblo por toda España.',
      'Fue de Vera hasta 1858. Por entonces desde aquí se embarcaba el plomo y la plata de Sierra Almagrera, y de aquella fiebre queda la chimenea de la fundición San Ramón, de 1841. Junto al faro, el castillo de Jesús Nazareno sigue mirando al mar.',
    ],
    habitantes: 11223, superficie: 7.8, alturas: [0, 80], gentilicio: 'garruchero, garruchera',
    mapa: 'el faro junto al castillo de Jesús Nazareno y una gamba roja que salta en el mar',
  },
  'huercal-overa': {
    lema: 'El término más grande de la comarca, y el que más vecinos tiene.',
    texto: [
      'De la vega del Almanzora, al sur, al Cabezo de la Jara, en la raya con Murcia, hay más de mil metros de subida y un término lleno de pedanías. En el centro está el pueblo, con la torre nazarí en su cerro y el hospital que atiende a toda la comarca.',
      'En Cerro Minado se han encontrado huellas de minería subterránea de la Edad del Cobre, de las más antiguas de Europa. La Semana Santa es la gran cita del año. Y el «Overa» se añadió en 1916, para no confundirlo con Huércal de Almería.',
    ],
    habitantes: 21129, superficie: 317.7, alturas: [130, 1240], gentilicio: 'huercalense',
    mapa: 'la torre nazarí junto al pueblo y el Cabezo de la Jara al norte',
  },
  'los-gallardos': {
    lema: 'Un apellido que se hizo pueblo, y municipio en 1924.',
    texto: [
      'Cuenta la tradición que los primeros en instalarse aquí fueron una familia Gallardo, y de ahí el nombre. Perteneció a Bédar hasta agosto de 1924. Cinco años después ya tenía su iglesia de San José, con artesonado de madera.',
      'El río Aguas hace de linde con Turre y en Alfaix ha abierto un cañón que es lugar de interés geológico, cerca de un antiguo balneario. Un sendero recorre los viejos molinos harineros y otro, el camino de las minas.',
    ],
    habitantes: 3108, superficie: 34.9, alturas: [40, 380], gentilicio: 'gallardero, gallardera',
    mapa: 'la iglesia de San José en el pueblo y Alfaix junto al río Aguas',
  },
  lubrin: {
    lema: 'Donde llueve pan cada 20 de enero.',
    texto: [
      'Cuando San Sebastián pasa en procesión, los vecinos de Lubrín le lanzan roscos de pan desde los balcones y abajo la calle entera se pone a cogerlos. Es la Fiesta del Pan, el 20 de enero, declarada de Interés Turístico de Andalucía.',
      'El pueblo está a quinientos metros de altura, en las faldas de la sierra de los Filabres, y tiene más de veinte pedanías. Vivió del cereal, del olivo, del hierro y del mármol blanco y verde de El Tranco. El nombre viene del árabe: «las dos orillas».',
    ],
    habitantes: 1435, superficie: 137.9, alturas: [270, 1110], gentilicio: 'lubrinense',
    mapa: 'un rosco de pan junto al pueblo y un bloque de mármol en El Tranco',
  },
  mojacar: {
    lema: 'Cal arriba, playa abajo.',
    texto: [
      'El pueblo se encarama a ciento cincuenta metros sobre el mar, blanco y apretado, y desde 2013 está en la red de Los Pueblos más Bonitos de España. Abajo, la playa se estira hacia el sur hasta el castillo de Macenas y las calas de La Granatilla.',
      'Antes estuvo en el cerro de enfrente: es Mojácar la Vieja, hoy yacimiento arqueológico. De Mojácar salió el indalo, que acabó siendo el símbolo de toda la provincia, y de aquí toma nombre una flor endémica, la siempreviva de Mojácar.',
    ],
    habitantes: 7896, superficie: 71.5, alturas: [0, 820], gentilicio: 'mojaquero, mojaquera',
    mapa: 'las casas blancas apiladas del pueblo y el castillo de Macenas en la playa',
  },
  pulpi: {
    lema: 'Una cueva de cristal bajo tierra y playas en la raya con Murcia.',
    texto: [
      'En 1999, en una mina abandonada del Pilar de Jaravía, apareció una geoda de ocho metros de largo forrada de cristales de yeso transparentes. Hoy se visita con guía y es monumento natural.',
      'En la superficie, Pulpí es campo y es costa: la de San Juan de los Terreros, con su castillo frente a la isla. Fue de Vera hasta 1862, y el nombre le viene del latín «populetum»: un sitio de chopos.',
    ],
    habitantes: 12188, superficie: 94.6, alturas: [0, 480], gentilicio: 'pulpileño, pulpileña',
    mapa: 'la geoda abierta, con sus cristales, y el castillo de San Juan de los Terreros',
  },
  turre: {
    lema: 'Sierra Cabrera a la espalda y el mar a cuatro kilómetros.',
    texto: [
      'Casi todo Turre es Sierra Cabrera, que pasa de los novecientos metros y algunos inviernos amanece nevada. El pueblo se quedó abajo, junto al río Aguas. Su nombre viene del latín «turris»: hubo una torre de vigilancia.',
      'En la sierra vive la tortuga mora, y quedan unos cuantos alcornoques centenarios de los bosques que la cubrieron hasta el siglo XVIII. En Gatas hay un poblado de la época de El Argar.',
    ],
    habitantes: 4512, superficie: 107.9, alturas: [30, 960], gentilicio: 'turrero, turrera',
    mapa: 'una tortuga mora en Sierra Cabrera y el campanario del pueblo',
  },
  vera: {
    lema: 'La ciudad que bajó del cerro.',
    texto: [
      'La vieja Bayra estaba en lo alto del cerro del Espíritu Santo. Se rindió a Fernando el Católico el 10 de junio de 1488, y treinta años después, en la noche del 9 de noviembre de 1518, un terremoto la destruyó por completo. La Vera de hoy se levantó de nuevo en el llano.',
      'De entonces es su iglesia-fortaleza de la Encarnación. La plaza de toros, de 1879, es la más antigua de la provincia y tiene museo. En la costa están Vera Playa y Puerto Rey, donde desemboca el río Antas.',
    ],
    habitantes: 20949, superficie: 58.1, alturas: [0, 210], gentilicio: 'veratense',
    mapa: 'la plaza de toros en el pueblo, al pie del cerro del Espíritu Santo',
  },
  zurgena: {
    lema: 'La puerta del valle del Almanzora.',
    texto: [
      'El tren entró en el valle en 1885, y La Alfoquía creció alrededor de su estación, durante un siglo la más importante de la comarca. Dejó de pasar en enero de 1985. Quedan los almacenes, rehabilitados.',
      'Al otro lado del río está el pueblo, con la torre del Reloj y la ermita del Calvario, de 1874. Una curiosidad: por orden alfabético, Zurgena es el penúltimo municipio de España. Solo le gana Zuya.',
    ],
    habitantes: 3169, superficie: 71.6, alturas: [200, 710], gentilicio: 'zurgenero, zurgenera',
    mapa: 'la torre del Reloj en el pueblo y un tren en La Alfoquía, al otro lado del río',
  },
};
