// app/(tabs)/ajustes.tsx
import React, { useCallback, useRef, useState } from 'react';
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
  categoriasService,
  cuentasService,
  exportService,
  lugaresService,
  mensajeDeError,
  recurrentesService,
  type RangoExportacionCSV,
  type RecurrenteDetallado,
} from '../../src/services';
import type { Categoria, Cuenta, Lugar } from '../../src/models';
import { ErrorCarga } from '../../src/components/ErrorCarga';
import { formatCurrency } from '../../src/components/MovimientoItem';
import { Colors, Radius, Spacing } from '../../src/theme/colors';
import { parseImporte } from '../../src/utils/dinero';
import { hoyISO, proximoDiaDelMes } from '../../src/utils/fechas';

type SeccionCatalogo = 'cuentas' | 'categorias' | 'lugares' | 'recurrentes';

export default function AjustesScreen() {
  const [loading, setLoading] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [seccionActiva, setSeccionActiva] =
    useState<SeccionCatalogo>('cuentas');

  // Datos de catálogos
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [lugares, setLugares] = useState<Lugar[]>([]);
  const [recurrentes, setRecurrentes] = useState<RecurrenteDetallado[]>([]);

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
        cuentasService.listar(false),
        categoriasService.listar(),
        lugaresService.listar(),
        recurrentesService.listar(),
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
      setErrorCarga(false);

      // Drops a selection that its chips no longer show
      const activas = cts.filter((c) => c.activa);
      setRecCuentaId((prev) => (activas.find((c) => c.id === prev) ?? activas[0])?.id ?? null);
      setRecCategoriaId((prev) => cats.find((c) => c.id === prev)?.id ?? null);
    } catch (error) {
      console.error('Error cargando ajustes:', error);
      setErrorCarga(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargarCatalogos();
    }, [cargarCatalogos])
  );

  // --- EXPORTACIÓN ---
  const handleExportDB = async () => {
    try {
      setExporting('db');
      await exportService.exportarBaseDeDatos();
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
    rango: Exclude<RangoExportacionCSV, 'personalizado'>
  ) => {
    try {
      setExporting(`csv-${rango}`);
      await exportService.exportarCSV({ rango });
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
  // A ref, because a second tap can arrive before a state change renders
  const guardando = useRef(false);

  const guardar = async (accion: () => Promise<unknown>, mensaje: string) => {
    if (guardando.current) return;
    guardando.current = true;
    try {
      await accion();
    } catch (error) {
      Alert.alert('No se pudo guardar', mensajeDeError(error, mensaje));
    } finally {
      guardando.current = false;
    }
    cargarCatalogos();
  };

  const handleAddCuenta = async () => {
    const nombre = nuevaCuentaNombre.trim();
    if (!nombre) return;
    const saldoInicial = nuevaCuentaSaldo.trim() ? parseImporte(nuevaCuentaSaldo) : 0;
    if (saldoInicial === null) {
      Alert.alert('Saldo inválido', 'Introduce una cantidad, por ejemplo 1.234,56.');
      return;
    }
    await guardar(async () => {
      await cuentasService.crear({
        nombre,
        tipo: 'banco',
        saldo_inicial: saldoInicial,
        activa: 1,
      });
      setNuevaCuentaNombre('');
      setNuevaCuentaSaldo('');
    }, 'Comprueba que no exista otra cuenta con ese nombre.');
  };

  const handleAddCategoria = async () => {
    const nombre = nuevaCatNombre.trim();
    if (!nombre) return;
    await guardar(async () => {
      await categoriasService.crear({
        nombre,
        tipo: nuevaCatTipo,
        padre_id: null,
        icono: null,
        color: null,
      });
      setNuevaCatNombre('');
    }, 'Inténtalo de nuevo.');
  };

  const handleAddLugar = async () => {
    const nombre = nuevoLugarNombre.trim();
    if (!nombre) return;
    await guardar(async () => {
      await lugaresService.crear({
        nombre,
        categoria_id: null,
        es_favorito: nuevoLugarFav ? 1 : 0,
        notas: null,
      });
      setNuevoLugarNombre('');
    }, 'Comprueba que no exista otro sitio con ese nombre.');
  };

  const handleToggleFavorito = (lugar: Lugar) =>
    guardar(() => lugaresService.alternarFavorito(lugar.id), 'Inténtalo de nuevo.');

  const handleAddRecurrente = async () => {
    const concepto = recConcepto.trim();
    // Empty form: a second tap lands here once the first has saved the rule
    if (!concepto && !recImporte.trim()) return;
    const importe = parseImporte(recImporte);
    const dia = Number(recDia);

    if (!concepto || importe === null || importe <= 0 || !recCuentaId || !recCategoriaId) {
      Alert.alert(
        'Datos incompletos',
        'Indica concepto, importe válido, cuenta y categoría.'
      );
      return;
    }
    if (!Number.isInteger(dia) || dia < 1 || dia > 31) {
      Alert.alert('Día inválido', 'Indica un día del 1 al 31.');
      return;
    }

    await guardar(async () => {
      await recurrentesService.crear({
        concepto,
        tipo: recTipo,
        importe,
        cuenta_id: recCuentaId,
        cuenta_destino_id: null,
        categoria_id: recCategoriaId,
        frecuencia: 'mensual',
        dia_ejecucion: dia,
        proxima_fecha: proximoDiaDelMes(dia, hoyISO()),
        activa: 1,
      });
      // The first date can be today
      await recurrentesService.procesarVencidos();
      setRecConcepto('');
      setRecImporte('');
    }, 'Inténtalo de nuevo.');
  };

  const confirmarBorrado = (titulo: string, onConfirm: () => Promise<void>) => {
    Alert.alert(
      `Eliminar ${titulo}`,
      'Esta acción no se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await onConfirm();
              cargarCatalogos();
            } catch (error) {
              Alert.alert(
                'No se pudo eliminar',
                mensajeDeError(error, 'Inténtalo de nuevo.')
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
          {errorCarga && <ErrorCarga onReintentar={cargarCatalogos} />}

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
                  { key: 'semanal', label: 'Esta semana' },
                  { key: 'mensual', label: 'Este mes' },
                  { key: 'historico', label: 'Histórico' },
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
              keyboardShouldPersistTaps="handled"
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
                    // A debt needs the minus sign, which decimal-pad lacks on both systems
                    keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
                    value={nuevaCuentaSaldo}
                    onChangeText={setNuevaCuentaSaldo}
                  />
                  <Pressable
                    style={styles.addBtn}
                    onPress={handleAddCuenta}
                    accessibilityRole="button"
                    accessibilityLabel="Añadir cuenta"
                  >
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
                    <View style={styles.recActions}>
                      <Switch
                        accessibilityLabel={`Cuenta ${c.nombre} activa`}
                        value={Boolean(c.activa)}
                        onValueChange={(val) =>
                          guardar(
                            () => cuentasService.actualizar(c.id, { activa: val ? 1 : 0 }),
                            'Inténtalo de nuevo.'
                          )
                        }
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
                          confirmarBorrado(c.nombre, () =>
                            cuentasService.eliminar(c.id)
                          )
                        }
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Eliminar ${c.nombre}`}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={18}
                          color={Colors.pomegranate}
                        />
                      </Pressable>
                    </View>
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
                  <Pressable
                    style={styles.addBtn}
                    onPress={handleAddCategoria}
                    accessibilityRole="button"
                    accessibilityLabel="Añadir categoría"
                  >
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
                          categoriasService.eliminar(cat.id)
                        )
                      }
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Eliminar ${cat.nombre}`}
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
                    accessibilityRole="switch"
                    accessibilityLabel="Sitio favorito"
                    accessibilityState={{ checked: nuevoLugarFav }}
                  >
                    <Ionicons
                      name={nuevoLugarFav ? 'star' : 'star-outline'}
                      size={20}
                      color={nuevoLugarFav ? Colors.warning : Colors.textMuted}
                    />
                  </Pressable>
                  <Pressable
                    style={styles.addBtn}
                    onPress={handleAddLugar}
                    accessibilityRole="button"
                    accessibilityLabel="Añadir lugar"
                  >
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
                        accessibilityRole="switch"
                        accessibilityLabel={`Sitio ${lug.nombre} favorito`}
                        accessibilityState={{ checked: isFav }}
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
                            lugaresService.eliminar(lug.id)
                          )
                        }
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Eliminar ${lug.nombre}`}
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
                      onPress={() => {
                        setRecTipo(t);
                        setRecCategoriaId(null);
                      }}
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

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.tabsRow}
                  keyboardShouldPersistTaps="handled"
                >
                  {cuentas
                    .filter((c) => c.activa)
                    .map((opcion) => {
                    const active = recCuentaId === opcion.id;
                    return (
                      <Pressable
                        key={opcion.id}
                        style={[styles.catTab, active && styles.catTabActive]}
                        onPress={() => setRecCuentaId(opcion.id)}
                      >
                        <Text style={[styles.catTabText, active && styles.catTabTextActive]}>
                          {opcion.nombre}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.tabsRow}
                  keyboardShouldPersistTaps="handled"
                >
                  {categorias
                    .filter((c) => c.tipo === recTipo)
                    .map((opcion) => {
                    const active = recCategoriaId === opcion.id;
                    return (
                      <Pressable
                        key={opcion.id}
                        style={[styles.catTab, active && styles.catTabActive]}
                        onPress={() => setRecCategoriaId(active ? null : opcion.id)}
                      >
                        <Text style={[styles.catTabText, active && styles.catTabTextActive]}>
                          {opcion.nombre}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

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
                  const activo = Boolean(rec.activa);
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
                          accessibilityLabel={`Recurrente ${rec.concepto} activo`}
                          value={activo}
                          onValueChange={() =>
                            guardar(
                              () => recurrentesService.alternarActiva(rec.id),
                              'Inténtalo de nuevo.'
                            )
                          }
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
                              recurrentesService.eliminar(rec.id)
                            )
                          }
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={`Eliminar ${rec.concepto}`}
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
