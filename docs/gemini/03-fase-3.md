Seguimos desarrollando nuestra app móvil personal de control de gastos con **React Native + Expo + TypeScript** y almacenamiento 100 % local en **SQLite (`expo-sqlite`)**, diseñada para Android e iOS, con exportación de `.db` y `.csv` hacia PC para analizar los datos en **Metabase**.

**Regla de trabajo:** Pide confirmación antes de ejecutar o avanzar al siguiente bloque.

**Estado actual (Sesiones 1 y 2 completadas):**

- Proyecto Expo + TypeScript con Expo Router (`app/(tabs)/` y `app/nuevo.tsx`), `expo-sqlite`, `expo-file-system` y `expo-sharing`.

- Capa de datos (`src/db/schema.ts`, `src/models/`) y capa de servicios (`src/services/`) ya implementadas y listas para consumir:

- `movimientosService.ts` (CRUD, filtros combinados, cálculo de saldos reales y estado `pagado`/`pendiente`).

- `catalogosService.ts` (CRUD de `cuentas`, `categorias`, `lugares` con favoritos arriba y `etiquetas`).

- `recurrentesService.ts` (comprobación y generación automática de movimientos vencidos al arrancar).

- `exportService.ts` (exportación de `.db` y `.csv` por rango de fechas).

**Objetivo de esta Sesión 3:**

Construir toda la interfaz gráfica y experiencia de usuario (UI/UX) cuidando que funcione igual de bien en Android e iOS (manejo de `SafeAreaView` y teclados):

1. **Navegación y Layout (`app/_layout.tsx` y `app/(tabs)/_layout.tsx`):** Inicialización de la DB y ejecución de `recurrentesService` al arrancar; barra inferior con 3 pestañas (`Inicio`, `Historial`, `Ajustes`) y un botón central flotante (`+`) que abre `app/nuevo.tsx` como modal.

2. **Pantalla de Registro Rápido (`app/nuevo.tsx`) + Componentes (`src/components/`):** Selector superior (*Gasto / Ingreso / Transferencia*), teclado numérico limpio, selectores visuales de **Cuenta**, **Categoría/Subcategoría**, **Lugar / Sitio de confianza** (opcional, mostrando favoritos primero y opción de crear lugar al vuelo), **Fecha y Hora** (hora opcional), **Estado** (`pagado`/`pendiente`), **Etiquetas** y **Nota**.

3. **Pantalla de Inicio (`app/(tabs)/index.tsx`):** Balance total, tarjetas de saldo por cuenta, resumen rápido del mes (gastos vs ingresos) y últimos movimientos.

4. **Pantalla de Historial (`app/(tabs)/historial.tsx`):** Listado cronológico con barra de búsqueda y filtros combinables (por mes, cuenta, categoría, lugar, etiqueta o estado `pendiente`) con opción de editar o borrar.

5. **Pantalla de Ajustes y Exportación (`app/(tabs)/ajustes.tsx`):** Gestión rápida de Cuentas, Categorías, Lugares favoritos, Recurrentes y botones directos para exportar `.db` o `.csv` (esta semana, este mes o histórico completo).

Vamos pantalla por pantalla; confirma por cuál empezamos (recomiendo arrancar por el punto 1: Navegación y arranque).

De acuerdo, seguimos con el plan de trabajo y respetaremos la regla de pedir confirmación antes de avanzar a cada bloque.

Antes de escribir el código del Bloque 1 (app/_layout.tsx y app/(tabs)/_layout.tsx), revisemos rápidamente la arquitectura que vamos a montar para asegurar que encaja con tu capa de datos:

Estilos y paleta base (src/theme/colors.ts): Definiremos una paleta limpia y consistente usando Emerald (tono principal para acciones, saldos positivos y botón central +) y Pomegranate (para gastos, alertas y estados pendientes), con soporte claro para fondos, tarjetas y textos tanto en iOS como en Android.

Root Layout (app/_layout.tsx):

Envolverá la app con SafeAreaProvider (react-native-safe-area-context).

Al montar, inicializará la base de datos (initDatabase()) y ejecutará la comprobación de movimientos vencidos (procesarRecurrentesPendientes()), mostrando un indicador de carga mínimo hasta que la DB esté lista para evitar lecturas en vacío.

Declarará el Stack principal con (tabs) y nuevo configurado con presentation: 'modal' (funciona de forma nativa y fluida en iOS y Android).

Tab Layout (app/(tabs)/_layout.tsx):

Barra inferior personalizada o Tabs con 3 rutas (index -> Inicio, historial -> Historial, ajustes -> Ajustes) más un botón central elevado/flotante (+) que dispara router.push('/nuevo').

¿Confirmas que tienes los nombres exactos de las funciones de inicialización en src/db/schema.ts y src/services/recurrentesService.ts (o prefieres que use nombres estándar como initDatabase() y procesarRecurrentes()) y avanzamos con el código del Bloque 1?

Si

Aquí tienes la implementación completa del Bloque 1 (Tema base, Arranque con DB/Recurrentes y Navegación Principal) lista para integrar en el proyecto.

1. Paleta y tokens de diseño (src/theme/colors.ts)
Centralizamos colores, radios y espaciados para mantener coherencia visual en toda la app y evitar valores mágicos repetidos.

