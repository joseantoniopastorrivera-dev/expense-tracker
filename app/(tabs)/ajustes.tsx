// app/(tabs)/ajustes.tsx
import React, { useCallback, useState } from 'react';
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
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  actualizarLugarFavorito,
  crearCategoria,
  crearCuenta,
  crearLugar,
  eliminarCategoria,
  eliminarCuenta,
  eliminarLugar,
  listarCategorias,
  listarCuentas,
  listarLugares,
} from '../../src/services/catalogosService';
import {
  exportarCSV,
  exportarDatabaseSQLite,
} from '../../src/services/exportService';
import {
  crearRecurrente,
  eliminarRecurrente,
  listarRecurrentes,
  toggleRecurrenteActivo,
} from '../../src/services/recurrentesService';
import { formatCurrency } from '../../src/components/MovimientoItem';
import { Colors, Radius, Spacing } from '../../src/theme/colors';

type SeccionCatalogo = 'cuentas' | 'categorias' | 'lugares' | 'recurrentes';

interface CuentaItem {
  id: number;
  nombre: string;
  saldo_inicial?: number;
}

interface CategoriaItem {
  id: number;
  nombre: string;
  tipo: 'gasto' | 'ingreso';
  padre_id?: number | null;
}

interface LugarItem {
  id: number;
  nombre: string;
  es_favorito?: boolean | number;
}

interface RecurrenteItem {
  id: number;
  concepto: string;
  tipo: 'gasto' | 'ingreso';
  importe: number;
  frecuencia: 'semanal' | 'mensual' | 'anual';
  dia_ejecucion: number;
  activo: boolean | number;
  cuenta_nombre?: string;
  categoria_nombre?: string;
}

