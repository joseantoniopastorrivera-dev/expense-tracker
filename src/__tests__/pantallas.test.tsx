import React from 'react';
import { Alert, AppState, Platform, Pressable, ScrollView, Switch, Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import RootLayout from '../../app/_layout';
import AjustesScreen from '../../app/(tabs)/ajustes';
import HistorialScreen from '../../app/(tabs)/historial';
import InicioScreen from '../../app/(tabs)/index';
import NuevoMovimientoScreen from '../../app/nuevo';
import { closeDatabase } from '../db/database';
import {
  categoriasService,
  cuentasService,
  etiquetasService,
  lugaresService,
  movimientosService,
  recurrentesService,
  type MovimientoInput,
} from '../services';
import { hoyISO } from '../utils/fechas';

// The first render also loads React Native, which is slow in CI.
jest.setTimeout(30_000);

const mockParams: { id?: string; estado?: string } = {};
const mockBack = jest.fn();

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    Stack: Object.assign(() => null, { Screen: () => null }),
    useFocusEffect: (efecto: () => void) => useEffect(efecto, [efecto]),
    useLocalSearchParams: () => mockParams,
    useRouter: () => ({
      back: mockBack,
      push: jest.fn(),
      setParams: (params: object) => Object.assign(mockParams, params),
    }),
  };
});

const gasto: MovimientoInput = {
  tipo: 'gasto',
  importe: 1000,
  fecha: hoyISO(),
  hora: null,
  estado: 'pagado',
  cuenta_id: 1,
  cuenta_destino_id: null,
  categoria_id: null,
  lugar_id: null,
  nota: null,
  recurrente_id: null,
};

let pantalla: ReactTestRenderer;

// Lets the pending promises of the services and their state updates finish.
const esperar = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });

async function abrir(elemento: React.ReactElement) {
  await act(async () => {
    pantalla = create(elemento);
  });
  await esperar();
}

const contenido = (nodo: ReactTestInstance): string =>
  nodo.children.map((hijo) => (typeof hijo === 'string' ? hijo : contenido(hijo))).join('');

const textos = () => pantalla.root.findAllByType(Text).map(contenido);

async function pulsar(texto: string, veces = 1) {
  const boton = pantalla.root
    .findAllByType(Pressable)
    .find((p) => p.findAllByType(Text).some((t) => contenido(t) === texto));
  if (!boton) throw new Error(`No button with the text "${texto}"`);
  await act(async () => {
    for (let i = 0; i < veces; i++) boton.props.onPress();
  });
  await esperar();
}

// Presses a button that shows only an icon, found by the name that a screen reader reads.
async function pulsarIcono(etiqueta: string) {
  const boton = pantalla.root
    .findAllByType(Pressable)
    .find((p) => p.props.accessibilityLabel === etiqueta);
  if (boton?.props.accessibilityRole !== 'button') throw new Error(`No button named "${etiqueta}"`);
  await act(async () => boton.props.onPress());
  await esperar();
}

const campo = (placeholder: string) =>
  pantalla.root.findAll((nodo) => nodo.props.placeholder === placeholder)[0];

async function escribirEn(placeholder: string, valor: string) {
  await act(async () => campo(placeholder).props.onChangeText(valor));
}

async function conmutarCuenta(nombre: string, activa: boolean) {
  const interruptor = pantalla.root
    .findAllByType(Switch)
    .find((s) => s.props.accessibilityLabel === `Cuenta ${nombre} activa`);
  if (!interruptor) throw new Error(`No switch for the account "${nombre}"`);
  await act(async () => interruptor.props.onValueChange(activa));
  await esperar();
}

// Long-presses the only transaction and returns the arguments of the menu that opens.
async function abrirMenu() {
  const [fila] = pantalla.root.findAll((nodo) => nodo.props.onLongPress && nodo.props.item);
  await act(async () => fila.props.onLongPress(fila.props.item));
  return jest.mocked(Alert.alert).mock.lastCall ?? [];
}

