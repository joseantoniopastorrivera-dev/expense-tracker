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

import { ErrorCarga } from '../../src/components/ErrorCarga';
import {
  formatCurrency,
  MovimientoItem,
  MovimientoListado,
} from '../../src/components/MovimientoItem';
import { useMovimientosGenerados } from '../../src/hooks/useMovimientosGenerados';
import { movimientosService, type SaldoCuenta } from '../../src/services';
import { Colors, Radius, Spacing } from '../../src/theme/colors';
import { hoyISO, rangoMes } from '../../src/utils/fechas';

interface ResumenMes {
  ingresos: number;
  gastos: number;
  pendientes: number;
}

export default function InicioScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [saldosCuentas, setSaldosCuentas] = useState<SaldoCuenta[]>([]);
  const [resumenMes, setResumenMes] = useState<ResumenMes>({
    ingresos: 0,
    gastos: 0,
    pendientes: 0,
  });
  const [ultimosMovimientos, setUltimosMovimientos] = useState<
    MovimientoListado[]
  >([]);

  const cargarDatos = useCallback(async () => {
    try {
      const mesActual = hoyISO().slice(0, 7);
      const [cuentasData, resumenData, pendientesData, movsData] = await Promise.all([
        movimientosService.obtenerSaldosCuentas(),
        movimientosService.obtenerResumenFiltrado(rangoMes(mesActual)),
        // Of any month, like the list that the banner opens
        movimientosService.obtenerResumenFiltrado({ estado: 'pendiente' }),
        movimientosService.listar({ limite: 8 }),
      ]);

      setSaldosCuentas(cuentasData);
      setResumenMes({
        ingresos: resumenData.totalIngresos,
        gastos: resumenData.totalGastos,
        pendientes: pendientesData.registrosPendientes,
      });
      setUltimosMovimientos(movsData);
      setErrorCarga(false);
    } catch (error) {
      console.error('Error cargando pantalla Inicio:', error);
      setErrorCarga(true);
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

  useMovimientosGenerados(cargarDatos);

  const onRefresh = () => {
    setRefreshing(true);
    cargarDatos();
  };

  const balanceTotal = saldosCuentas.reduce((acc, c) => acc + c.saldo_actual, 0);
  const netoMes = resumenMes.ingresos - resumenMes.gastos;

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={Colors.emerald} />
      </SafeAreaView>
    );
  }

  if (errorCarga) {
    return (
      <SafeAreaView style={styles.center}>
        <ErrorCarga onReintentar={cargarDatos} />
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
                <View key={cuenta.cuenta_id} style={styles.accountCard}>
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
                      cuenta.saldo_actual < 0 && { color: Colors.pomegranate },
                    ]}
                  >
                    {formatCurrency(cuenta.saldo_actual)}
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

          {resumenMes.pendientes > 0 && (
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
                  Tienes {resumenMes.pendientes} movimiento(s) pendiente(s)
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
