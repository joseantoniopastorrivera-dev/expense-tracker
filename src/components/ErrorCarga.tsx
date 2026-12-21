import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Radius, Spacing } from '../theme/colors';

export function ErrorCarga({ onReintentar }: { onReintentar: () => void }) {
  return (
    <View style={styles.caja} accessibilityRole="alert">
      <Text style={styles.texto}>No se pudieron cargar los datos.</Text>
      <Pressable style={styles.boton} onPress={onReintentar} accessibilityRole="button">
        <Text style={styles.botonTexto}>Reintentar</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  caja: {
    alignItems: 'center',
    gap: 12,
    padding: Spacing.lg,
  },
  texto: {
    fontSize: 14,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  boton: {
    backgroundColor: Colors.emeraldDark,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radius.full,
  },
  botonTexto: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 13,
  },
});
