import { GROWTH_PRICE_COP, formatCop } from '../../../plans/utils/growthPrice';

export const navItems = [
  { label: 'Cómo funciona', href: '#como-funciona' },
  { label: 'IA', href: '#ia' },
  { label: 'Precios', href: '#precios' },
] as const;

export type ThreadTone = 'success' | 'danger';

export type ThreadStatus = {
  label: 'Pasó' | 'Falló' | 'Abierto';
  tone: ThreadTone;
};

export type ThreadNode = {
  id: string;
  kind: 'Funcionalidad' | 'Caso' | 'Bug';
  text: string;
  status?: ThreadStatus;
  /** Cuelga del nodo anterior, un nivel a la derecha. */
  nested?: boolean;
};

export const heroThread = {
  caption: 'Ejemplo: una funcionalidad seguida de principio a fin',
  nodes: [
    { id: 'feature', kind: 'Funcionalidad', text: 'Restablecer contraseña' },
    {
      id: 'case-1',
      kind: 'Caso',
      text: 'El enlace de recuperación llega al correo',
      status: { label: 'Pasó', tone: 'success' },
    },
    {
      id: 'case-2',
      kind: 'Caso',
      text: 'La nueva contraseña cumple las reglas',
      status: { label: 'Pasó', tone: 'success' },
    },
    {
      id: 'case-3',
      kind: 'Caso',
      text: 'Un enlace caducado muestra un aviso',
      status: { label: 'Falló', tone: 'danger' },
    },
    {
      id: 'bug-1',
      kind: 'Bug',
      text: 'El enlace caducado permite cambiar la contraseña',
      status: { label: 'Abierto', tone: 'danger' },
      nested: true,
    },
  ] satisfies ThreadNode[],
  report: {
    kind: 'Informe',
    summary: '2 de 3 casos pasaron · 1 bug abierto',
    decision: 'No liberar todavía',
  },
} as const;

export const problemContent = {
  title: 'Tu QA no debería vivir entre Excel, chats y documentos sueltos.',
  text: 'QA Tracker ordena el flujo completo: alcance, casos, ejecuciones, bugs, cobertura y reportes. Todo queda conectado para que el equipo no pierda contexto.',
  benefits: [
    {
      title: 'Trazabilidad real',
      text: 'Conecta funcionalidades, casos, ejecuciones y bugs en una sola vista operativa.',
    },
    {
      title: 'Menos caos',
      text: 'Deja atrás hojas sueltas, chats dispersos y decisiones sin contexto del proyecto.',
    },
    {
      title: 'Decisiones con datos',
      text: 'Usa cobertura, reportes e insights para saber qué liberar y qué bloquear.',
    },
  ],
} as const;

export const flowContent = {
  title: 'Un solo hilo, de la funcionalidad al reporte',
  steps: [
    { title: 'Funcionalidades', text: 'Define el alcance de lo que se va a probar.' },
    { title: 'Casos de prueba', text: 'Escribe los casos o genéralos con IA.' },
    { title: 'Ejecuciones', text: 'Registra qué pasó y qué falló en cada ciclo.' },
    { title: 'Bugs', text: 'Cada fallo queda ligado al caso que lo encontró.' },
    { title: 'Reportes', text: 'Cobertura y estado para decidir qué liberar.' },
  ],
} as const;

export const aiContent = {
  badge: 'Disponible en Growth',
  title: 'Automatiza tu QA con IA',
  text: 'Genera casos, recibe sugerencias inteligentes y mejora tus entregas con una capa de IA integrada al flujo operativo, sin salir del workspace.',
  features: [
    'Casos de prueba automáticos',
    'Sugerencias inteligentes',
    'Insights del proyecto',
    'Reportes avanzados',
  ],
  cta: 'Probar gratis',
  figureCaption: 'Ejemplo ilustrativo',
  featureLabel: 'Funcionalidad',
  story: 'Como usuario quiero restablecer mi contraseña para recuperar el acceso.',
  generatedTitle: '12 casos generados',
  moreCases: 'y 9 casos más',
  coverageLabel: 'Cobertura estimada: 55 %',
  coverageValue: 55,
} as const;