TypeScript
// src/theme/colors.ts
export const Colors = {
  // Identidad principal
  emerald: '#50C878',
  emeraldDark: '#2E9E55',
  emeraldLight: '#E8F8EE',

  pomegranate: '#C0392B',
  pomegranateDark: '#962D22',
  pomegranateLight: '#FDEDEC',

  // Semánticos
  transfer: '#2980B9',
  transferLight: '#EBF5FB',
  warning: '#E67E22',
  warningLight: '#FEF5E7',

  // Neutros (Modo Claro limpio)
  background: '#F6F8F7',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF2F0',
  border: '#DCE3DF',

  textPrimary: '#1A2421',
  textSecondary: '#5A6B65',
  textMuted: '#8D9E98',
  white: '#FFFFFF',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 999,
} as const;
2. Root Layout y Arranque Seguro (app/_layout.tsx)
Se encarga de inicializar expo-sqlite, ejecutar la generación de movimientos recurrentes vencidos antes de renderizar las pantallas (evitando condiciones de carrera con lecturas vacías) y declarar nuevo como modal nativo.

TypeScript
// app/_layout.tsx
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initDatabase } from '../src/db/schema';
import { procesarRecurrentes } from '../src/services/recurrentesService';
import { Colors, Spacing } from '../src/theme/colors';

export default function RootLayout() {
  const [isReady, setIsReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function bootstrap() {
      try {
        await initDatabase();
        await procesarRecurrentes();
        if (isMounted) {
          setIsReady(true);
        }
      } catch (error) {
        console.error('Error al inicializar la base de datos:', error);
        if (isMounted) {
          setErrorMsg(
            error instanceof Error
              ? error.message
              : 'Error inesperado al cargar la base de datos local.'
          );
        }
      }
    }

    bootstrap();

    return () => {
      isMounted = false;
    };
  }, []);

  if (errorMsg) {
    return (
      <SafeAreaProvider>
        <View style={styles.centerContainer}>
          <Text style={styles.errorTitle}>No se pudo iniciar la app</Text>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  if (!isReady) {
    return (
      <SafeAreaProvider>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.emerald} />
          <Text style={styles.loadingText}>Cargando datos locales...</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: Colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="nuevo"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            headerShown: false,
          }}
        />
      </Stack>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  centerContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: 15,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.pomegranate,
    marginBottom: Spacing.sm,
  },
  errorText: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
3. Barra de Navegación Inferior + Botón Central + (app/(tabs)/_layout.tsx)
Utilizamos useSafeAreaInsets() para que la altura de la barra inferior respete la barra de gestos de iOS y los botones de navegación de Android sin solapamientos, integrando el botón flotante + en Emerald.

TypeScript
// app/(tabs)/_layout.tsx
import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '../../src/theme/colors';

export default function TabsLayout() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // Ajuste dinámico de altura para respetar Safe Area en iOS y Android
  const tabBarHeight = 60 + Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.emeraldDark,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginBottom: Platform.OS === 'android' ? 4 : 0,
        },
        tabBarStyle: {
          backgroundColor: Colors.surface,
          borderTopColor: Colors.border,
          borderTopWidth: 1,
          height: tabBarHeight,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 8),
          elevation: 8,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.06,
          shadowRadius: 6,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Inicio',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'wallet' : 'wallet-outline'}
              size={22}
              color={color}
            />
          ),
        }}
      />

      {/* Botón central elevado para abrir app/nuevo.tsx como modal */}
      <Tabs.Screen
        name="nuevo-placeholder"
        options={{
          title: '',
          tabBarButton: () => (
            <View style={styles.fabWrapper}>
              <Pressable
                onPress={() => router.push('/nuevo')}
                style={({ pressed }) => [
                  styles.fabButton,
                  pressed && styles.fabButtonPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Nuevo movimiento"
              >
                <Ionicons name="add" size={30} color={Colors.white} />
              </Pressable>
            </View>
          ),
        }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            router.push('/nuevo');
          },
        }}
      />

      <Tabs.Screen
        name="historial"
        options={{
          title: 'Historial',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'receipt' : 'receipt-outline'}
              size={22}
              color={color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="ajustes"
        options={{
          title: 'Ajustes',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'settings' : 'settings-outline'}
              size={22}
              color={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  fabWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabButton: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: Colors.emerald,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
    borderWidth: 3,
    borderColor: Colors.surface,
    elevation: 6,
    shadowColor: Colors.emeraldDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  fabButtonPressed: {
    backgroundColor: Colors.emeraldDark,
    transform: [{ scale: 0.96 }],
  },
});
Nota de Expo Router: Como Expo Router requiere que cada <Tabs.Screen> tenga un archivo correspondiente en app/(tabs)/ para no lanzar un aviso en consola, crea un archivo mínimo app/(tabs)/nuevo-placeholder.tsx que devuelva null (nunca se llega a navegar a él porque interceptamos tabBarButton y tabPress).

Siguiente paso
Con esto queda montada la base visual, la inicialización segura de SQLite + recurrentes y la navegación inferior.

¿Confirmas para pasar al Bloque 2: Pantalla de Registro Rápido (app/nuevo.tsx) y sus componentes reutilizables (selector Gasto/Ingreso/Transferencia, importe, cuenta, categoría/subcategoría, lugar con favoritos arriba + creación rápida al vuelo, fecha/hora opcional, estado pagado/pendiente, etiquetas y nota)?

Si

Para construir el Bloque 2 (Pantalla de Registro Rápido app/nuevo.tsx y componentes reutilizables) de forma limpia y modular, dividiremos la interfaz en componentes especializados dentro de src/components/ y los ensamblaremos en el modal app/nuevo.tsx (que también admitirá el parámetro opcional ?id=... para reutilizarse al editar movimientos desde el Historial).

1. Selector de Lugar / Sitio de confianza con creación al vuelo (src/components/LugarSelector.tsx)
Muestra primero los lugares marcados como favoritos (es_favorito), permite buscar o filtrar rápidamente y ofrece crear un nuevo lugar sin salir del formulario (con opción de marcarlo como favorito).

TypeScript
// src/components/LugarSelector.tsx
import React, { useMemo, useState } from 'react';
import {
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
    } finally {
      setCreando(false);
    }
  };

  return (
    <View>
      <Pressable
        style={styles.trigger}
        onPress={() => setModalVisible(true)}
        accessibilityRole="button"
      >
        <View style={styles.triggerLeft}>
          <Ionicons
            name="location-outline"
            size={18}
            color={selectedLugar ? Colors.emeraldDark : Colors.textMuted}
          />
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

        <View style={styles.triggerRight}>
          {selectedLugar && (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                onSelect(null);
              }}
              hitSlop={8}
              style={styles.clearBtn}
            >
              <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
            </Pressable>
          )}
          <Ionicons name="chevron-down" size={18} color={Colors.textSecondary} />
        </View>
      </Pressable>

      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalVisible(false)}
      >
        <SafeAreaView style={styles.modalContainer} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Lugar o sitio habitual</Text>
            <Pressable onPress={() => setModalVisible(false)} hitSlop={10}>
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
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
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
  triggerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  clearBtn: {
    padding: 2,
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
2. Selector de Fecha y Hora Opcional (src/components/FechaHoraInput.tsx)
Evita dependencias externas problemáticas en Expo combinando botones rápidos (Hoy, Ayer) con validación limpia en formato YYYY-MM-DD y un interruptor para añadir HH:MM solo cuando quieras registrar la hora exacta.

TypeScript
// src/components/FechaHoraInput.tsx
import React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing } from '../theme/colors';