beforeEach(() => {
  delete mockParams.id;
  delete mockParams.estado;
  mockBack.mockClear();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

afterEach(async () => {
  await act(async () => pantalla.unmount());
  jest.restoreAllMocks();
  await closeDatabase();
});

describe('new transaction', () => {
  it('R-008: saves 1.234,56 as 1,234.56 €', async () => {
    await abrir(<NuevoMovimientoScreen />);
    await escribirEn('0,00', '1.234,56');
    await pulsar('Alimentación');
    await pulsar('Guardar');

    expect(await movimientosService.listar()).toMatchObject([
      { importe: 123456, categoria_nombre: 'Alimentación', fecha: hoyISO() },
    ]);
    expect(mockBack).toHaveBeenCalled();
  });

  it('R-008: warns about an unreadable amount and saves nothing', async () => {
    await abrir(<NuevoMovimientoScreen />);
    await escribirEn('0,00', '12abc');
    await pulsar('Alimentación');
    await pulsar('Guardar');

    expect(Alert.alert).toHaveBeenCalledWith('Importe inválido', expect.any(String));
    expect(await movimientosService.listar()).toEqual([]);
  });

  it('R-016: shows the reason when the date does not exist', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await abrir(<NuevoMovimientoScreen />);
    await escribirEn('0,00', '10');
    await escribirEn('YYYY-MM-DD', '2026-02-31');
    await pulsar('Alimentación');
    await pulsar('Guardar');

    expect(Alert.alert).toHaveBeenCalledWith('Error', expect.stringContaining('La fecha no existe'));
  });

  it('saves a transfer to the other account', async () => {
    await abrir(<NuevoMovimientoScreen />);
    await escribirEn('0,00', '50');
    await pulsar('Transferencia');
    await pulsar('Guardar');

    const saldos = await movimientosService.obtenerSaldosCuentas();
    expect(saldos.map((s) => s.saldo_actual)).toEqual([-5000, 5000, 0]);
  });

  it('R-001: loads a transaction, edits it and keeps its tags', async () => {
    const [categoria] = await categoriasService.listar('gasto');
    const [etiqueta] = await etiquetasService.listar();
    const id = await movimientosService.crear({
      ...gasto,
      categoria_id: categoria.id,
      etiquetaIds: [etiqueta.id],
    });
    mockParams.id = String(id);

    await abrir(<NuevoMovimientoScreen />);
    expect(campo('0,00').props.value).toBe('10,00');
    await escribirEn('0,00', '12,5');
    await pulsar('Guardar');

    expect(await movimientosService.obtenerPorId(id)).toMatchObject({
      importe: 1250,
      etiquetas: [etiqueta],
    });
  });

  it('R-021: creates a tag and selects it', async () => {
    await abrir(<NuevoMovimientoScreen />);
    await escribirEn('Nueva etiqueta (ej. viaje)', 'Viaje');
    await act(async () => campo('Nueva etiqueta (ej. viaje)').props.onSubmitEditing());
    await esperar();
    await escribirEn('0,00', '10');
    await pulsar('Alimentación');
    await pulsar('Guardar');

    expect((await movimientosService.listar())[0].etiquetas).toMatchObject([{ nombre: 'Viaje' }]);
  });

  it('R-048: the icon that clears the place sits outside the button that opens the selector', async () => {
    await lugaresService.crear({ nombre: 'Bar', categoria_id: null, es_favorito: 0, notas: null });
    await abrir(<NuevoMovimientoScreen />);
    await pulsar('Sin lugar (opcional)');
    await pulsar('Bar');

    const quitar = (nodo: ReactTestInstance) => nodo.props.accessibilityLabel === 'Quitar lugar';
    const abridor = pantalla.root
      .findAllByType(Pressable)
      .find((p) => p.findAllByType(Text).some((t) => contenido(t) === 'Bar'));
    expect(pantalla.root.findAll(quitar)).not.toHaveLength(0);
    expect(abridor?.findAll(quitar)).toHaveLength(0);
  });

  it('R-047: the place selector names the icons that close it and clear the place', async () => {
    await lugaresService.crear({ nombre: 'Bar', categoria_id: null, es_favorito: 0, notas: null });
    await abrir(<NuevoMovimientoScreen />);
    await pulsar('Sin lugar (opcional)');
    expect(textos()).toContain('Lugar o sitio habitual');
    await pulsarIcono('Cerrar');
    expect(textos()).not.toContain('Lugar o sitio habitual');

    await pulsar('Sin lugar (opcional)');
    await pulsar('Bar');
    expect(textos()).not.toContain('Sin lugar (opcional)');
    await pulsarIcono('Quitar lugar');
    expect(textos()).toContain('Sin lugar (opcional)');
  });
});

it('R-013, R-019: home shows balances in euros and the pending count', async () => {
  await movimientosService.crear({ ...gasto, tipo: 'ingreso', importe: 123456 });
  await movimientosService.crear({ ...gasto, estado: 'pendiente' });
  await cuentasService.desactivar(1);
  await abrir(<InicioScreen />);

  // The total and the card of the deactivated account show the same amount
  expect(textos().filter((t) => /^1\.?234,56 €$/.test(t)).length).toBeGreaterThanOrEqual(2);
  expect(textos()).toContain('Tienes 1 movimiento(s) pendiente(s)');
  expect(textos()).toContain('-0,00 €');
});

it('R-019, R-022: history gives pending totals apart and searches without accents', async () => {
  await movimientosService.crear({ ...gasto, nota: 'Café' });
  await movimientosService.crear({ ...gasto, nota: 'Cafetera', importe: 2500, estado: 'pendiente' });
  await movimientosService.crear({ ...gasto, nota: 'Pan' });
  await abrir(<HistorialScreen />);
  expect(textos()).toContain('3 registros');

  await escribirEn('Buscar nota, lugar, categoría...', 'cafe');
  await esperar();

  expect(textos()).toContain('2 registros');
  expect(textos()).toContain('-10,00 €');
  expect(textos()).toContain('Pendiente, sin contar arriba: +0,00 € | -25,00 €');
});

describe('R-036: a failed load', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('hides the false balance of the home screen until a retry works', async () => {
    jest
      .spyOn(movimientosService, 'obtenerSaldosCuentas')
      .mockRejectedValueOnce(new Error('disk error'));
    await abrir(<InicioScreen />);
    expect(textos()).toContain('No se pudieron cargar los datos.');
    expect(textos()).not.toContain('Balance total disponible');

    await pulsar('Reintentar');
    expect(textos()).toContain('Balance total disponible');
  });

  it('hides the false totals of the history until a retry works', async () => {
    jest.spyOn(movimientosService, 'listar').mockRejectedValueOnce(new Error('disk error'));
    await abrir(<HistorialScreen />);
    expect(textos()).toContain('No se pudieron cargar los datos.');
    expect(textos()).not.toContain('0 registros');

    await pulsar('Reintentar');
    expect(textos()).toContain('0 registros');
  });

  it('warns in the settings and keeps the export at hand', async () => {
    jest.spyOn(cuentasService, 'listar').mockRejectedValueOnce(new Error('disk error'));
    await abrir(<AjustesScreen />);
    expect(textos()).toContain('No se pudieron cargar los datos.');
    expect(textos()).toContain('Exportar Base de Datos (.db)');

    await pulsar('Reintentar');
    expect(textos()).not.toContain('No se pudieron cargar los datos.');
    expect(textos()).toContain('Cuentas (3)');
  });
});

