import { getDatabase } from './database';

interface CategoriaSeed {
  nombre: string;
  tipo: 'gasto' | 'ingreso';
  icono: string;
  color: string;
  subcategorias?: { nombre: string; icono: string }[];
}

const CATEGORIAS_INICIALES: CategoriaSeed[] = [
  // GASTOS
  {
    nombre: 'Alimentación',
    tipo: 'gasto',
    icono: 'cart-outline',
    color: '#10B981', // Emerald
    subcategorias: [
      { nombre: 'Supermercado', icono: 'basket-outline' },
      { nombre: 'Frutería / Panadería', icono: 'nutrition-outline' },
    ],
  },
  {
    nombre: 'Hostelería y Ocio',
    tipo: 'gasto',
    icono: 'wine-outline',
    color: '#8B5CF6',
    subcategorias: [
      { nombre: 'Restaurantes', icono: 'restaurant-outline' },
      { nombre: 'Vinotecas y Bares', icono: 'wine-outline' },
      { nombre: 'Cafeterías', icono: 'cafe-outline' },
      { nombre: 'Eventos / Clubbing', icono: 'musical-notes-outline' },
    ],
  },
  {
    nombre: 'Vivienda y Suministros',
    tipo: 'gasto',
    icono: 'home-outline',
    color: '#3B82F6',
    subcategorias: [
      { nombre: 'Alquiler / Hipoteca', icono: 'key-outline' },
      { nombre: 'Luz, Agua y Gas', icono: 'flash-outline' },
      { nombre: 'Internet y Móvil', icono: 'wifi-outline' },
    ],
  },
  {
    nombre: 'Transporte',
    tipo: 'gasto',
    icono: 'car-outline',
    color: '#F59E0B',
    subcategorias: [
      { nombre: 'Combustible', icono: 'speedometer-outline' },
      { nombre: 'Transporte Público', icono: 'train-outline' },
      { nombre: 'Seguro y Mantenimiento', icono: 'build-outline' },
    ],
  },
  {
    nombre: 'Salud y Deporte',
    tipo: 'gasto',
    icono: 'barbell-outline',
    color: '#EF4444',
    subcategorias: [
      { nombre: 'Gimnasio y Suplementación', icono: 'fitness-outline' },
      { nombre: 'Farmacia y Médico', icono: 'medkit-outline' },
    ],
  },
  {
    nombre: 'Suscripciones y Software',
    tipo: 'gasto',
    icono: 'cloud-outline',
    color: '#6366F1',
  },
  {
    nombre: 'Compras y Varios',
    tipo: 'gasto',
    icono: 'bag-handle-outline',
    color: '#EC4899',
  },

  // INGRESOS
  {
    nombre: 'Nómina',
    tipo: 'ingreso',
    icono: 'briefcase-outline',
    color: '#10B981',
  },
  {
    nombre: 'Extras y Proyectos',
    tipo: 'ingreso',
    icono: 'cash-outline',
    color: '#059669',
  },
  {
    nombre: 'Devoluciones / Bizum',
    tipo: 'ingreso',
    icono: 'swap-horizontal-outline',
    color: '#14B8A6',
  },
];

export async function ejecutarSeedInicial(): Promise<boolean> {
  const db = await getDatabase();

  const conteo = await db.getFirstAsync<{ total: number }>(
    'SELECT COUNT(*) as total FROM cuentas'
  );

  // Si ya hay datos, no tocamos nada
  if ((conteo?.total ?? 0) > 0) {
    return false;
  }

  await db.withTransactionAsync(async () => {
    // 1. Cuentas base
    await db.runAsync(
      'INSERT INTO cuentas (nombre, tipo, saldo_inicial, activa) VALUES (?, ?, ?, 1)',
      ['Cuenta Principal', 'banco', 0]
    );
    await db.runAsync(
      'INSERT INTO cuentas (nombre, tipo, saldo_inicial, activa) VALUES (?, ?, ?, 1)',
      ['Efectivo', 'efectivo', 0]
    );

    // 2. Categorías y subcategorías
    for (const cat of CATEGORIAS_INICIALES) {
      const resPadre = await db.runAsync(
        'INSERT INTO categorias (nombre, padre_id, tipo, icono, color) VALUES (?, NULL, ?, ?, ?)',
        [cat.nombre, cat.tipo, cat.icono, cat.color]
      );

      const padreId = resPadre.lastInsertRowId;

      if (cat.subcategorias && cat.subcategorias.length > 0) {
        for (const sub of cat.subcategorias) {
          await db.runAsync(
            'INSERT INTO categorias (nombre, padre_id, tipo, icono, color) VALUES (?, ?, ?, ?, ?)',
            [sub.nombre, padreId, cat.tipo, sub.icono, cat.color]
          );
        }
      }
    }

    // 3. Etiquetas iniciales útiles
    const etiquetasBase = ['Imprescindible', 'Capricho', 'Compartido', 'Trabajo'];
    for (const tag of etiquetasBase) {
      await db.runAsync('INSERT INTO etiquetas (nombre) VALUES (?)', [tag]);
    }
  });

  return true;
}