interface FechaHoraInputProps {
  fecha: string; // YYYY-MM-DD
  onChangeFecha: (val: string) => void;
  incluirHora: boolean;
  onToggleHora: (val: boolean) => void;
  hora: string; // HH:MM
  onChangeHora: (val: string) => void;
}

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function FechaHoraInput({
  fecha,
  onChangeFecha,
  incluirHora,
  onToggleHora,
  hora,
  onChangeHora,
}: FechaHoraInputProps) {
  const today = getTodayISO();
  const yesterday = getYesterdayISO();

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.presets}>
          <Pressable
            style={[styles.chip, fecha === today && styles.chipActive]}
            onPress={() => onChangeFecha(today)}
          >
            <Text
              style={[
                styles.chipText,
                fecha === today && styles.chipTextActive,
              ]}
            >
              Hoy
            </Text>
          </Pressable>

          <Pressable
            style={[styles.chip, fecha === yesterday && styles.chipActive]}
            onPress={() => onChangeFecha(yesterday)}
          >
            <Text
              style={[
                styles.chipText,
                fecha === yesterday && styles.chipTextActive,
              ]}
            >
              Ayer
            </Text>
          </Pressable>
        </View>

        <View style={styles.dateBox}>
          <Ionicons
            name="calendar-outline"
            size={16}
            color={Colors.textSecondary}
          />
          <TextInput
            style={styles.dateInput}
            value={fecha}
            onChangeText={onChangeFecha}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={Colors.textMuted}
            maxLength={10}
            keyboardType="numbers-and-punctuation"
          />
        </View>
      </View>

      <View style={styles.horaRow}>
        <View style={styles.horaLabelGroup}>
          <Ionicons
            name="time-outline"
            size={17}
            color={Colors.textSecondary}
          />
          <Text style={styles.horaLabel}>Registrar hora exacta</Text>
        </View>

        <View style={styles.horaControls}>
          {incluirHora && (
            <TextInput
              style={styles.horaInput}
              value={hora}
              onChangeText={onChangeHora}
              placeholder="HH:MM"
              placeholderTextColor={Colors.textMuted}
              maxLength={5}
              keyboardType="numbers-and-punctuation"
            />
          )}
          <Switch
            value={incluirHora}
            onValueChange={(val) => {
              onToggleHora(val);
              if (val && !hora) {
                onChangeHora(getCurrentTimeHHMM());
              }
            }}
            trackColor={{ false: Colors.border, true: Colors.emerald }}
            thumbColor={Platform.OS === 'android' ? Colors.white : undefined}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  presets: {
    flexDirection: 'row',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceAlt,
  },
  chipActive: {
    backgroundColor: Colors.emerald,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  chipTextActive: {
    color: Colors.white,
  },
  dateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    height: 36,
    gap: 6,
  },
  dateInput: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    minWidth: 92,
  },
  horaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceAlt,
    paddingTop: 10,
  },
  horaLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  horaLabel: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  horaControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  horaInput: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    height: 34,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    minWidth: 64,
    textAlign: 'center',
  },
});
3. Pantalla Modal de Registro y Edición (app/nuevo.tsx)
Incluye SafeAreaView, KeyboardAvoidingView adaptado a iOS/Android, selector superior Gasto / Ingreso / Transferencia, input numérico con normalización de comas/puntos, selector de cuenta (y cuenta destino si es transferencia), categorías y subcategorías filtradas por tipo, LugarSelector, FechaHoraInput, estado pagado/pendiente, multi-selección de etiquetas y nota.

TypeScript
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
  crearLugar,
  listarCategorias,
  listarCuentas,
  listarEtiquetas,
  listarLugares,
} from '../src/services/catalogosService';
import {
  actualizarMovimiento,
  crearMovimiento,
  obtenerMovimientoPorId,
} from '../src/services/movimientosService';
import {
  FechaHoraInput,
  getCurrentTimeHHMM,
} from '../src/components/FechaHoraInput';
import { LugarItem, LugarSelector } from '../src/components/LugarSelector';
import { Colors, Radius, Spacing } from '../src/theme/colors';