describe('taps with the keyboard open', () => {
  // Without this property, the first tap inside the list only closes the keyboard.
  const listas = () =>
    pantalla.root.findAllByType(ScrollView).map((s) => s.props.keyboardShouldPersistTaps);

  it('R-033: reach the accounts of a new transaction', async () => {
    await abrir(<NuevoMovimientoScreen />);
    await pulsar('Transferencia');
    expect(listas()).toEqual(listas().map(() => 'handled'));
  });

  it('R-033: reach the sections of the settings', async () => {
    await abrir(<AjustesScreen />);
    expect(listas()).toEqual(listas().map(() => 'handled'));
  });
});

describe('history', () => {
  it('R-047: names the icon that clears the search', async () => {
    await abrir(<HistorialScreen />);
    await escribirEn('Buscar nota, lugar, categoría...', 'bar');
    await pulsarIcono('Borrar búsqueda');

    expect(campo('Buscar nota, lugar, categoría...').props.value).toBe('');
  });

  it('R-031: the menu fits the three buttons of an Android alert', async () => {
    await movimientosService.crear({ ...gasto, estado: 'pendiente' });
    await abrir(<HistorialScreen />);

    const [, , botones, opciones] = await abrirMenu();
    expect(botones?.map((b) => b.text)).toEqual(['Marcar como pagado', 'Eliminar', 'Cancelar']);
    expect(opciones).toEqual({ cancelable: true });
  });

  it('R-037: the pending banner filters again after clearing the filter', async () => {
    mockParams.estado = 'pendiente';
    await abrir(<HistorialScreen />);
    await pulsar('Limpiar');
    expect(textos()).not.toContain('Estado: pendiente ×');

    mockParams.estado = 'pendiente';
    await act(async () => pantalla.update(<HistorialScreen />));
    await esperar();
    expect(textos()).toContain('Estado: pendiente ×');
  });

  it('R-038: a slow earlier search does not replace the latest one', async () => {
    await movimientosService.crear({ ...gasto, nota: 'Café' });
    await movimientosService.crear({ ...gasto, nota: 'Cine' });
    await abrir(<HistorialScreen />);

    const listar = movimientosService.listar;
    jest.spyOn(movimientosService, 'listar').mockImplementation(async (filtros) => {
      if (filtros?.busqueda === 'c') await new Promise((resolve) => setTimeout(resolve, 60));
      return listar(filtros);
    });
    await escribirEn('Buscar nota, lugar, categoría...', 'c');
    await escribirEn('Buscar nota, lugar, categoría...', 'caf');
    for (let i = 0; i < 4; i++) await esperar();

    expect(textos()).toContain('1 registro');
  });

  it('R-039: warns when a transaction cannot be deleted', async () => {
    await movimientosService.crear(gasto);
    await abrir(<HistorialScreen />);
    jest.spyOn(movimientosService, 'eliminar').mockRejectedValue(new Error('disk full'));

    const [, , menu] = await abrirMenu();
    await act(async () => menu?.find((b) => b.text === 'Eliminar')?.onPress?.());
    const confirmar = jest.mocked(Alert.alert).mock.lastCall?.[2];
    await act(async () => confirmar?.find((b) => b.text === 'Eliminar')?.onPress?.());

    expect(Alert.alert).toHaveBeenLastCalledWith('No se pudo eliminar', 'Inténtalo de nuevo.');
  });
});

