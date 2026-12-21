// src/components/MovimientoItem.tsx
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing } from '../theme/colors';

export interface MovimientoListado {
  id: number;
  tipo: 'gasto' | 'ingreso' | 'transferencia';
  importe: number; // Céntimos enteros
  fecha: string; // YYYY-MM-DD
  hora?: string | null;
  estado: 'pagado' | 'pendiente';
  nota?: string | null;
  cuenta_nombre?: string;
  cuenta_destino_nombre?: string | null;
  categoria_nombre?: string | null;
  lugar_nombre?: string | null;
  etiquetas?: { id: number; nombre: string }[];
}

interface MovimientoItemProps {
  item: MovimientoListado;
  onPress?: (item: MovimientoListado) => void;
  onLongPress?: (item: MovimientoListado) => void;
}

export function formatCurrency(centimos: number): string {
  return `${(centimos / 100).toLocaleString('es-ES', {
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

          {item.etiquetas && item.etiquetas.length > 0 && (
            <Text style={styles.tagsText} numberOfLines={1}>
              {item.etiquetas.map((t) => `#${t.nombre}`).join(' ')}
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