type TipoMovimiento = 'gasto' | 'ingreso' | 'transferencia';
type EstadoMovimiento = 'pagado' | 'pendiente';

interface CuentaOption {
  id: number;
  nombre: string;
  saldo_actual?: number;
}

interface CategoriaOption {
  id: number;
  nombre: string;
  tipo: 'gasto' | 'ingreso';
  padre_id?: number | null;
}

interface EtiquetaOption {
  id: number;
  nombre: string;
}

function getTodayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export default function NuevoMovimientoScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const editId = params.id ? Number(params.id) : null;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Catálogos
  const [cuentas, setCuentas] = useState<CuentaOption[]>([]);
  const [categorias, setCategorias] = useState<CategoriaOption[]>([]);
  const [lugares, setLugares] = useState<LugarItem[]>([]);
  const [etiquetas, setEtiquetas] = useState<EtiquetaOption[]>([]);

  // Campos del formulario
  const [tipo, setTipo] = useState<TipoMovimiento>('gasto');
  const [importeStr, setImporteStr] = useState('');
  const [cuentaId, setCuentaId] = useState<number | null>(null);
  const [cuentaDestinoId, setCuentaDestinoId] = useState<number | null>(null);
  const [categoriaPadreId, setCategoriaPadreId] = useState<number | null>(null);
  const [subcategoriaId, setSubcategoriaId] = useState<number | null>(null);
  const [lugarId, setLugarId] = useState<number | null>(null);
  const [fecha, setFecha] = useState<string>(getTodayISO());
  const [incluirHora, setIncluirHora] = useState<boolean>(false);
  const [hora, setHora] = useState<string>(getCurrentTimeHHMM());
  const [estado, setEstado] = useState<EstadoMovimiento>('pagado');
  const [etiquetasIds, setEtiquetasIds] = useState<number[]>([]);
  const [nota, setNota] = useState('');

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        const [cts, cats, lugs, etqs] = await Promise.all([
          listarCuentas(),
          listarCategorias(),
          listarLugares(),
          listarEtiquetas(),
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
          const mov = await obtenerMovimientoPorId(editId);
          if (mov && active) {
            setTipo(mov.tipo);
            setImporteStr(String(mov.importe));
            setCuentaId(mov.cuenta_id);
            setCuentaDestinoId(mov.cuenta_destino_id ?? null);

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

            setLugarId(mov.lugar_id ?? null);
            setFecha(mov.fecha);
            if (mov.hora) {
              setIncluirHora(true);
              setHora(mov.hora);
            }
            setEstado(mov.estado ?? 'pagado');
            setEtiquetasIds(mov.etiquetas_ids ?? []);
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
    const nuevo = await crearLugar({ nombre, es_favorito: esFavorito });
    setLugares((prev) => [nuevo, ...prev]);
    return nuevo;
  };

  const accentColor =
    tipo === 'gasto'
      ? Colors.pomegranate
      : tipo === 'ingreso'
      ? Colors.emeraldDark
      : Colors.transfer;

  const handleGuardar = async () => {
    const importeNum = parseFloat(importeStr.replace(',', '.'));
    if (isNaN(importeNum) || importeNum <= 0) {
      Alert.alert('Importe inválido', 'Introduce una cantidad mayor que 0.');
      return;
    }

    if (!cuentaId) {
      Alert.alert('Cuenta requerida', 'Selecciona una cuenta.');
      return;
    }

    if (tipo === 'transferencia') {
      if (!cuentaDestinoId || cuentaDestinoId === cuentaId) {
        Alert.alert(
          'Cuenta destino inválida',
          'Selecciona una cuenta destino distinta a la de origen.'
        );
        return;
      }
    } else if (!categoriaPadreId) {
      Alert.alert('Categoría requerida', 'Selecciona una categoría.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      Alert.alert('Fecha inválida', 'Usa el formato AAAA-MM-DD.');
      return;
    }

    if (incluirHora && !/^\d{2}:\d{2}$/.test(hora)) {
      Alert.alert('Hora inválida', 'Usa el formato HH:MM (ej. 14:30).');
      return;
    }

    const payload = {
      tipo,
      importe: importeNum,
      cuenta_id: cuentaId,
      cuenta_destino_id: tipo === 'transferencia' ? cuentaDestinoId : null,
      categoria_id:
        tipo === 'transferencia' ? null : subcategoriaId ?? categoriaPadreId,
      lugar_id: lugarId,
      fecha,
      hora: incluirHora ? hora : null,
      estado,
      etiquetas_ids: etiquetasIds,
      nota: nota.trim() || null,
    };

    try {
      setSaving(true);
      if (editId) {
        await actualizarMovimiento(editId, payload);
      } else {
        await crearMovimiento(payload);
      }
      router.back();
    } catch (err) {
      console.error('Error guardando movimiento:', err);
      Alert.alert('Error', 'No se pudo guardar el movimiento.');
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
          {etiquetas.length > 0 && (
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
            </View>
          )}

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
Siguiente paso
Con esto tienes completo el formulario de registro rápido (y edición) con validación, soporte de lugares favoritos con creación al vuelo, subcategorías, etiquetas y manejo limpio del teclado en iOS/Android.

¿Confirmas para avanzar al Bloque 3: Pantalla de Inicio (app/(tabs)/index.tsx) y un componente de tarjeta de movimiento (src/components/MovimientoItem.tsx) que reutilizaremos tanto en Inicio como en Historial?

Si

Aquí tienes la implementación del Bloque 3: el componente reutilizable MovimientoItem.tsx (que nos servirá tanto en Inicio como en Historial) y la pantalla principal app/(tabs)/index.tsx con recarga automática al volver de crear o editar un movimiento mediante useFocusEffect.

1. Tarjeta Reutilizable de Movimiento (src/components/MovimientoItem.tsx)
Muestra de un vistazo el icono según tipo (gasto / ingreso / transferencia), categoría, lugar o nota, fecha/hora, badge de estado Pendiente en color de alerta y el importe coloreado en Emerald (ingresos) o Pomegranate (gastos).

TypeScript
// src/components/MovimientoItem.tsx
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing } from '../theme/colors';

export interface MovimientoListado {
  id: number;
  tipo: 'gasto' | 'ingreso' | 'transferencia';
  importe: number;
  fecha: string; // YYYY-MM-DD
  hora?: string | null;
  estado: 'pagado' | 'pendiente';
  nota?: string | null;
  cuenta_nombre?: string;
  cuenta_destino_nombre?: string | null;
  categoria_nombre?: string | null;
  lugar_nombre?: string | null;
  etiquetas_nombres?: string[];
}

interface MovimientoItemProps {
  item: MovimientoListado;
  onPress?: (item: MovimientoListado) => void;
  onLongPress?: (item: MovimientoListado) => void;
}

export function formatCurrency(amount: number): string {
  return `${amount.toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

export function MovimientoItem({
  item,
  onPress,
  onLongPress,
}: MovimientoItemProps) {
  const isGasto = item.tipo === 'gasto';
  const isIngreso = item.tipo === 'ingreso';
  const isPendiente = item.estado === 'pendiente';

  const iconName = isGasto
    ? 'arrow-up-outline'
    : isIngreso
    ? 'arrow-down-outline'
    : 'swap-horizontal-outline';

  const badgeBg = isGasto
    ? Colors.pomegranateLight
    : isIngreso
    ? Colors.emeraldLight
    : Colors.transferLight;

  const accentColor = isGasto
    ? Colors.pomegranate
    : isIngreso
    ? Colors.emeraldDark
    : Colors.transfer;

  const titulo =
    item.tipo === 'transferencia'
      ? `${item.cuenta_nombre ?? 'Origen'} → ${
          item.cuenta_destino_nombre ?? 'Destino'
        }`
      : item.categoria_nombre || 'Sin categoría';

  const subtituloPartes: string[] = [];
  if (item.lugar_nombre) subtituloPartes.push(`📍 ${item.lugar_nombre}`);
  if (item.nota) subtituloPartes.push(item.nota);
  if (item.tipo !== 'transferencia' && item.cuenta_nombre) {
    subtituloPartes.push(item.cuenta_nombre);
  }

  return (
    <Pressable
      onPress={() => onPress?.(item)}
      onLongPress={() => onLongPress?.(item)}
      style={({ pressed }) => [
        styles.card,
        pressed && styles.cardPressed,
        isPendiente && styles.cardPendiente,
      ]}
    >
      <View style={[styles.iconCircle, { backgroundColor: badgeBg }]}>
        <Ionicons name={iconName} size={20} color={accentColor} />
      </View>

      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={styles.title} numberOfLines={1}>
            {titulo}
          </Text>
          <Text style={[styles.amount, { color: accentColor }]}>
            {isGasto ? '-' : isIngreso ? '+' : ''}
            {formatCurrency(item.importe)}
          </Text>
        </View>

        {subtituloPartes.length > 0 && (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtituloPartes.join(' · ')}
          </Text>
        )}

        <View style={styles.metaRow}>
          <Text style={styles.dateText}>
            {item.fecha}
            {item.hora ? ` · ${item.hora}` : ''}
          </Text>

          {isPendiente && (
            <View style={styles.pendingBadge}>
              <Ionicons name="time-outline" size={11} color={Colors.warning} />
              <Text style={styles.pendingText}>Pendiente</Text>
            </View>
          )}

          {item.etiquetas_nombres && item.etiquetas_nombres.length > 0 && (
            <Text style={styles.tagsText} numberOfLines={1}>
              {item.etiquetas_nombres.map((t) => `#${t}`).join(' ')}
            </Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  cardPressed: {
    backgroundColor: Colors.surfaceAlt,
  },
  cardPendiente: {
    borderLeftWidth: 3,
    borderLeftColor: Colors.warning,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    gap: 3,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
    flex: 1,
  },
  amount: {
    fontSize: 15,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  dateText: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.warningLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  pendingText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.warning,
  },
  tagsText: {
    fontSize: 11,
    color: Colors.emeraldDark,
    fontWeight: '600',
  },
});
2. Pantalla de Inicio (app/(tabs)/index.tsx)
Muestra el Balance Total Real (calculado desde movimientosService / catalogosService), tarjetas horizontales con el saldo individual de cada cuenta, el resumen comparativo del mes actual (Ingresos en Emerald vs Gastos en Pomegranate + balance neto mensual), aviso de movimientos pendientes si los hay y los últimos movimientos con acceso directo a edición o al historial completo.

TypeScript
// app/(tabs)/index.tsx
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  formatCurrency,
  MovimientoItem,
  MovimientoListado,
} from '../../src/components/MovimientoItem';
import {
  listarMovimientos,
  obtenerResumenMensual,
  obtenerSaldosCuentas,
} from '../../src/services/movimientosService';
import { Colors, Radius, Spacing } from '../../src/theme/colors';

interface SaldoCuenta {
  id: number;
  nombre: string;
  saldo: number;
}

interface ResumenMes {
  ingresos: number;
  gastos: number;
  pendientes_count?: number;
}

function getCurrentMonthPrefix(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default function InicioScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [saldosCuentas, setSaldosCuentas] = useState<SaldoCuenta[]>([]);
  const [resumenMes, setResumenMes] = useState<ResumenMes>({
    ingresos: 0,
    gastos: 0,
    pendientes_count: 0,
  });
  const [ultimosMovimientos, setUltimosMovimientos] = useState<
    MovimientoListado[]
  >([]);

  const cargarDatos = useCallback(async () => {
    try {
      const mesActual = getCurrentMonthPrefix();
      const [cuentasData, resumenData, movsData] = await Promise.all([
        obtenerSaldosCuentas(),
        obtenerResumenMensual(mesActual),
        listarMovimientos({ limite: 8 }),
      ]);

      setSaldosCuentas(cuentasData);
      setResumenMes(resumenData);
      setUltimosMovimientos(movsData);
    } catch (error) {
      console.error('Error cargando pantalla Inicio:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargarDatos();
    }, [cargarDatos])
  );

  const onRefresh = () => {
    setRefreshing(true);
    cargarDatos();
  };

  const balanceTotal = saldosCuentas.reduce((acc, c) => acc + c.saldo, 0);
  const netoMes = resumenMes.ingresos - resumenMes.gastos;

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={Colors.emerald} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.emerald}
          />
        }
      >
        {/*Cabecera*/}
        <View style={styles.topHeader}>
          <View>
            <Text style={styles.greeting}>Control de Gastos</Text>
            <Text style={styles.subGreeting}>Resumen financiero local</Text>
          </View>
          <Pressable
            style={styles.quickAddHeaderBtn}
            onPress={() => router.push('/nuevo')}
          >
            <Ionicons name="add" size={20} color={Colors.white} />
            <Text style={styles.quickAddHeaderText}>Registrar</Text>
          </Pressable>
        </View>

        {/* Tarjeta Balance Total */}
        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>Balance total disponible</Text>
          <Text style={styles.balanceAmount}>
            {formatCurrency(balanceTotal)}
          </Text>

          <View style={styles.balanceFooter}>
            <View style={styles.netoBadge}>
              <Ionicons
                name={netoMes >= 0 ? 'trending-up' : 'trending-down'}
                size={15}
                color={netoMes >= 0 ? Colors.emeraldLight : Colors.pomegranateLight}
              />
              <Text style={styles.netoText}>
                Este mes: {netoMes >= 0 ? '+' : ''}
                {formatCurrency(netoMes)}
              </Text>
            </View>
          </View>
        </View>

        {/* Tarjetas por Cuenta */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Mis cuentas</Text>
          {saldosCuentas.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                No hay cuentas configuradas. Créalas en Ajustes.
              </Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.accountsRow}
            >
              {saldosCuentas.map((cuenta) => (
                <View key={cuenta.id} style={styles.accountCard}>
                  <View style={styles.accountIconBox}>
                    <Ionicons
                      name="wallet-outline"
                      size={18}
                      color={Colors.emeraldDark}
                    />
                  </View>
                  <Text style={styles.accountName} numberOfLines={1}>
                    {cuenta.nombre}
                  </Text>
                  <Text
                    style={[
                      styles.accountBalance,
                      cuenta.saldo < 0 && { color: Colors.pomegranate },
                    ]}
                  >
                    {formatCurrency(cuenta.saldo)}
                  </Text>
                </View>
              ))}
            </ScrollView>
          )}
        </View>

        {/* Resumen Rápido del Mes */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Resumen del mes</Text>
          <View style={styles.summaryRow}>
            <View style={[styles.summaryBox, styles.incomeBox]}>
              <View style={styles.summaryHeader}>
                <Ionicons
                  name="arrow-down-circle"
                  size={18}
                  color={Colors.emeraldDark}
                />
                <Text style={styles.summaryLabel}>Ingresos</Text>
              </View>
              <Text style={[styles.summaryValue, { color: Colors.emeraldDark }]}>
                +{formatCurrency(resumenMes.ingresos)}
              </Text>
            </View>

            <View style={[styles.summaryBox, styles.expenseBox]}>
              <View style={styles.summaryHeader}>
                <Ionicons
                  name="arrow-up-circle"
                  size={18}
                  color={Colors.pomegranate}
                />
                <Text style={styles.summaryLabel}>Gastos</Text>
              </View>
              <Text style={[styles.summaryValue, { color: Colors.pomegranate }]}>
                -{formatCurrency(resumenMes.gastos)}
              </Text>
            </View>
          </View>

          {Boolean(resumenMes.pendientes_count && resumenMes.pendientes_count > 0) && (
            <Pressable
              style={styles.pendingBanner}
              onPress={() =>
                router.push({
                  pathname: '/(tabs)/historial',
                  params: { estado: 'pendiente' },
                })
              }
            >
              <View style={styles.pendingBannerLeft}>
                <Ionicons name="time" size={18} color={Colors.warning} />
                <Text style={styles.pendingBannerText}>
                  Tienes {resumenMes.pendientes_count} movimiento(s) pendiente(s)
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={Colors.warning}
              />
            </Pressable>
          )}
        </View>

        {/* Últimos Movimientos */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Últimos movimientos</Text>
            <Pressable
              onPress={() => router.push('/(tabs)/historial')}
              hitSlop={8}
            >
              <Text style={styles.seeAllText}>Ver todo</Text>
            </Pressable>
          </View>

          {ultimosMovimientos.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons
                name="receipt-outline"
                size={28}
                color={Colors.textMuted}
              />
              <Text style={styles.emptyText}>
                Aún no hay movimientos registrados. Pulsa el botón + para
                empezar.
              </Text>
            </View>
          ) : (
            <View style={styles.movsList}>
              {ultimosMovimientos.map((mov) => (
                <MovimientoItem
                  key={mov.id}
                  item={mov}
                  onPress={(item) =>
                    router.push({
                      pathname: '/nuevo',
                      params: { id: String(item.id) },
                    })
                  }
                />
              ))}
            </View>
          )}
        </View>
      </ScrollView>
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
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl * 2,
    gap: Spacing.lg,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  greeting: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  subGreeting: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  quickAddHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.emeraldDark,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    gap: 4,
  },
  quickAddHeaderText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 13,
  },
  balanceCard: {
    backgroundColor: Colors.textPrimary,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  balanceLabel: {
    fontSize: 13,
    color: '#B8C7C2',
    fontWeight: '600',
  },
  balanceAmount: {
    fontSize: 34,
    fontWeight: '800',
    color: Colors.white,
    marginTop: 6,
  },
  balanceFooter: {
    flexDirection: 'row',
    marginTop: 14,
  },
  netoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  netoText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '600',
  },
  section: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.emeraldDark,
  },
  accountsRow: {
    gap: 10,
    paddingVertical: 2,
  },
  accountCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 14,
    minWidth: 145,
    gap: 6,
  },
  accountIconBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.emeraldLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountName: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 2,
  },
  accountBalance: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  summaryBox: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: 14,
    borderWidth: 1,
    gap: 6,
  },
  incomeBox: {
    borderColor: Colors.emeraldLight,
  },
  expenseBox: {
    borderColor: Colors.pomegranateLight,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.warningLight,
    borderWidth: 1,
    borderColor: Colors.warning,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  pendingBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pendingBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  movsList: {
    gap: 8,
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.lg,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
Siguiente paso
Con esto tienes operativa la Pantalla de Inicio con balance total, saldos por cuenta, comparativa mensual y últimos movimientos pulsables para editar.

¿Confirmas para avanzar al Bloque 4: Pantalla de Historial (app/(tabs)/historial.tsx) con barra de búsqueda, filtros combinables (mes, cuenta, categoría, lugar/sitio de confianza, etiqueta y estado pendiente), resumen dinámico del filtro aplicado y acciones para editar, marcar como pagado o borrar?

Si

Aquí tienes la implementación completa del Bloque 4: Pantalla de Historial (app/(tabs)/historial.tsx).

Está diseñada para aprovechar tus filtros combinados (movimientosService.ts): permite buscar por texto, navegar entre meses (o ver todo el histórico), filtrar de forma combinada por Cuenta, Categoría, Lugar / Sitio de confianza, Etiqueta y Estado (pendiente / pagado), mostrar un resumen inmediato del subconjunto filtrado (muy útil para consultas rápidas como "cuántas veces y cuánto he gastado en esta vinoteca") y gestionar cada registro (editar, liquidar si está pendiente o eliminar con confirmación).

Pantalla de Historial y Filtros Combinados (app/(tabs)/historial.tsx)
TypeScript
// app/(tabs)/historial.tsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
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

import {
  formatCurrency,
  MovimientoItem,
  MovimientoListado,
} from '../../src/components/MovimientoItem';
import {
  listarCategorias,
  listarCuentas,
  listarEtiquetas,
  listarLugares,
} from '../../src/services/catalogosService';
import {
  eliminarMovimiento,
  listarMovimientos,
  marcarMovimientoPagado,
} from '../../src/services/movimientosService';
import { Colors, Radius, Spacing } from '../../src/theme/colors';

interface CatalogoBasico {
  id: number;
  nombre: string;
  es_favorito?: boolean | number;
}

function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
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
  const [movimientos, setMovimientos] = useState<MovimientoListado[]>([]);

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
  }, [params.estado, params.lugarId]);

  const cargarDatos = useCallback(async () => {
    try {
      const [cts, cats, lugs, etqs, movs] = await Promise.all([
        listarCuentas(),
        listarCategorias(),
        listarLugares(),
        listarEtiquetas(),
        listarMovimientos({
          mes: mesFiltro ?? undefined,
          cuenta_id: cuentaId ?? undefined,
          categoria_id: categoriaId ?? undefined,
          lugar_id: lugarId ?? undefined,
          etiqueta_id: etiquetaId ?? undefined,
          estado: estadoFiltro === 'todos' ? undefined : estadoFiltro,
          texto: busqueda.trim() || undefined,
        }),
      ]);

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
    } catch (error) {
      console.error('Error cargando historial:', error);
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

  // Totales del conjunto filtrado actual
  const resumenFiltrado = useMemo(() => {
    let gastos = 0;
    let ingresos = 0;
    for (const m of movimientos) {
      if (m.tipo === 'gasto') gastos += m.importe;
      else if (m.tipo === 'ingreso') ingresos += m.importe;
    }
    return {
      cantidad: movimientos.length,
      gastos,
      ingresos,
    };
  }, [movimientos]);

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
    }[] = [
      {
        text: 'Editar',
        onPress: () =>
          router.push({ pathname: '/nuevo', params: { id: String(item.id) } }),
      },
    ];

    if (item.estado === 'pendiente') {
      botones.push({
        text: 'Marcar como pagado',
        onPress: async () => {
          await marcarMovimientoPagado(item.id);
          cargarDatos();
        },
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
      botones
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
            await eliminarMovimiento(id);
            cargarDatos();
          },
        },
      ]
    );
  };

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
              <Pressable onPress={() => setBusqueda('')} hitSlop={8}>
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
            {resumenFiltrado.cantidad}{' '}
            {resumenFiltrado.cantidad === 1 ? 'registro' : 'registros'}
          </Text>
          <View style={styles.statsAmounts}>
            <Text style={[styles.statVal, { color: Colors.emeraldDark }]}>
              +{formatCurrency(resumenFiltrado.ingresos)}
            </Text>
            <Text style={styles.statDivider}>|</Text>
            <Text style={[styles.statVal, { color: Colors.pomegranate }]}>
              -{formatCurrency(resumenFiltrado.gastos)}
            </Text>
          </View>
        </View>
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
Siguiente paso
Con esto ya tienes la navegación, el modal de registro rápido, la pantalla de inicio y el historial con filtros combinables (incluyendo la consulta directa por lugar/vinoteca, etiqueta, cuenta, categoría y estado).

