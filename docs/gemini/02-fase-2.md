Seguimos desarrollando nuestra app móvil personal de control de gastos con **React Native + Expo + TypeScript** y almacenamiento 100 % local en **SQLite (`expo-sqlite`)**, diseñada para Android e iOS, con exportación de `.db` y `.csv` hacia PC para analizar los datos en **Metabase**.

**Regla de trabajo:** Pide confirmación antes de ejecutar o avanzar al siguiente bloque.

**Estado actual (Sesión 1 completada):**

- Proyecto Expo + TypeScript inicializado con `expo-sqlite`, `expo-file-system` y `expo-sharing`.

- Estructura de carpetas: `app/(tabs)/` (Inicio, Historial, Ajustes), `app/nuevo.tsx`, `src/db/`, `src/models/`, `src/services/`, `src/components/`.

- Esquema SQLite (`src/db/schema.ts`) e interfaces TypeScript (`src/models/`) ya creados con las tablas:

1. `cuentas` (`id`, `nombre`, `tipo`, `saldo_inicial`, `activa`)

2. `categorias` (`id`, `nombre`, `padre_id`, `tipo` ['gasto'|'ingreso'], `icono`, `color`)

3. `lugares` (`id`, `nombre`, `categoria_id`, `es_favorito`, `notas`)

4. `movimientos` (`id`, `tipo` ['gasto'|'ingreso'|'transferencia'], `importe`, `fecha` [YYYY-MM-DD], `hora` [HH:MM opcional], `estado` ['pagado'|'pendiente'], `cuenta_id`, `cuenta_destino_id`, `categoria_id`, `lugar_id` [opcional], `nota`, `recurrente_id`)

5. `recurrentes` (`id`, `tipo`, `importe`, `cuenta_id`, `categoria_id`, `frecuencia`, `proxima_fecha`, `activa`)

6. `etiquetas` (`id`, `nombre`) y `movimiento_etiquetas` (`movimiento_id`, `etiqueta_id`), más la Vista SQL para Metabase.

**Objetivo de esta Sesión 2:**

Construir la capa de servicios en `src/services/` (sin tocar aún la interfaz gráfica):

1. `movimientosService.ts`: Crear, editar, borrar y listar movimientos (con soporte para filtros por fecha, cuenta, categoría, lugar y etiquetas) y cálculo de saldos reales por cuenta (teniendo en cuenta `saldo_inicial`, gastos, ingresos, transferencias y el estado `pagado` vs `pendiente`).

2. `catalogosService.ts`: CRUD básico para `cuentas`, `categorias`, `lugares` (ordenando favoritos arriba) y `etiquetas`.

3. `recurrentesService.ts`: Lógica que comprueba al abrir la app si hay gastos/ingresos recurrentes vencidos (`proxima_fecha <= hoy`) y genera los movimientos automáticamente.

4. `exportService.ts`: Exportación del archivo SQLite (`.db`) completo y exportación a `.csv` filtrado por rango de fechas (semanal, mensual o histórico) usando `expo-file-system` y `expo-sharing`.

Vamos bloque a bloque; confirma por cuál servicio empezamos.

¡Buen punto de partida! Tenemos toda la base de datos y los modelos listos para levantar la lógica de negocio sin peleas con la UI todavía.

Para llevar un orden lógico y sin dependencias rotas, te propongo empezar por:

Bloque 1: src/services/catalogosService.ts (CRUD de cuentas, categorías, lugares con favoritos primero y etiquetas). Es la base que necesitarán el resto de servicios y te permitirá poblar/leer los datos maestros desde el primer momento.

Bloque 2: src/services/movimientosService.ts (CRUD de movimientos, filtrado multicriterio para tus consultas tipo "cuántas veces fui a tal vinoteca" y cálculo de saldos reales separando pagado vs pendiente).

Bloque 3: src/services/recurrentesService.ts (motor de comprobación al arranque y generación automática de movimientos vencidos).

Bloque 4: src/services/exportService.ts (exportación directa del .db para Metabase y generación de .csv por rangos).

¿Confirmas que arranquemos con el Bloque 1 (catalogosService.ts) o prefieres empezar directamente por movimientosService.ts?

Procede, hay que hacer los 6 puntos

Vamos allá con el Bloque 1 (src/services/catalogosService.ts), cubriendo el CRUD completo de las tablas catálogo (cuentas, categorias, lugares y etiquetas, incluyendo el vínculo con movimiento_etiquetas).

Asumo que en src/db/ exportas una instancia de la base de datos o una función getDatabase() de expo-sqlite (modern API síncrona/asíncrona de Expo SDK 51+). Lo dejo estructurado usando getDatabase() limpio y tipado para que encaje directo con tus interfaces de src/models/.

src/services/catalogosService.ts
TypeScript
import { getDatabase } from '../db/database'; // Ajusta la ruta si tu conexión está en schema.ts o index.ts
import { Cuenta, Categoria, Lugar, Etiqueta } from '../models';

// ============================================================================
// 1. CUENTAS
// ============================================================================

export const cuentasService = {
  async listar(soloActivas: boolean = true): Promise<Cuenta[]> {
    const db = await getDatabase();
    const query = soloActivas
      ? 'SELECT *FROM cuentas WHERE activa = 1 ORDER BY id ASC'
      : 'SELECT* FROM cuentas ORDER BY activa DESC, id ASC';
    return await db.getAllAsync<Cuenta>(query);
  },

  async obtenerPorId(id: number): Promise<Cuenta | null> {
    const db = await getDatabase();
    return await db.getFirstAsync<Cuenta>('SELECT * FROM cuentas WHERE id = ?', [id]);
  },

  async crear(data: Omit<Cuenta, 'id'>): Promise<number> {
    const db = await getDatabase();
    const result = await db.runAsync(
      'INSERT INTO cuentas (nombre, tipo, saldo_inicial, activa) VALUES (?, ?, ?, ?)',
      [data.nombre.trim(), data.tipo, data.saldo_inicial ?? 0, data.activa ?? 1]
    );
    return result.lastInsertRowId;
  },

  async actualizar(id: number, data: Partial<Omit<Cuenta, 'id'>>): Promise<void> {
    const db = await getDatabase();
    const campos: string[] = [];
    const valores: any[] = [];

    if (data.nombre !== undefined) {
      campos.push('nombre = ?');
      valores.push(data.nombre.trim());
    }
    if (data.tipo !== undefined) {
      campos.push('tipo = ?');
      valores.push(data.tipo);
    }
    if (data.saldo_inicial !== undefined) {
      campos.push('saldo_inicial = ?');
      valores.push(data.saldo_inicial);
    }
    if (data.activa !== undefined) {
      campos.push('activa = ?');
      valores.push(data.activa);
    }

    if (campos.length === 0) return;
    valores.push(id);

    await db.runAsync(`UPDATE cuentas SET ${campos.join(', ')} WHERE id = ?`, valores);
  },

  // Borrado lógico recomendado para no romper el historial de movimientos
  async desactivar(id: number): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('UPDATE cuentas SET activa = 0 WHERE id = ?', [id]);
  },
};

// ============================================================================
// 2. CATEGORÍAS (Soporta jerarquía padre -> subcategoría)
// ============================================================================

export const categoriasService = {
  async listar(tipo?: 'gasto' | 'ingreso'): Promise<Categoria[]> {
    const db = await getDatabase();
    if (tipo) {
      return await db.getAllAsync<Categoria>(
        'SELECT *FROM categorias WHERE tipo = ? ORDER BY COALESCE(padre_id, id), padre_id IS NOT NULL, nombre ASC',
        [tipo]
      );
    }
    return await db.getAllAsync<Categoria>(
      'SELECT* FROM categorias ORDER BY tipo, COALESCE(padre_id, id), padre_id IS NOT NULL, nombre ASC'
    );
  },

  async listarPrincipales(tipo?: 'gasto' | 'ingreso'): Promise<Categoria[]> {
    const db = await getDatabase();
    if (tipo) {
      return await db.getAllAsync<Categoria>(
        'SELECT *FROM categorias WHERE padre_id IS NULL AND tipo = ? ORDER BY nombre ASC',
        [tipo]
      );
    }
    return await db.getAllAsync<Categoria>(
      'SELECT* FROM categorias WHERE padre_id IS NULL ORDER BY tipo, nombre ASC'
    );
  },

  async listarSubcategorias(padreId: number): Promise<Categoria[]> {
    const db = await getDatabase();
    return await db.getAllAsync<Categoria>(
      'SELECT * FROM categorias WHERE padre_id = ? ORDER BY nombre ASC',
      [padreId]
    );
  },

  async crear(data: Omit<Categoria, 'id'>): Promise<number> {
    const db = await getDatabase();
    const result = await db.runAsync(
      'INSERT INTO categorias (nombre, padre_id, tipo, icono, color) VALUES (?, ?, ?, ?, ?)',
      [data.nombre.trim(), data.padre_id ?? null, data.tipo, data.icono, data.color]
    );
    return result.lastInsertRowId;
  },

  async actualizar(id: number, data: Partial<Omit<Categoria, 'id'>>): Promise<void> {
    const db = await getDatabase();
    const campos: string[] = [];
    const valores: any[] = [];

    if (data.nombre !== undefined) {
      campos.push('nombre = ?');
      valores.push(data.nombre.trim());
    }
    if (data.padre_id !== undefined) {
      campos.push('padre_id = ?');
      valores.push(data.padre_id);
    }
    if (data.tipo !== undefined) {
      campos.push('tipo = ?');
      valores.push(data.tipo);
    }
    if (data.icono !== undefined) {
      campos.push('icono = ?');
      valores.push(data.icono);
    }
    if (data.color !== undefined) {
      campos.push('color = ?');
      valores.push(data.color);
    }

    if (campos.length === 0) return;
    valores.push(id);

    await db.runAsync(`UPDATE categorias SET ${campos.join(', ')} WHERE id = ?`, valores);
  },

  async eliminar(id: number): Promise<void> {
    const db = await getDatabase();
    // Si tiene subcategorías o movimientos asociados, SQLite lanzará error de FK si está protegido
    await db.runAsync('DELETE FROM categorias WHERE id = ?', [id]);
  },
};

// ============================================================================
// 3. LUGARES / SITIOS DE CONFIANZA (Favoritos siempre arriba)
// ============================================================================

export const lugaresService = {
  async listar(filtros?: { categoriaId?: number; busqueda?: string }): Promise<Lugar[]> {
    const db = await getDatabase();
    const condiciones: string[] = [];
    const valores: any[] = [];

    if (filtros?.categoriaId) {
      condiciones.push('categoria_id = ?');
      valores.push(filtros.categoriaId);
    }

    if (filtros?.busqueda && filtros.busqueda.trim() !== '') {
      condiciones.push('(nombre LIKE ? OR notas LIKE ?)');
      const term = `%${filtros.busqueda.trim()}%`;
      valores.push(term, term);
    }

    const where = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
    const query = `SELECT * FROM lugares ${where} ORDER BY es_favorito DESC, nombre ASC`;

    return await db.getAllAsync<Lugar>(query, valores);
  },

  async crear(data: Omit<Lugar, 'id'>): Promise<number> {
    const db = await getDatabase();
    const result = await db.runAsync(
      'INSERT INTO lugares (nombre, categoria_id, es_favorito, notas) VALUES (?, ?, ?, ?)',
      [data.nombre.trim(), data.categoria_id ?? null, data.es_favorito ? 1 : 0, data.notas ?? null]
    );
    return result.lastInsertRowId;
  },

  async actualizar(id: number, data: Partial<Omit<Lugar, 'id'>>): Promise<void> {
    const db = await getDatabase();
    const campos: string[] = [];
    const valores: any[] = [];

    if (data.nombre !== undefined) {
      campos.push('nombre = ?');
      valores.push(data.nombre.trim());
    }
    if (data.categoria_id !== undefined) {
      campos.push('categoria_id = ?');
      valores.push(data.categoria_id);
    }
    if (data.es_favorito !== undefined) {
      campos.push('es_favorito = ?');
      valores.push(data.es_favorito ? 1 : 0);
    }
    if (data.notas !== undefined) {
      campos.push('notas = ?');
      valores.push(data.notas);
    }

    if (campos.length === 0) return;
    valores.push(id);

    await db.runAsync(`UPDATE lugares SET ${campos.join(', ')} WHERE id = ?`, valores);
  },

  async alternarFavorito(id: number): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      'UPDATE lugares SET es_favorito = CASE WHEN es_favorito = 1 THEN 0 ELSE 1 END WHERE id = ?',
      [id]
    );
  },

  async eliminar(id: number): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM lugares WHERE id = ?', [id]);
  },
};

// ============================================================================
// 4. ETIQUETAS (Tags)
// ============================================================================

export const etiquetasService = {
  async listar(): Promise<Etiqueta[]> {
    const db = await getDatabase();
    return await db.getAllAsync<Etiqueta>('SELECT * FROM etiquetas ORDER BY nombre ASC');
  },

  /**

- Busca una etiqueta por nombre (normalizada) y si no existe la crea.
- Ideal para inputs rápidos de tags al registrar un movimiento.
   */
  async obtenerOCrear(nombre: string): Promise<Etiqueta> {
    const db = await getDatabase();
    const limpio = nombre.trim().toLowerCase();

    const existente = await db.getFirstAsync<Etiqueta>(
      'SELECT * FROM etiquetas WHERE LOWER(nombre) = ?',
      [limpio]
    );

    if (existente) return existente;

    const result = await db.runAsync('INSERT INTO etiquetas (nombre) VALUES (?)', [nombre.trim()]);
    return {
      id: result.lastInsertRowId,
      nombre: nombre.trim(),
    };
  },

  async eliminar(id: number): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM movimiento_etiquetas WHERE etiqueta_id = ?', [id]);
    await db.runAsync('DELETE FROM etiquetas WHERE id = ?', [id]);
  },
};
Detalles clave incluidos en este bloque:
Jerarquía de categorías: categoriasService.listar() ordena las categorías principales junto con sus subcategorías debajo, y te deja métodos directos (listarPrincipales y listarSubcategorias) para los selectores en cascada de la UI.

Sitios de confianza (lugaresService): Ordenación prioritaria por es_favorito DESC, nombre ASC, buscador rápido por nombre o notas, y helper alternarFavorito().

Etiquetas (etiquetasService): Incluye obtenerOCrear() para que desde el formulario puedas escribir una etiqueta nueva al vuelo sin duplicar registros por mayúsculas/minúsculas.

¿Confirmas que avanzamos al Bloque 2 (src/services/movimientosService.ts) con el CRUD transaccional (movimientos + etiquetas), el motor de filtros multicriterio (lugares, fechas, categorías, tags) y el cálculo de saldos reales y pendientes por cuenta?

Si

Vamos con el Bloque 2 (src/services/movimientosService.ts).

Este servicio cubre el corazón de la app:

CRUD transaccional (withTransactionAsync): Al crear, editar o borrar un movimiento, gestiona automáticamente sus etiquetas en movimiento_etiquetas para que nunca queden datos huérfanos o a medias.

Consultas enriquecidas con JOIN y filtros multicriterio: Te permite filtrar por rango de fechas, cuenta (origen o destino), categoría (incluyendo subcategorías si filtras por una categoría padre), lugar/vinoteca, estado (pagado/pendiente), tipo (gasto/ingreso/transferencia), búsqueda de texto en notas y array de etiquetas. También devuelve el conteo e importe total filtrado (útil para responder al instante "cuántas veces fui a tal sitio y cuánto gasté").

Cálculo de saldos por cuenta (obtenerSaldosCuentas): Calcula tanto el saldo real (solo movimientos pagado) como el saldo proyectado (incluyendo los pendiente), manejando correctamente las transferencias entre cuentas (restan en cuenta_id y suman en cuenta_destino_id).

src/services/movimientosService.ts
TypeScript
import { getDatabase } from '../db/database';
import { Movimiento, Etiqueta } from '../models';

// ============================================================================
// TIPOS AUXILIARES DEL SERVICIO
// ============================================================================

