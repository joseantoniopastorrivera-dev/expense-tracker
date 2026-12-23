// src/components/LugarSelector.tsx
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Spacing } from '../theme/colors';

export interface LugarItem {
  id: number;
  nombre: string;
  es_favorito?: boolean | number;
}

interface LugarSelectorProps {
  lugares: LugarItem[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  onCreateLugar: (nombre: string, esFavorito: boolean) => Promise<LugarItem>;
}

export function LugarSelector({
  lugares,
  selectedId,
  onSelect,
  onCreateLugar,
}: LugarSelectorProps) {
  const [modalVisible, setModalVisible] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoFavorito, setNuevoFavorito] = useState(true);
  const [creando, setCreando] = useState(false);

  const selectedLugar = useMemo(
    () => lugares.find((l) => l.id === selectedId) ?? null,
    [lugares, selectedId]
  );

  // Ordenar: favoritos primero, luego alfabético
  const lugaresFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtrados = q
      ? lugares.filter((l) => l.nombre.toLowerCase().includes(q))
      : lugares;

    return [...filtrados].sort((a, b) => {
      const favA = Boolean(a.es_favorito) ? 1 : 0;
      const favB = Boolean(b.es_favorito) ? 1 : 0;
      if (favA !== favB) return favB - favA;
      return a.nombre.localeCompare(b.nombre);
    });
  }, [lugares, busqueda]);

  const handleCrear = async () => {
    const nombreLimpio = nuevoNombre.trim();
    if (!nombreLimpio || creando) return;
    try {
      setCreando(true);
      const creado = await onCreateLugar(nombreLimpio, nuevoFavorito);
      onSelect(creado.id);
      setNuevoNombre('');
      setBusqueda('');
      setModalVisible(false);
    } catch {
      Alert.alert('Error', 'No se pudo crear el sitio. Comprueba que no exista otro con ese nombre.');
    } finally {
      setCreando(false);
    }
  };

  return (
    <View>
      <View style={styles.trigger}>
        <Pressable
          style={styles.triggerBtn}
          onPress={() => setModalVisible(true)}
          accessibilityRole="button"
        >
          <Ionicons
            name="location-outline"
            size={18}
            color={selectedLugar ? Colors.emeraldDark : Colors.textMuted}
          />
          <View style={styles.triggerLeft}>
            <Text
              style={[
                styles.triggerText,
                !selectedLugar && styles.triggerPlaceholder,
              ]}
              numberOfLines={1}
            >
              {selectedLugar ? selectedLugar.nombre : 'Sin lugar (opcional)'}
            </Text>
            {selectedLugar && Boolean(selectedLugar.es_favorito) && (
              <Ionicons name="star" size={14} color={Colors.warning} />
            )}
          </View>
          <Ionicons name="chevron-down" size={18} color={Colors.textSecondary} />
        </Pressable>

        {/* Outside the button above: VoiceOver cannot reach a button inside another */}
        {selectedLugar && (
          <Pressable
            onPress={() => onSelect(null)}
            hitSlop={8}
            style={styles.clearBtn}
            accessibilityRole="button"
            accessibilityLabel="Quitar lugar"
          >
            <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
          </Pressable>
        )}
      </View>

      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalVisible(false)}
      >
        <SafeAreaView style={styles.modalContainer} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Lugar o sitio habitual</Text>
            <Pressable
              onPress={() => setModalVisible(false)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
            >
              <Ionicons name="close" size={24} color={Colors.textPrimary} />
            </Pressable>
          </View>

          {/* Buscador */}
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={Colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar vinoteca, supermercado, bar..."
              placeholderTextColor={Colors.textMuted}
              value={busqueda}
              onChangeText={(txt) => {
                setBusqueda(txt);
                setNuevoNombre(txt);
              }}
            />
          </View>

          {/* Creación rápida al vuelo */}
          <View style={styles.quickCreateCard}>
            <Text style={styles.quickCreateTitle}>Añadir nuevo sitio</Text>
            <View style={styles.quickCreateRow}>
              <TextInput
                style={styles.quickCreateInput}
                placeholder="Ej. Vinoteca La Cepa"
                placeholderTextColor={Colors.textMuted}
                value={nuevoNombre}
                onChangeText={setNuevoNombre}
              />
              <Pressable
                style={[
                  styles.quickCreateBtn,
                  !nuevoNombre.trim() && styles.quickCreateBtnDisabled,
                ]}
                onPress={handleCrear}
                disabled={!nuevoNombre.trim() || creando}
              >
                <Ionicons name="add" size={20} color={Colors.white} />
                <Text style={styles.quickCreateBtnText}>Crear</Text>
              </Pressable>
            </View>
            <View style={styles.favRow}>
              <Text style={styles.favLabel}>Marcar como sitio favorito</Text>
              <Switch
                value={nuevoFavorito}
                onValueChange={setNuevoFavorito}
                trackColor={{ false: Colors.border, true: Colors.emerald }}
                thumbColor={Platform.OS === 'android' ? Colors.white : undefined}
              />
            </View>
          </View>

          {/* Listado */}
          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            <Pressable
              style={[
                styles.itemRow,
                selectedId === null && styles.itemRowSelected,
              ]}
              onPress={() => {
                onSelect(null);
                setModalVisible(false);
              }}
            >
              <Text style={styles.itemNoneText}>Ninguno / No especificar</Text>
              {selectedId === null && (
                <Ionicons name="checkmark" size={20} color={Colors.emeraldDark} />
              )}
            </Pressable>

            {lugaresFiltrados.map((lugar) => {
              const isSelected = lugar.id === selectedId;
              const isFav = Boolean(lugar.es_favorito);
              return (
                <Pressable
                  key={lugar.id}
                  style={[
                    styles.itemRow,
                    isSelected && styles.itemRowSelected,
                  ]}
                  onPress={() => {
                    onSelect(lugar.id);
                    setModalVisible(false);
                  }}
                >
                  <View style={styles.itemLeft}>
                    <Ionicons
                      name={isFav ? 'star' : 'location-outline'}
                      size={18}
                      color={isFav ? Colors.warning : Colors.textSecondary}
                    />
                    <Text style={styles.itemText}>{lugar.nombre}</Text>
                  </View>
                  {isSelected && (
                    <Ionicons
                      name="checkmark"
                      size={20}
                      color={Colors.emeraldDark}
                    />
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
  },
  triggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
  },
  triggerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  triggerText: {
    fontSize: 15,
    color: Colors.textPrimary,
    fontWeight: '500',
    flexShrink: 1,
  },
  triggerPlaceholder: {
    color: Colors.textMuted,
    fontWeight: '400',
  },
  clearBtn: {
    paddingVertical: 12,
    paddingRight: Spacing.md,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    margin: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    height: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  quickCreateCard: {
    backgroundColor: Colors.surface,
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  quickCreateTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  quickCreateRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  quickCreateInput: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  quickCreateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.emerald,
    paddingHorizontal: 14,
    borderRadius: Radius.sm,
    gap: 4,
  },
  quickCreateBtnDisabled: {
    opacity: 0.45,
  },
  quickCreateBtnText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 14,
  },
  favRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
  },
  favLabel: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  list: {
    flex: 1,
    paddingHorizontal: Spacing.md,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    paddingVertical: 14,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  itemRowSelected: {
    borderColor: Colors.emerald,
    backgroundColor: Colors.emeraldLight,
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemText: {
    fontSize: 15,
    fontWeight: '500',
    color: Colors.textPrimary,
  },
  itemNoneText: {
    fontSize: 15,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
});
