import { useEffect } from 'react';
import { DeviceEventEmitter } from 'react-native';

const EVENTO = 'movimientos-generados';

/** Tells the visible screen that the recurring rules created transactions behind it. */
export function avisarMovimientosGenerados(): void {
  DeviceEventEmitter.emit(EVENTO);
}

export function useMovimientosGenerados(recargar: () => void): void {
  useEffect(() => {
    const suscripcion = DeviceEventEmitter.addListener(EVENTO, recargar);
    return () => suscripcion.remove();
  }, [recargar]);
}