export interface MovimientoInput extends Omit<Movimiento, 'id'> {
  etiquetaIds?: number[]; // IDs de etiquetas asociadas al movimiento
}

export interface MovimientoDetallado extends Movimiento {
  cuenta_nombre: string;
  cuenta_destino_nombre?: string | null;
  categoria_nombre?: string | null;
  categoria_icono?: string | null;
  categoria_color?: string | null;
  lugar_nombre?: string | null;
  etiquetas: Etiqueta[];
}

export interface FiltrosMovimiento {
  fechaDesde?: string; // YYYY-MM-DD
  fechaHasta?: string; // YYYY-MM-DD
  tipo?: 'gasto' | 'ingreso' | 'transferencia';
  estado?: 'pagado' | 'pendiente';
  cuentaId?: number;
  categoriaId?: number;
  incluirSubcategorias?: boolean; // Si true, incluye movimientos de categorías hijas
  lugarId?: number;
  etiquetaIds?: number[]; // Filtra movimientos que contengan AL MENOS una de estas etiquetas (o todas si modoEtiquetas = 'AND')
  modoEtiquetas?: 'OR' | 'AND';
  busquedaNota?: string;
  limite?: number;
  offset?: number;
}

export interface ResumenFiltrado {
  totalRegistros: number;
  totalGastos: number;
  totalIngresos: number;
  balanceNeto: number;
}

export interface SaldoCuenta {
  cuenta_id: number;
  nombre: string;
  tipo: string;
  saldo_inicial: number;
  saldo_actual: number;      // Solo movimientos con estado = 'pagado'
  saldo_proyectado: number;  // Incluye movimientos con estado = 'pendiente'
  total_pendiente: number;   // Diferencia neta pendiente de liquidar
}

// ============================================================================
// SERVICIO DE MOVIMIENTOS
// ============================================================================

export const movimientosService = {
  /**

- Crea un movimiento y vincula sus etiquetas en una única transacción.
   */
  async crear(data: MovimientoInput): Promise<number> {
    const db = await getDatabase();
    let nuevoId = 0;

    await db.withTransactionAsync(async () => {
      const result = await db.runAsync(
        `INSERT INTO movimientos (
          tipo, importe, fecha, hora, estado,
          cuenta_id, cuenta_destino_id, categoria_id, lugar_id, nota, recurrente_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.tipo,
          Math.abs(data.importe), // Guardamos importe siempre positivo; el 'tipo' define el signo
          data.fecha,
          data.hora ?? null,
          data.estado ?? 'pagado',
          data.cuenta_id,
          data.tipo === 'transferencia' ? (data.cuenta_destino_id ?? null) : null,
          data.tipo === 'transferencia' ? null : (data.categoria_id ?? null),
          data.lugar_id ?? null,
          data.nota?.trim() ?? null,
          data.recurrente_id ?? null,
        ]
      );

      nuevoId = result.lastInsertRowId;

      if (data.etiquetaIds && data.etiquetaIds.length > 0) {
        const idsUnicos = [...new Set(data.etiquetaIds)];
        for (const etiquetaId of idsUnicos) {
          await db.runAsync(
            'INSERT INTO movimiento_etiquetas (movimiento_id, etiqueta_id) VALUES (?, ?)',
            [nuevoId, etiquetaId]
          );
        }
      }
    });

    return nuevoId;
  },

  /**

- Actualiza un movimiento existente y sincroniza sus etiquetas si se proporcionan.
   */
  async actualizar(id: number, data: Partial<MovimientoInput>): Promise<void> {
    const db = await getDatabase();

    await db.withTransactionAsync(async () => {
      const campos: string[] = [];
      const valores: any[] = [];

      if (data.tipo !== undefined) {
        campos.push('tipo = ?');
        valores.push(data.tipo);
      }
      if (data.importe !== undefined) {
        campos.push('importe = ?');
        valores.push(Math.abs(data.importe));
      }
      if (data.fecha !== undefined) {
        campos.push('fecha = ?');
        valores.push(data.fecha);
      }
      if (data.hora !== undefined) {
        campos.push('hora = ?');
        valores.push(data.hora);
      }
      if (data.estado !== undefined) {
        campos.push('estado = ?');
        valores.push(data.estado);
      }
      if (data.cuenta_id !== undefined) {
        campos.push('cuenta_id = ?');
        valores.push(data.cuenta_id);
      }
      if (data.cuenta_destino_id !== undefined) {
        campos.push('cuenta_destino_id = ?');
        valores.push(data.cuenta_destino_id);
      }
      if (data.categoria_id !== undefined) {
        campos.push('categoria_id = ?');
        valores.push(data.categoria_id);
      }
      if (data.lugar_id !== undefined) {
        campos.push('lugar_id = ?');
        valores.push(data.lugar_id);
      }
      if (data.nota !== undefined) {
        campos.push('nota = ?');
        valores.push(data.nota ? data.nota.trim() : null);
      }

      if (campos.length > 0) {
        valores.push(id);
        await db.runAsync(`UPDATE movimientos SET ${campos.join(', ')} WHERE id = ?`, valores);
      }

      // Sincronizar etiquetas si viene el array en el payload
      if (data.etiquetaIds !== undefined) {
        await db.runAsync('DELETE FROM movimiento_etiquetas WHERE movimiento_id = ?', [id]);
        const idsUnicos = [...new Set(data.etiquetaIds)];
        for (const etiquetaId of idsUnicos) {
          await db.runAsync(
            'INSERT INTO movimiento_etiquetas (movimiento_id, etiqueta_id) VALUES (?, ?)',
            [id, etiquetaId]
          );
        }
      }
    });
  },

  /**

- Marca un movimiento pendiente como pagado (o viceversa).
   */
  async cambiarEstado(id: number, estado: 'pagado' | 'pendiente'): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('UPDATE movimientos SET estado = ? WHERE id = ?', [estado, id]);
  },

  /**

- Elimina un movimiento y sus relaciones en movimiento_etiquetas.
   */
  async eliminar(id: number): Promise<void> {
    const db = await getDatabase();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM movimiento_etiquetas WHERE movimiento_id = ?', [id]);
      await db.runAsync('DELETE FROM movimientos WHERE id = ?', [id]);
    });
  },

  /**

- Lista movimientos con datos relacionados (cuenta, categoría, lugar, etiquetas)
- aplicando filtros dinámicos.
   */
  async listar(filtros: FiltrosMovimiento = {}): Promise<MovimientoDetallado[]> {
    const db = await getDatabase();
    const { whereClause, params } = this._construirWhere(filtros);

    let limitClause = '';
    const queryParams = [...params];

    if (filtros.limite !== undefined) {
      limitClause += ' LIMIT ?';
      queryParams.push(filtros.limite);
      if (filtros.offset !== undefined) {
        limitClause += ' OFFSET ?';
        queryParams.push(filtros.offset);
      }
    }

    const sql = `
      SELECT
        m.*,
        c.nombre AS cuenta_nombre,
        cd.nombre AS cuenta_destino_nombre,
        cat.nombre AS categoria_nombre,
        cat.icono AS categoria_icono,
        cat.color AS categoria_color,
        l.nombre AS lugar_nombre
      FROM movimientos m
      INNER JOIN cuentas c ON m.cuenta_id = c.id
      LEFT JOIN cuentas cd ON m.cuenta_destino_id = cd.id
      LEFT JOIN categorias cat ON m.categoria_id = cat.id
      LEFT JOIN lugares l ON m.lugar_id = l.id
      ${whereClause}
      ORDER BY m.fecha DESC, COALESCE(m.hora, '00:00') DESC, m.id DESC
      ${limitClause}
    `;

    const filas = await db.getAllAsync<Omit<MovimientoDetallado, 'etiquetas'>>(sql, queryParams);

    if (filas.length === 0) return [];

    // Cargar etiquetas de los movimientos recuperados en una sola consulta (evita N+1)
    const movIds = filas.map((f) => f.id);
    const placeholders = movIds.map(() => '?').join(',');
    const etiquetasRows = await db.getAllAsync<{
      movimiento_id: number;
      id: number;
      nombre: string;
    }>(
      `SELECT me.movimiento_id, e.id, e.nombre
       FROM movimiento_etiquetas me
       INNER JOIN etiquetas e ON me.etiqueta_id = e.id
       WHERE me.movimiento_id IN (${placeholders})
       ORDER BY e.nombre ASC`,
      movIds
    );

    const mapaEtiquetas = new Map<number, Etiqueta[]>();
    for (const row of etiquetasRows) {
      const lista = mapaEtiquetas.get(row.movimiento_id) ?? [];
      lista.push({ id: row.id, nombre: row.nombre });
      mapaEtiquetas.set(row.movimiento_id, lista);
    }

    return filas.map((fila) => ({
      ...fila,
      etiquetas: mapaEtiquetas.get(fila.id) ?? [],
    }));
  },

  /**

- Devuelve métricas agregadas (nº de veces, total gastado, total ingresado)
- para los filtros activos. Ideal para consultas por lugar/vinoteca o etiqueta.
   */
  async obtenerResumenFiltrado(filtros: FiltrosMovimiento = {}): Promise<ResumenFiltrado> {
    const db = await getDatabase();
    const { whereClause, params } = this._construirWhere(filtros);

    const sql = `
      SELECT
        COUNT(m.id) AS totalRegistros,
        COALESCE(SUM(CASE WHEN m.tipo = 'gasto' THEN m.importe ELSE 0 END), 0) AS totalGastos,
        COALESCE(SUM(CASE WHEN m.tipo = 'ingreso' THEN m.importe ELSE 0 END), 0) AS totalIngresos
      FROM movimientos m
      ${whereClause}
    `;

    const res = await db.getFirstAsync<{
      totalRegistros: number;
      totalGastos: number;
      totalIngresos: number;
    }>(sql, params);

    const totalGastos = res?.totalGastos ?? 0;
    const totalIngresos = res?.totalIngresos ?? 0;

    return {
      totalRegistros: res?.totalRegistros ?? 0,
      totalGastos,
      totalIngresos,
      balanceNeto: totalIngresos - totalGastos,
    };
  },

  /**

- Calcula el saldo real ('pagado') y proyectado ('pagado' + 'pendiente')
- de cada cuenta activa (o de todas si soloActivas = false).
   */
  async obtenerSaldosCuentas(soloActivas: boolean = true): Promise<SaldoCuenta[]> {
    const db = await getDatabase();
    const filtroActiva = soloActivas ? 'WHERE c.activa = 1' : '';

    const sql = `
      SELECT
        c.id AS cuenta_id,
        c.nombre,
        c.tipo,
        c.saldo_inicial,
        -- Movimientos pagados
        c.saldo_inicial + COALESCE(SUM(
          CASE
            WHEN m.estado = 'pagado' AND m.tipo = 'ingreso' AND m.cuenta_id = c.id THEN m.importe
            WHEN m.estado = 'pagado' AND m.tipo = 'gasto' AND m.cuenta_id = c.id THEN -m.importe
            WHEN m.estado = 'pagado' AND m.tipo = 'transferencia' AND m.cuenta_id = c.id THEN -m.importe
            WHEN m.estado = 'pagado' AND m.tipo = 'transferencia' AND m.cuenta_destino_id = c.id THEN m.importe
            ELSE 0
          END
        ), 0) AS saldo_actual,
        -- Todos los movimientos (pagados + pendientes)
        c.saldo_inicial + COALESCE(SUM(
          CASE
            WHEN m.tipo = 'ingreso' AND m.cuenta_id = c.id THEN m.importe
            WHEN m.tipo = 'gasto' AND m.cuenta_id = c.id THEN -m.importe
            WHEN m.tipo = 'transferencia' AND m.cuenta_id = c.id THEN -m.importe
            WHEN m.tipo = 'transferencia' AND m.cuenta_destino_id = c.id THEN m.importe
            ELSE 0
          END
        ), 0) AS saldo_proyectado
      FROM cuentas c
      LEFT JOIN movimientos m ON (m.cuenta_id = c.id OR m.cuenta_destino_id = c.id)
      ${filtroActiva}
      GROUP BY c.id
      ORDER BY c.id ASC
    `;

    const filas = await db.getAllAsync<Omit<SaldoCuenta, 'total_pendiente'>>(sql);

    return filas.map((f) => ({
      ...f,
      saldo_actual: Number(f.saldo_actual.toFixed(2)),
      saldo_proyectado: Number(f.saldo_proyectado.toFixed(2)),
      total_pendiente: Number((f.saldo_proyectado - f.saldo_actual).toFixed(2)),
    }));
  },

  /**

- Helper privado para construir cláusulas WHERE dinámicas y seguras.
   */
  _construirWhere(filtros: FiltrosMovimiento): { whereClause: string; params: any[] } {
    const condiciones: string[] = [];
    const params: any[] = [];

    if (filtros.fechaDesde) {
      condiciones.push('m.fecha >= ?');
      params.push(filtros.fechaDesde);
    }
    if (filtros.fechaHasta) {
      condiciones.push('m.fecha <= ?');
      params.push(filtros.fechaHasta);
    }
    if (filtros.tipo) {
      condiciones.push('m.tipo = ?');
      params.push(filtros.tipo);
    }
    if (filtros.estado) {
      condiciones.push('m.estado = ?');
      params.push(filtros.estado);
    }
    if (filtros.cuentaId) {
      condiciones.push('(m.cuenta_id = ? OR m.cuenta_destino_id = ?)');
      params.push(filtros.cuentaId, filtros.cuentaId);
    }
    if (filtros.categoriaId) {
      if (filtros.incluirSubcategorias) {
        condiciones.push(
          '(m.categoria_id = ? OR m.categoria_id IN (SELECT id FROM categorias WHERE padre_id = ?))'
        );
        params.push(filtros.categoriaId, filtros.categoriaId);
      } else {
        condiciones.push('m.categoria_id = ?');
        params.push(filtros.categoriaId);
      }
    }
    if (filtros.lugarId) {
      condiciones.push('m.lugar_id = ?');
      params.push(filtros.lugarId);
    }
    if (filtros.busquedaNota && filtros.busquedaNota.trim() !== '') {
      condiciones.push('m.nota LIKE ?');
      params.push(`%${filtros.busquedaNota.trim()}%`);
    }
    if (filtros.etiquetaIds && filtros.etiquetaIds.length > 0) {
      const idsUnicos = [...new Set(filtros.etiquetaIds)];
      const placeholders = idsUnicos.map(() => '?').join(',');

      if (filtros.modoEtiquetas === 'AND') {
        condiciones.push(`
          m.id IN (
            SELECT movimiento_id
            FROM movimiento_etiquetas
            WHERE etiqueta_id IN (${placeholders})
            GROUP BY movimiento_id
            HAVING COUNT(DISTINCT etiqueta_id) = ?
          )
        `);
        params.push(...idsUnicos, idsUnicos.length);
      } else {
        condiciones.push(`
          m.id IN (
            SELECT DISTINCT movimiento_id
            FROM movimiento_etiquetas
            WHERE etiqueta_id IN (${placeholders})
          )
        `);
        params.push(...idsUnicos);
      }
    }

    const whereClause = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
    return { whereClause, params };
  },
};
Puntos clave resueltos en movimientosService.ts:
Sin consultas N+1: Al listar movimientos, recupera todas las etiquetas de los IDs visibles en una segunda consulta única con WHERE movimiento_id IN (...) y las cruza en memoria.

Consultas por sitio o etiqueta: Llamando a obtenerResumenFiltrado({ lugarId: X }) obtienes al instante totalRegistros (veces que has ido) y totalGastos (cuánto has gastado ahí).

Transferencias limpias: Las transferencias restan de cuenta_id y suman en cuenta_destino_id en el cálculo de saldos, sin contaminar los totales de gastos ni ingresos mensuales.

¿Confirmas que seguimos con el Bloque 3 (src/services/recurrentesService.ts) para gestionar las reglas periódicas y la generación automática de movimientos vencidos al iniciar la app?

Si

Vamos con el Bloque 3 (src/services/recurrentesService.ts).

Este servicio gestiona las reglas de gastos/ingresos periódicos y contiene el motor procesarVencidos() para ejecutar al arrancar la app.

Detalles clave incluidos en este bloque:
Soporte para múltiples periodos sin abrir la app: Si un gasto es semanal o mensual y pasas 2 meses sin abrir la app, el bucle while (fechaIteracion <= hoy) genera todos los movimientos atrasados con su fecha real correspondiente (proxima_fecha de cada ciclo), no con la fecha de hoy.

Cálculo seguro de fechas (sin desbordamiento de meses): Evita el bug típico de JavaScript donde sumar 1 mes al 31 de enero salta al 3 de marzo en lugar del 28 de febrero.

Transacción atómica: Inserta los movimientos pendientes (estado = 'pendiente' o 'pagado' según prefieras, lo dejo por defecto en 'pendiente' para que puedas revisarlos/confirmarlos, o configurable) y actualiza proxima_fecha dentro de withTransactionAsync.

src/services/recurrentesService.ts
TypeScript
import { getDatabase } from '../db/database';
import { Recurrente } from '../models';

export type FrecuenciaRecurrente =
  | 'diaria'
  | 'semanal'
  | 'quincenal'
  | 'mensual'
  | 'bimestral'
  | 'trimestral'
  | 'semestral'
  | 'anual';

export interface RecurrenteDetallado extends Recurrente {
  cuenta_nombre: string;
  categoria_nombre?: string | null;
  categoria_icono?: string | null;
  categoria_color?: string | null;
}

export interface ResultadoProcesamientoRecurrentes {
  reglasProcesadas: number;
  movimientosGenerados: number;
}

// ============================================================================
// HELPERS DE FECHA (YYYY-MM-DD en hora local, sin desfases UTC)
// ============================================================================

function obtenerHoyLocal(): string {
  const ahora = new Date();
  const y = ahora.getFullYear();
  const m = String(ahora.getMonth() + 1).padStart(2, '0');
  const d = String(ahora.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**

- Calcula la siguiente fecha YYYY-MM-DD evitando desbordamientos de fin de mes
- (ej. 31 enero + 1 mes -> 28/29 febrero en lugar de marzo).
 */
function calcularSiguienteFecha(fechaStr: string, frecuencia: string): string {
  const [anioStr, mesStr, diaStr] = fechaStr.split('-');
  let anio = parseInt(anioStr, 10);
  let mes = parseInt(mesStr, 10) - 1; // 0-indexed
  const diaOriginal = parseInt(diaStr, 10);

  const sumarMeses = (cantidad: number) => {
    const totalMeses = mes + cantidad;
    const nuevoAnio = anio + Math.floor(totalMeses / 12);
    const nuevoMes = ((totalMeses % 12) + 12) % 12;
    // Último día del mes destino
    const ultimoDiaMes = new Date(nuevoAnio, nuevoMes + 1, 0).getDate();
    const diaAjustado = Math.min(diaOriginal, ultimoDiaMes);
    return `${nuevoAnio}-${String(nuevoMes + 1).padStart(2, '0')}-${String(diaAjustado).padStart(2, '0')}`;
  };

  const sumarDias = (dias: number) => {
    const fecha = new Date(anio, mes, diaOriginal + dias);
    const y = fecha.getFullYear();
    const m = String(fecha.getMonth() + 1).padStart(2, '0');
    const d = String(fecha.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  switch (frecuencia.toLowerCase()) {
    case 'diaria':
      return sumarDias(1);
    case 'semanal':
      return sumarDias(7);
    case 'quincenal':
      return sumarDias(15);
    case 'mensual':
      return sumarMeses(1);
    case 'bimestral':
      return sumarMeses(2);
    case 'trimestral':
      return sumarMeses(3);
    case 'semestral':
      return sumarMeses(6);
    case 'anual':
      return sumarMeses(12);
    default:
      // Fallback seguro a mensual si llega un valor no estándar
      return sumarMeses(1);
  }
}

// ============================================================================
// SERVICIO DE RECURRENTES
// ============================================================================

export const recurrentesService = {
  async listar(soloActivas: boolean = false): Promise<RecurrenteDetallado[]> {
    const db = await getDatabase();
    const where = soloActivas ? 'WHERE r.activa = 1' : '';

    return await db.getAllAsync<RecurrenteDetallado>(
      `SELECT
        r.*,
        c.nombre AS cuenta_nombre,
        cat.nombre AS categoria_nombre,
        cat.icono AS categoria_icono,
        cat.color AS categoria_color
      FROM recurrentes r
      INNER JOIN cuentas c ON r.cuenta_id = c.id
      LEFT JOIN categorias cat ON r.categoria_id = cat.id
      ${where}
      ORDER BY r.activa DESC, r.proxima_fecha ASC`
    );
  },

  async crear(data: Omit<Recurrente, 'id'>): Promise<number> {
    const db = await getDatabase();
    const result = await db.runAsync(
      `INSERT INTO recurrentes (
        tipo, importe, cuenta_id, categoria_id, frecuencia, proxima_fecha, activa
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        data.tipo,
        Math.abs(data.importe),
        data.cuenta_id,
        data.categoria_id ?? null,
        data.frecuencia,
        data.proxima_fecha,
        data.activa ?? 1,
      ]
    );
    return result.lastInsertRowId;
  },

  async actualizar(id: number, data: Partial<Omit<Recurrente, 'id'>>): Promise<void> {
    const db = await getDatabase();
    const campos: string[] = [];
    const valores: any[] = [];

    if (data.tipo !== undefined) {
      campos.push('tipo = ?');
      valores.push(data.tipo);
    }
    if (data.importe !== undefined) {
      campos.push('importe = ?');
      valores.push(Math.abs(data.importe));
    }
    if (data.cuenta_id !== undefined) {
      campos.push('cuenta_id = ?');
      valores.push(data.cuenta_id);
    }
    if (data.categoria_id !== undefined) {
      campos.push('categoria_id = ?');
      valores.push(data.categoria_id);
    }
    if (data.frecuencia !== undefined) {
      campos.push('frecuencia = ?');
      valores.push(data.frecuencia);
    }
    if (data.proxima_fecha !== undefined) {
      campos.push('proxima_fecha = ?');
      valores.push(data.proxima_fecha);
    }
    if (data.activa !== undefined) {
      campos.push('activa = ?');
      valores.push(data.activa);
    }

    if (campos.length === 0) return;
    valores.push(id);

    await db.runAsync(`UPDATE recurrentes SET ${campos.join(', ')} WHERE id = ?`, valores);
  },

  async alternarActiva(id: number): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      'UPDATE recurrentes SET activa = CASE WHEN activa = 1 THEN 0 ELSE 1 END WHERE id = ?',
      [id]
    );
  },

  async eliminar(id: number): Promise<void> {
    const db = await getDatabase();
    await db.withTransactionAsync(async () => {
      // Desvincular movimientos históricos para conservar el registro sin romper FK
      await db.runAsync('UPDATE movimientos SET recurrente_id = NULL WHERE recurrente_id = ?', [id]);
      await db.runAsync('DELETE FROM recurrentes WHERE id = ?', [id]);
    });
  },

  /**

- Comprueba al abrir la app todas las reglas activas cuya proxima_fecha <= hoy,
- genera los movimientos correspondientes y avanza proxima_fecha hasta el futuro.
-
- @param estadoPorDefecto 'pendiente' (para confirmar el cargo en banco) o 'pagado'
   */
  async procesarVencidos(
    estadoPorDefecto: 'pendiente' | 'pagado' = 'pendiente'
  ): Promise<ResultadoProcesamientoRecurrentes> {
    const db = await getDatabase();
    const hoy = obtenerHoyLocal();

    const vencidas = await db.getAllAsync<Recurrente & { categoria_nombre?: string | null }>(
      `SELECT r.*, cat.nombre AS categoria_nombre
       FROM recurrentes r
       LEFT JOIN categorias cat ON r.categoria_id = cat.id
       WHERE r.activa = 1 AND r.proxima_fecha <= ?`,
      [hoy]
    );

    if (vencidas.length === 0) {
      return { reglasProcesadas: 0, movimientosGenerados: 0 };
    }

    let movimientosGenerados = 0;

    await db.withTransactionAsync(async () => {
      for (const regla of vencidas) {
        let fechaIteracion = regla.proxima_fecha;
        let iteracionesSeguridad = 0;
        const MAX_ITERACIONES = 365; // Evita bucles infinitos ante datos corruptos

        while (fechaIteracion <= hoy && iteracionesSeguridad < MAX_ITERACIONES) {
          const notaAuto = regla.categoria_nombre
            ? `Recurrente: ${regla.categoria_nombre}`
            : 'Movimiento recurrente';

          await db.runAsync(
            `INSERT INTO movimientos (
              tipo, importe, fecha, hora, estado,
              cuenta_id, cuenta_destino_id, categoria_id, lugar_id, nota, recurrente_id
            ) VALUES (?, ?, ?, NULL, ?, ?, NULL, ?, NULL, ?, ?)`,
            [
              regla.tipo,
              regla.importe,
              fechaIteracion,
              estadoPorDefecto,
              regla.cuenta_id,
              regla.categoria_id ?? null,
              notaAuto,
              regla.id,
            ]
          );

          movimientosGenerados++;
          fechaIteracion = calcularSiguienteFecha(fechaIteracion, regla.frecuencia);
          iteracionesSeguridad++;
        }

        // Guardar la próxima fecha futura en la regla
        await db.runAsync('UPDATE recurrentes SET proxima_fecha = ? WHERE id = ?', [
          fechaIteracion,
          regla.id,
        ]);
      }
    });

    return {
      reglasProcesadas: vencidas.length,
      movimientosGenerados,
    };
  },
};
¿Confirmas que cerremos la Sesión 2 con el Bloque 4 (src/services/exportService.ts) para exportar el archivo .db completo hacia Metabase y los .csv filtrados por rango de fechas (semanal, mensual o histórico)?

