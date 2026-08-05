export interface Article {
  id: string;
  title: string;
  subtitle: string;
  category: 'almeria-capital' | 'provincia' | 'deportes' | 'opinion' | 'cultura' | 'economia';
  categoryLabel: string;
  author: string;
  authorRole: string;
  authorAvatar?: string;
  date: string;
  timeAgo: string;
  readTime: string;
  imageUrl: string;
  imageCaption: string;
  isBreaking?: boolean;
  isLead?: boolean;
  isOpinion?: boolean;
  content: string[];
  audioSummaryUrl?: string;
  tags: string[];
  commentsCount: number;
  viewsCount: number;
}

export const BREAKING_NEWS = [
  "ÚLTIMA HORA: Récord histórico de ocupación turística en Cabo de Gata y la Costa de Almería este verano",
  "ALMERÍA RADIO: Fernando Plaza inicia el programa especial en directo desde la Feria de Almería",
  "UD ALMERÍA: Presentado el nuevo fichaje estrella para el centro del campo en el Estadio de los Juegos Mediterráneos",
  "INFRAESTRUCTURAS: Adif confirma el avance a ritmo récord de las obras de integración del AVE en Almería Capital",
  "AGRICULTURA: El 'Mar de Plástico' almeriense lidera la innovación europea en biotecnología agrícola limpia"
];

