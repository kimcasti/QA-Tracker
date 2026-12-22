
export type LegalSection = {
  title: string;
  body: string[];
};

export type LegalDocument = {
  path: '/terminos' | '/privacidad' | '/uso-ia';
  title: string;
  description: string;
  summary: string;
  note: string;
  sections: LegalSection[];
};

export const legalDocuments: LegalDocument[] = [
  {
    path: '/terminos',
    title: 'T\u00e9rminos y Condiciones',
    description:
      'Estas condiciones explican de forma simple c\u00f3mo funciona QA Tracker, qu\u00e9 puedes esperar del servicio y c\u00f3mo cuidamos una relaci\u00f3n clara con cada organizaci\u00f3n.',
    summary:
      'Buscamos que uses la plataforma con confianza, sin letra innecesariamente pesada y con reglas razonables para una herramienta SaaS moderna.',
    note:
      'Versi\u00f3n MVP inicial. Podemos actualizar estos t\u00e9rminos cuando el producto, planes o procesos evolucionen.',
    sections: [
      {
        title: 'Aceptaci\u00f3n del servicio',
        body: [
          'Al crear una cuenta, acceder a QA Tracker o usar cualquiera de sus funciones, aceptas estos T\u00e9rminos y Condiciones.',
          'Si usas la plataforma en nombre de una empresa u organizaci\u00f3n, entendemos que cuentas con autorizaci\u00f3n para hacerlo.',
        ],
      },
      {
        title: 'Uso permitido',
        body: [
          'QA Tracker est\u00e1 pensado para gestionar proyectos QA, funcionalidades, casos de prueba, ejecuciones, bugs, reportes t\u00e9cnicos, dashboards y an\u00e1lisis asistidos con IA.',
          'Puedes usar la plataforma para fines internos de operaci\u00f3n, seguimiento, documentaci\u00f3n y colaboraci\u00f3n de tu equipo.',
          'No est\u00e1 permitido usar el servicio para vulnerar sistemas, almacenar contenido ilegal, interferir con otros usuarios o intentar acceder sin autorizaci\u00f3n a informaci\u00f3n ajena.',
        ],
      },
      {
        title: 'Cuentas y accesos',
        body: [
          'Cada usuario es responsable de cuidar sus credenciales y del uso que se haga desde su cuenta.',
          'La organizaci\u00f3n administradora define qu\u00e9 personas pueden acceder a sus espacios, proyectos y datos.',
          'Podemos suspender accesos cuando detectemos uso indebido, riesgo de seguridad o incumplimientos relevantes.',
        ],
      },
      {
        title: 'Propiedad de datos',
        body: [
          'Los datos operativos que cargues en QA Tracker, como funcionalidades, pruebas, ejecuciones, bugs, reportes y documentos generados, siguen siendo de tu organizaci\u00f3n.',
          'Nos autorizas a procesarlos \u00fanicamente para prestar el servicio, mejorar la operaci\u00f3n de la plataforma y habilitar funciones relacionadas, incluida la asistencia con IA cuando corresponda.',
        ],
      },
      {
        title: 'Disponibilidad del servicio',
        body: [
          'Trabajamos para mantener QA Tracker disponible y estable, pero como cualquier servicio en l\u00ednea puede haber mantenimientos, actualizaciones o interrupciones no planificadas.',
          'Podemos hacer cambios t\u00e9cnicos, mejoras o ajustes operativos para seguir evolucionando el producto.',
        ],
      },
      {
        title: 'Limitaci\u00f3n de responsabilidad',
        body: [
          'QA Tracker es una herramienta de apoyo operativo. No garantizamos que el servicio sea completamente ininterrumpido ni que todo resultado generado sea perfecto para todos los contextos.',
          'En especial, los resultados asistidos con IA pueden contener errores, omisiones o interpretaciones incompletas, por lo que siempre deben validarse antes de usarse de forma operativa.',
        ],
      },
      {
        title: 'Funcionalidades premium',
        body: [
          'Algunas capacidades pueden depender del plan contratado, como l\u00edmites de uso, reportes avanzados, exportaciones ampliadas o funciones IA.',
          'Las funcionalidades incluidas en cada plan pueden ajustarse con la evoluci\u00f3n normal del producto.',
        ],
      },
      {
        title: 'Precios y cambios futuros',
        body: [
          'Los precios actuales o futuros pueden cambiar a medida que QA Tracker evolucione. Si esto ocurre, procuraremos informarlo con anticipaci\u00f3n razonable.',
          'Cualquier cambio de precio aplicar\u00e1 hacia adelante y no modificar\u00e1 retroactivamente per\u00edodos ya pagados.',
        ],
      },
      {
        title: 'Cancelaci\u00f3n o suspensi\u00f3n',
        body: [
          'Puedes dejar de usar el servicio en cualquier momento.',
          'Tambi\u00e9n podemos suspender o cancelar acceso cuando exista fraude, riesgo de seguridad, uso abusivo del servicio, incumplimientos graves o falta de pago en planes aplicables.',
        ],
      },
      {
        title: 'Contacto',
        body: [
          'Si tienes dudas sobre estas condiciones o necesitas ayuda con tu cuenta, puedes escribirnos por nuestros canales de contacto disponibles desde QA Tracker.',
        ],
      },
    ],
  },
  {
    path: '/privacidad',
    title: 'Pol\u00edtica de Privacidad',
    description:
      'Esta pol\u00edtica resume qu\u00e9 datos usa QA Tracker, para qu\u00e9 los usamos y c\u00f3mo intentamos protegerlos dentro de una operaci\u00f3n SaaS razonable.',
    summary:
      'Queremos que tengas visibilidad clara sobre la informaci\u00f3n que entra a la plataforma y el uso que hacemos de ella para operar el servicio.',
    note:
      'Aplicamos medidas razonables de seguridad y seguimos ajustando controles a medida que crece el producto.',
    sections: [
      {
        title: 'Qu\u00e9 datos recopilamos',
        body: [
          'Recopilamos datos de cuenta y acceso, como nombre de usuario, correo, organizaci\u00f3n, roles y datos b\u00e1sicos de autenticaci\u00f3n.',
          'Tambi\u00e9n procesamos la informaci\u00f3n que tu equipo carga en la plataforma, como proyectos QA, funcionalidades, casos de prueba, ejecuciones, bugs, reportes, archivos exportados y notas operativas.',
        ],
      },
      {
        title: 'C\u00f3mo usamos la informaci\u00f3n',
        body: [
          'Usamos los datos para habilitar el acceso, organizar workspaces, guardar proyectos, generar reportes, mostrar m\u00e9tricas, administrar organizaciones y mejorar la experiencia del producto.',
          'Tambi\u00e9n podemos usar informaci\u00f3n operativa para ejecutar funciones asistidas con IA, siempre dentro del contexto del servicio.',
        ],
      },
      {
        title: 'Almacenamiento b\u00e1sico',
        body: [
          'La base de datos de QA Tracker se aloja en Railway, en la región US West (California, Estados Unidos). Esta ubicación corresponde al almacenamiento de la base de datos; los datos enviados a integraciones externas, como Jira, se procesan también en los servicios de sus respectivos proveedores.',
          'Conservamos los datos mientras sean necesarios para prestar el servicio, cumplir procesos operativos razonables o atender requerimientos t\u00e9cnicos y de seguridad.',
        ],
      },
      {
        title: 'Seguridad razonable',
        body: [
          'Aplicamos medidas t\u00e9cnicas y organizativas razonables para proteger la informaci\u00f3n contra accesos no autorizados, p\u00e9rdida o uso indebido.',
          'Aun as\u00ed, ning\u00fan sistema en l\u00ednea puede garantizar seguridad absoluta.',
        ],
      },
      {
        title: 'Proveedores externos',
        body: [
          'Podemos apoyarnos en proveedores externos para hosting, autenticaci\u00f3n, almacenamiento, anal\u00edtica, generaci\u00f3n de documentos o funciones IA.',
          'Estos proveedores solo se usan en la medida necesaria para operar y mejorar QA Tracker.',
        ],
      },
      {
        title: 'Uso de IA',
        body: [
          'Algunas funciones pueden enviar informaci\u00f3n relevante del contexto operativo a servicios de IA para generar an\u00e1lisis, res\u00famenes, conclusiones o recomendaciones.',
          'El uso de estas funciones busca apoyar al usuario, no reemplazar su criterio ni su validaci\u00f3n humana.',
        ],
      },
      {
        title: 'Anal\u00edticas internas',
        body: [
          'Podemos usar anal\u00edticas internas y eventos de uso para entender qu\u00e9 funciones se usan m\u00e1s, detectar errores y mejorar rendimiento, estabilidad y experiencia.',
          'Estas anal\u00edticas se enfocan en mejorar el producto y su operaci\u00f3n.',
        ],
      },
      {
        title: 'Contacto de privacidad',
        body: [
          'Para consultas sobre privacidad, solicitudes de acceso, corrección o eliminación de datos, o para reportar una inquietud relacionada con tu información, escribe a qatracker.system@gmail.com. Indica la cuenta u organización relacionada y describe tu solicitud, sin incluir contraseñas ni tokens de acceso.',
        ],
      },
      {
        title: 'Conexión con Jira y datos utilizados',
        body: [
          'La conexión con Jira es opcional. Al pulsar Conectar con Jira, Atlassian te solicita autorización para el sitio seleccionado y los permisos que muestra en su pantalla. QA Tracker consulta información del perfil, sitios autorizados, proyectos y tipos de incidencia para identificar tu cuenta y configurar el destino de los reportes, dentro de los permisos de tu usuario.',
          'Guardamos la asociación con tu usuario de QA Tracker, el nombre de la cuenta, el sitio y su identificador, además de las credenciales de acceso y renovación cifradas en el servidor. OAuth permite autorizar esta conexión sin proporcionar tu contraseña de Atlassian a QA Tracker. Renovamos el acceso cuando es necesario mientras la autorización siga vigente.',
          'Quien opera QA Tracker es responsable de la privacidad, seguridad e integridad de los datos que procesa esta aplicación. La política de privacidad de Atlassian no sustituye esta política ni cubre el tratamiento que realiza QA Tracker.',
        ],
      },
      {
        title: 'Reportes y evidencias enviados a Atlassian',
        body: [
          'Conectar tu cuenta o ejecutar pruebas automatizadas no crea por sí solo incidencias en Jira. El envío requiere revisar el reporte y pulsar Crear en Jira. En ese momento enviamos al sitio y proyecto configurados el título, la descripción y las evidencias incluidas en el reporte, como capturas de pantalla y detalles del error.',
          'Atlassian recibe esa información para registrar la incidencia y sus adjuntos. QA Tracker conserva referencias del envío, como el identificador y enlace de la incidencia, junto con la información de la ejecución. El acceso posterior en Jira depende de los permisos del proyecto de destino.',
          'Revisa las notas y capturas antes de enviarlas. Evita incluir contraseñas, tokens, datos personales innecesarios o información de pacientes. Comparte únicamente información que estés autorizado a tratar y enviar a ese proyecto.',
        ],
      },
      {
        title: 'Desconectar Jira y solicitar eliminación',
        body: [
          'Puedes desconectar tu cuenta desde Mis integraciones en QA Tracker. Al hacerlo, eliminamos las credenciales OAuth guardadas para esa conexión de la base de datos activa y cancelamos sus autorizaciones pendientes. Esto impide que QA Tracker siga utilizando esa conexión. Puedes retirar también el consentimiento desde las aplicaciones conectadas de tu cuenta de Atlassian.',
          'Desconectar no elimina los casos, ejecuciones, evidencias o referencias de incidencias ya guardados en QA Tracker, ni borra los tickets o adjuntos enviados a Jira. La eliminación en Jira se gestiona por separado con los permisos de ese sitio.',
          'Puedes solicitar acceso, corrección o eliminación de tus datos mediante el contacto de privacidad. Las solicitudes relacionadas con información compartida de una organización requieren coordinar su alcance y verificar la autorización correspondiente. Desconectar una integración no equivale a eliminar toda la información de tu cuenta.',
        ],
      },
      {
        title: 'Extensión QA Tracker Assistant',
        body: [
          'QA Tracker Assistant es una extensión opcional para Chrome y Edge que permite registrar pruebas desde un panel lateral del navegador. Trata los resultados, comentarios, notas y capturas de pantalla que decides guardar, el enlace de pruebas UAT que pegas y, si conectas el panel con tu cuenta, la sesión de QA Tracker ya iniciada en tu navegador. No te pide tu contraseña ni la guarda.',
          'La extensión solo se comunica con QA Tracker. Lo que escribes y capturas se envía cuando pulsas Guardar o Finalizar, y queda sujeto al resto de esta política. La extensión no incluye publicidad, analítica ni rastreadores.',
          'La sesión, la prueba abierta y los borradores se conservan en tu navegador solo mientras está abierto. La preferencia de tamaño de letra se guarda en tu navegador y no se envía. Al desinstalar la extensión se elimina todo lo que guarda en tu navegador.',
        ],
      },
      {
        title: 'Capturas, dictado y permisos de la extensión',
        body: [
          'Las capturas de pantalla solo se toman cuando pulsas el botón de captura. Antes de añadirlas puedes revisarlas, marcarlas y tapar los datos sensibles. Evita incluir contraseñas, tokens o datos personales innecesarios.',
          'El dictado por voz es opcional y requiere tu permiso para usar el micrófono. La extensión no graba ni guarda audio; el reconocimiento de voz lo realiza el servicio de tu navegador, que puede recibir el audio mientras dictas.',
          'La extensión solo accede a las páginas de QA Tracker y a su API. El acceso a la API se solicita con un clic la primera vez que abres tus pruebas o conectas el panel.',
        ],
      },
    ],
  },
  {
    path: '/uso-ia',
    title: 'Pol\u00edtica de Uso de IA',
    description:
      'QA Tracker incorpora funciones de IA para acelerar an\u00e1lisis, res\u00famenes y recomendaciones dentro de los flujos de calidad, pero siempre como apoyo asistencial.',
    summary:
      'Queremos que la IA te ayude a avanzar m\u00e1s r\u00e1pido, sin venderla como reemplazo del criterio t\u00e9cnico o de la validaci\u00f3n humana.',
    note:
      'La IA en QA Tracker es una ayuda operativa. No constituye asesor\u00eda profesional, legal, t\u00e9cnica o regulatoria independiente.',
    sections: [
      {
        title: 'C\u00f3mo funciona la IA en QA Tracker',
        body: [
          'La plataforma puede usar modelos de IA para generar an\u00e1lisis t\u00e9cnicos, res\u00famenes ejecutivos, conclusiones, identificaci\u00f3n de riesgos y recomendaciones basadas en la informaci\u00f3n disponible en el proyecto.',
          'Estas respuestas se producen autom\u00e1ticamente a partir del contexto suministrado por el usuario y la configuraci\u00f3n del sistema.',
        ],
      },
      {
        title: 'Limitaciones importantes',
        body: [
          'La IA no comprende tu contexto con certeza total y puede interpretar mal datos, omitir detalles relevantes o producir respuestas incompletas.',
          'Por eso, sus resultados no deben asumirse como exactos, definitivos o suficientes por s\u00ed solos.',
        ],
      },
      {
        title: 'Posibles errores',
        body: [
          'Los resultados pueden contener errores de redacci\u00f3n, priorizaci\u00f3n, clasificaci\u00f3n, tono o criterio t\u00e9cnico.',
          'Tambi\u00e9n pueden aparecer recomendaciones v\u00e1lidas en general, pero no adecuadas para tu flujo, industria o nivel de riesgo.',
        ],
      },
      {
        title: 'Responsabilidad del usuario',
        body: [
          'Cada usuario y organizaci\u00f3n sigue siendo responsable de revisar, validar y decidir c\u00f3mo usar la informaci\u00f3n generada por IA.',
          'Antes de aplicar un resultado en decisiones operativas, reportes finales, entregas a clientes o acciones cr\u00edticas, recomendamos una verificaci\u00f3n humana expresa.',
        ],
      },
      {
        title: 'Revisi\u00f3n humana recomendada',
        body: [
          'La mejor experiencia con IA en QA Tracker ocurre cuando se usa como primer borrador o apoyo para acelerar el an\u00e1lisis, y no como sustituto del juicio profesional del equipo.',
          'Tu equipo debe confirmar datos, contexto, riesgos y conclusiones antes de actuar sobre ellos.',
        ],
      },
      {
        title: 'Alcance del soporte IA',
        body: [
          'Los an\u00e1lisis generados por IA son apoyo operativo para el trabajo de QA, producto y coordinaci\u00f3n.',
          'No constituyen asesor\u00eda profesional independiente ni reemplazan revisiones t\u00e9cnicas, regulatorias, contractuales o especializadas que tu organizaci\u00f3n pueda necesitar.',
        ],
      },
    ],
  },
];

export const legalDocumentsByPath = Object.fromEntries(
  legalDocuments.map(document => [document.path, document]),
) as Record<LegalDocument['path'], LegalDocument>;

export const legalHighlights = [
  {
    title: 'Datos operativos',
    description: 'Tus proyectos, pruebas, bugs y reportes siguen siendo de tu organizaci\u00f3n.',
  },
  {
    title: 'Seguridad razonable',
    description: 'Aplicamos medidas pr\u00e1cticas para proteger acceso, almacenamiento y operaci\u00f3n.',
  },
  {
    title: 'IA asistencial',
    description: 'La IA ayuda a analizar y redactar, pero no reemplaza validaci\u00f3n humana.',
  },
] as const;