Si

Vamos con el Bloque 4 (src/services/exportService.ts) para completar la capa de servicios.

Detalles clave incluidos en este bloque:
Exportación .db íntegra para Metabase (exportarBaseDeDatos):

Ejecuta PRAGMA wal_checkpoint(FULL) antes de copiar el fichero para volcar cualquier transacción pendiente del diario WAL (-wal) dentro del archivo .db principal y evitar que Metabase abra una copia desactualizada.

Copia el archivo desde FileSystem.documentDirectory + 'SQLite/<nombre_db>' hacia cacheDirectory con marca de tiempo (gastos_backup_YYYY-MM-DD.db) y abre la hoja nativa de compartir (Sharing.shareAsync) en Android e iOS.

Exportación .csv limpia y compatible con Excel/Metabase (exportarCSV):

Soporta rangos rápidos (semanal, mensual, historico o rango personalizado fechaDesde/fechaHasta).

Incluye BOM UTF-8 (\uFEFF) para que tildes y eñes se abran bien en Excel si lo revisas en Windows, además de escapar comillas dobles, comas y saltos de línea según RFC 4180.

Concatena las etiquetas de cada movimiento en una columna etiquetas separada por | (ej. ocio|vinoteca) para evitar filas duplicadas por JOIN al analizar en CSV.

src/services/exportService.ts
TypeScript
import *as FileSystem from 'expo-file-system';
import* as Sharing from 'expo-sharing';
import { getDatabase, DB_NAME } from '../db/database'; // Asegúrate de exportar DB_NAME (ej. 'gastos.db') en database.ts

export type RangoExportacionCSV = 'semanal' | 'mensual' | 'historico' | 'personalizado';

export interface OpcionesExportacionCSV {
  rango: RangoExportacionCSV;
  fechaDesde?: string; // Requerido si rango === 'personalizado' (YYYY-MM-DD)
  fechaHasta?: string; // Requerido si rango === 'personalizado' (YYYY-MM-DD)
  separador?: ',' | ';'; // ',' estándar para Metabase/Python, ';' cómodo para Excel en español
}

interface FilaCSV {
  id: number;
  fecha: string;
  hora: string | null;
  tipo: string;
  estado: string;
  importe: number;
  cuenta: string;
  cuenta_destino: string | null;
  categoria_padre: string | null;
  categoria: string | null;
  lugar: string | null;
  etiquetas: string | null;
  nota: string | null;
}

// ============================================================================
// HELPERS DE FECHA Y FORMATEO CSV
// ============================================================================