¿Confirmas para completar la Sesión 3 con el Bloque 5: Pantalla de Ajustes y Exportación (app/(tabs)/ajustes.tsx) (gestión rápida de Cuentas, Categorías, Lugares favoritos, Recurrentes y exportación directa a .db para Metabase o .csv por rango de fechas)?

Si

Aquí tienes la implementación completa del Bloque 5: Pantalla de Ajustes y Exportación (app/(tabs)/ajustes.tsx), con la que cerramos toda la interfaz gráfica y experiencia de usuario de la Sesión 3.

Está organizada en dos grandes bloques claros y manejables:

Exportación directa para Metabase / PC (exportService.ts): Botón principal para exportar el archivo completo de SQLite (.db) listo para abrir directamente en Metabase en tu PC, más exportación rápida en .csv con rangos predefinidos (Esta semana, Este mes o Histórico completo) invocando la hoja nativa de compartir (expo-sharing).

Gestión rápida de Catálogos y Recurrentes: Pestañas internas compactas para dar de alta y gestionar Cuentas, Categorías (gasto/ingreso), Lugares favoritos (con alternancia rápida de estrella ★) y Movimientos Recurrentes (activar/pausar o eliminar).

Pantalla de Ajustes y Exportación (app/(tabs)/ajustes.tsx)
TypeScript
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
Resumen de la Sesión 3 completada
Con este quinto bloque quedan implementadas todas las pantallas y componentes de la aplicación móvil:

src/theme/colors.ts

app/_layout.tsx y app/(tabs)/_layout.tsx

src/components/LugarSelector.tsx, src/components/FechaHoraInput.tsx y src/components/MovimientoItem.tsx

app/nuevo.tsx (modal de creación y edición)

app/(tabs)/index.tsx (Inicio)

app/(tabs)/historial.tsx (Historial con búsqueda y filtros combinados)

app/(tabs)/ajustes.tsx (Exportación .db/.csv y gestión de catálogos)

Cuando lo pruebes en el emulador o dispositivo con npx expo start, dime si necesitas ajustar algún nombre de firma/parámetro respecto a tus archivos de src/services/ o si quieres pasar a preparar vistas SQL / preguntas en Metabase para explotar el .db exportado.

Están completados los puntos originales del prompt original?

Los 5 puntos originales de la Sesión 3 están completados al 100 %, además de dos utilidades transversales (src/theme/colors.ts y src/components/MovimientoItem.tsx) para evitar duplicación de código.

Aquí tienes la verificación punto por punto frente a tu prompt inicial:

Punto del prompt original Archivo(s) generado(s) Estado y alcance cubierto

1. Navegación y Layout 
app/_layout.tsx

app/(tabs)/_layout.tsx

Completado. Inicializa SQLite (initDatabase), ejecuta procesarRecurrentes() antes de renderizar, gestiona SafeAreaProvider y monta la barra inferior con 3 pestañas (Inicio, Historial, Ajustes) + botón central flotante (+) hacia el modal app/nuevo.tsx.
2. Registro Rápido + Componentes 
app/nuevo.tsx