describe('settings', () => {
  it('deactivates an account', async () => {
    await abrir(<AjustesScreen />);
    await conmutarCuenta('Efectivo', false);

    expect((await cuentasService.listar()).map((c) => c.nombre)).not.toContain('Efectivo');
    expect(textos()).toContain('Efectivo');
  });

  it('R-020: creates a monthly income on day 31 with its category', async () => {
    await abrir(<AjustesScreen />);
    await pulsar('Recurrentes (0)');
    await pulsar('Ingreso fijo');
    await pulsar('Nómina');
    await escribirEn('Concepto (ej. Gimnasio, Nómina)', 'Sueldo');
    await escribirEn('Importe €', '1.500');
    const [dia] = pantalla.root.findAll((nodo) => nodo.props.maxLength === 2);
    await act(async () => dia.props.onChangeText('31'));
    await pulsar('Añadir mensual');

    expect(await recurrentesService.listar()).toMatchObject([
      { concepto: 'Sueldo', importe: 150000, dia_ejecucion: 31, categoria_nombre: 'Nómina' },
    ]);
    expect(textos()).toContain('Recurrentes (1)');
  });

  it('R-034: a double tap creates one recurring rule', async () => {
    await abrir(<AjustesScreen />);
    await pulsar('Recurrentes (0)');
    await pulsar('Alimentación');
    await escribirEn('Concepto (ej. Gimnasio, Nómina)', 'Gimnasio');
    await escribirEn('Importe €', '30');
    await pulsar('Añadir mensual', 2);

    expect(await recurrentesService.listar()).toHaveLength(1);
  });

  it('R-041: a second tap after the rule is saved shows no error', async () => {
    await abrir(<AjustesScreen />);
    await pulsar('Recurrentes (0)');
    await pulsar('Alimentación');
    await escribirEn('Concepto (ej. Gimnasio, Nómina)', 'Gimnasio');
    await escribirEn('Importe €', '30');
    await pulsar('Añadir mensual');
    await pulsar('Añadir mensual');

    expect(await recurrentesService.listar()).toHaveLength(1);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it.each([
    ['Cuentas (3)', 'Añadir cuenta'],
    ['Categorías (24)', 'Añadir categoría'],
    ['Lugares (0)', 'Añadir lugar'],
  ])('R-042: the add button of %s has a role and the label "%s"', async (seccion, etiqueta) => {
    await abrir(<AjustesScreen />);
    await pulsar(seccion);

    const boton = pantalla.root
      .findAllByType(Pressable)
      .find((b) => b.props.accessibilityLabel === etiqueta);
    expect(boton?.props.accessibilityRole).toBe('button');
  });

  it('R-043: the star of a new place says whether it is on', async () => {
    await abrir(<AjustesScreen />);
    await pulsar('Lugares (0)');
    const estrella = () =>
      pantalla.root
        .findAllByType(Pressable)
        .find((b) => b.props.accessibilityLabel === 'Sitio favorito')?.props;
    const antes = estrella()?.accessibilityState.checked;
    await act(async () => estrella()?.onPress());

    expect(estrella()?.accessibilityRole).toBe('switch');
    expect(estrella()?.accessibilityState.checked).toBe(!antes);
  });

  it('R-044: each saved place names its star and its delete button', async () => {
    await lugaresService.crear({ nombre: 'Bar', categoria_id: null, es_favorito: 0, notas: null });
    await abrir(<AjustesScreen />);
    await pulsar('Lugares (1)');
    const conEtiqueta = (etiqueta: string) =>
      pantalla.root
        .findAllByType(Pressable)
        .find((b) => b.props.accessibilityLabel === etiqueta)?.props;
    expect(conEtiqueta('Sitio Bar favorito')).toMatchObject({
      accessibilityRole: 'switch',
      accessibilityState: { checked: false },
    });

    await pulsar('Bar');
    expect(conEtiqueta('Sitio Bar favorito')?.accessibilityState).toEqual({ checked: true });

    expect(conEtiqueta('Eliminar Bar')?.accessibilityRole).toBe('button');
    await act(async () => conEtiqueta('Eliminar Bar')?.onPress());
    expect(Alert.alert).toHaveBeenCalled();
  });

  it.each([
    ['Cuentas (3)', 'Efectivo'],
    ['Categorías (24)', 'Alimentación'],
    ['Recurrentes (1)', 'Gimnasio'],
  ])('R-045: the delete button in %s names %s', async (seccion, nombre) => {
    await recurrentesService.crear({
      ...gasto,
      concepto: 'Gimnasio',
      frecuencia: 'mensual',
      dia_ejecucion: 1,
      proxima_fecha: hoyISO(),
      activa: 1,
    });
    await abrir(<AjustesScreen />);
    await pulsar(seccion);
    const papelera = pantalla.root
      .findAllByType(Pressable)
      .find((b) => b.props.accessibilityLabel === `Eliminar ${nombre}`)?.props;
    expect(papelera?.accessibilityRole).toBe('button');

    await act(async () => papelera?.onPress());
    expect(jest.mocked(Alert.alert).mock.lastCall?.[0]).toBe(`Eliminar ${nombre}`);
  });

  it('R-046: the switch of a recurring rule names it', async () => {
    await recurrentesService.crear({
      ...gasto,
      concepto: 'Gimnasio',
      frecuencia: 'mensual',
      dia_ejecucion: 1,
      proxima_fecha: hoyISO(),
      activa: 1,
    });
    await abrir(<AjustesScreen />);
    await pulsar('Recurrentes (1)');
    const interruptor = () =>
      pantalla.root
        .findAllByType(Switch)
        .find((s) => s.props.accessibilityLabel === 'Recurrente Gimnasio activo')?.props;
    expect(interruptor()?.value).toBe(true);

    await act(async () => interruptor()?.onValueChange(false));
    await esperar();
    expect(interruptor()?.value).toBe(false);
  });

  it('R-032: moves the rule form to an active account when its account is deactivated', async () => {
    const [principal, siguiente] = await cuentasService.listar();
    await abrir(<AjustesScreen />);
    await conmutarCuenta(principal.nombre, false);
    await pulsar('Recurrentes (0)');
    await pulsar('Alimentación');
    await escribirEn('Concepto (ej. Gimnasio, Nómina)', 'Luz');
    await escribirEn('Importe €', '40');
    await pulsar('Añadir mensual');

    expect(await recurrentesService.listar()).toMatchObject([{ cuenta_id: siguiente.id }]);
  });

  it('R-032: forgets the category of the rule form when it is deleted', async () => {
    const id = await categoriasService.crear({
      nombre: 'Temporal',
      tipo: 'gasto',
      padre_id: null,
      icono: null,
      color: null,
    });
    await abrir(<AjustesScreen />);
    await pulsar('Recurrentes (0)');
    await pulsar('Temporal');
    await escribirEn('Concepto (ej. Gimnasio, Nómina)', 'Luz');
    await escribirEn('Importe €', '40');
    await categoriasService.eliminar(id);
    await pulsar('Cuentas (3)');
    await conmutarCuenta('Efectivo', false); // Any change reloads the catalogues
    await pulsar('Recurrentes (0)');
    await pulsar('Añadir mensual');

    expect(Alert.alert).toHaveBeenCalledWith('Datos incompletos', expect.any(String));
  });

  it('R-035: asks for the category of a recurring rule', async () => {
    await abrir(<AjustesScreen />);
    await pulsar('Recurrentes (0)');
    await escribirEn('Concepto (ej. Gimnasio, Nómina)', 'Luz');
    await escribirEn('Importe €', '40');
    await pulsar('Añadir mensual');

    expect(Alert.alert).toHaveBeenCalledWith('Datos incompletos', expect.stringContaining('categoría'));
    expect(await recurrentesService.listar()).toEqual([]);
  });

  it.each([
    ['ios', 'numbers-and-punctuation'],
    ['android', 'numeric'],
  ] as const)('R-030: the opening balance on %s uses a keyboard with a minus sign', async (os, teclado) => {
    jest.replaceProperty(Platform, 'OS', os);
    await abrir(<AjustesScreen />);

    expect(campo('Saldo ini.').props.keyboardType).toBe(teclado);
  });

  it('R-042: names the button that adds an account', async () => {
    await abrir(<AjustesScreen />);
    await escribirEn('Nombre (ej. Banco, Efectivo)', 'Tarjeta');
    const boton = pantalla.root
      .findAllByType(Pressable)
      .find((p) => p.props.accessibilityLabel === 'Añadir cuenta');
    await act(async () => boton?.props.onPress());
    await esperar();

    expect(boton?.props.accessibilityRole).toBe('button');
    expect(textos()).toContain('Cuentas (4)');
  });
});

it('R-027: runs the due rules when the app returns to the foreground', async () => {
  const escuchar = jest.spyOn(AppState, 'addEventListener');
  await abrir(<RootLayout />);
  await recurrentesService.crear({
    ...gasto,
    concepto: 'Gimnasio',
    frecuencia: 'mensual',
    dia_ejecucion: 1,
    proxima_fecha: hoyISO(),
    activa: 1,
  });

  const alCambiar = escuchar.mock.lastCall?.[1];
  await act(async () => alCambiar?.('active'));
  await esperar();

  expect(await movimientosService.listar()).toHaveLength(1);
});