export const ARTICLES: Article[] = [
  {
    id: "noticia-principal-1",
    title: "Almería lidera la innovación agroalimentaria de Europa con la primera planta cero emisiones del Poniente",
    subtitle: "El modelo del 'Mar de Plástico' almeriense revoluciona el sector agrícola mundial reduciendo un 45% la huella hídrica y certificando la máxima calidad hortofrutícola.",
    category: "economia",
    categoryLabel: "ECONOMÍA & MAR DE PLÁSTICO",
    author: "Manuel Almanzora",
    authorRole: "Redactor Jefe de Economía",
    authorAvatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200",
    date: "5 de Agosto, 2026",
    timeAgo: "Hace 15 min",
    readTime: "4 min lectura",
    imageUrl: "https://images.unsplash.com/photo-1595974482597-4b8da8879bc5?auto=format&fit=crop&q=80&w=1200",
    imageCaption: "Invernaderos de última generación con tecnología solar y reciclaje hídrico en el Poniente Almeriense.",
    isLead: true,
    tags: ["Agricultura", "Poniente", "Innovación", "Almería"],
    commentsCount: 34,
    viewsCount: 14200,
    content: [
      "La provincia de Almería ha vuelto a situarse a la vanguardia de la producción agroalimentaria sostenible a nivel global. Esta mañana se ha inaugurado en el municipio de El Ejido el complejo de investigación agrotecnológica más avanzado del sur de Europa, capaz de producir hortalizas de alta calidad utilizando un 100% de energías renovables y optimizando cada gota de agua mediante sensores de precisión e inteligencia artificial.",
      "El presidente de la Junta de Andalucía y representantes de la Unión Europea han destacado que 'Almería no solo alimenta a más de 500 millones de europeos, sino que enseña al mundo cómo cultivar en clima semiárido de manera altamente eficiente y respetuosa con el medio ambiente'.",
      "Las exportaciones almerienses han alcanzado este semestre la cifra récord de 2.800 millones de euros, consolidando a la provincia como el motor indiscutible del sector hortofrutícola español.",
      "Con esta nueva infraestructura, los agricultores almerienses podrán monitorizar en tiempo real los niveles de humedad del suelo, temperatura y luz solar a través de aplicaciones móviles interconectadas con el centro de cómputo de la Universidad de Almería (UAL)."
    ]
  },
  {
    id: "noticia-2",
    title: "La UD Almería desata la ilusión con tres refuerzos internacionales para asaltar el ascenso a Primera",
    subtitle: "El club rojiblanco agita el mercado de fichajes con la llegada de un delantero centro goleador y dos mediocentros de primer nivel.",
    category: "deportes",
    categoryLabel: "UD ALMERÍA",
    author: "Javier 'Pelotazo' Soler",
    authorRole: "Cronista Deportivo",
    authorAvatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=200",
    date: "5 de Agosto, 2026",
    timeAgo: "Hace 45 min",
    readTime: "3 min lectura",
    imageUrl: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&q=80&w=800",
    imageCaption: "El Estadio Stadium de los Juegos Mediterráneos se engalana para recibir a la afición rojiblanca.",
    tags: ["UD Almería", "Deportes", "Fichajes", "Liga"],
    commentsCount: 52,
    viewsCount: 9800,
    content: [
      "Euforia desatada entre la afición rojiblanca. La dirección deportiva de la Unión Deportiva Almería ha hecho oficial este mediodía la contratación de tres futbolistas llamados a marcar diferencias en la categoría de plata del fútbol español.",
      "La presentación estelar tuvo lugar en el césped del Estadio Stadium de los Juegos Mediterráneos ante más de 4.000 aficionados que corearon los nombres de los nuevos jugadores. El técnico ha asegurado que el objetivo es claro: conseguir el billete directo a Primera División practicando un fútbol dinámico, vertical y ambicioso.",
      "El debut de los nuevos fichajes se producirá este mismo sábado en el trofeo de verano ante su afición, un partido que será retransmitido en directo a través de los micrófonos de Radio Almería 24h Noticias."
    ]
  },
  {
    id: "noticia-3",
    title: "La Alcazaba de Almería estrena un sofisticado sistema de iluminación monumental nocturna",
    subtitle: "La joya del patrimonio almeriense resplandece sobre la ciudad con un proyecto lumínico LED de bajo consumo que resalta mil años de historia medieval.",
    category: "cultura",
    categoryLabel: "PATRIMONIO & CULTURA",
    author: "Elena Salmerón",
    authorRole: "Redactora de Cultura y Turismo",
    date: "5 de Agosto, 2026",
    timeAgo: "Hace 2 horas",
    readTime: "3 min lectura",
    imageUrl: "https://images.unsplash.com/photo-1569388330292-79cc1ec67270?auto=format&fit=crop&q=80&w=800",
    imageCaption: "La muralla de Jayrán y las torres del recinto de la Alcazaba iluminadas al anochecer.",
    tags: ["Alcazaba", "Cultura", "Turismo", "Almería Capital"],
    commentsCount: 19,
    viewsCount: 6300,
    content: [
      "El perfil histórico de la ciudad de Almería lució anoche más deslumbrante que nunca. El conjunto monumental de la Alcazaba ha inaugurado su nueva iluminación exterior, un hito arquitectónico y tecnológico que permite apreciar la textura de sus murallas califales desde cualquier punto de la bahía almeriense.",
      "El proyecto, diseñado por especialistas internacionales en patrimonio histórico, utiliza 400 proyectores LED de tono cálido regulable que reducen la contaminación lumínica en un 70% a la vez que realzan los detalles arquitectónicos del primer y segundo recinto.",
      "El Ayuntamiento de Almería ha anunciado la puesta en marcha de visitas nocturnas guiadas durante los meses de agosto y septiembre para que ciudadanos y visitantes disfruten de este espectáculo histórico."
    ]
  },
  {
    id: "noticia-4",
    title: "Ruta de la Tapa 2026: Las 5 joyas gastronómicas imprescindibles del centro histórico de Almería",
    subtitle: "Desde las migas de la abuela hasta el cherigan más innovador, recorremos los bares icónicos de las Cuatro Calles y la Plaza Vieja.",
    category: "cultura",
    categoryLabel: "GASTRONOMÍA & TAPAS",
    author: "Paco 'El Tapeo' Berenguer",
    authorRole: "Crítico Gastronómico",
    date: "5 de Agosto, 2026",
    timeAgo: "Hace 4 horas",
    readTime: "5 min lectura",
    imageUrl: "https://images.unsplash.com/photo-1541544741938-0af808871cc0?auto=format&fit=crop&q=80&w=800",
    imageCaption: "Una selección de tapas tradicionales de pescado fresco del puerto de Almería.",
    tags: ["Gastronomía", "Tapas", "Almería", "Turismo"],
    commentsCount: 41,
    viewsCount: 11200,
    content: [
      "Almería revalida su corona de Capital Gastronómica del Sur. Ir de tapas por el casco antiguo almeriense no es solo una costumbre; es un rito social consagrado que combina tradición marinera, huerta fresca y hospitalidad desbordante.",
      "En nuestro recorrido estival destacamos el mítico Cherigan de lomo al alioli, el plato de migas alpujarreñas en días de brisa fresca, los gambones de Garrucha a la plancha, el tabernero en cazuela de barro y la ijada de atún de la almadraba almeriense.",
      "Consulte en esta guía interactiva el mapa completo de tabernas recomendadas por Almería 24h Noticias y vote por su tapa favorita de esta edición."
    ]
  },
  {
    id: "opinion-1",
    title: "Tribuna: 'Almería 24 Horas: La voz que une nuestra provincia desde el mar hasta la sierra'",
    subtitle: "Reflexión sobre el valor de un periodismo independiente, cercano y con identidad propia en la era de la inmediatez digital.",
    category: "opinion",
    categoryLabel: "TRIBUNA ABIERTA",
    author: "D. Fernando Plaza",
    authorRole: "Director de Radio Almería 24h",
    authorAvatar: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&q=80&w=200",
    date: "5 de Agosto, 2026",
    timeAgo: "Hace 1 hora",
    readTime: "4 min lectura",
    imageUrl: "https://images.unsplash.com/photo-1590602847861-f357a9332bbc?auto=format&fit=crop&q=80&w=800",
    imageCaption: "Los estudios de emisión en directo de Radio Almería 24h Noticias.",
    isOpinion: true,
    tags: ["Opinión", "Radio", "Almería", "Periodismo"],
    commentsCount: 28,
    viewsCount: 5400,
    content: [
      "Encender la radio por la mañana en Almería tiene un significado especial. Es escuchar el pulso del agricultor en el campo, el susurro del viento de poniente en el puerto, la voz apasionada de la afición en el estadio y la sintonía inconfundible de nuestra emisora que nos acompaña desde el Valle del Almanzora hasta el Cabo de Gata.",
      "En Almería 24h Noticias nacemos con un compromiso irrenunciable: ofrecer información rigurosa, verificación inmediata y la mejor compañía musical y de tertulia en directo. La radio viva nunca muere; se transforma y navega hoy a través de la web más moderna.",
      "A nuestros oyentes de siempre y a los miles de navegantes que se conectan desde cualquier rincón del planeta: gracias por hacer de esta casa la emisora de referencia de Almería."
    ]
  },
  {
    id: "noticia-5",
    title: "Cabo de Gata-Níjar cuelga el cartel de completo con las playas de Mónsul y Genoveses en su máximo esplendor",
    subtitle: "El Parque Natural vive una temporada estival récord con servicios reforzados de transporte sostenible y protección ambiental.",
    category: "provincia",
    categoryLabel: "PARQUE NATURAL",
    author: "Lucía Níjar",
    authorRole: "Corresponsal en Cabo de Gata",
    date: "5 de Agosto, 2026",
    timeAgo: "Hace 3 horas",
    readTime: "3 min lectura",
    imageUrl: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=800",
    imageCaption: "Vista panorámica de la cala de los Genoveses en el Parque Natural Cabo de Gata-Níjar.",
    tags: ["Cabo de Gata", "Níjar", "Playas", "Turismo"],
    commentsCount: 15,
    viewsCount: 8900,
    content: [
      "Las aguas turquesas del Parque Natural Cabo de Gata-Níjar están registrando este verano de 2026 una afluencia turística ejemplar. El dispositivo especial de lanzaderas ecológicas y control de aforo en las míticas playas de Mónsul, Genoveses y Cala Carbón está garantizando un disfrute respetuoso de este paraíso volcánico único en el Mediterráneo.",
      "Los hosteleros de San José, Las Negras, Rodalquilar y Agua Amarga destacan la altísima satisfacción de los viajeros nacionales e internacionales, que valoran la limpieza de las aguas, el buceo en las reservas marinas y la variada oferta gastronómica de productos de la bahía."
    ]
  },
  {
    id: "noticia-6",
    title: "El Puerto de Almería impulsa la nueva terminal de cruceros de lujo y fortalece la conexión marítima",
    subtitle: "La Autoridad Portuaria anuncia inversiones por valor de 18 millones de euros para integrar el puerto con la ciudad y el paseo marítimo.",
    category: "almeria-capital",
    categoryLabel: "ALMERÍA CAPITAL",
    author: "Carlos Garrucha",
    authorRole: "Redactor de Infraestructuras",
    date: "5 de Agosto, 2026",
    timeAgo: "Hace 5 horas",
    readTime: "3 min lectura",
    imageUrl: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&q=80&w=800",
    imageCaption: "El faro del puerto de Almería al atardecer sobre las cristalinas aguas mediterráneas.",
    tags: ["Puerto", "Almería Capital", "Obras", "Economía"],
    commentsCount: 12,
    viewsCount: 4500,
    content: [
      "El proyecto Puerto-Ciudad de Almería da un salto decisivo. Las obras de transformación de la fachada marítima avanzan según los plazos previstos, con la creación de amplias zonas ajardinadas, carril bici continuo hasta el Zapillo y la nueva terminal bioclimática para cruceros turísticos de gran eslora.",
      "Esta iniciativa reforzará la atracción turística de Almería como escala preferente en los cruceros por el Mediterráneo Occidental, permitiendo a miles de pasajeros desembarcar a escasos pasos del centro histórico y comercial."
    ]
  }
];