function getDateRanges() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hoy = `${y}-${m}-${d}`;

  // Inicio de semana (lunes)
  const dayOfWeek = now.getDay() === 0 ? 6 : now.getDay() - 1;
  const monday = new Date(now);
  monday.setDate(now.getDate() - dayOfWeek);
  const inicioSemana = `${monday.getFullYear()}-${String(
    monday.getMonth() + 1
  ).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;

  // Inicio de mes
  const inicioMes = `${y}-${m}-01`;

  return { hoy, inicioSemana, inicioMes };
}

export default function AjustesScreen() {
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);
  const [seccionActiva, setSeccionActiva] =
    useState<SeccionCatalogo>('cuentas');

  // Datos de catálogos
  const [cuentas, setCuentas] = useState<CuentaItem[]>([]);
  const [categorias, setCategorias] = useState<CategoriaItem[]>([]);
  const [lugares, setLugares] = useState<LugarItem[]>([]);
  const [recurrentes, setRecurrentes] = useState<RecurrenteItem[]>([]);

  // Formularios de creación rápida
  const [nuevaCuentaNombre, setNuevaCuentaNombre] = useState('');
  const [nuevaCuentaSaldo, setNuevaCuentaSaldo] = useState('');

  const [nuevaCatNombre, setNuevaCatNombre] = useState('');
  const [nuevaCatTipo, setNuevaCatTipo] = useState<'gasto' | 'ingreso'>(
    'gasto'
  );

  const [nuevoLugarNombre, setNuevoLugarNombre] = useState('');
  const [nuevoLugarFav, setNuevoLugarFav] = useState(true);

  const [recConcepto, setRecConcepto] = useState('');
  const [recImporte, setRecImporte] = useState('');
  const [recTipo, setRecTipo] = useState<'gasto' | 'ingreso'>('gasto');
  const [recDia, setRecDia] = useState('1');
  const [recCuentaId, setRecCuentaId] = useState<number | null>(null);
  const [recCategoriaId, setRecCategoriaId] = useState<number | null>(null);

  const cargarCatalogos = useCallback(async () => {
    try {
      const [cts, cats, lugs, recs] = await Promise.all([
        listarCuentas(),
        listarCategorias(),
        listarLugares(),
        listarRecurrentes(),
      ]);

      setCuentas(cts);
      setCategorias(cats);
      setLugares(
        [...lugs].sort(
          (a, b) =>
            Number(Boolean(b.es_favorito)) - Number(Boolean(a.es_favorito))
        )
      );
      setRecurrentes(recs);

      if (cts.length > 0 && !recCuentaId) setRecCuentaId(cts[0].id);
      const catsGasto = cats.filter((c) => c.tipo === 'gasto');
      if (catsGasto.length > 0 && !recCategoriaId) {
        setRecCategoriaId(catsGasto[0].id);
      }
    } catch (error) {
      console.error('Error cargando ajustes:', error);
    } finally {
      setLoading(false);
    }
  }, [recCuentaId, recCategoriaId]);

  useFocusEffect(
    useCallback(() => {
      cargarCatalogos();
    }, [cargarCatalogos])
  );

  // --- EXPORTACIÓN ---
  const handleExportDB = async () => {
    try {
      setExporting('db');
      await exportarDatabaseSQLite();
    } catch (err) {
      console.error('Error exportando .db:', err);
      Alert.alert(
        'Error al exportar',
        'No se pudo compartir el archivo de base de datos SQLite.'
      );
    } finally {
      setExporting(null);
    }
  };

  const handleExportCSV = async (
    rango: 'semana' | 'mes' | 'todo'
  ) => {
    try {
      setExporting(`csv-${rango}`);
      const { hoy, inicioSemana, inicioMes } = getDateRanges();

      if (rango === 'semana') {
        await exportarCSV({ fechaInicio: inicioSemana, fechaFin: hoy });
      } else if (rango === 'mes') {
        await exportarCSV({ fechaInicio: inicioMes, fechaFin: hoy });
      } else {
        await exportarCSV({});
      }
    } catch (err) {
      console.error('Error exportando .csv:', err);
      Alert.alert(
        'Error al exportar CSV',
        'No se pudo generar o compartir el archivo CSV.'
      );
    } finally {
      setExporting(null);
    }
  };

  // --- ACCIONES CATÁLOGOS ---
  const handleAddCuenta = async () => {
    const nombre = nuevaCuentaNombre.trim();
    if (!nombre) return;
    const saldoInicial = parseFloat(nuevaCuentaSaldo.replace(',', '.')) || 0;
    await crearCuenta({ nombre, saldo_inicial: saldoInicial });
    setNuevaCuentaNombre('');
    setNuevaCuentaSaldo('');
    cargarCatalogos();
  };

  const handleAddCategoria = async () => {
    const nombre = nuevaCatNombre.trim();
    if (!nombre) return;
    await crearCategoria({ nombre, tipo: nuevaCatTipo });
    setNuevaCatNombre('');
    cargarCatalogos();
  };

  const handleAddLugar = async () => {
    const nombre = nuevoLugarNombre.trim();
    if (!nombre) return;
    await crearLugar({ nombre, es_favorito: nuevoLugarFav });
    setNuevoLugarNombre('');
    cargarCatalogos();
  };

  const handleToggleFavorito = async (lugar: LugarItem) => {
    await actualizarLugarFavorito(lugar.id, !Boolean(lugar.es_favorito));
    cargarCatalogos();
  };

  const handleAddRecurrente = async () => {
    const concepto = recConcepto.trim();
    const importe = parseFloat(recImporte.replace(',', '.'));
    const dia = Math.min(28, Math.max(1, parseInt(recDia, 10) || 1));

    if (!concepto || isNaN(importe) || importe <= 0 || !recCuentaId) {
      Alert.alert(
        'Datos incompletos',
        'Indica concepto, importe válido y cuenta.'
      );
      return;
    }

    await crearRecurrente({
      concepto,
      tipo: recTipo,
      importe,
      frecuencia: 'mensual',
      dia_ejecucion: dia,
      cuenta_id: recCuentaId,
      categoria_id: recCategoriaId,
    });

    setRecConcepto('');
    setRecImporte('');
    cargarCatalogos();
  };

  const confirmarBorrado = (titulo: string, onConfirm: () => Promise<void>) => {
    Alert.alert(
      `Eliminar ${titulo}`,
      'Si tiene movimientos asociados podría no permitirse o quedar sin referencia.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await onConfirm();
              cargarCatalogos();
            } catch (e) {
              Alert.alert(
                'No se pudo eliminar',
                'Asegúrate de que no existan movimientos vinculados.'
              );
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={Colors.emerald} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.screenTitle}>Ajustes y Datos</Text>

          {/* BLOQUE EXPORTACIÓN METABASE / CSV */}
          <View style={styles.exportCard}>
            <View style={styles.exportHeader}>
              <View style={styles.exportIconCircle}>
                <Ionicons
                  name="analytics-outline"
                  size={22}
                  color={Colors.emeraldDark}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.exportTitle}>
                  Exportar hacia PC / Metabase
                </Text>
                <Text style={styles.exportSubtitle}>
                  Copia 100 % local de SQLite o tablas CSV filtradas
                </Text>
              </View>
            </View>

            {/* Botón Principal .DB */}
            <Pressable
              style={({ pressed }) => [
                styles.dbButton,
                pressed && { opacity: 0.9 },
              ]}
              onPress={handleExportDB}
              disabled={exporting !== null}
            >
              {exporting === 'db' ? (
                <ActivityIndicator color={Colors.white} size="small" />
              ) : (
                <>
                  <Ionicons
                    name="server-outline"
                    size={20}
                    color={Colors.white}
                  />
                  <Text style={styles.dbButtonText}>
                    Exportar Base de Datos (.db)
                  </Text>
                </>
              )}
            </Pressable>

            {/* Botones Rápidos .CSV */}
            <Text style={styles.csvSectionLabel}>Exportar movimientos (.csv)</Text>
            <View style={styles.csvRow}>
              {(
                [
                  { key: 'semana', label: 'Esta semana' },
                  { key: 'mes', label: 'Este mes' },
                  { key: 'todo', label: 'Histórico' },
                ] as const
              ).map((btn) => (
                <Pressable
                  key={btn.key}
                  style={styles.csvBtn}
                  onPress={() => handleExportCSV(btn.key)}
                  disabled={exporting !== null}
                >
                  {exporting === `csv-${btn.key}` ? (
                    <ActivityIndicator
                      size="small"
                      color={Colors.emeraldDark}
                    />
                  ) : (
                    <>
                      <Ionicons
                        name="document-text-outline"
                        size={16}
                        color={Colors.emeraldDark}
                      />
                      <Text style={styles.csvBtnText}>{btn.label}</Text>
                    </>
                  )}
                </Pressable>
              ))}
            </View>
          </View>

          {/* SELECTOR DE CATÁLOGOS */}
          <View style={styles.catalogSection}>
            <Text style={styles.sectionTitle}>Catálogos y Automatización</Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabsRow}
            >
              {(
                [
                  { key: 'cuentas', label: `Cuentas (${cuentas.length})` },
                  {
                    key: 'categorias',
                    label: `Categorías (${categorias.length})`,
                  },
                  { key: 'lugares', label: `Lugares (${lugares.length})` },
                  {
                    key: 'recurrentes',
                    label: `Recurrentes (${recurrentes.length})`,
                  },
                ] as const
              ).map((tab) => {
                const active = seccionActiva === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    style={[styles.catTab, active && styles.catTabActive]}
                    onPress={() => setSeccionActiva(tab.key)}
                  >
                    <Text
                      style={[
                        styles.catTabText,
                        active && styles.catTabTextActive,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* 1. GESTIÓN DE CUENTAS */}
            {seccionActiva === 'cuentas' && (
              <View style={styles.managerCard}>
                <View style={styles.inlineForm}>
                  <TextInput
                    style={[styles.input, { flex: 2 }]}
                    placeholder="Nombre (ej. Banco, Efectivo)"
                    placeholderTextColor={Colors.textMuted}
                    value={nuevaCuentaNombre}
                    onChangeText={setNuevaCuentaNombre}
                  />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Saldo ini."
                    placeholderTextColor={Colors.textMuted}
                    keyboardType="decimal-pad"
                    value={nuevaCuentaSaldo}
                    onChangeText={setNuevaCuentaSaldo}
                  />
                  <Pressable style={styles.addBtn} onPress={handleAddCuenta}>
                    <Ionicons name="add" size={22} color={Colors.white} />
                  </Pressable>
                </View>

                {cuentas.map((c) => (
                  <View key={c.id} style={styles.listRow}>
                    <View style={styles.listRowLeft}>
                      <Ionicons
                        name="wallet-outline"
                        size={18}
                        color={Colors.emeraldDark}
                      />
                      <Text style={styles.rowTitle}>{c.nombre}</Text>
                    </View>
                    <Pressable
                      onPress={() =>
                        confirmarBorrado(c.nombre, () => eliminarCuenta(c.id))
                      }
                      hitSlop={8}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color={Colors.pomegranate}
                      />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}

            {/* 2. GESTIÓN DE CATEGORÍAS */}
            {seccionActiva === 'categorias' && (
              <View style={styles.managerCard}>
                <View style={styles.typeToggleRow}>
                  {(['gasto', 'ingreso'] as const).map((t) => (
                    <Pressable
                      key={t}
                      style={[
                        styles.miniTypeBtn,
                        nuevaCatTipo === t && {
                          backgroundColor:
                            t === 'gasto'
                              ? Colors.pomegranate
                              : Colors.emeraldDark,
                        },
                      ]}
                      onPress={() => setNuevaCatTipo(t)}
                    >
                      <Text
                        style={[
                          styles.miniTypeText,
                          nuevaCatTipo === t && { color: Colors.white },
                        ]}
                      >
                        {t === 'gasto' ? 'Gasto' : 'Ingreso'}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.inlineForm}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Nueva categoría..."
                    placeholderTextColor={Colors.textMuted}
                    value={nuevaCatNombre}
                    onChangeText={setNuevaCatNombre}
                  />
                  <Pressable style={styles.addBtn} onPress={handleAddCategoria}>
                    <Ionicons name="add" size={22} color={Colors.white} />
                  </Pressable>
                </View>

                {categorias.map((cat) => (
                  <View key={cat.id} style={styles.listRow}>
                    <View style={styles.listRowLeft}>
                      <View
                        style={[
                          styles.dot,
                          {
                            backgroundColor:
                              cat.tipo === 'gasto'
                                ? Colors.pomegranate
                                : Colors.emeraldDark,
                          },
                        ]}
                      />
                      <Text style={styles.rowTitle}>
                        {cat.padre_id ? `↳ ${cat.nombre}` : cat.nombre}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() =>
                        confirmarBorrado(cat.nombre, () =>
                          eliminarCategoria(cat.id)
                        )
                      }
                      hitSlop={8}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color={Colors.pomegranate}
                      />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}

            {/* 3. GESTIÓN DE LUGARES / SITIOS DE CONFIANZA */}
            {seccionActiva === 'lugares' && (
              <View style={styles.managerCard}>
                <View style={styles.inlineForm}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Ej. Vinoteca, Supermercado..."
                    placeholderTextColor={Colors.textMuted}
                    value={nuevoLugarNombre}
                    onChangeText={setNuevoLugarNombre}
                  />
                  <Pressable
                    style={[
                      styles.favToggleBtn,
                      nuevoLugarFav && styles.favToggleBtnActive,
                    ]}
                    onPress={() => setNuevoLugarFav((prev) => !prev)}
                  >
                    <Ionicons
                      name={nuevoLugarFav ? 'star' : 'star-outline'}
                      size={20}
                      color={nuevoLugarFav ? Colors.warning : Colors.textMuted}
                    />
                  </Pressable>
                  <Pressable style={styles.addBtn} onPress={handleAddLugar}>
                    <Ionicons name="add" size={22} color={Colors.white} />
                  </Pressable>
                </View>

                {lugares.map((lug) => {
                  const isFav = Boolean(lug.es_favorito);
                  return (
                    <View key={lug.id} style={styles.listRow}>
                      <Pressable
                        style={styles.listRowLeft}
                        onPress={() => handleToggleFavorito(lug)}
                      >
                        <Ionicons
                          name={isFav ? 'star' : 'star-outline'}
                          size={20}
                          color={isFav ? Colors.warning : Colors.textMuted}
                        />
                        <Text style={styles.rowTitle}>{lug.nombre}</Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          confirmarBorrado(lug.nombre, () =>
                            eliminarLugar(lug.id)
                          )
                        }
                        hitSlop={8}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={18}
                          color={Colors.pomegranate}
                        />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            )}

            {/* 4. GESTIÓN DE RECURRENTES MENSUALES */}
            {seccionActiva === 'recurrentes' && (
              <View style={styles.managerCard}>
                <View style={styles.typeToggleRow}>
                  {(['gasto', 'ingreso'] as const).map((t) => (
                    <Pressable
                      key={t}
                      style={[
                        styles.miniTypeBtn,
                        recTipo === t && {
                          backgroundColor:
                            t === 'gasto'
                              ? Colors.pomegranate
                              : Colors.emeraldDark,
                        },
                      ]}
                      onPress={() => setRecTipo(t)}
                    >
                      <Text
                        style={[
                          styles.miniTypeText,
                          recTipo === t && { color: Colors.white },
                        ]}
                      >
                        {t === 'gasto' ? 'Gasto fijo' : 'Ingreso fijo'}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.inlineForm}>
                  <TextInput
                    style={[styles.input, { flex: 2 }]}
                    placeholder="Concepto (ej. Gimnasio, Nómina)"
                    placeholderTextColor={Colors.textMuted}
                    value={recConcepto}
                    onChangeText={setRecConcepto}
                  />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Importe €"
                    placeholderTextColor={Colors.textMuted}
                    keyboardType="decimal-pad"
                    value={recImporte}
                    onChangeText={setRecImporte}
                  />
                </View>

                <View style={styles.inlineForm}>
                  <View style={styles.dayInputBox}>
                    <Text style={styles.dayLabel}>Día mes:</Text>
                    <TextInput
                      style={styles.dayInput}
                      value={recDia}
                      onChangeText={setRecDia}
                      keyboardType="number-pad"
                      maxLength={2}
                    />
                  </View>

                  <Pressable
                    style={[styles.addBtn, { flex: 1 }]}
                    onPress={handleAddRecurrente}
                  >
                    <Ionicons name="repeat" size={18} color={Colors.white} />
                    <Text style={styles.addBtnLabel}>Añadir mensual</Text>
                  </Pressable>
                </View>

                {recurrentes.map((rec) => {
                  const activo = Boolean(rec.activo);
                  return (
                    <View key={rec.id} style={styles.listRow}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.rowTitle}>{rec.concepto}</Text>
                        <Text style={styles.rowSub}>
                          Día {rec.dia_ejecucion} ·{' '}
                          <Text
                            style={{
                              color:
                                rec.tipo === 'gasto'
                                  ? Colors.pomegranate
                                  : Colors.emeraldDark,
                              fontWeight: '700',
                            }}
                          >
                            {rec.tipo === 'gasto' ? '-' : '+'}
                            {formatCurrency(rec.importe)}
                          </Text>
                        </Text>
                      </View>

                      <View style={styles.recActions}>
                        <Switch
                          value={activo}
                          onValueChange={async (val) => {
                            await toggleRecurrenteActivo(rec.id, val);
                            cargarCatalogos();
                          }}
                          trackColor={{
                            false: Colors.border,
                            true: Colors.emerald,
                          }}
                          thumbColor={
                            Platform.OS === 'android' ? Colors.white : undefined
                          }
                        />
                        <Pressable
                          onPress={() =>
                            confirmarBorrado(rec.concepto, () =>
                              eliminarRecurrente(rec.id)
                            )
                          }
                          hitSlop={8}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={18}
                            color={Colors.pomegranate}
                          />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl * 2,
    gap: Spacing.lg,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  exportCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  exportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  exportIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.emeraldLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  exportSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  dbButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.emeraldDark,
    paddingVertical: 13,
    borderRadius: Radius.md,
  },
  dbButtonText: {
    color: Colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  csvSectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 2,
  },
  csvRow: {
    flexDirection: 'row',
    gap: 8,
  },
  csvBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Colors.emeraldLight,
    borderWidth: 1,
    borderColor: Colors.emerald,
    paddingVertical: 10,
    borderRadius: Radius.md,
  },
  csvBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.emeraldDark,
  },
  catalogSection: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  tabsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  catTab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  catTabActive: {
    backgroundColor: Colors.textPrimary,
    borderColor: Colors.textPrimary,
  },
  catTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  catTabTextActive: {
    color: Colors.white,
  },
  managerCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 10,
  },
  typeToggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  miniTypeBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceAlt,
    alignItems: 'center',
  },
  miniTypeText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  inlineForm: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  input: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    height: 40,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  addBtn: {
    flexDirection: 'row',
    backgroundColor: Colors.emeraldDark,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  addBtnLabel: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 13,
  },
  favToggleBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favToggleBtnActive: {
    backgroundColor: Colors.warningLight,
    borderColor: Colors.warning,
  },
  dayInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    height: 40,
    gap: 6,
  },
  dayLabel: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  dayInput: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    minWidth: 28,
    textAlign: 'center',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceAlt,
  },
  listRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  rowSub: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  recActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
