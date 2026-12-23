// app/(tabs)/historial.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorCarga } from '../../src/components/ErrorCarga';
import {
  formatCurrency,
  MovimientoItem,
  MovimientoListado,
} from '../../src/components/MovimientoItem';
import { useMovimientosGenerados } from '../../src/hooks/useMovimientosGenerados';
import {
  categoriasService,
  cuentasService,
  etiquetasService,
  lugaresService,
  mensajeDeError,
  movimientosService,
  type FiltrosMovimiento,
  type ResumenFiltrado,
} from '../../src/services';
import { Colors, Radius, Spacing } from '../../src/theme/colors';
import { hoyISO, rangoMes } from '../../src/utils/fechas';

interface CatalogoBasico {
  id: number;
  nombre: string;
  es_favorito?: boolean | number;
}

function getCurrentMonth(): string {
  return hoyISO().slice(0, 7);
}

function shiftMonth(yyyyMm: string, delta: number): string {
  const [yStr, mStr] = yyyyMm.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(yyyyMm: string | null): string {
  if (!yyyyMm) return 'Todo el histórico';
  const [y, m] = yyyyMm.split('-');
  const meses = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
  ];
  const idx = Number(m) - 1;
  return `${meses[idx] ?? m} ${y}`;
}

export default function HistorialScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ estado?: string; lugarId?: string }>();

  const [loading, setLoading] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [movimientos, setMovimientos] = useState<MovimientoListado[]>([]);
  const [resumen, setResumen] = useState<ResumenFiltrado | null>(null);

  // Catálogos para los filtros
  const [cuentas, setCuentas] = useState<CatalogoBasico[]>([]);
  const [categorias, setCategorias] = useState<CatalogoBasico[]>([]);
  const [lugares, setLugares] = useState<CatalogoBasico[]>([]);
  const [etiquetas, setEtiquetas] = useState<CatalogoBasico[]>([]);

  // Estados de filtros combinables
  const [busqueda, setBusqueda] = useState('');
  const [mesFiltro, setMesFiltro] = useState<string | null>(getCurrentMonth());
  const [cuentaId, setCuentaId] = useState<number | null>(null);
  const [categoriaId, setCategoriaId] = useState<number | null>(null);
  const [lugarId, setLugarId] = useState<number | null>(null);
  const [etiquetaId, setEtiquetaId] = useState<number | null>(null);
  const [estadoFiltro, setEstadoFiltro] = useState<
    'todos' | 'pagado' | 'pendiente'
  >('todos');

  const [filtrosModalVisible, setFiltrosModalVisible] = useState(false);

  // Sincronizar si llegamos desde el banner de "Pendientes" en Inicio
  useEffect(() => {
    if (params.estado === 'pendiente') {
      setEstadoFiltro('pendiente');
      setMesFiltro(null); // Ver todos los pendientes sin limitar al mes actual
    }
    if (params.lugarId) {
      setLugarId(Number(params.lugarId));
    }
    // Clears them, so the next tap on the banner counts as a change. Empty strings,
    // because useLocalSearchParams turns undefined into the text "undefined".
    if (params.estado || params.lugarId) {
      router.setParams({ estado: '', lugarId: '' });
    }
  }, [params.estado, params.lugarId, router]);

  // Number of the latest load, to discard the response of an earlier one
  const ultimaCarga = useRef(0);

  const cargarDatos = useCallback(async () => {
    const carga = ++ultimaCarga.current;
    const filtros: FiltrosMovimiento = {
      ...(mesFiltro ? rangoMes(mesFiltro) : {}),
      cuentaId: cuentaId ?? undefined,
      categoriaId: categoriaId ?? undefined,
      incluirSubcategorias: true,
      lugarId: lugarId ?? undefined,
      etiquetaIds: etiquetaId === null ? undefined : [etiquetaId],
      estado: estadoFiltro === 'todos' ? undefined : estadoFiltro,
      busqueda,
    };

    try {
      const [cts, cats, lugs, etqs, movs, totales] = await Promise.all([
        cuentasService.listar(false),
        categoriasService.listar(),
        lugaresService.listar(),
        etiquetasService.listar(),
        movimientosService.listar(filtros),
        movimientosService.obtenerResumenFiltrado(filtros),
      ]);
      if (carga !== ultimaCarga.current) return;

      setCuentas(cts);
      setCategorias(cats);
      // Favoritos primero en el selector de filtro de lugares
      setLugares(
        [...lugs].sort(
          (a, b) => Number(Boolean(b.es_favorito)) - Number(Boolean(a.es_favorito))
        )
      );
      setEtiquetas(etqs);
      setMovimientos(movs);
      setResumen(totales);
      setErrorCarga(false);
    } catch (error) {
      console.error('Error cargando historial:', error);
      if (carga === ultimaCarga.current) setErrorCarga(true);
    } finally {
      setLoading(false);
    }
  }, [
    mesFiltro,
    cuentaId,
    categoriaId,
    lugarId,
    etiquetaId,
    estadoFiltro,
    busqueda,
  ]);

  useFocusEffect(
    useCallback(() => {
      cargarDatos();
    }, [cargarDatos])
  );

  useMovimientosGenerados(cargarDatos);

  // Contador de filtros avanzados activos (excluyendo mes y búsqueda)
  const filtrosActivosCount = useMemo(() => {
    let count = 0;
    if (cuentaId !== null) count++;
    if (categoriaId !== null) count++;
    if (lugarId !== null) count++;
    if (etiquetaId !== null) count++;
    if (estadoFiltro !== 'todos') count++;
    return count;
  }, [cuentaId, categoriaId, lugarId, etiquetaId, estadoFiltro]);

  const limpiarTodosFiltros = () => {
    setCuentaId(null);
    setCategoriaId(null);
    setLugarId(null);
    setEtiquetaId(null);
    setEstadoFiltro('todos');
    setBusqueda('');
  };

  const handleOpcionesMovimiento = (item: MovimientoListado) => {
    const botones: {
      text: string;
      style?: 'default' | 'cancel' | 'destructive';
      onPress?: () => void;
    }[] = [];

    // Android shows three buttons at most. A tap on the transaction also opens the editor.
    if (item.estado === 'pendiente') {
      botones.push({
        text: 'Marcar como pagado',
        onPress: async () => {
          try {
            await movimientosService.cambiarEstado(item.id, 'pagado');
          } catch (error) {
            Alert.alert('Error', mensajeDeError(error, 'No se pudo marcar como pagado.'));
          }
          cargarDatos();
        },
      });
    } else {
      botones.push({
        text: 'Editar',
        onPress: () =>
          router.push({ pathname: '/nuevo', params: { id: String(item.id) } }),
      });
    }

    botones.push({
      text: 'Eliminar',
      style: 'destructive',
      onPress: () => confirmarEliminacion(item.id),
    });

    botones.push({ text: 'Cancelar', style: 'cancel' });

    Alert.alert(
      item.categoria_nombre || 'Movimiento',
      `${formatCurrency(item.importe)} · ${item.fecha}`,
      botones,
      { cancelable: true }
    );
  };

  const confirmarEliminacion = (id: number) => {
    Alert.alert(
      'Eliminar movimiento',
      'Esta acción actualizará los saldos y no se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await movimientosService.eliminar(id);
            } catch (error) {
              Alert.alert('No se pudo eliminar', mensajeDeError(error, 'Inténtalo de nuevo.'));
            }
            cargarDatos();
          },
        },
      ]
    );
  };

  if (errorCarga) {
    return (
      <SafeAreaView style={styles.center}>
        <ErrorCarga onReintentar={cargarDatos} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/*Cabecera y Navegación por Mes*/}
      <View style={styles.header}>
        <Text style={styles.screenTitle}>Historial</Text>

        <View style={styles.monthSelector}>
          <Pressable
            onPress={() =>
              setMesFiltro((prev) => shiftMonth(prev ?? getCurrentMonth(), -1))
            }
            style={styles.monthArrow}
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={18} color={Colors.textPrimary} />
          </Pressable>

          <Pressable
            onPress={() =>
              setMesFiltro((prev) => (prev ? null : getCurrentMonth()))
            }
            style={styles.monthCenter}
          >
            <Text style={styles.monthText}>{formatMonthLabel(mesFiltro)}</Text>
            <Text style={styles.monthHint}>
              {mesFiltro ? 'Toca para ver todo' : 'Toca para filtrar mes'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() =>
              setMesFiltro((prev) => shiftMonth(prev ?? getCurrentMonth(), 1))
            }
            style={styles.monthArrow}
            hitSlop={8}
          >
            <Ionicons
              name="chevron-forward"
              size={18}
              color={Colors.textPrimary}
            />
          </Pressable>
        </View>

        {/* Barra de búsqueda + Botón de Filtros */}
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={17} color={Colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar nota, lugar, categoría..."
              placeholderTextColor={Colors.textMuted}
              value={busqueda}
              onChangeText={setBusqueda}
            />
            {busqueda.length > 0 && (
              <Pressable
                onPress={() => setBusqueda('')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Borrar búsqueda"
              >
                <Ionicons
                  name="close-circle"
                  size={17}
                  color={Colors.textMuted}
                />
              </Pressable>
            )}
          </View>

          <Pressable
            style={[
              styles.filterBtn,
              filtrosActivosCount > 0 && styles.filterBtnActive,
            ]}
            onPress={() => setFiltrosModalVisible(true)}
          >
            <Ionicons
              name="options-outline"
              size={20}
              color={
                filtrosActivosCount > 0 ? Colors.white : Colors.textPrimary
              }
            />
            {filtrosActivosCount > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>
                  {filtrosActivosCount}
                </Text>
              </View>
            )}
          </Pressable>
        </View>

        {/* Chips rápidos de filtros activos */}
        {filtrosActivosCount > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.activeChipsRow}
          >
            {estadoFiltro !== 'todos' && (
              <Pressable
                style={styles.activeChip}
                onPress={() => setEstadoFiltro('todos')}
              >
                <Text style={styles.activeChipText}>
                  Estado: {estadoFiltro} ×
                </Text>
              </Pressable>
            )}
            {lugarId !== null && (
              <Pressable
                style={styles.activeChip}
                onPress={() => setLugarId(null)}
              >
                <Text style={styles.activeChipText}>
                  📍 {lugares.find((l) => l.id === lugarId)?.nombre ?? 'Lugar'} ×
                </Text>
              </Pressable>
            )}
            {cuentaId !== null && (
              <Pressable
                style={styles.activeChip}
                onPress={() => setCuentaId(null)}
              >
                <Text style={styles.activeChipText}>
                  {cuentas.find((c) => c.id === cuentaId)?.nombre ?? 'Cuenta'} ×
                </Text>
              </Pressable>
            )}
            {categoriaId !== null && (
              <Pressable
                style={styles.activeChip}
                onPress={() => setCategoriaId(null)}
              >
                <Text style={styles.activeChipText}>
                  {categorias.find((c) => c.id === categoriaId)?.nombre ??
                    'Categoría'}{' '}
                  ×
                </Text>
              </Pressable>
            )}
            {etiquetaId !== null && (
              <Pressable
                style={styles.activeChip}
                onPress={() => setEtiquetaId(null)}
              >
                <Text style={styles.activeChipText}>
                  #{etiquetas.find((e) => e.id === etiquetaId)?.nombre ?? 'Tag'}{' '}
                  ×
                </Text>
              </Pressable>
            )}
            <Pressable style={styles.clearAllChip} onPress={limpiarTodosFiltros}>
              <Text style={styles.clearAllText}>Limpiar</Text>
            </Pressable>
          </ScrollView>
        )}

        {/* Barra de resumen del filtro actual */}
        <View style={styles.statsBar}>
          <Text style={styles.statsCount}>
            {movimientos.length}{' '}
            {movimientos.length === 1 ? 'registro' : 'registros'}
          </Text>
          <View style={styles.statsAmounts}>
            <Text style={[styles.statVal, { color: Colors.emeraldDark }]}>
              +{formatCurrency(resumen?.totalIngresos ?? 0)}
            </Text>
            <Text style={styles.statDivider}>|</Text>
            <Text style={[styles.statVal, { color: Colors.pomegranate }]}>
              -{formatCurrency(resumen?.totalGastos ?? 0)}
            </Text>
          </View>
        </View>
        {resumen !== null && resumen.registrosPendientes > 0 && (
          <Text style={styles.statsPending}>
            Pendiente, sin contar arriba: +{formatCurrency(resumen.ingresosPendientes)} | -
            {formatCurrency(resumen.gastosPendientes)}
          </Text>
        )}
      </View>

      {/* Listado de Movimientos */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.emerald} />
        </View>
      ) : (
        <FlatList
          data={movimientos}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          renderItem={({ item }) => (
            <MovimientoItem
              item={item}
              onPress={(mov) =>
                router.push({
                  pathname: '/nuevo',
                  params: { id: String(mov.id) },
                })
              }
              onLongPress={handleOpcionesMovimiento}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons
                name="search-outline"
                size={34}
                color={Colors.textMuted}
              />
              <Text style={styles.emptyTitle}>Sin resultados</Text>
              <Text style={styles.emptySubtitle}>
                No hay movimientos que coincidan con los filtros seleccionados.
              </Text>
              {filtrosActivosCount > 0 && (
                <Pressable
                  style={styles.resetBtn}
                  onPress={limpiarTodosFiltros}
                >
                  <Text style={styles.resetBtnText}>Restablecer filtros</Text>
                </Pressable>
              )}
            </View>
          }
        />
      )}

      {/* Modal de Filtros Combinables */}
      <Modal
        visible={filtrosModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setFiltrosModalVisible(false)}
      >
        <SafeAreaView style={styles.modalSafe} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Pressable onPress={limpiarTodosFiltros}>
              <Text style={styles.modalReset}>Limpiar</Text>
            </Pressable>
            <Text style={styles.modalTitle}>Filtrar movimientos</Text>
            <Pressable
              onPress={() => setFiltrosModalVisible(false)}
              style={styles.modalDoneBtn}
            >
              <Text style={styles.modalDoneText}>Aplicar</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalScroll}>
            {/* Estado */}
            <View style={styles.filterGroup}>
              <Text style={styles.filterGroupTitle}>Estado</Text>
              <View style={styles.chipsWrap}>
                {(
                  [
                    { key: 'todos', label: 'Todos' },
                    { key: 'pagado', label: 'Pagados' },
                    { key: 'pendiente', label: 'Pendientes' },
                  ] as const
                ).map((st) => {
                  const active = estadoFiltro === st.key;
                  return (
                    <Pressable
                      key={st.key}
                      style={[styles.fChip, active && styles.fChipActive]}
                      onPress={() => setEstadoFiltro(st.key)}
                    >
                      <Text
                        style={[
                          styles.fChipText,
                          active && styles.fChipTextActive,
                        ]}
                      >
                        {st.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Lugar / Sitio de confianza */}
            <View style={styles.filterGroup}>
              <Text style={styles.filterGroupTitle}>
                Lugar / Sitio de confianza
              </Text>
              <View style={styles.chipsWrap}>
                {lugares.map((lug) => {
                  const active = lugarId === lug.id;
                  return (
                    <Pressable
                      key={lug.id}
                      style={[styles.fChip, active && styles.fChipActive]}
                      onPress={() => setLugarId(active ? null : lug.id)}
                    >
                      <Text
                        style={[
                          styles.fChipText,
                          active && styles.fChipTextActive,
                        ]}
                      >
                        {Boolean(lug.es_favorito) ? '★ ' : ''}
                        {lug.nombre}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Cuenta */}
            <View style={styles.filterGroup}>
              <Text style={styles.filterGroupTitle}>Cuenta</Text>
              <View style={styles.chipsWrap}>
                {cuentas.map((cta) => {
                  const active = cuentaId === cta.id;
                  return (
                    <Pressable
                      key={cta.id}
                      style={[styles.fChip, active && styles.fChipActive]}
                      onPress={() => setCuentaId(active ? null : cta.id)}
                    >
                      <Text
                        style={[
                          styles.fChipText,
                          active && styles.fChipTextActive,
                        ]}
                      >
                        {cta.nombre}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Categoría */}
            <View style={styles.filterGroup}>
              <Text style={styles.filterGroupTitle}>Categoría</Text>
              <View style={styles.chipsWrap}>
                {categorias.map((cat) => {
                  const active = categoriaId === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      style={[styles.fChip, active && styles.fChipActive]}
                      onPress={() => setCategoriaId(active ? null : cat.id)}
                    >
                      <Text
                        style={[
                          styles.fChipText,
                          active && styles.fChipTextActive,
                        ]}
                      >
                        {cat.nombre}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Etiquetas */}
            {etiquetas.length > 0 && (
              <View style={styles.filterGroup}>
                <Text style={styles.filterGroupTitle}>Etiquetas</Text>
                <View style={styles.chipsWrap}>
                  {etiquetas.map((etq) => {
                    const active = etiquetaId === etq.id;
                    return (
                      <Pressable
                        key={etq.id}
                        style={[styles.fChip, active && styles.fChipActive]}
                        onPress={() => setEtiquetaId(active ? null : etq.id)}
                      >
                        <Text
                          style={[
                            styles.fChipText,
                            active && styles.fChipTextActive,
                          ]}
                        >
                          #{etq.nombre}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 10,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.background,
    borderRadius: Radius.md,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  monthArrow: {
    padding: 6,
  },
  monthCenter: {
    alignItems: 'center',
  },
  monthText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  monthHint: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  filterBtn: {
    width: 44,
    height: 42,
    borderRadius: Radius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtnActive: {
    backgroundColor: Colors.emeraldDark,
    borderColor: Colors.emeraldDark,
  },
  filterBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    backgroundColor: Colors.pomegranate,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: {
    color: Colors.white,
    fontSize: 10,
    fontWeight: '800',
  },
  activeChipsRow: {
    gap: 6,
    paddingVertical: 2,
  },
  activeChip: {
    backgroundColor: Colors.emeraldLight,
    borderWidth: 1,
    borderColor: Colors.emerald,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  activeChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.emeraldDark,
  },
  clearAllChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  clearAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.pomegranate,
  },
  statsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  statsCount: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  statsPending: {
    fontSize: 12,
    color: Colors.warning,
    textAlign: 'right',
  },
  statsAmounts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statVal: {
    fontSize: 13,
    fontWeight: '700',
  },
  statDivider: {
    color: Colors.border,
  },
  listContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl *2,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl* 2,
    paddingHorizontal: Spacing.lg,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  resetBtn: {
    marginTop: 8,
    backgroundColor: Colors.emeraldDark,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: Radius.full,
  },
  resetBtnText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 13,
  },
  modalSafe: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalReset: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.pomegranate,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  modalDoneBtn: {
    backgroundColor: Colors.emeraldDark,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  modalDoneText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 13,
  },
  modalScroll: {
    padding: Spacing.md,
    gap: Spacing.lg,
    paddingBottom: Spacing.xl * 2,
  },
  filterGroup: {
    gap: 8,
  },
  filterGroupTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  fChip: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
  },
  fChipActive: {
    backgroundColor: Colors.emeraldDark,
    borderColor: Colors.emeraldDark,
  },
  fChipText: {
    fontSize: 13,
    color: Colors.textPrimary,
    fontWeight: '500',
  },
  fChipTextActive: {
    color: Colors.white,
    fontWeight: '700',
  },
});
