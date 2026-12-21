// app/_layout.tsx
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { avisarMovimientosGenerados } from '../src/hooks/useMovimientosGenerados';
import { recurrentesService } from '../src/services';
import { Colors, Spacing } from '../src/theme/colors';

export default function RootLayout() {
  const [isReady, setIsReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function bootstrap() {
      try {
        // The first query opens the database and creates it if needed
        await recurrentesService.procesarVencidos();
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

  // The app can stay in the background past midnight, so due rules also run when it returns
  useEffect(() => {
    if (!isReady) return;

    const suscripcion = AppState.addEventListener('change', async (estado) => {
      if (estado !== 'active') return;
      try {
        const { movimientosGenerados } = await recurrentesService.procesarVencidos();
        if (movimientosGenerados > 0) avisarMovimientosGenerados();
      } catch (error) {
        console.error('Error al procesar los recurrentes:', error);
      }
    });
    return () => suscripcion.remove();
  }, [isReady]);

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
