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