function formatearFechaLocal(fecha: Date): string {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function calcularRangoFechas(opciones: OpcionesExportacionCSV): {
  desde?: string;
  hasta?: string;
  sufijoArchivo: string;
} {
  const hoy = new Date();
  const hoyStr = formatearFechaLocal(hoy);

  switch (opciones.rango) {
    case 'semanal': {
      // Últimos 7 días (incluyendo hoy)
      const hace7Dias = new Date(hoy);
      hace7Dias.setDate(hoy.getDate() - 6);
      const desde = formatearFechaLocal(hace7Dias);
      return { desde, hasta: hoyStr, sufijoArchivo: `semanal_${desde}_a_${hoyStr}` };
    }
    case 'mensual': {
      // Mes natural actual (del día 1 hasta hoy)
      const primerDiaMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
      const desde = formatearFechaLocal(primerDiaMes);
      return { desde, hasta: hoyStr, sufijoArchivo: `mensual_${hoyStr.slice(0, 7)}` };
    }
    case 'personalizado': {
      const desde = opciones.fechaDesde;
      const hasta = opciones.fechaHasta;
      const sufijo = `${desde || 'inicio'}_a_${hasta || hoyStr}`;
      return { desde, hasta, sufijoArchivo: sufijo };
    }
    case 'historico':
    default:
      return { sufijoArchivo: `historico_${hoyStr}` };
  }
}

/**

- Escapa valores de celda según RFC 4180 para evitar roturas de columnas.
 */
function escaparCeldaCSV(valor: string | number | null | undefined, separador: string): string {
  if (valor === null || valor === undefined) return '';
  const str = String(valor);
  const requiereComillas =
    str.includes(separador) || str.includes('"') || str.includes('\n') || str.includes('\r');

  if (requiereComillas) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// ============================================================================
// SERVICIO DE EXPORTACIÓN
// ============================================================================

export const exportService = {
  /**

- Exporta el archivo SQLite (.db) completo listo para importar en Metabase.
- Fuerza un WAL checkpoint previo para garantizar que todos los datos recientes
- estén consolidados dentro del archivo principal.
   */
  async exportarBaseDeDatos(nombreDb: string = DB_NAME || 'gastos.db'): Promise<void> {
    const disponible = await Sharing.isAvailableAsync();
    if (!disponible) {
      throw new Error('La función de compartir archivos no está disponible en este dispositivo.');
    }

    const db = await getDatabase();

    // Consolidar transacciones pendientes del journal WAL en el archivo .db principal
    await db.execAsync('PRAGMA wal_checkpoint(FULL);');

    const rutaOrigen = `${FileSystem.documentDirectory}SQLite/${nombreDb}`;
    const infoOrigen = await FileSystem.getInfoAsync(rutaOrigen);

    if (!infoOrigen.exists) {
      throw new Error(`No se encontró el archivo de base de datos en: ${rutaOrigen}`);
    }

    const fechaHoy = formatearFechaLocal(new Date());
    const nombreExportacion = `gastos_metabase_${fechaHoy}.db`;
    const rutaDestino = `${FileSystem.cacheDirectory}${nombreExportacion}`;

    // Limpiar copia previa en caché si existe
    const infoDestino = await FileSystem.getInfoAsync(rutaDestino);
    if (infoDestino.exists) {
      await FileSystem.deleteAsync(rutaDestino, { idempotent: true });
    }

    await FileSystem.copyAsync({
      from: rutaOrigen,
      to: rutaDestino,
    });

    await Sharing.shareAsync(rutaDestino, {
      mimeType: 'application/x-sqlite3',
      dialogTitle: 'Exportar base de datos SQLite para Metabase',
      UTI: 'public.database', // Identificador iOS
    });
  },

  /**

- Exporta los movimientos enriquecidos (con nombres de cuenta, categoría, lugar y etiquetas)
- a un archivo .csv filtrado por rango de fechas.
   */
  async exportarCSV(opciones: OpcionesExportacionCSV): Promise<{ totalFilas: number }> {
    const disponible = await Sharing.isAvailableAsync();
    if (!disponible) {
      throw new Error('La función de compartir archivos no está disponible en este dispositivo.');
    }

    const db = await getDatabase();
    const separador = opciones.separador ?? ',';
    const { desde, hasta, sufijoArchivo } = calcularRangoFechas(opciones);

    const condiciones: string[] = [];
    const params: any[] = [];

    if (desde) {
      condiciones.push('m.fecha >= ?');
      params.push(desde);
    }
    if (hasta) {
      condiciones.push('m.fecha <= ?');
      params.push(hasta);
    }

    const whereClause = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';

    const sql = `
      SELECT
        m.id,
        m.fecha,
        m.hora,
        m.tipo,
        m.estado,
        m.importe,
        c.nombre AS cuenta,
        cd.nombre AS cuenta_destino,
        cat_padre.nombre AS categoria_padre,
        cat.nombre AS categoria,
        l.nombre AS lugar,
        GROUP_CONCAT(e.nombre, '|') AS etiquetas,
        m.nota
      FROM movimientos m
      INNER JOIN cuentas c ON m.cuenta_id = c.id
      LEFT JOIN cuentas cd ON m.cuenta_destino_id = cd.id
      LEFT JOIN categorias cat ON m.categoria_id = cat.id
      LEFT JOIN categorias cat_padre ON cat.padre_id = cat_padre.id
      LEFT JOIN lugares l ON m.lugar_id = l.id
      LEFT JOIN movimiento_etiquetas me ON m.id = me.movimiento_id
      LEFT JOIN etiquetas e ON me.etiqueta_id = e.id
      ${whereClause}
      GROUP BY m.id
      ORDER BY m.fecha DESC, COALESCE(m.hora, '00:00') DESC, m.id DESC
    `;

    const filas = await db.getAllAsync<FilaCSV>(sql, params);

    const cabeceras = [
      'id',
      'fecha',
      'hora',
      'tipo',
      'estado',
      'importe',
      'cuenta',
      'cuenta_destino',
      'categoria_padre',
      'categoria',
      'lugar',
      'etiquetas',
      'nota',
    ];

    const lineas: string[] = [cabeceras.join(separador)];

    for (const f of filas) {
      const filaFormateada = [
        escaparCeldaCSV(f.id, separador),
        escaparCeldaCSV(f.fecha, separador),
        escaparCeldaCSV(f.hora, separador),
        escaparCeldaCSV(f.tipo, separador),
        escaparCeldaCSV(f.estado, separador),
        escaparCeldaCSV(f.importe.toFixed(2), separador),
        escaparCeldaCSV(f.cuenta, separador),
        escaparCeldaCSV(f.cuenta_destino, separador),
        escaparCeldaCSV(f.categoria_padre, separador),
        escaparCeldaCSV(f.categoria, separador),
        escaparCeldaCSV(f.lugar, separador),
        escaparCeldaCSV(f.etiquetas, separador),
        escaparCeldaCSV(f.nota, separador),
      ];
      lineas.push(filaFormateada.join(separador));
    }

    // \uFEFF (UTF-8 BOM) asegura que Excel reconozca tildes y caracteres especiales
    const contenidoCSV = '\uFEFF' + lineas.join('\n');
    const nombreArchivo = `movimientos_${sufijoArchivo}.csv`;
    const rutaArchivo = `${FileSystem.cacheDirectory}${nombreArchivo}`;

    await FileSystem.writeAsStringAsync(rutaArchivo, contenidoCSV, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    await Sharing.shareAsync(rutaArchivo, {
      mimeType: 'text/csv',
      dialogTitle: 'Exportar movimientos en CSV',
      UTI: 'public.comma-separated-values-text',
    });

    return { totalFilas: filas.length };
  },
};
Resumen de la Sesión 2 completada
Ya tienes toda la capa de servicios lista en src/services/:

catalogosService.ts (Cuentas, Categorías jerárquicas, Lugares con favoritos arriba y Etiquetas).

movimientosService.ts (CRUD transaccional, filtros multicriterio por lugar/fecha/categoría/etiquetas y cálculo de saldos pagado vs pendiente).

recurrentesService.ts (Gestión de periodicidades y motor de generación automática al arranque).

exportService.ts (Exportación .db con checkpoint WAL para Metabase y .csv por rangos).

Nota rápida de integración: Verifica en src/db/database.ts (o schema.ts) que exportes getDatabase y la constante DB_NAME con el nombre exacto de tu fichero SQLite (por ejemplo, export const DB_NAME = 'gastos.db';).

¿Quieres que pasemos a la Sesión 3 (construcción de componentes base y pantallas en app/), o prefieres revisar antes un archivo índice src/services/index.ts y un seed inicial de categorías/cuentas por defecto?

Si

Para dejar la capa de datos y servicios cerrada antes de tocar las pantallas en app/, aquí tienes el archivo barril src/services/index.ts y el seed inicial src/db/seed.ts (idempotente, se ejecuta solo si la base de datos está vacía) con cuentas y categorías base listas para usar.

1. src/services/index.ts
TypeScript
export {
  cuentasService,
  categoriasService,
  lugaresService,
  etiquetasService,
} from './catalogosService';

export {
  movimientosService,
  type MovimientoInput,
  type MovimientoDetallado,
  type FiltrosMovimiento,
  type ResumenFiltrado,
  type SaldoCuenta,
} from './movimientosService';

export {
  recurrentesService,
  type FrecuenciaRecurrente,
  type RecurrenteDetallado,
  type ResultadoProcesamientoRecurrentes,
} from './recurrentesService';

export {
  exportService,
  type RangoExportacionCSV,
  type OpcionesExportacionCSV,
} from './exportService';
2. src/db/seed.ts
Este módulo comprueba si ya existen cuentas en cuentas. Si hay 0 registros, inserta en una única transacción una configuración inicial práctica (Efectivo, Cuenta Corriente, Tarjeta) y las categorías principales con sus subcategorías habituales (incluida hostelería/vinotecas para tus sitios de confianza).

TypeScript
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
Plan propuesto para la Sesión 3 (Interfaz gráfica en app/ y src/components/)
Para avanzar bloque a bloque manteniendo la misma dinámica, te propongo estructurar la Sesión 3 en 4 bloques:

Bloque 1 — Arranque y Tema (app/_layout.tsx + src/theme/colors.ts): Inicialización de SQLite, ejecución de ejecutarSeedInicial() y recurrentesService.procesarVencidos() al abrir la app, configuración de pestañas (Inicio, Historial, Ajustes) y paleta de colores (modo oscuro/claro con acentos Emerald y Pomerade).

Bloque 2 — Pantalla Principal (app/(tabs)/index.tsx): Tarjetas de saldos reales vs pendientes por cuenta, resumen rápido del mes actual, últimos movimientos y botón flotante (+) hacia app/nuevo.tsx.

Bloque 3 — Formulario de Nuevo / Editar Movimiento (app/nuevo.tsx): Selector de tipo (Gasto, Ingreso, Transferencia), teclado numérico limpio, selector de cuenta, categoría/subcategoría, selector/creación rápida de Lugar (sitio de confianza) con favoritos arriba, chips de etiquetas y estado (Pagado / Pendiente).

Bloque 4 — Historial con Filtros Avanzados y Ajustes (app/(tabs)/historial.tsx y app/(tabs)/ajustes.tsx): Buscador multicriterio (incluyendo filtro por lugar con contador de visitas y gasto acumulado), gestión de catálogos/recurrentes y botones de exportación .db y .csv.

¿Confirmas que empecemos la Sesión 3 con el Bloque 1 (src/theme/colors.ts y app/_layout.tsx)?

Su

Asumo que ese "Su" es un "Sí" con errata de teclado, así que arrancamos con el Bloque 1 de la Sesión 3: tema visual y arranque de la aplicación (src/theme/colors.ts, app/_layout.tsx y app/(tabs)/_layout.tsx).

Detalles clave incluidos en este bloque:
Paleta de colores (src/theme/colors.ts): Define una interfaz limpia en modo oscuro (ideal para consulta rápida en movilidad y ahorro de batería) con los acentos Emerald (#50C878) para ingresos, estados confirmados y acciones principales, y Pomerade (#C0392B) para gastos, alertas y saldos negativos.

Secuencia de arranque garantizada (app/_layout.tsx): Antes de montar las pantallas de navegación, inicializa la base de datos (initDatabase() / getDatabase()), ejecuta ejecutarSeedInicial() si es la primera apertura y corre recurrentesService.procesarVencidos('pendiente'). Si se generan movimientos recurrentes vencidos, muestra una alerta discreta informándote cuántos se han añadido.

Navegación por pestañas (app/(tabs)/_layout.tsx): Configura las tres pestañas principales (Inicio, Historial, Ajustes) y registra app/nuevo.tsx como modal de presentación vertical para añadir o editar movimientos desde cualquier punto.

1. src/theme/colors.ts
TypeScript
export const Colors = {
  // Acentos principales
  emerald: '#50C878',
  emeraldDark: '#2E8B57',
  emeraldSoft: 'rgba(80, 200, 120, 0.14)',

  pomerade: '#C0392B',
  pomeradeDark: '#922B21',
  pomeradeSoft: 'rgba(192, 57, 43, 0.14)',

  // Estados y neutros
  amber: '#F59E0B',
  amberSoft: 'rgba(245, 158, 11, 0.14)',
  blue: '#3B82F6',
  blueSoft: 'rgba(59, 130, 246, 0.14)',

  // Superficies (Dark Theme por defecto)
  background: '#0F1115',
  surface: '#181B20',
  surfaceElevated: '#22262E',
  border: '#2A2F3A',

  // Tipografía
  textPrimary: '#F3F4F6',
  textSecondary: '#9CA3AF',
  textMuted: '#6B7280',
  textOnAccent: '#0B120E',
} as const;
2. app/_layout.tsx
TypeScript
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { getDatabase } from '../src/db/database';
import { ejecutarSeedInicial } from '../src/db/seed';
import { recurrentesService } from '../src/services';
import { Colors } from '../src/theme/colors';

export default function RootLayout() {
  const [listo, setListo] = useState(false);
  const [errorInit, setErrorInit] = useState<string | null>(null);

  useEffect(() => {
    let montado = true;

    async function inicializarApp() {
      try {
        // 1. Abrir/crear base de datos y tablas (si tu database.ts lo hace en getDatabase)
        await getDatabase();

        // 2. Cargar datos iniciales solo si es la primera ejecución
        await ejecutarSeedInicial();

        // 3. Procesar gastos/ingresos recurrentes vencidos hasta hoy
        const resultado = await recurrentesService.procesarVencidos('pendiente');

        if (montado) {
          setListo(true);

          if (resultado.movimientosGenerados > 0) {
            Alert.alert(
              'Movimientos recurrentes',
              `Se han generado ${resultado.movimientosGenerados} movimiento(s) periódico(s) pendiente(s) de revisión.`
            );
          }
        }
      } catch (err: any) {
        if (montado) {
          setErrorInit(err?.message ?? 'Error al inicializar la base de datos local.');
        }
      }
    }

    inicializarApp();

    return () => {
      montado = false;
    };
  }, []);

  if (errorInit) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar style="light" />
        <Text style={styles.errorTitle}>Error de base de datos</Text>
        <Text style={styles.errorText}>{errorInit}</Text>
      </View>
    );
  }

  if (!listo) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={Colors.emerald} />
        <Text style={styles.loadingText}>Cargando base de datos local...</Text>
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: Colors.surface },
          headerTintColor: Colors.textPrimary,
          headerTitleStyle: { fontWeight: '600' },
          contentStyle: { backgroundColor: Colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="nuevo"
          options={{
            title: 'Nuevo movimiento',
            presentation: 'modal',
          }}
        />
      </Stack>
    </>
  );
}

const styles = StyleSheet.create({
  centerContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    color: Colors.textSecondary,
    fontSize: 14,
  },
  errorTitle: {
    color: Colors.pomerade,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  errorText: {
    color: Colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
});
3. app/(tabs)/_layout.tsx
TypeScript
import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../src/theme/colors';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: {
          backgroundColor: Colors.surface,
          borderBottomColor: Colors.border,
          borderBottomWidth: 1,
        },
        headerTintColor: Colors.textPrimary,
        headerTitleStyle: {
          fontWeight: '700',
          fontSize: 18,
        },
        tabBarStyle: {
          backgroundColor: Colors.surface,
          borderTopColor: Colors.border,
          borderTopWidth: 1,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: Colors.emerald,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Inicio',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="wallet-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="historial"
        options={{
          title: 'Historial',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="list-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="ajustes"
        options={{
          title: 'Ajustes',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="options-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
¿Confirmas que avancemos al Bloque 2 de la Sesión 3: la pantalla principal (app/(tabs)/index.tsx) junto con el componente reutilizable de fila de movimiento (src/components/MovimientoItem.tsx)?

Si

Vamos con el Bloque 2 de la Sesión 3: el componente visual reutilizable para filas de movimientos (src/components/MovimientoItem.tsx) y la pantalla principal (app/(tabs)/index.tsx).

Detalles clave incluidos en este bloque:
src/components/MovimientoItem.tsx: Muestra icono y color de categoría (o icono de transferencia), nombre de categoría/cuenta, lugar (con pin si tiene sitio de confianza asociado), fecha/hora, chips de etiquetas y distintivo visual si el movimiento está Pendiente (con pulsación rápida opcional para marcarlo como pagado o pulsación normal para editarlo en app/nuevo.tsx).

app/(tabs)/index.tsx:

Patrimonio total y tarjetas horizontales por cuenta: Muestra el saldo real (pagado) en grande y, si existen movimientos pendientes en esa cuenta, el saldo proyectado debajo.

Balance del mes actual: Ingresos (Emerald), Gastos (Pomerade) y Balance neto del mes en curso.

Últimos movimientos con actualización automática cada vez que la pantalla recupera el foco (useFocusEffect) y botón flotante (+) hacia app/nuevo.tsx.

1. src/components/MovimientoItem.tsx
TypeScript
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MovimientoDetallado } from '../services';
import { Colors } from '../theme/colors';

interface MovimientoItemProps {
  movimiento: MovimientoDetallado;
  onPress?: (movimiento: MovimientoDetallado) => void;
  onLongPress?: (movimiento: MovimientoDetallado) => void;
}

export function MovimientoItem({ movimiento, onPress, onLongPress }: MovimientoItemProps) {
  const esGasto = movimiento.tipo === 'gasto';
  const esIngreso = movimiento.tipo === 'ingreso';
  const esTransferencia = movimiento.tipo === 'transferencia';
  const esPendiente = movimiento.estado === 'pendiente';

  const colorImporte = esIngreso
    ? Colors.emerald
    : esGasto
    ? Colors.pomerade
    : Colors.blue;

  const prefijoImporte = esIngreso ? '+' : esGasto ? '-' : '';

  const tituloPrincipal = esTransferencia
    ? `Transferencia -> ${movimiento.cuenta_destino_nombre ?? 'Destino'}`
    : movimiento.categoria_nombre ?? 'Sin categoría';

  const iconoNombre = esTransferencia
    ? 'swap-horizontal-outline'
    : ((movimiento.categoria_icono as any) || 'receipt-outline');

  const colorIcono = esTransferencia
    ? Colors.blue
    : movimiento.categoria_color || Colors.textSecondary;

  return (
    <Pressable
      onPress={() => onPress?.(movimiento)}
      onLongPress={() => onLongPress?.(movimiento)}
      style={({ pressed }) => [
        styles.container,
        esPendiente && styles.containerPendiente,
        pressed && styles.pressed,
      ]}
    >
      {/*Icono de categoría / transferencia*/}
      <View style={[styles.iconBox, { backgroundColor: `${colorIcono}20` }]}>
        <Ionicons name={iconoNombre} size={20} color={colorIcono} />
      </View>

      {/* Información central */}
      <View style={styles.infoContainer}>
        <View style={styles.topRow}>
          <Text style={styles.titulo} numberOfLines={1}>
            {tituloPrincipal}
          </Text>
          {esPendiente && (
            <View style={styles.badgePendiente}>
              <Text style={styles.badgePendienteText}>Pendiente</Text>
            </View>
          )}
        </View>

        {/* Subtítulo: Cuenta + Lugar */}
        <View style={styles.metaRow}>
          <Text style={styles.metaText} numberOfLines={1}>
            {movimiento.cuenta_nombre}
            {movimiento.lugar_nombre ? ` · 📍 ${movimiento.lugar_nombre}` : ''}
          </Text>
        </View>

        {/* Nota opcional */}
        {movimiento.nota ? (
          <Text style={styles.notaText} numberOfLines={1}>
            {movimiento.nota}
          </Text>
        ) : null}

        {/* Fecha + Etiquetas */}
        <View style={styles.bottomRow}>
          <Text style={styles.fechaText}>
            {movimiento.fecha}
            {movimiento.hora ? ` · ${movimiento.hora}` : ''}
          </Text>

          {movimiento.etiquetas.length > 0 && (
            <View style={styles.tagsRow}>
              {movimiento.etiquetas.slice(0, 2).map((tag) => (
                <View key={tag.id} style={styles.tagChip}>
                  <Text style={styles.tagText}>#{tag.nombre}</Text>
                </View>
              ))}
              {movimiento.etiquetas.length > 2 && (
                <Text style={styles.tagMore}>+{movimiento.etiquetas.length - 2}</Text>
              )}
            </View>
          )}
        </View>
      </View>

      {/* Importe */}
      <View style={styles.importeContainer}>
        <Text style={[styles.importeText, { color: colorImporte }]}>
          {prefijoImporte}
          {movimiento.importe.toFixed(2)} €
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  containerPendiente: {
    borderColor: Colors.amber,
    borderStyle: 'dashed',
  },
  pressed: {
    opacity: 0.78,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  infoContainer: {
    flex: 1,
    marginRight: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  titulo: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
  },
  badgePendiente: {
    backgroundColor: Colors.amberSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgePendienteText: {
    color: Colors.amber,
    fontSize: 10,
    fontWeight: '700',
  },
  metaRow: {
    marginTop: 2,
  },
  metaText: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  notaText: {
    color: Colors.textMuted,
    fontSize: 12,
    fontStyle: 'italic',
    marginTop: 2,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 5,
    gap: 6,
  },
  fechaText: {
    color: Colors.textMuted,
    fontSize: 11,
  },
  tagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  tagChip: {
    backgroundColor: Colors.surfaceElevated,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  tagText: {
    color: Colors.textSecondary,
    fontSize: 10,
  },
  tagMore: {
    color: Colors.textMuted,
    fontSize: 10,
  },
  importeContainer: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  importeText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
2. app/(tabs)/index.tsx
TypeScript
import React, { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  movimientosService,
  MovimientoDetallado,
  ResumenFiltrado,
  SaldoCuenta,
} from '../../src/services';
import { MovimientoItem } from '../../src/components/MovimientoItem';
import { Colors } from '../../src/theme/colors';

function obtenerRangoMesActual(): { desde: string; hasta: string } {
  const hoy = new Date();
  const y = hoy.getFullYear();
  const m = String(hoy.getMonth() + 1).padStart(2, '0');
  const ultimoDia = new Date(y, hoy.getMonth() + 1, 0).getDate();
  return {
    desde: `${y}-${m}-01`,
    hasta: `${y}-${m}-${String(ultimoDia).padStart(2, '0')}`,
  };
}

export default function InicioScreen() {
  const router = useRouter();
  const [saldos, setSaldos] = useState<SaldoCuenta[]>([]);
  const [resumenMes, setResumenMes] = useState<ResumenFiltrado>({
    totalRegistros: 0,
    totalGastos: 0,
    totalIngresos: 0,
    balanceNeto: 0,
  });
  const [ultimosMovimientos, setUltimosMovimientos] = useState<MovimientoDetallado[]>([]);
  const [refrescando, setRefrescando] = useState(false);

  const cargarDatos = useCallback(async () => {
    try {
      const { desde, hasta } = obtenerRangoMesActual();

      const [saldosData, resumenData, recientesData] = await Promise.all([
        movimientosService.obtenerSaldosCuentas(true),
        movimientosService.obtenerResumenFiltrado({
          fechaDesde: desde,
          fechaHasta: hasta,
          estado: 'pagado',
        }),
        movimientosService.listar({ limite: 15 }),
      ]);

      setSaldos(saldosData);
      setResumenMes(resumenData);
      setUltimosMovimientos(recientesData);
    } catch (error) {
      console.error('Error cargando pantalla Inicio:', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargarDatos();
    }, [cargarDatos])
  );

  const onRefresh = async () => {
    setRefrescando(true);
    await cargarDatos();
    setRefrescando(false);
  };

  const handleEditarMovimiento = (mov: MovimientoDetallado) => {
    router.push({
      pathname: '/nuevo',
      params: { id: String(mov.id) },
    });
  };

  const handleAccionRapida = (mov: MovimientoDetallado) => {
    const nuevoEstado = mov.estado === 'pendiente' ? 'pagado' : 'pendiente';
    Alert.alert(
      'Cambiar estado',
      `¿Marcar este movimiento como "${nuevoEstado}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Confirmar',
          onPress: async () => {
            await movimientosService.cambiarEstado(mov.id, nuevoEstado);
            await cargarDatos();
          },
        },
      ]
    );
  };

  const saldoTotalActual = saldos.reduce((acc, c) => acc + c.saldo_actual, 0);
  const saldoTotalProyectado = saldos.reduce((acc, c) => acc + c.saldo_proyectado, 0);
  const hayPendientesGlobales = Math.abs(saldoTotalProyectado - saldoTotalActual) > 0.009;

  return (
    <View style={styles.screen}>
      <FlatList
        data={ultimosMovimientos}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={onRefresh}
            tintColor={Colors.emerald}
          />
        }
        ListHeaderComponent={
          <>
            {/*Cabecera de Patrimonio Total*/}
            <View style={styles.heroCard}>
              <Text style={styles.heroLabel}>Saldo real disponible</Text>
              <Text
                style={[
                  styles.heroAmount,
                  { color: saldoTotalActual >= 0 ? Colors.textPrimary : Colors.pomerade },
                ]}
              >
                {saldoTotalActual.toFixed(2)} €
              </Text>

              {hayPendientesGlobales && (
                <Text style={styles.heroProjected}>
                  Proyectado (con pendientes): {saldoTotalProyectado.toFixed(2)} €
                </Text>
              )}
            </View>

            {/* Carrusel horizontal de cuentas */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.cuentasScroll}
            >
              {saldos.map((cuenta) => {
                const tienePendiente = Math.abs(cuenta.total_pendiente) > 0.009;
                return (
                  <View key={cuenta.cuenta_id} style={styles.cuentaCard}>
                    <Text style={styles.cuentaNombre} numberOfLines={1}>
                      {cuenta.nombre}
                    </Text>
                    <Text
                      style={[
                        styles.cuentaSaldo,
                        { color: cuenta.saldo_actual >= 0 ? Colors.emerald : Colors.pomerade },
                      ]}
                    >
                      {cuenta.saldo_actual.toFixed(2)} €
                    </Text>
                    {tienePendiente ? (
                      <Text style={styles.cuentaPendiente}>
                        Proy: {cuenta.saldo_proyectado.toFixed(2)} €
                      </Text>
                    ) : (
                      <Text style={styles.cuentaTipo}>{cuenta.tipo}</Text>
                    )}
                  </View>
                );
              })}
            </ScrollView>

            {/* Resumen del mes actual */}
            <View style={styles.resumenMesCard}>
              <Text style={styles.sectionTitle}>Este mes (confirmado)</Text>
              <View style={styles.resumenGrid}>
                <View style={styles.resumenCol}>
                  <Text style={styles.resumenLabel}>Ingresos</Text>
                  <Text style={[styles.resumenValue, { color: Colors.emerald }]}>
                    +{resumenMes.totalIngresos.toFixed(2)} €
                  </Text>
                </View>

                <View style={styles.resumenDivider} />

                <View style={styles.resumenCol}>
                  <Text style={styles.resumenLabel}>Gastos</Text>
                  <Text style={[styles.resumenValue, { color: Colors.pomerade }]}>
                    -{resumenMes.totalGastos.toFixed(2)} €
                  </Text>
                </View>

                <View style={styles.resumenDivider} />

                <View style={styles.resumenCol}>
                  <Text style={styles.resumenLabel}>Balance</Text>
                  <Text
                    style={[
                      styles.resumenValue,
                      {
                        color:
                          resumenMes.balanceNeto >= 0 ? Colors.emerald : Colors.pomerade,
                      },
                    ]}
                  >
                    {resumenMes.balanceNeto >= 0 ? '+' : ''}
                    {resumenMes.balanceNeto.toFixed(2)} €
                  </Text>
                </View>
              </View>
            </View>

            {/* Título lista reciente */}
            <View style={styles.recientesHeader}>
              <Text style={styles.sectionTitle}>Últimos movimientos</Text>
              <Pressable onPress={() => router.push('/(tabs)/historial')}>
                <Text style={styles.verTodoLink}>Ver todo</Text>
              </Pressable>
            </View>
          </>
        }
        renderItem={({ item }) => (
          <MovimientoItem
            movimiento={item}
            onPress={handleEditarMovimiento}
            onLongPress={handleAccionRapida}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="receipt-outline" size={36} color={Colors.textMuted} />
            <Text style={styles.emptyText}>Aún no hay movimientos registrados.</Text>
            <Text style={styles.emptySubtext}>Pulsa el botón + para añadir el primero.</Text>
          </View>
        }
      />

      {/* Botón flotante (+) */}
      <Pressable
        onPress={() => router.push('/nuevo')}
        style={({ pressed }) => [styles.fab, pressed && { transform: [{ scale: 0.95 }] }]}
      >
        <Ionicons name="add" size={28} color={Colors.textOnAccent} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  listContent: {
    padding: 16,
    paddingBottom: 96,
  },
  heroCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 12,
  },
  heroLabel: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  heroAmount: {
    fontSize: 32,
    fontWeight: '800',
    marginTop: 4,
  },
  heroProjected: {
    color: Colors.amber,
    fontSize: 12,
    marginTop: 6,
    fontWeight: '600',
  },
  cuentasScroll: {
    gap: 10,
    paddingBottom: 14,
  },
  cuentaCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 12,
    minWidth: 140,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cuentaNombre: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  cuentaSaldo: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 4,
  },
  cuentaTipo: {
    color: Colors.textMuted,
    fontSize: 11,
    marginTop: 2,
    textTransform: 'capitalize',
  },
  cuentaPendiente: {
    color: Colors.amber,
    fontSize: 11,
    marginTop: 2,
  },
  resumenMesCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 18,
  },
  sectionTitle: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 10,
  },
  resumenGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resumenCol: {
    flex: 1,
    alignItems: 'center',
  },
  resumenDivider: {
    width: 1,
    height: 28,
    backgroundColor: Colors.border,
  },
  resumenLabel: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginBottom: 4,
  },
  resumenValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  recientesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  verTodoLink: {
    color: Colors.emerald,
    fontSize: 13,
    fontWeight: '600',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyText: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 10,
  },
  emptySubtext: {
    color: Colors.textSecondary,
    fontSize: 13,
    marginTop: 4,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Colors.emerald,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
  },
});
¿Confirmas que pasemos al Bloque 3 de la Sesión 3: la pantalla modal de creación y edición de movimientos (app/nuevo.tsx), con selector rápido de cuentas, categorías/subcategorías, sitios de confianza (favoritos arriba + alta rápida al vuelo) y etiquetas?

Si

Vamos con el Bloque 3 de la Sesión 3: la pantalla modal app/nuevo.tsx para crear, editar y eliminar movimientos.

Detalles clave incluidos en este bloque:
Soporte dual (Crear y Editar): Si recibe el parámetro id desde Inicio o Historial, precarga todos los campos del movimiento (incluido su array de etiquetas) y habilita el botón de Eliminar con confirmación.

Selector de Tipo (Gasto, Ingreso, Transferencia): Adapta dinámicamente el formulario; si eliges Transferencia, oculta categoría/lugar y muestra Cuenta Origen y Cuenta Destino evitando que selecciones la misma cuenta en ambas.

Sitios de confianza (lugares): Lista los lugares ordenados con los favoritos arriba (★), permite desmarcar o elegir uno con un toque y añade un botón + Nuevo sitio inline para registrar una vinoteca/restaurante/tienda al vuelo sin salir del formulario.

Etiquetas rápidas: Muestra tus etiquetas existentes como chips seleccionables y un campo + Nueva etiqueta que llama a etiquetasService.obtenerOCrear() al vuelo.

app/nuevo.tsx
TypeScript
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  categoriasService,
  cuentasService,
  etiquetasService,
  lugaresService,
  movimientosService,
} from '../src/services';
import { Categoria, Cuenta, Etiqueta, Lugar } from '../src/models';
import { Colors } from '../src/theme/colors';

type TipoMovimiento = 'gasto' | 'ingreso' | 'transferencia';

function obtenerFechaHoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function obtenerHoraActual(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function NuevoMovimientoScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const movimientoId = id ? Number(id) : null;
  const esEdicion = movimientoId !== null && !Number.isNaN(movimientoId);

  // Catálogos
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [lugares, setLugares] = useState<Lugar[]>([]);
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([]);

  // Campos del formulario
  const [tipo, setTipo] = useState<TipoMovimiento>('gasto');
  const [importeStr, setImporteStr] = useState('');
  const [fecha, setFecha] = useState(obtenerFechaHoy());
  const [hora, setHora] = useState(obtenerHoraActual());
  const [esPendiente, setEsPendiente] = useState(false);
  const [cuentaId, setCuentaId] = useState<number | null>(null);
  const [cuentaDestinoId, setCuentaDestinoId] = useState<number | null>(null);
  const [categoriaId, setCategoriaId] = useState<number | null>(null);
  const [lugarId, setLugarId] = useState<number | null>(null);
  const [etiquetasSeleccionadas, setEtiquetasSeleccionadas] = useState<number[]>([]);
  const [nota, setNota] = useState('');

  // Alta rápida de lugar y etiqueta
  const [creandoLugar, setCreandoLugar] = useState(false);
  const [nuevoLugarNombre, setNuevoLugarNombre] = useState('');
  const [nuevoLugarFavorito, setNuevoLugarFavorito] = useState(true);
  const [nuevaEtiquetaNombre, setNuevaEtiquetaNombre] = useState('');

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let activo = true;

    async function cargarTodo() {
      try {
        const [cuentasData, categoriasData, lugaresData, etiquetasData] = await Promise.all([
          cuentasService.listar(true),
          categoriasService.listar(),
          lugaresService.listar(),
          etiquetasService.listar(),
        ]);

        if (!activo) return;

        setCuentas(cuentasData);
        setCategorias(categoriasData);
        setLugares(lugaresData);
        setEtiquetas(etiquetasData);

        if (esEdicion && movimientoId) {
          // Buscar movimiento específico en el listado
          const lista = await movimientosService.listar({});
          const actual = lista.find((m) => m.id === movimientoId);

          if (actual && activo) {
            setTipo(actual.tipo as TipoMovimiento);
            setImporteStr(String(actual.importe));
            setFecha(actual.fecha);
            setHora(actual.hora ?? '');
            setEsPendiente(actual.estado === 'pendiente');
            setCuentaId(actual.cuenta_id);
            setCuentaDestinoId(actual.cuenta_destino_id ?? null);
            setCategoriaId(actual.categoria_id ?? null);
            setLugarId(actual.lugar_id ?? null);
            setEtiquetasSeleccionadas(actual.etiquetas.map((e) => e.id));
            setNota(actual.nota ?? '');
          }
        } else if (cuentasData.length > 0) {
          setCuentaId(cuentasData[0].id);
          if (cuentasData.length > 1) {
            setCuentaDestinoId(cuentasData[1].id);
          }
        }
      } catch (err) {
        console.error('Error cargando formulario:', err);
        Alert.alert('Error', 'No se pudieron cargar los datos del formulario.');
      } finally {
        if (activo) setCargando(false);
      }
    }

    cargarTodo();
    return () => {
      activo = false;
    };
  }, [esEdicion, movimientoId]);

  const categoriasFiltradas = useMemo(() => {
    if (tipo === 'transferencia') return [];
    return categorias.filter((c) => c.tipo === tipo);
  }, [categorias, tipo]);

  const handleCambiarTipo = (nuevoTipo: TipoMovimiento) => {
    setTipo(nuevoTipo);
    setCategoriaId(null);
    if (nuevoTipo === 'transferencia') {
      setLugarId(null);
    }
  };

  const toggleEtiqueta = (tagId: number) => {
    setEtiquetasSeleccionadas((prev) =>
      prev.includes(tagId) ? prev.filter((idItem) => idItem !== tagId) : [...prev, tagId]
    );
  };

  const handleCrearLugarRapido = async () => {
    const nombre = nuevoLugarNombre.trim();
    if (!nombre) return;

    try {
      const nuevoId = await lugaresService.crear({
        nombre,
        categoria_id: categoriaId ?? null,
        es_favorito: nuevoLugarFavorito ? 1 : 0,
        notas: null,
      });

      const lugaresActualizados = await lugaresService.listar();
      setLugares(lugaresActualizados);
      setLugarId(nuevoId);
      setNuevoLugarNombre('');
      setCreandoLugar(false);
    } catch (err) {
      Alert.alert('Error', 'No se pudo guardar el sitio.');
    }
  };

  const handleAgregarEtiquetaRapida = async () => {
    const limpio = nuevaEtiquetaNombre.trim();
    if (!limpio) return;

    try {
      const tag = await etiquetasService.obtenerOCrear(limpio);
      const tagsActualizados = await etiquetasService.listar();
      setEtiquetas(tagsActualizados);
      setEtiquetasSeleccionadas((prev) => (prev.includes(tag.id) ? prev : [...prev, tag.id]));
      setNuevaEtiquetaNombre('');
    } catch (err) {
      Alert.alert('Error', 'No se pudo añadir la etiqueta.');
    }
  };

  const handleGuardar = async () => {
    const importeNumerico = parseFloat(importeStr.replace(',', '.'));
    if (Number.isNaN(importeNumerico) || importeNumerico <= 0) {
      Alert.alert('Importe inválido', 'Introduce un importe mayor que 0.');
      return;
    }

    if (!cuentaId) {
      Alert.alert('Cuenta requerida', 'Selecciona una cuenta.');
      return;
    }

    if (tipo === 'transferencia') {
      if (!cuentaDestinoId) {
        Alert.alert('Cuenta destino requerida', 'Selecciona la cuenta de destino.');
        return;
      }
      if (cuentaId === cuentaDestinoId) {
        Alert.alert('Cuentas iguales', 'La cuenta origen y destino no pueden ser la misma.');
        return;
      }
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha.trim())) {
      Alert.alert('Fecha inválida', 'Usa el formato AAAA-MM-DD (ej. 2026-12-15).');
      return;
    }

    setGuardando(true);
    try {
      const payload = {
        tipo,
        importe: importeNumerico,
        fecha: fecha.trim(),
        hora: hora.trim() ? hora.trim() : null,
        estado: esPendiente ? ('pendiente' as const) : ('pagado' as const),
        cuenta_id: cuentaId,
        cuenta_destino_id: tipo === 'transferencia' ? cuentaDestinoId : null,
        categoria_id: tipo === 'transferencia' ? null : categoriaId,
        lugar_id: tipo === 'transferencia' ? null : lugarId,
        nota: nota.trim() || null,
        recurrente_id: null,
        etiquetaIds: etiquetasSeleccionadas,
      };

      if (esEdicion && movimientoId) {
        await movimientosService.actualizar(movimientoId, payload);
      } else {
        await movimientosService.crear(payload);
      }

      router.back();
    } catch (err: any) {
      Alert.alert('Error al guardar', err?.message ?? 'No se pudo registrar el movimiento.');
    } finally {
      setGuardando(false);
    }
  };

  const handleEliminar = () => {
    if (!esEdicion || !movimientoId) return;

    Alert.alert(
      'Eliminar movimiento',
      '¿Seguro que quieres borrar este movimiento? Esta acción no se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            await movimientosService.eliminar(movimientoId);
            router.back();
          },
        },
      ]
    );
  };

  if (cargando) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={Colors.emerald} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Stack.Screen
        options={{
          title: esEdicion ? 'Editar movimiento' : 'Nuevo movimiento',
          headerRight: () =>
            esEdicion ? (
              <Pressable onPress={handleEliminar} hitSlop={10}>
                <Ionicons name="trash-outline" size={22} color={Colors.pomerade} />
              </Pressable>
            ) : null,
        }}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Selector de Tipo */}
        <View style={styles.tipoRow}>
          {(['gasto', 'ingreso', 'transferencia'] as TipoMovimiento[]).map((itemTipo) => {
            const activo = tipo === itemTipo;
            const colorActivo =
              itemTipo === 'gasto'
                ? Colors.pomerade
                : itemTipo === 'ingreso'
                ? Colors.emerald
                : Colors.blue;

            return (
              <Pressable
                key={itemTipo}
                onPress={() => handleCambiarTipo(itemTipo)}
                style={[
                  styles.tipoBtn,
                  activo && { backgroundColor: `${colorActivo}25`, borderColor: colorActivo },
                ]}
              >
                <Text
                  style={[
                    styles.tipoBtnText,
                    activo && { color: colorActivo, fontWeight: '700' },
                  ]}
                >
                  {itemTipo === 'gasto'
                    ? 'Gasto'
                    : itemTipo === 'ingreso'
                    ? 'Ingreso'
                    : 'Transferencia'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Importe */}
        <View style={styles.importeCard}>
          <Text style={styles.label}>Importe (€)</Text>
          <TextInput
            value={importeStr}
            onChangeText={setImporteStr}
            placeholder="0.00"
            placeholderTextColor={Colors.textMuted}
            keyboardType="decimal-pad"
            autoFocus={!esEdicion}
            style={[
              styles.importeInput,
              {
                color:
                  tipo === 'gasto'
                    ? Colors.pomerade
                    : tipo === 'ingreso'
                    ? Colors.emerald
                    : Colors.blue,
              },
            ]}
          />
        </View>

        {/* Cuenta Origen (y Destino si es Transferencia) */}
        <Text style={styles.sectionLabel}>
          {tipo === 'transferencia' ? 'Cuenta origen' : 'Cuenta'}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll}>
          {cuentas.map((c) => {
            const sel = cuentaId === c.id;
            return (
              <Pressable
                key={c.id}
                onPress={() => setCuentaId(c.id)}
                style={[styles.chip, sel && styles.chipSelected]}
              >
                <Text style={[styles.chipText, sel && styles.chipTextSelected]}>{c.nombre}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {tipo === 'transferencia' && (
          <>
            <Text style={styles.sectionLabel}>Cuenta destino</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipsScroll}
            >
              {cuentas.map((c) => {
                const sel = cuentaDestinoId === c.id;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setCuentaDestinoId(c.id)}
                    style={[styles.chip, sel && styles.chipSelectedBlue]}
                  >
                    <Text style={[styles.chipText, sel && styles.chipTextSelectedBlue]}>
                      {c.nombre}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        )}

        {/* Categoría (solo Gasto o Ingreso) */}
        {tipo !== 'transferencia' && (
          <>
            <Text style={styles.sectionLabel}>Categoría</Text>
            <View style={styles.wrapGrid}>
              {categoriasFiltradas.map((cat) => {
                const sel = categoriaId === cat.id;
                const esSub = cat.padre_id !== null;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setCategoriaId(sel ? null : cat.id)}
                    style={[
                      styles.catChip,
                      sel && {
                        borderColor: cat.color || Colors.emerald,
                        backgroundColor: `${cat.color || Colors.emerald}22`,
                      },
                    ]}
                  >
                    <Ionicons
                      name={(cat.icono as any) || 'pricetag-outline'}
                      size={15}
                      color={cat.color || Colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.catChipText,
                        sel && { color: Colors.textPrimary, fontWeight: '700' },
                      ]}
                    >
                      {esSub ? `↳ ${cat.nombre}` : cat.nombre}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {/* Sitio / Lugar de confianza (solo Gasto o Ingreso) */}
        {tipo !== 'transferencia' && (
          <>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionLabel}>Sitio / Lugar (opcional)</Text>
              <Pressable onPress={() => setCreandoLugar((v) => !v)}>
                <Text style={styles.inlineActionLink}>
                  {creandoLugar ? 'Cancelar' : '+ Nuevo sitio'}
                </Text>
              </Pressable>
            </View>

            {creandoLugar && (
              <View style={styles.inlineCreateBox}>
                <TextInput
                  value={nuevoLugarNombre}
                  onChangeText={setNuevoLugarNombre}
                  placeholder="Nombre (ej. Vinoteca El Rincón)"
                  placeholderTextColor={Colors.textMuted}
                  style={styles.textInput}
                />
                <View style={styles.inlineCreateFooter}>
                  <Pressable
                    onPress={() => setNuevoLugarFavorito((v) => !v)}
                    style={styles.favToggleBtn}
                  >
                    <Ionicons
                      name={nuevoLugarFavorito ? 'star' : 'star-outline'}
                      size={16}
                      color={nuevoLugarFavorito ? Colors.amber : Colors.textSecondary}
                    />
                    <Text style={styles.favToggleText}>Marcar favorito</Text>
                  </Pressable>

                  <Pressable onPress={handleCrearLugarRapido} style={styles.miniSaveBtn}>
                    <Text style={styles.miniSaveBtnText}>Añadir sitio</Text>
                  </Pressable>
                </View>
              </View>
            )}

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipsScroll}
            >
              {lugares.map((lugar) => {
                const sel = lugarId === lugar.id;
                return (
                  <Pressable
                    key={lugar.id}
                    onPress={() => setLugarId(sel ? null : lugar.id)}
                    style={[styles.chip, sel && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, sel && styles.chipTextSelected]}>
                      {lugar.es_favorito ? '★ ' : ''}
                      {lugar.nombre}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        )}

        {/* Fecha, Hora y Estado (Pagado vs Pendiente) */}
        <View style={styles.rowTwoCols}>
          <View style={styles.col}>
            <Text style={styles.sectionLabel}>Fecha (AAAA-MM-DD)</Text>
            <TextInput
              value={fecha}
              onChangeText={setFecha}
              placeholder="2026-12-15"
              placeholderTextColor={Colors.textMuted}
              style={styles.textInput}
            />
          </View>
          <View style={styles.col}>
            <Text style={styles.sectionLabel}>Hora (opcional)</Text>
            <TextInput
              value={hora}
              onChangeText={setHora}
              placeholder="15:30"
              placeholderTextColor={Colors.textMuted}
              style={styles.textInput}
            />
          </View>
        </View>

        <View style={styles.switchRow}>
          <View>
            <Text style={styles.switchTitle}>Marcar como pendiente</Text>
            <Text style={styles.switchSubtitle}>
              No afectará al saldo real hasta que lo confirmes
            </Text>
          </View>
          <Switch
            value={esPendiente}
            onValueChange={setEsPendiente}
            trackColor={{ false: Colors.surfaceElevated, true: Colors.amberSoft }}
            thumbColor={esPendiente ? Colors.amber : Colors.textMuted}
          />
        </View>

        {/* Etiquetas */}
        <Text style={styles.sectionLabel}>Etiquetas</Text>
        <View style={styles.wrapGrid}>
          {etiquetas.map((tag) => {
            const sel = etiquetasSeleccionadas.includes(tag.id);
            return (
              <Pressable
                key={tag.id}
                onPress={() => toggleEtiqueta(tag.id)}
                style={[styles.tagChip, sel && styles.tagChipSelected]}
              >
                <Text style={[styles.tagChipText, sel && styles.tagChipTextSelected]}>
                  #{tag.nombre}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.addTagRow}>
          <TextInput
            value={nuevaEtiquetaNombre}
            onChangeText={setNuevaEtiquetaNombre}
            placeholder="Nueva etiqueta (ej. cena-grupo)..."
            placeholderTextColor={Colors.textMuted}
            style={[styles.textInput, { flex: 1 }]}
            onSubmitEditing={handleAgregarEtiquetaRapida}
          />
          <Pressable onPress={handleAgregarEtiquetaRapida} style={styles.addTagBtn}>
            <Ionicons name="add" size={20} color={Colors.textPrimary} />
          </Pressable>
        </View>

        {/* Nota */}
        <Text style={styles.sectionLabel}>Nota (opcional)</Text>
        <TextInput
          value={nota}
          onChangeText={setNota}
          placeholder="Detalles adicionales..."
          placeholderTextColor={Colors.textMuted}
          style={[styles.textInput, { minHeight: 68, textAlignVertical: 'top' }]}
          multiline
        />

        {/* Botón Guardar */}
        <Pressable
          onPress={handleGuardar}
          disabled={guardando}
          style={({ pressed }) => [
            styles.saveBtn,
            pressed && { opacity: 0.85 },
            guardando && { opacity: 0.5 },
          ]}
        >
          <Text style={styles.saveBtnText}>
            {guardando
              ? 'Guardando...'
              : esEdicion
              ? 'Guardar cambios'
              : 'Registrar movimiento'}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 44,
  },
  tipoRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  tipoBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  tipoBtnText: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  importeCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  label: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  importeInput: {
    fontSize: 32,
    fontWeight: '800',
    marginTop: 4,
    paddingVertical: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionLabel: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 10,
    marginBottom: 6,
  },
  inlineActionLink: {
    color: Colors.emerald,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 10,
    marginBottom: 6,
  },
  chipsScroll: {
    marginBottom: 6,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: 8,
  },
  chipSelected: {
    backgroundColor: Colors.emeraldSoft,
    borderColor: Colors.emerald,
  },
  chipText: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  chipTextSelected: {
    color: Colors.emerald,
    fontWeight: '700',
  },
  chipSelectedBlue: {
    backgroundColor: Colors.blueSoft,
    borderColor: Colors.blue,
  },
  chipTextSelectedBlue: {
    color: Colors.blue,
    fontWeight: '700',
  },
  wrapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  catChipText: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  inlineCreateBox: {
    backgroundColor: Colors.surface,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 8,
    gap: 10,
  },
  inlineCreateFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  favToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  favToggleText: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  miniSaveBtn: {
    backgroundColor: Colors.emerald,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  miniSaveBtnText: {
    color: Colors.textOnAccent,
    fontSize: 12,
    fontWeight: '700',
  },
  rowTwoCols: {
    flexDirection: 'row',
    gap: 10,
  },
  col: {
    flex: 1,
  },
  textInput: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: Colors.textPrimary,
    fontSize: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 12,
  },
  switchTitle: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  switchSubtitle: {
    color: Colors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  tagChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tagChipSelected: {
    backgroundColor: Colors.emeraldSoft,
    borderColor: Colors.emerald,
  },
  tagChipText: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  tagChipTextSelected: {
    color: Colors.emerald,
    fontWeight: '700',
  },
  addTagRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  addTagBtn: {
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    backgroundColor: Colors.emerald,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 22,
  },
  saveBtnText: {
    color: Colors.textOnAccent,
    fontSize: 16,
    fontWeight: '800',
  },
});
¿Confirmas que cerremos la Sesión 3 con el Bloque 4: app/(tabs)/historial.tsx (buscador multicriterio con resumen de visitas y gasto acumulado por sitio/etiqueta) y app/(tabs)/ajustes.tsx (gestión de cuentas, sitios de confianza, reglas recurrentes y botones de exportación .db y .csv)?

Si

Vamos con el Bloque 4 de la Sesión 3: las pantallas app/(tabs)/historial.tsx y app/(tabs)/ajustes.tsx, completando toda la aplicación móvil.

Detalles clave incluidos en este bloque:
app/(tabs)/historial.tsx:

Barra de resumen dinámico en tiempo real: Muestra el número exacto de registros (N veces / movimientos), total gastado (Pomerade) y total ingresado (Emerald) según los filtros activos. Si seleccionas una vinoteca o restaurante en el filtro de Sitios, ves al instante cuántas veces has ido y cuánto llevas gastado ahí.

Panel de filtros desplegable: Filtrado combinable por texto en notas, tipo (gasto/ingreso/transferencia), estado (pagado/pendiente), cuenta, categoría (incluyendo subcategorías), sitio de confianza, etiquetas y rango de fechas (desde / hasta), con botón de limpiar filtros en un toque.

app/(tabs)/ajustes.tsx:

Exportación hacia PC / Metabase: Botón principal para exportar el .db íntegro (exportarBaseDeDatos()) y selector de exportación .csv (Semanal, Mensual, Histórico).

Gestión rápida de catálogos y recurrentes: Alta/activación/desactivación de Cuentas, Sitios de confianza (con estrella de favorito) y Gastos/Ingresos recurrentes (con ejecución manual opcional por si creas una regla vencida en el momento).

1. app/(tabs)/historial.tsx
TypeScript
import React, { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  categoriasService,
  cuentasService,
  etiquetasService,
  FiltrosMovimiento,
  lugaresService,
  MovimientoDetallado,
  movimientosService,
  ResumenFiltrado,
} from '../../src/services';
import { Categoria, Cuenta, Etiqueta, Lugar } from '../../src/models';
import { MovimientoItem } from '../../src/components/MovimientoItem';
import { Colors } from '../../src/theme/colors';

export default function HistorialScreen() {
  const router = useRouter();

  // Catálogos para filtros
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [lugares, setLugares] = useState<Lugar[]>([]);
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([]);

  // Datos filtrados
  const [movimientos, setMovimientos] = useState<MovimientoDetallado[]>([]);
  const [resumen, setResumen] = useState<ResumenFiltrado>({
    totalRegistros: 0,
    totalGastos: 0,
    totalIngresos: 0,
    balanceNeto: 0,
  });

  // Estado de UI y filtros activos
  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const [busquedaNota, setBusquedaNota] = useState('');
  const [tipoFiltro, setTipoFiltro] = useState<'gasto' | 'ingreso' | 'transferencia' | undefined>();
  const [estadoFiltro, setEstadoFiltro] = useState<'pagado' | 'pendiente' | undefined>();
  const [cuentaIdFiltro, setCuentaIdFiltro] = useState<number | undefined>();
  const [categoriaIdFiltro, setCategoriaIdFiltro] = useState<number | undefined>();
  const [lugarIdFiltro, setLugarIdFiltro] = useState<number | undefined>();
  const [etiquetaIdFiltro, setEtiquetaIdFiltro] = useState<number | undefined>();
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');

  const construirFiltrosActuales = useCallback((): FiltrosMovimiento => {
    const f: FiltrosMovimiento = {
      incluirSubcategorias: true,
    };

    if (busquedaNota.trim()) f.busquedaNota = busquedaNota.trim();
    if (tipoFiltro) f.tipo = tipoFiltro;
    if (estadoFiltro) f.estado = estadoFiltro;
    if (cuentaIdFiltro) f.cuentaId = cuentaIdFiltro;
    if (categoriaIdFiltro) f.categoriaId = categoriaIdFiltro;
    if (lugarIdFiltro) f.lugarId = lugarIdFiltro;
    if (etiquetaIdFiltro) f.etiquetaIds = [etiquetaIdFiltro];
    if (/^\d{4}-\d{2}-\d{2}$/.test(fechaDesde.trim())) f.fechaDesde = fechaDesde.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(fechaHasta.trim())) f.fechaHasta = fechaHasta.trim();

    return f;
  }, [
    busquedaNota,
    tipoFiltro,
    estadoFiltro,
    cuentaIdFiltro,
    categoriaIdFiltro,
    lugarIdFiltro,
    etiquetaIdFiltro,
    fechaDesde,
    fechaHasta,
  ]);

  const cargarTodo = useCallback(async () => {
    try {
      const filtros = construirFiltrosActuales();

      const [cuentasData, catData, lugaresData, tagsData, movsData, resumenData] =
        await Promise.all([
          cuentasService.listar(false),
          categoriasService.listar(),
          lugaresService.listar(),
          etiquetasService.listar(),
          movimientosService.listar(filtros),
          movimientosService.obtenerResumenFiltrado(filtros),
        ]);

      setCuentas(cuentasData);
      setCategorias(catData);
      setLugares(lugaresData);
      setEtiquetas(tagsData);
      setMovimientos(movsData);
      setResumen(resumenData);
    } catch (err) {
      console.error('Error cargando historial:', err);
    }
  }, [construirFiltrosActuales]);

  useFocusEffect(
    useCallback(() => {
      cargarTodo();
    }, [cargarTodo])
  );

  const limpiarFiltros = () => {
    setBusquedaNota('');
    setTipoFiltro(undefined);
    setEstadoFiltro(undefined);
    setCuentaIdFiltro(undefined);
    setCategoriaIdFiltro(undefined);
    setLugarIdFiltro(undefined);
    setEtiquetaIdFiltro(undefined);
    setFechaDesde('');
    setFechaHasta('');
  };

  const hayFiltrosActivos = Boolean(
    busquedaNota.trim() ||
      tipoFiltro ||
      estadoFiltro ||
      cuentaIdFiltro ||
      categoriaIdFiltro ||
      lugarIdFiltro ||
      etiquetaIdFiltro ||
      fechaDesde.trim() ||
      fechaHasta.trim()
  );

  const lugarSeleccionadoObj = lugares.find((l) => l.id === lugarIdFiltro);

  const handleEditar = (mov: MovimientoDetallado) => {
    router.push({ pathname: '/nuevo', params: { id: String(mov.id) } });
  };

  const handleToggleEstado = (mov: MovimientoDetallado) => {
    const siguiente = mov.estado === 'pendiente' ? 'pagado' : 'pendiente';
    Alert.alert('Cambiar estado', `¿Marcar este registro como "${siguiente}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Confirmar',
        onPress: async () => {
          await movimientosService.cambiarEstado(mov.id, siguiente);
          await cargarTodo();
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      {/*Barra superior de búsqueda + botón de filtros*/}
      <View style={styles.searchBarRow}>
        <View style={styles.searchInputBox}>
          <Ionicons name="search-outline" size={18} color={Colors.textMuted} />
          <TextInput
            value={busquedaNota}
            onChangeText={setBusquedaNota}
            placeholder="Buscar en notas..."
            placeholderTextColor={Colors.textMuted}
            style={styles.searchInput}
          />
          {busquedaNota.length > 0 && (
            <Pressable onPress={() => setBusquedaNota('')}>
              <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
            </Pressable>
          )}
        </View>

        <Pressable
          onPress={() => setMostrarFiltros((v) => !v)}
          style={[
            styles.filterToggleBtn,
            (mostrarFiltros || hayFiltrosActivos) && styles.filterToggleBtnActive,
          ]}
        >
          <Ionicons
            name="funnel-outline"
            size={18}
            color={mostrarFiltros || hayFiltrosActivos ? Colors.emerald : Colors.textPrimary}
          />
        </Pressable>
      </View>

      {/* Panel de filtros desplegable */}
      {mostrarFiltros && (
        <ScrollView style={styles.filtersPanel} contentContainerStyle={styles.filtersContent}>
          <View style={styles.filtersTopRow}>
            <Text style={styles.filtersTitle}>Filtros avanzados</Text>
            {hayFiltrosActivos && (
              <Pressable onPress={limpiarFiltros}>
                <Text style={styles.clearLink}>Limpiar todo</Text>
              </Pressable>
            )}
          </View>

          {/* Tipo y Estado */}
          <Text style={styles.filterGroupLabel}>Tipo y estado</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {(['gasto', 'ingreso', 'transferencia'] as const).map((t) => {
              const sel = tipoFiltro === t;
              return (
                <Pressable
                  key={t}
                  onPress={() => setTipoFiltro(sel ? undefined : t)}
                  style={[styles.chip, sel && styles.chipActive]}
                >
                  <Text style={[styles.chipText, sel && styles.chipTextActive]}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </Text>
                </Pressable>
              );
            })}
            {(['pagado', 'pendiente'] as const).map((est) => {
              const sel = estadoFiltro === est;
              return (
                <Pressable
                  key={est}
                  onPress={() => setEstadoFiltro(sel ? undefined : est)}
                  style={[styles.chip, sel && styles.chipActiveAmber]}
                >
                  <Text style={[styles.chipText, sel && styles.chipTextActiveAmber]}>
                    {est === 'pagado' ? 'Pagado' : 'Pendiente'}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Sitios / Lugares */}
          <Text style={styles.filterGroupLabel}>Sitio / Lugar de confianza</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {lugares.map((l) => {
              const sel = lugarIdFiltro === l.id;
              return (
                <Pressable
                  key={l.id}
                  onPress={() => setLugarIdFiltro(sel ? undefined : l.id)}
                  style={[styles.chip, sel && styles.chipActive]}
                >
                  <Text style={[styles.chipText, sel && styles.chipTextActive]}>
                    {l.es_favorito ? '★ ' : ''}
                    {l.nombre}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Cuentas */}
          <Text style={styles.filterGroupLabel}>Cuenta</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {cuentas.map((c) => {
              const sel = cuentaIdFiltro === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCuentaIdFiltro(sel ? undefined : c.id)}
                  style={[styles.chip, sel && styles.chipActive]}
                >
                  <Text style={[styles.chipText, sel && styles.chipTextActive]}>{c.nombre}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Categorías */}
          <Text style={styles.filterGroupLabel}>Categoría</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {categorias.map((cat) => {
              const sel = categoriaIdFiltro === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setCategoriaIdFiltro(sel ? undefined : cat.id)}
                  style={[styles.chip, sel && styles.chipActive]}
                >
                  <Text style={[styles.chipText, sel && styles.chipTextActive]}>{cat.nombre}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Etiquetas */}
          {etiquetas.length > 0 && (
            <>
              <Text style={styles.filterGroupLabel}>Etiqueta</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                {etiquetas.map((tag) => {
                  const sel = etiquetaIdFiltro === tag.id;
                  return (
                    <Pressable
                      key={tag.id}
                      onPress={() => setEtiquetaIdFiltro(sel ? undefined : tag.id)}
                      style={[styles.chip, sel && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, sel && styles.chipTextActive]}>
                        #{tag.nombre}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          )}

          {/* Rango de fechas */}
          <Text style={styles.filterGroupLabel}>Rango de fechas (AAAA-MM-DD)</Text>
          <View style={styles.dateRangeRow}>
            <TextInput
              value={fechaDesde}
              onChangeText={setFechaDesde}
              placeholder="Desde (2026-01-01)"
              placeholderTextColor={Colors.textMuted}
              style={styles.dateInput}
            />
            <TextInput
              value={fechaHasta}
              onChangeText={setFechaHasta}
              placeholder="Hasta (2026-12-31)"
              placeholderTextColor={Colors.textMuted}
              style={styles.dateInput}
            />
          </View>
        </ScrollView>
      )}

      {/* Tarjeta de conteo y totales de la consulta actual */}
      <View style={styles.statsBanner}>
        <View>
          <Text style={styles.statsCount}>
            {resumen.totalRegistros} {resumen.totalRegistros === 1 ? 'registro' : 'registros'}
            {lugarSeleccionadoObj ? ` en ${lugarSeleccionadoObj.nombre}` : ''}
          </Text>
        </View>
        <View style={styles.statsAmounts}>
          {resumen.totalIngresos > 0 && (
            <Text style={[styles.statMini, { color: Colors.emerald }]}>
              +{resumen.totalIngresos.toFixed(2)} €
            </Text>
          )}
          <Text style={[styles.statMini, { color: Colors.pomerade }]}>
            -{resumen.totalGastos.toFixed(2)} €
          </Text>
        </View>
      </View>

      {/* Lista de resultados */}
      <FlatList
        data={movimientos}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <MovimientoItem
            movimiento={item}
            onPress={handleEditar}
            onLongPress={handleToggleEstado}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>No hay movimientos con estos filtros.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  searchBarRow: {
    flexDirection: 'row',
    padding: 12,
    gap: 8,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  searchInputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 6,
  },
  searchInput: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: 14,
    paddingVertical: 8,
  },
  filterToggleBtn: {
    width: 42,
    borderRadius: 10,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterToggleBtnActive: {
    borderColor: Colors.emerald,
    backgroundColor: Colors.emeraldSoft,
  },
  filtersPanel: {
    maxHeight: 330,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  filtersContent: {
    padding: 12,
    paddingBottom: 16,
  },
  filtersTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  filtersTitle: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  clearLink: {
    color: Colors.pomerade,
    fontSize: 12,
    fontWeight: '600',
  },
  filterGroupLabel: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 8,
    marginBottom: 4,
  },
  chipRow: {
    flexDirection: 'row',
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: 6,
  },
  chipActive: {
    backgroundColor: Colors.emeraldSoft,
    borderColor: Colors.emerald,
  },
  chipText: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  chipTextActive: {
    color: Colors.emerald,
    fontWeight: '700',
  },
  chipActiveAmber: {
    backgroundColor: Colors.amberSoft,
    borderColor: Colors.amber,
  },
  chipTextActiveAmber: {
    color: Colors.amber,
    fontWeight: '700',
  },
  dateRangeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dateInput: {
    flex: 1,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    color: Colors.textPrimary,
    fontSize: 12,
  },
  statsBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: Colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  statsCount: {
    color: Colors.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  statsAmounts: {
    flexDirection: 'row',
    gap: 10,
  },
  statMini: {
    fontSize: 13,
    fontWeight: '700',
  },
  listContent: {
    padding: 14,
    paddingBottom: 32,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
});
2. app/(tabs)/ajustes.tsx
TypeScript
import React, { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  categoriasService,
  cuentasService,
  exportService,
  lugaresService,
  RecurrenteDetallado,
  recurrentesService,
} from '../../src/services';
import { Categoria, Cuenta, Lugar } from '../../src/models';
import { Colors } from '../../src/theme/colors';

export default function AjustesScreen() {
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [lugares, setLugares] = useState<Lugar[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [recurrentes, setRecurrentes] = useState<RecurrenteDetallado[]>([]);

  // Alta rápida de cuenta
  const [nuevaCuentaNombre, setNuevaCuentaNombre] = useState('');
  const [nuevaCuentaSaldo, setNuevaCuentaSaldo] = useState('');

  // Alta rápida de lugar
  const [nuevoLugarNombre, setNuevoLugarNombre] = useState('');

  // Alta rápida de recurrente
  const [mostrarFormRecurrente, setMostrarFormRecurrente] = useState(false);
  const [recTipo, setRecTipo] = useState<'gasto' | 'ingreso'>('gasto');
  const [recImporte, setRecImporte] = useState('');
  const [recFrecuencia, setRecFrecuencia] = useState<'mensual' | 'semanal' | 'anual'>('mensual');
  const [recProximaFecha, setRecProximaFecha] = useState('');
  const [recCuentaId, setRecCuentaId] = useState<number | null>(null);
  const [recCategoriaId, setRecCategoriaId] = useState<number | null>(null);

  const cargarDatos = useCallback(async () => {
    try {
      const [cData, lData, catData, rData] = await Promise.all([
        cuentasService.listar(false),
        lugaresService.listar(),
        categoriasService.listar(),
        recurrentesService.listar(false),
      ]);
      setCuentas(cData);
      setLugares(lData);
      setCategorias(catData);
      setRecurrentes(rData);
      if (cData.length > 0 && !recCuentaId) {
        setRecCuentaId(cData[0].id);
      }
    } catch (err) {
      console.error('Error cargando ajustes:', err);
    }
  }, [recCuentaId]);

  useFocusEffect(
    useCallback(() => {
      cargarDatos();
    }, [cargarDatos])
  );

  // ==========================================================================
  // EXPORTACIÓN A METABASE (.DB) Y CSV
  // ==========================================================================

  const handleExportarDB = async () => {
    try {
      await exportService.exportarBaseDeDatos();
    } catch (err: any) {
      Alert.alert('Error al exportar DB', err?.message ?? 'No se pudo exportar la base de datos.');
    }
  };

  const handleExportarCSV = async (rango: 'semanal' | 'mensual' | 'historico') => {
    try {
      const res = await exportService.exportarCSV({ rango, separador: ',' });
      if (res.totalFilas === 0) {
        Alert.alert('CSV exportado', 'El archivo se generó vacío (sin movimientos en ese rango).');
      }
    } catch (err: any) {
      Alert.alert('Error al exportar CSV', err?.message ?? 'No se pudo generar el CSV.');
    }
  };

  // ==========================================================================
  // GESTIÓN DE CUENTAS
  // ==========================================================================

  const handleCrearCuenta = async () => {
    const nombre = nuevaCuentaNombre.trim();
    if (!nombre) return;
    const saldo = parseFloat(nuevaCuentaSaldo.replace(',', '.')) || 0;

    await cuentasService.crear({
      nombre,
      tipo: 'banco',
      saldo_inicial: saldo,
      activa: 1,
    });

    setNuevaCuentaNombre('');
    setNuevaCuentaSaldo('');
    await cargarDatos();
  };

  const handleToggleCuenta = async (c: Cuenta) => {
    await cuentasService.actualizar(c.id, { activa: c.activa ? 0 : 1 });
    await cargarDatos();
  };

  // ==========================================================================
  // GESTIÓN DE LUGARES
  // ==========================================================================

  const handleCrearLugar = async () => {
    const nombre = nuevoLugarNombre.trim();
    if (!nombre) return;

    await lugaresService.crear({
      nombre,
      categoria_id: null,
      es_favorito: 1,
      notas: null,
    });

    setNuevoLugarNombre('');
    await cargarDatos();
  };

  const handleToggleFavoritoLugar = async (id: number) => {
    await lugaresService.alternarFavorito(id);
    await cargarDatos();
  };

  // ==========================================================================
  // GESTIÓN DE RECURRENTES
  // ==========================================================================

  const handleCrearRecurrente = async () => {
    const importeNum = parseFloat(recImporte.replace(',', '.'));
    if (Number.isNaN(importeNum) || importeNum <= 0) {
      Alert.alert('Importe inválido', 'Introduce un importe mayor que 0.');
      return;
    }
    if (!recCuentaId) {
      Alert.alert('Cuenta requerida', 'Selecciona una cuenta.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(recProximaFecha.trim())) {
      Alert.alert('Fecha inválida', 'Usa el formato AAAA-MM-DD (ej. 2027-01-01).');
      return;
    }

    await recurrentesService.crear({
      tipo: recTipo,
      importe: importeNum,
      cuenta_id: recCuentaId,
      categoria_id: recCategoriaId,
      frecuencia: recFrecuencia,
      proxima_fecha: recProximaFecha.trim(),
      activa: 1,
    });

    // Ejecutar comprobación inmediata por si la fecha introducida ya está vencida
    const res = await recurrentesService.procesarVencidos('pendiente');

    setRecImporte('');
    setRecProximaFecha('');
    setMostrarFormRecurrente(false);
    await cargarDatos();

    if (res.movimientosGenerados > 0) {
      Alert.alert(
        'Recurrente creado',
        `Se han generado ${res.movimientosGenerados} movimiento(s) pendiente(s) al estar la fecha ya vencida.`
      );
    }
  };

  const handleToggleRecurrente = async (id: number) => {
    await recurrentesService.alternarActiva(id);
    await cargarDatos();
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/*1. EXPORTACIÓN PARA METABASE Y EXCEL*/}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Exportación de datos (Metabase / PC)</Text>
        <Text style={styles.cardSubtitle}>
          Exporta la base de datos SQLite completa para analizar tus vistas en Metabase o descarga
          un CSV por periodo.
        </Text>

        <Pressable onPress={handleExportarDB} style={styles.primaryExportBtn}>
          <Ionicons name="server-outline" size={20} color={Colors.textOnAccent} />
          <Text style={styles.primaryExportText}>Exportar base de datos (.db)</Text>
        </Pressable>

        <Text style={styles.miniLabel}>Exportar movimientos en CSV:</Text>
        <View style={styles.csvRow}>
          <Pressable onPress={() => handleExportarCSV('semanal')} style={styles.csvBtn}>
            <Text style={styles.csvBtnText}>Semanal</Text>
          </Pressable>
          <Pressable onPress={() => handleExportarCSV('mensual')} style={styles.csvBtn}>
            <Text style={styles.csvBtnText}>Mensual</Text>
          </Pressable>
          <Pressable onPress={() => handleExportarCSV('historico')} style={styles.csvBtn}>
            <Text style={styles.csvBtnText}>Histórico</Text>
          </Pressable>
        </View>
      </View>

      {/* 2. GASTOS E INGRESOS RECURRENTES */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardTitle}>Pagos e ingresos recurrentes</Text>
          <Pressable onPress={() => setMostrarFormRecurrente((v) => !v)}>
            <Text style={styles.linkText}>
              {mostrarFormRecurrente ? 'Cerrar' : '+ Nuevo'}
            </Text>
          </Pressable>
        </View>

        {mostrarFormRecurrente && (
          <View style={styles.subFormBox}>
            <View style={styles.rowGap}>
              {(['gasto', 'ingreso'] as const).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setRecTipo(t)}
                  style={[styles.miniPill, recTipo === t && styles.miniPillActive]}
                >
                  <Text style={[styles.miniPillText, recTipo === t && styles.miniPillTextActive]}>
                    {t === 'gasto' ? 'Gasto' : 'Ingreso'}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.rowGap}>
              <TextInput
                value={recImporte}
                onChangeText={setRecImporte}
                placeholder="Importe (€)"
                placeholderTextColor={Colors.textMuted}
                keyboardType="decimal-pad"
                style={[styles.input, { flex: 1 }]}
              />
              <TextInput
                value={recProximaFecha}
                onChangeText={setRecProximaFecha}
                placeholder="Próxima (AAAA-MM-DD)"
                placeholderTextColor={Colors.textMuted}
                style={[styles.input, { flex: 1.3 }]}
              />
            </View>

            <View style={styles.rowGap}>
              {(['mensual', 'semanal', 'anual'] as const).map((f) => (
                <Pressable
                  key={f}
                  onPress={() => setRecFrecuencia(f)}
                  style={[styles.miniPill, recFrecuencia === f && styles.miniPillActive]}
                >
                  <Text
                    style={[styles.miniPillText, recFrecuencia === f && styles.miniPillTextActive]}
                  >
                    {f}
                  </Text>
                </Pressable>
              ))}
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {categorias
                .filter((c) => c.tipo === recTipo)
                .map((cat) => {
                  const sel = recCategoriaId === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => setRecCategoriaId(sel ? null : cat.id)}
                      style={[styles.miniPill, sel && styles.miniPillActive, { marginRight: 6 }]}
                    >
                      <Text style={[styles.miniPillText, sel && styles.miniPillTextActive]}>
                        {cat.nombre}
                      </Text>
                    </Pressable>
                  );
                })}
            </ScrollView>

            <Pressable onPress={handleCrearRecurrente} style={styles.saveMiniBtn}>
              <Text style={styles.saveMiniBtnText}>Guardar regla recurrente</Text>
            </Pressable>
          </View>
        )}

        {recurrentes.length === 0 ? (
          <Text style={styles.emptyMiniText}>No hay reglas periódicas configuradas.</Text>
        ) : (
          recurrentes.map((r) => (
            <View key={r.id} style={styles.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, !r.activa && { color: Colors.textMuted }]}>
                  {r.categoria_nombre ?? 'Recurrente'} · {r.importe.toFixed(2)} €
                </Text>
                <Text style={styles.itemSub}>
                  {r.frecuencia} · Próx: {r.proxima_fecha} ({r.cuenta_nombre})
                </Text>
              </View>
              <Pressable onPress={() => handleToggleRecurrente(r.id)}>
                <Text style={{ color: r.activa ? Colors.emerald : Colors.textMuted, fontSize: 12 }}>
                  {r.activa ? 'Activa' : 'Pausada'}
                </Text>
              </Pressable>
            </View>
          ))
        )}
      </View>

      {/* 3. SITIOS DE CONFIANZA / LUGARES */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Sitios de confianza</Text>
        <View style={styles.addRow}>
          <TextInput
            value={nuevoLugarNombre}
            onChangeText={setNuevoLugarNombre}
            placeholder="Nuevo sitio (ej. Vinoteca La Cepa)..."
            placeholderTextColor={Colors.textMuted}
            style={[styles.input, { flex: 1 }]}
          />
          <Pressable onPress={handleCrearLugar} style={styles.addBtn}>
            <Ionicons name="add" size={20} color={Colors.textOnAccent} />
          </Pressable>
        </View>

        {lugares.map((l) => (
          <View key={l.id} style={styles.itemRow}>
            <Text style={styles.itemTitle}>{l.nombre}</Text>
            <Pressable onPress={() => handleToggleFavoritoLugar(l.id)} hitSlop={8}>
              <Ionicons
                name={l.es_favorito ? 'star' : 'star-outline'}
                size={20}
                color={l.es_favorito ? Colors.amber : Colors.textMuted}
              />
            </Pressable>
          </View>
        ))}
      </View>

      {/* 4. CUENTAS */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Cuentas</Text>
        <View style={styles.addRow}>
          <TextInput
            value={nuevaCuentaNombre}
            onChangeText={setNuevaCuentaNombre}
            placeholder="Nombre cuenta"
            placeholderTextColor={Colors.textMuted}
            style={[styles.input, { flex: 1.4 }]}
          />
          <TextInput
            value={nuevaCuentaSaldo}
            onChangeText={setNuevaCuentaSaldo}
            placeholder="Saldo inicial"
            placeholderTextColor={Colors.textMuted}
            keyboardType="decimal-pad"
            style={[styles.input, { flex: 1 }]}
          />
          <Pressable onPress={handleCrearCuenta} style={styles.addBtn}>
            <Ionicons name="add" size={20} color={Colors.textOnAccent} />
          </Pressable>
        </View>

        {cuentas.map((c) => (
          <View key={c.id} style={styles.itemRow}>
            <View>
              <Text style={[styles.itemTitle, !c.activa && { color: Colors.textMuted }]}>
                {c.nombre}
              </Text>
              <Text style={styles.itemSub}>Saldo inicial: {c.saldo_inicial.toFixed(2)} €</Text>
            </View>
            <Pressable onPress={() => handleToggleCuenta(c)}>
              <Text style={{ color: c.activa ? Colors.emerald : Colors.pomerade, fontSize: 12 }}>
                {c.activa ? 'Activa' : 'Inactiva'}
              </Text>
            </Pressable>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
    gap: 14,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  cardSubtitle: {
    color: Colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 12,
  },
  linkText: {
    color: Colors.emerald,
    fontSize: 13,
    fontWeight: '700',
  },
  primaryExportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.emerald,
    borderRadius: 10,
    paddingVertical: 12,
  },
  primaryExportText: {
    color: Colors.textOnAccent,
    fontSize: 14,
    fontWeight: '800',
  },
  miniLabel: {
    color: Colors.textSecondary,
    fontSize: 12,
    marginTop: 12,
    marginBottom: 6,
  },
  csvRow: {
    flexDirection: 'row',
    gap: 8,
  },
  csvBtn: {
    flex: 1,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  csvBtnText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  addRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    marginBottom: 8,
  },
  input: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: Colors.textPrimary,
    fontSize: 13,
  },
  addBtn: {
    backgroundColor: Colors.emerald,
    borderRadius: 8,
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  itemTitle: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '500',
  },
  itemSub: {
    color: Colors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  emptyMiniText: {
    color: Colors.textMuted,
    fontSize: 12,
    marginTop: 6,
  },
  subFormBox: {
    backgroundColor: Colors.background,
    borderRadius: 10,
    padding: 10,
    marginVertical: 8,
    gap: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 8,
  },
  miniPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  miniPillActive: {
    backgroundColor: Colors.emeraldSoft,
    borderColor: Colors.emerald,
  },
  miniPillText: {
    color: Colors.textSecondary,
    fontSize: 12,
    textTransform: 'capitalize',
  },
  miniPillTextActive: {
    color: Colors.emerald,
    fontWeight: '700',
  },
  saveMiniBtn: {
    backgroundColor: Colors.emerald,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
    marginTop: 2,
  },
  saveMiniBtnText: {
    color: Colors.textOnAccent,
    fontSize: 13,
    fontWeight: '700',
  },
});
Estado del proyecto completado
Con este último bloque tienes la aplicación completa de extremo a extremo:

Capa de datos (src/db/): Esquema relacional SQLite + Vista para Metabase + seed.ts inicial.

Capa de servicios (src/services/): CRUD de catálogos, movimientos transaccionales con filtros multicriterio, cálculo de saldos reales vs proyectados, automatización de recurrentes y exportación .db / .csv.

Interfaz móvil (app/ y src/components/): Pantalla de Inicio con saldos por cuenta, modal de registro/edición con sitios de confianza y etiquetas, Historial filtrable con métricas instantáneas y Ajustes con exportación directa.

Cuando quieras probarla en Expo (npx expo start), si te salta algún detalle de tipos con src/models/ o src/db/database.ts, o si quieres añadir algún selector nativo (como @react-native-community/datetimepicker para elegir fecha sin escribirla), dime por dónde seguimos.

Has terminado con los 6 puntos del encargo original?

Sí, están todos cubiertos. Los 6 puntos a los que hacías referencia eran las 6 tablas del esquema de la Sesión 1 (cuentas, categorias, lugares, movimientos, recurrentes y etiquetas + movimiento_etiquetas), junto con los 4 servicios de la Sesión 2 y las pantallas de la Sesión 3 que las operan.

Este es el desglose de dónde queda resuelto cada uno:

cuentas (catalogosService.ts + movimientosService.ts): CRUD completo, desactivación lógica para no romper el historial y cálculo de saldo real (pagado) vs proyectado (pendiente) por cuenta en obtenerSaldosCuentas().

categorias (catalogosService.ts): CRUD con soporte para jerarquía padre-subcategoría (listarPrincipales, listarSubcategorias), icono y color, además de filtrado recursivo opcional (incluirSubcategorias) en el historial.

lugares / Sitios de confianza (catalogosService.ts + nuevo.tsx + historial.tsx): CRUD ordenado con favoritos arriba (es_favorito DESC), alta rápida inline al crear un movimiento y contador de visitas + gasto acumulado en obtenerResumenFiltrado().

movimientos (movimientosService.ts): Alta, edición, borrado, cambio de estado (pagado/pendiente), transferencias entre cuentas origen y destino y filtros multicriterio combinables.

recurrentes (recurrentesService.ts): Gestión de reglas periódicas y motor procesarVencidos() que genera automáticamente los movimientos atrasados al abrir la app sin desbordamientos de fin de mes.

etiquetas y movimiento_etiquetas (catalogosService.ts + movimientosService.ts): Creación al vuelo sin duplicados (obtenerOCrear), sincronización transaccional por movimiento y filtrado AND/OR.

Además, quedó implementado exportService.ts para exportar el archivo .db completo (con PRAGMA wal_checkpoint(FULL) previo para Metabase) y los .csv por rangos.

Si al compilar o levantar el proyecto con npx expo start te salta algún desajuste de nombres con tus archivos previos (src/db/database.ts o src/models/), pásamelos y lo dejamos cuadrado.