export type PricingPlan = {
  id: 'starter' | 'growth' | 'enterprise';
  name: string;
  price: string;
  priceNote?: string;
  features: readonly string[];
  cta: string;
  featured?: boolean;
};

export const pricingContent = {
  title: 'Empieza gratis. Escala cuando lo necesites.',
  plans: [
    {
      id: 'starter',
      name: 'Starter',
      price: 'Gratis',
      features: [
        '1 organización y hasta 3 proyectos',
        'Hasta 5 usuarios y 200 casos de prueba',
        'Reportes base y exportaciones limitadas',
      ],
      cta: 'Probar gratis',
    },
    {
      id: 'growth',
      name: 'Growth',
      price: formatCop(GROWTH_PRICE_COP),
      priceNote: 'COP / mes',
      features: [
        'Hasta 15 proyectos y 25 usuarios',
        'IA con cupo mensual y reportes avanzados',
        'Exportaciones ampliadas y más capacidad operativa',
      ],
      cta: 'Empezar con Growth',
      featured: true,
    },
    {
      id: 'enterprise',
      name: 'Enterprise',
      price: 'A medida',
      features: [
        'Límites personalizados para equipos grandes',
        'Mayor capacidad de IA y configuración guiada',
        'Soporte premium y acuerdos manuales',
      ],
      cta: 'Hablar con ventas',
    },
  ] satisfies PricingPlan[],
  recommendedLabel: 'Recomendado',
  upgrade: {
    title: 'Actualiza sin fricción cuando tu equipo lo necesite.',
    text: 'Sin cobros automáticos: tú decides cuándo pasar a Growth.',
    steps: [
      {
        title: 'Llegas al límite',
        text: 'Cuando tu equipo necesita más proyectos, IA o reportes, la app te avisa con tiempo.',
      },
      {
        title: 'Pides upgrade',
        text: 'Haces clic en actualizar y se abre WhatsApp con el mensaje listo para continuar.',
      },
      { title: 'Confirmas pago', text: 'Pagas por transferencia o Nequi.' },
      {
        title: 'Se activa Growth',
        text: 'Activamos Growth en tu organización y sigues trabajando sin interrupciones.',
      },
    ],
  },
} as const;

/** Reverso de las tarjetas de precios (cacería de bugs). */
export const pricingBackContent = {
  huntTitle: (count: number) => `Este plan escondía ${count} bugs`,
  huntDetail: 'Atrápalos todos.',
  doneTitle: 'Plan sin bugs',
  doneDetail: 'Así debería sentirse cada entrega.',
  back: 'Volver al plan',
} as const;

export const testimonialsContent = {
  title: 'Equipos que ya están ordenando su operación QA',
  text: 'Menos ruido. Más trazabilidad. Mejor visibilidad.',
  items: [
    {
      quote: 'Pasamos de coordinar QA en mensajes sueltos a tener una operación mucho más clara.',
      author: 'Keily Conde',
      role: 'QA Lead',
    },
    {
      quote:
        'Lo mejor fue concentrar pruebas, bugs y reportes en un solo flujo sin perder contexto.',
      author: 'Kimberly Conde',
      role: 'QA Lead',
    },
    {
      quote:
        'La experiencia ha sido muy positiva: está muy bien automatizada, lo que reduce significativamente el tiempo de revisión. Además, su interfaz es bastante amigable, lo que facilita su uso en el día a día. En general, es una herramienta muy útil para optimizar nuestro trabajo de QA.',
      author: 'Jenipher Nassour',
      role: 'QA Engineer',
      featured: true,
    },
  ],
} as const;

export const closingContent = {
  title: 'Empieza a organizar tu QA hoy',
  text: 'Configura tu primer proyecto en minutos y entra a una operación mucho más clara.',
  primary: 'Probar gratis ahora',
  secondary: 'Iniciar sesión',
} as const;