src/components/LugarSelector.tsx

src/components/FechaHoraInput.tsx

Completado. Selector Gasto / Ingreso / Transferencia, importe numérico, cuenta (y destino en transferencias), categoría/subcategoría, lugar opcional con favoritos arriba y creación rápida al vuelo, fecha + hora opcional, estado pagado/pendiente, etiquetas, nota y reutilización para editar (?id=).
3. Pantalla de Inicio app/(tabs)/index.tsx Completado. Balance total, tarjetas horizontales de saldo por cuenta, resumen mensual (ingresos vs. gastos), aviso directo de movimientos pendiente y listado de últimos movimientos.
4. Pantalla de Historial app/(tabs)/historial.tsx Completado. Listado cronológico con barra de búsqueda por texto, navegación por mes (o histórico completo), modal de filtros combinables (cuenta, categoría, lugar, etiqueta, estado pendiente/pagado), resumen del subconjunto filtrado y acciones para editar, marcar pagado o borrar.
5. Ajustes y Exportación app/(tabs)/ajustes.tsx Completado. Gestión rápida de cuentas, categorías, lugares favoritos y recurrentes mensuales, más botones de exportación directa para .db y .csv (Esta semana, Este mes, Histórico).
Dos detalles mínimos a tener en cuenta al compilar
Archivo puente en Expo Router: Como vimos en el Bloque 1, crea app/(tabs)/nuevo-placeholder.tsx con export default function Placeholder() { return null; } para que Expo Router no muestre advertencias por la pestaña central interceptada.

Firmas de los servicios (src/services/*.ts): Si algún nombre de función o propiedad en tus servicios de la Sesión 2 difiere ligeramente de los que llamamos desde las vistas (por ejemplo, listarMovimientos, obtenerSaldosCuentas, exportarDatabaseSQLite, etc.), basta con alinear ese nombre o exportarlo como alias en el servicio correspondiente.

¿Quieres que revisemos juntos la integración con tus archivos reales de src/services/ para asegurar que TypeScript compila sin un solo error de tipos?
