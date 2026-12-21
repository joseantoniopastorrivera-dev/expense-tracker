// app/nuevo.tsx
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  categoriasService,
  cuentasService,
  etiquetasService,
  lugaresService,
  mensajeDeError,
  movimientosService,
} from '../src/services';
import {
  FechaHoraInput,
  getCurrentTimeHHMM,
} from '../src/components/FechaHoraInput';
import { LugarItem, LugarSelector } from '../src/components/LugarSelector';
import { Colors, Radius, Spacing } from '../src/theme/colors';
import type {
  Categoria,
  Cuenta,
  EstadoMovimiento,
  Etiqueta,
  TipoMovimiento,
} from '../src/models';
import { importeEditable, parseImporte } from '../src/utils/dinero';
import { hoyISO } from '../src/utils/fechas';

export default function NuevoMovimientoScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const editId = params.id ? Number(params.id) : null;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Catálogos
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [lugares, setLugares] = useState<LugarItem[]>([]);
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([]);

  // Campos del formulario
  const [tipo, setTipo] = useState<TipoMovimiento>('gasto');
  const [importeStr, setImporteStr] = useState('');
  const [cuentaId, setCuentaId] = useState<number | null>(null);
  const [cuentaDestinoId, setCuentaDestinoId] = useState<number | null>(null);
  const [categoriaPadreId, setCategoriaPadreId] = useState<number | null>(null);
  const [subcategoriaId, setSubcategoriaId] = useState<number | null>(null);
  const [lugarId, setLugarId] = useState<number | null>(null);
  const [fecha, setFecha] = useState<string>(hoyISO());
  const [incluirHora, setIncluirHora] = useState<boolean>(false);
  const [hora, setHora] = useState<string>(getCurrentTimeHHMM());
  const [estado, setEstado] = useState<EstadoMovimiento>('pagado');
  const [etiquetasIds, setEtiquetasIds] = useState<number[]>([]);
  const [nuevaEtiqueta, setNuevaEtiqueta] = useState('');
  const [nota, setNota] = useState('');

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        const [cts, cats, lugs, etqs] = await Promise.all([
          cuentasService.listar(),
          categoriasService.listar(),
          lugaresService.listar(),
          etiquetasService.listar(),
        ]);

        if (!active) return;
        setCuentas(cts);
        setCategorias(cats);
        setLugares(lugs);
        setEtiquetas(etqs);

        if (cts.length > 0) {
          setCuentaId(cts[0].id);
          if (cts.length > 1) setCuentaDestinoId(cts[1].id);
        }

        // Si venimos en modo edición desde Historial
        if (editId) {
          const mov = await movimientosService.obtenerPorId(editId);
          if (mov && active) {
            setTipo(mov.tipo);
            setImporteStr(importeEditable(mov.importe));
            setCuentaId(mov.cuenta_id);
            setCuentaDestinoId(mov.cuenta_destino_id);

            if (mov.categoria_id) {
              const catObj = cats.find((c) => c.id === mov.categoria_id);
              if (catObj?.padre_id) {
                setCategoriaPadreId(catObj.padre_id);
                setSubcategoriaId(catObj.id);
              } else {
                setCategoriaPadreId(mov.categoria_id);
                setSubcategoriaId(null);
              }
            }

            setLugarId(mov.lugar_id);
            setFecha(mov.fecha);
            if (mov.hora) {
              setIncluirHora(true);
              setHora(mov.hora);
            }
            setEstado(mov.estado);
            setEtiquetasIds(mov.etiquetas.map((e) => e.id));
            setNota(mov.nota ?? '');
          }
        }
      } catch (err) {
        console.error('Error cargando datos en nuevo.tsx:', err);
        Alert.alert('Error', 'No se pudieron cargar los catálogos.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [editId]);

  // Categorías raíz según tipo (gasto o ingreso)
  const categoriasRaiz = useMemo(
    () => categorias.filter((c) => c.tipo === tipo && !c.padre_id),
    [categorias, tipo]
  );

  // Subcategorías de la categoría seleccionada
  const subcategorias = useMemo(
    () =>
      categoriaPadreId
        ? categorias.filter((c) => c.padre_id === categoriaPadreId)
        : [],
    [categorias, categoriaPadreId]
  );

  const handleChangeTipo = (nuevoTipo: TipoMovimiento) => {
    setTipo(nuevoTipo);
    setCategoriaPadreId(null);
    setSubcategoriaId(null);
  };

  const toggleEtiqueta = (id: number) => {
    setEtiquetasIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCreateLugar = async (nombre: string, esFavorito: boolean) => {
    const id = await lugaresService.crear({
      nombre,
      categoria_id: null,
      es_favorito: esFavorito ? 1 : 0,
      notas: null,
    });
    const nuevo: LugarItem = { id, nombre, es_favorito: esFavorito };
    setLugares((prev) => [nuevo, ...prev]);
    return nuevo;
  };

  const handleCrearEtiqueta = async () => {
    if (!nuevaEtiqueta.trim()) return;
    try {
      const etiqueta = await etiquetasService.obtenerOCrear(nuevaEtiqueta);
      setEtiquetas(await etiquetasService.listar());
      setEtiquetasIds((prev) => (prev.includes(etiqueta.id) ? prev : [...prev, etiqueta.id]));
      setNuevaEtiqueta('');
    } catch (err) {
      Alert.alert('Error', mensajeDeError(err, 'No se pudo añadir la etiqueta.'));
    }
  };

  const accentColor =
    tipo === 'gasto'
      ? Colors.pomegranate
      : tipo === 'ingreso'
      ? Colors.emeraldDark
      : Colors.transfer;

  const handleGuardar = async () => {
    const importe = parseImporte(importeStr);
    if (importe === null || importe <= 0) {
      Alert.alert('Importe inválido', 'Introduce una cantidad mayor que 0, por ejemplo 1.234,56.');
      return;
    }

    if (!cuentaId) {
      Alert.alert('Cuenta requerida', 'Selecciona una cuenta.');
      return;
    }

    // The service checks the rest: target account, category type, date and time
    if (tipo !== 'transferencia' && !categoriaPadreId) {
      Alert.alert('Categoría requerida', 'Selecciona una categoría.');
      return;
    }

    const payload = {
      tipo,
      importe,
      cuenta_id: cuentaId,
      cuenta_destino_id: cuentaDestinoId,
      categoria_id: subcategoriaId ?? categoriaPadreId,
      lugar_id: lugarId,
      fecha,
      hora: incluirHora ? hora : null,
      estado,
      etiquetaIds: etiquetasIds,
      nota,
    };

    try {
      setSaving(true);
      if (editId) {
        await movimientosService.actualizar(editId, payload);
      } else {
        await movimientosService.crear({ ...payload, recurrente_id: null });
      }
      router.back();
    } catch (err) {
      console.error('Error guardando movimiento:', err);
      Alert.alert('Error', mensajeDeError(err, 'No se pudo guardar el movimiento.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={Colors.emerald} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/*Cabecera Modal*/}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Text style={styles.cancelText}>Cancelar</Text>
        </Pressable>
        <Text style={styles.headerTitle}>
          {editId ? 'Editar movimiento' : 'Nuevo movimiento'}
        </Text>
        <Pressable
          onPress={handleGuardar}
          disabled={saving}
          style={[styles.headerSaveBtn, { backgroundColor: accentColor }]}
        >
          <Text style={styles.headerSaveText}>
            {saving ? '...' : 'Guardar'}
          </Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 10 : 0}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Selector Tipo: Gasto / Ingreso / Transferencia */}
          <View style={styles.segmentedControl}>
            {(
              [
                { key: 'gasto', label: 'Gasto', color: Colors.pomegranate },
                { key: 'ingreso', label: 'Ingreso', color: Colors.emeraldDark },
                {
                  key: 'transferencia',
                  label: 'Transferencia',
                  color: Colors.transfer,
                },
              ] as const
            ).map((item) => {
              const active = tipo === item.key;
              return (
                <Pressable
                  key={item.key}
                  style={[
                    styles.segmentBtn,
                    active && { backgroundColor: item.color },
                  ]}
                  onPress={() => handleChangeTipo(item.key)}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      active && styles.segmentTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Input Importe */}
          <View style={styles.amountCard}>
            <Text style={styles.amountLabel}>Importe</Text>
            <View style={styles.amountInputRow}>
              <TextInput
                style={[styles.amountInput, { color: accentColor }]}
                value={importeStr}
                onChangeText={setImporteStr}
                placeholder="0,00"
                placeholderTextColor={Colors.textMuted}
                keyboardType="decimal-pad"
                autoFocus={!editId}
              />
              <Text style={[styles.currencySymbol, { color: accentColor }]}>
                €
              </Text>
            </View>
          </View>

          {/* Selector de Cuenta (y Cuenta Destino en Transferencia) */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>
              {tipo === 'transferencia' ? 'Cuenta origen' : 'Cuenta'}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
              keyboardShouldPersistTaps="handled"
            >
              {cuentas.map((c) => {
                const selected = c.id === cuentaId;
                return (
                  <Pressable
                    key={c.id}
                    style={[styles.pill, selected && styles.pillSelected]}
                    onPress={() => setCuentaId(c.id)}
                  >
                    <Ionicons
                      name="card-outline"
                      size={16}
                      color={selected ? Colors.white : Colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.pillText,
                        selected && styles.pillTextSelected,
                      ]}
                    >
                      {c.nombre}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {tipo === 'transferencia' && (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Cuenta destino</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
                keyboardShouldPersistTaps="handled"
              >
                {cuentas
                  .filter((c) => c.id !== cuentaId)
                  .map((c) => {
                    const selected = c.id === cuentaDestinoId;
                    return (
                      <Pressable
                        key={c.id}
                        style={[styles.pill, selected && styles.pillSelected]}
                        onPress={() => setCuentaDestinoId(c.id)}
                      >
                        <Ionicons
                          name="arrow-forward-circle-outline"
                          size={16}
                          color={selected ? Colors.white : Colors.textSecondary}
                        />
                        <Text
                          style={[
                            styles.pillText,
                            selected && styles.pillTextSelected,
                          ]}
                        >
                          {c.nombre}
                        </Text>
                      </Pressable>
                    );
                  })}
              </ScrollView>
            </View>
          )}

          {/* Categoría y Subcategoría (Gasto / Ingreso) */}
          {tipo !== 'transferencia' && (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Categoría</Text>
              <View style={styles.wrapGrid}>
                {categoriasRaiz.map((cat) => {
                  const selected = cat.id === categoriaPadreId;
                  return (
                    <Pressable
                      key={cat.id}
                      style={[styles.pill, selected && styles.pillSelected]}
                      onPress={() => {
                        setCategoriaPadreId(cat.id);
                        setSubcategoriaId(null);
                      }}
                    >
                      <Text
                        style={[
                          styles.pillText,
                          selected && styles.pillTextSelected,
                        ]}
                      >
                        {cat.nombre}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {subcategorias.length > 0 && (
                <View style={styles.subcatBox}>
                  <Text style={styles.subcatLabel}>Subcategoría (opcional)</Text>
                  <View style={styles.wrapGrid}>
                    {subcategorias.map((sub) => {
                      const selected = sub.id === subcategoriaId;
                      return (
                        <Pressable
                          key={sub.id}
                          style={[
                            styles.subPill,
                            selected && styles.subPillSelected,
                          ]}
                          onPress={() =>
                            setSubcategoriaId(selected ? null : sub.id)
                          }
                        >
                          <Text
                            style={[
                              styles.subPillText,
                              selected && styles.subPillTextSelected,
                            ]}
                          >
                            {sub.nombre}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>
          )}

          {/* Lugar / Sitio de confianza */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Lugar / Sitio (opcional)</Text>
            <LugarSelector
              lugares={lugares}
              selectedId={lugarId}
              onSelect={setLugarId}
              onCreateLugar={handleCreateLugar}
            />
          </View>

          {/* Fecha y Hora */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Fecha y hora</Text>
            <FechaHoraInput
              fecha={fecha}
              onChangeFecha={setFecha}
              incluirHora={incluirHora}
              onToggleHora={setIncluirHora}
              hora={hora}
              onChangeHora={setHora}
            />
          </View>

          {/* Estado: Pagado / Pendiente */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Estado del movimiento</Text>
            <View style={styles.estadoRow}>
              <Pressable
                style={[
                  styles.estadoBtn,
                  estado === 'pagado' && styles.estadoPagadoActive,
                ]}
                onPress={() => setEstado('pagado')}
              >
                <Ionicons
                  name="checkmark-circle"
                  size={18}
                  color={
                    estado === 'pagado' ? Colors.emeraldDark : Colors.textMuted
                  }
                />
                <Text
                  style={[
                    styles.estadoText,
                    estado === 'pagado' && { color: Colors.emeraldDark },
                  ]}
                >
                  Pagado / Liquidado
                </Text>
              </Pressable>

              <Pressable
                style={[
                  styles.estadoBtn,
                  estado === 'pendiente' && styles.estadoPendienteActive,
                ]}
                onPress={() => setEstado('pendiente')}
              >
                <Ionicons
                  name="time"
                  size={18}
                  color={
                    estado === 'pendiente' ? Colors.warning : Colors.textMuted
                  }
                />
                <Text
                  style={[
                    styles.estadoText,
                    estado === 'pendiente' && { color: Colors.warning },
                  ]}
                >
                  Pendiente
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Etiquetas */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Etiquetas</Text>
            <View style={styles.wrapGrid}>
              {etiquetas.map((etq) => {
                const selected = etiquetasIds.includes(etq.id);
                return (
                  <Pressable
                    key={etq.id}
                    style={[
                      styles.tagPill,
                      selected && styles.tagPillSelected,
                    ]}
                    onPress={() => toggleEtiqueta(etq.id)}
                  >
                    <Text
                      style={[
                        styles.tagText,
                        selected && styles.tagTextSelected,
                      ]}
                    >
                      #{etq.nombre}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.addTagRow}>
              <TextInput
                style={styles.addTagInput}
                value={nuevaEtiqueta}
                onChangeText={setNuevaEtiqueta}
                placeholder="Nueva etiqueta (ej. viaje)"
                placeholderTextColor={Colors.textMuted}
                onSubmitEditing={handleCrearEtiqueta}
              />
              <Pressable
                style={styles.addTagBtn}
                onPress={handleCrearEtiqueta}
                accessibilityRole="button"
                accessibilityLabel="Añadir etiqueta"
              >
                <Ionicons name="add" size={20} color={Colors.textPrimary} />
              </Pressable>
            </View>
          </View>

          {/* Nota */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Nota (opcional)</Text>
            <TextInput
              style={styles.notaInput}
              value={nota}
              onChangeText={setNota}
              placeholder="Ej. Cena con amigos, compra semanal..."
              placeholderTextColor={Colors.textMuted}
              multiline
            />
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
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  cancelText: {
    fontSize: 15,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  headerSaveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
  },
  headerSaveText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 14,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl * 2,
    gap: Spacing.md,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    padding: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radius.sm,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  segmentTextActive: {
    color: Colors.white,
  },
  amountCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  amountLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    marginTop: 4,
  },
  amountInput: {
    fontSize: 38,
    fontWeight: '800',
    minWidth: 110,
    textAlign: 'right',
  },
  currencySymbol: {
    fontSize: 26,
    fontWeight: '700',
    marginLeft: 6,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginLeft: 2,
  },
  chipRow: {
    gap: 8,
    paddingVertical: 2,
  },
  wrapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.full,
  },
  pillSelected: {
    backgroundColor: Colors.emeraldDark,
    borderColor: Colors.emeraldDark,
  },
  pillText: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textPrimary,
  },
  pillTextSelected: {
    color: Colors.white,
    fontWeight: '600',
  },
  subcatBox: {
    backgroundColor: Colors.surfaceAlt,
    padding: 10,
    borderRadius: Radius.md,
    gap: 8,
    marginTop: 4,
  },
  subcatLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  subPill: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  subPillSelected: {
    backgroundColor: Colors.textPrimary,
    borderColor: Colors.textPrimary,
  },
  subPillText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  subPillTextSelected: {
    color: Colors.white,
    fontWeight: '600',
  },
  estadoRow: {
    flexDirection: 'row',
    gap: 10,
  },
  estadoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 12,
    borderRadius: Radius.md,
  },
  estadoPagadoActive: {
    backgroundColor: Colors.emeraldLight,
    borderColor: Colors.emerald,
  },
  estadoPendienteActive: {
    backgroundColor: Colors.warningLight,
    borderColor: Colors.warning,
  },
  estadoText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  tagPill: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  tagPillSelected: {
    backgroundColor: Colors.emeraldLight,
    borderColor: Colors.emerald,
  },
  tagText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  tagTextSelected: {
    color: Colors.emeraldDark,
    fontWeight: '700',
  },
  addTagRow: {
    flexDirection: 'row',
    gap: 8,
  },
  addTagInput: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  addTagBtn: {
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
  },
  notaInput: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 12,
    fontSize: 14,
    color: Colors.textPrimary,
    minHeight: 68,
    textAlignVertical: 'top',
  },
});