export const RADIO_STATION_INFO = {
  name: "Radio Almería 24h Noticias",
  frequency: "94.177 FM / Emisión Online HD",
  streamUrl: "http://94.177.245.40:8000/actualidadalmanzora",
  currentShow: "La Mañana de Almería 24h - En Directo",
  presenter: "D. Fernando Plaza & Equipo Periodístico",
  bitrate: "128 kbps Stereo HQ",
  listenersCount: 14820,
  whatsappNumber: "+34 600 24 24 24",
  schedule: [
    { time: "07:00 - 09:00", title: "Primer Titular & Noticias de la Mañana", host: "Carmen Salmerón" },
    { time: "09:00 - 13:00", title: "La Mañana de Almería 24h (Directo)", host: "Fernando Plaza" },
    { time: "13:00 - 14:00", title: "Informativo Mediodía & Mar de Plástico", host: "Manuel Almanzora" },
    { time: "14:00 - 16:00", title: "El Pelotazo Deportivo UD Almería", host: "Javier Soler" },
    { time: "16:00 - 20:00", title: "La Tarde en la Costa & Almanzora", host: "Lucía Níjar" },
    { time: "20:00 - 23:00", title: "Tertulia Periodística & Resumen 24h", host: "Mesa de Redacción" }
  ]
};
