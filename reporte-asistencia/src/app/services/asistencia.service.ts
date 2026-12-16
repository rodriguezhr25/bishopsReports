import { Injectable, OnDestroy } from '@angular/core';
import { SupabaseClient, User, Subscription } from '@supabase/supabase-js';
import { SupabaseService } from '../core/supabase.service';
import {
  RegistroDomingo,
  DetalleBarrio,
  ReporteTrimestral,
  PromedioMensual,
  AsistenciaSemanalBarrio,
  ResumenBarrioTrimestral,
  getRangoTrimestre,
  UnidadEstaca,
  EstacaConfig
} from '../models/asistencia.model';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class AsistenciaService implements OnDestroy {
  private supabase: SupabaseClient;
  // Bóveda en memoria que Angular nunca olvidará al navegar
  private currentUser = new BehaviorSubject<User | null>(null);
  private estacaConfigCache: EstacaConfig | null = null;
  private authSubscription: Subscription | null = null;
  /** Promesa de la carga inicial de sesión: el guard la espera para no redirigir de más. */
  private sesionInicial: Promise<void>;

  constructor(supabaseService: SupabaseService) {
    this.supabase = supabaseService.client;

    // 1. Al inicializar la app leemos la sesión persistida (API async en supabase-js v2).
    //    Guardamos la promesa para que el guard espere a que termine (evita el redirect
    //    a /login tras un refresco duro con sesión válida).
    this.sesionInicial = this.supabase.auth.getSession().then(({ data }) => {
      this.currentUser.next(data.session ? data.session.user : null);
    });

    // 2. Supabase v2 devuelve { data: { subscription } }; guardamos la suscripción
    //    para darnos de baja cuando el servicio se destruya.
    const { data } = this.supabase.auth.onAuthStateChange((_event, session) => {
      this.currentUser.next(session ? session.user : null);
    });
    this.authSubscription = data.subscription;
  }

  ngOnDestroy() {
    this.authSubscription?.unsubscribe();
  }

  // 1. NUEVO MÉTODO: Obtener catálogo de unidades
  async getUnidades(): Promise<UnidadEstaca[]> {
    const { data, error } = await this.supabase
      .from('estaca_unidades')
      .select('id, nombre')
      .order('nombre', { ascending: true });

    if (error) {
      console.error('Error cargando unidades:', error);
      return [];
    }
    return data || [];
  }

  // 2. ACTUALIZAR: Traer el nombre de la unidad mediante relación (join)
  async getReportePorFecha(fecha?: string): Promise<RegistroDomingo | null> {
    let query = this.supabase
      .from('registros_domingo')
      .select('*, detalle_barrios(*, estaca_unidades(nombre))');

    if (fecha) {
      query = query.eq('fecha', fecha);
    } else {
      query = query.order('fecha', { ascending: false }).limit(1);
    }

    const { data, error } = await query.single();
    if (error || !data) return null;

    // Mapeamos estaca_unidades.nombre a barrio_nombre para que el HTML del dashboard funcione sin cambios
    if (data.detalle_barrios) {
      data.detalle_barrios = data.detalle_barrios
        .map((d: any) => ({
          ...d,
          barrio_nombre: d.estaca_unidades?.nombre || d.barrio_nombre || 'Sin unidad'
        }))
        .sort((a: any, b: any) => a.barrio_nombre.localeCompare(b.barrio_nombre));
    }

    return data as RegistroDomingo;
  }

  /**
   * Rango [inicio, fin] del trimestre inmediatamente anterior a (anio, trimestre).
   */
  private getRangoTrimestreAnterior(anio: number, trimestre: number): { inicio: string; fin: string } {
    if (trimestre === 1) {
      return { inicio: `${anio - 1}-10-01`, fin: `${anio - 1}-12-31` };
    }
    const anterior = trimestre - 1;
    const inicio = anterior === 1 ? `${anio}-01-01`
      : anterior === 2 ? `${anio}-04-01`
      : `${anio}-07-01`;
    const fin = anterior === 1 ? `${anio}-03-31`
      : anterior === 2 ? `${anio}-06-30`
      : `${anio}-09-30`;
    return { inicio, fin };
  }

  /**
   * Promedio de asistencia de la estaca en el trimestre anterior, calculado
   * a partir de los registros reales de ese trimestre. Devuelve 0 si no hay datos.
   */
  private async getPromedioTrimestreAnterior(anio: number, trimestre: number): Promise<number> {
    const { inicio, fin } = this.getRangoTrimestreAnterior(anio, trimestre);

    const { data, error } = await this.supabase
      .from('registros_domingo')
      .select('asistencia_total')
      .gte('fecha', inicio)
      .lte('fecha', fin)
      .eq('es_semana_activa', true);

    if (error || !data || data.length === 0) return 0;

    const suma = data.reduce((acc, r) => acc + (r.asistencia_total || 0), 0);
    return Math.round(suma / data.length);
  }

  /**
   * Promedio de asistencia por unidad (unidad_id) en el trimestre anterior,
   * calculado a partir de los detalles reales de ese trimestre.
   */
  private async getPromediosTrimestreAnteriorPorUnidad(
    anio: number,
    trimestre: number
  ): Promise<Map<number, number>> {
    const { inicio, fin } = this.getRangoTrimestreAnterior(anio, trimestre);

    const { data: registrosPrev, error: errReg } = await this.supabase
      .from('registros_domingo')
      .select('id')
      .gte('fecha', inicio)
      .lte('fecha', fin)
      .eq('es_semana_activa', true);

    const resultado = new Map<number, number>();
    if (errReg || !registrosPrev || registrosPrev.length === 0) return resultado;

    const idsPrev = registrosPrev.map((r: any) => r.id);

    const { data: detallesPrev, error: errDet } = await this.supabase
      .from('detalle_barrios')
      .select('unidad_id, asistencia_hoy')
      .in('registro_domingo_id', idsPrev);

    if (errDet || !detallesPrev || detallesPrev.length === 0) return resultado;

    const porUnidad = new Map<number, { suma: number; count: number }>();
    detallesPrev.forEach((d: any) => {
      const actual = porUnidad.get(d.unidad_id) || { suma: 0, count: 0 };
      porUnidad.set(d.unidad_id, {
        suma: actual.suma + (d.asistencia_hoy || 0),
        count: actual.count + 1
      });
    });

    porUnidad.forEach((val, unidadId) => {
      resultado.set(unidadId, Math.round(val.suma / val.count));
    });

    return resultado;
  }

  // 3. ACTUALIZAR: Reporte Trimestral dinámico por unidad_id
  async getReporteTrimestral(anio: number, trimestre: number): Promise<ReporteTrimestral> {
    let inicio = `${anio}-01-01`;
    let fin = `${anio}-03-31`;
    if (trimestre === 2) { inicio = `${anio}-04-01`; fin = `${anio}-06-30`; }
    if (trimestre === 3) { inicio = `${anio}-07-01`; fin = `${anio}-09-30`; }
    if (trimestre === 4) { inicio = `${anio}-10-01`; fin = `${anio}-12-31`; }

    const { data: registros, error: errReg } = await this.supabase
      .from('registros_domingo')
      .select('id, fecha, asistencia_total, asistencia_trimestre_anterior, es_semana_activa')
      .gte('fecha', inicio)
      .lte('fecha', fin)
      .eq('es_semana_activa', true)
      .order('fecha', { ascending: true });

    if (errReg || !registros || registros.length === 0) {
      return {
        trimestre, anio, semanas_registradas: 0, asistencia_promedio_estaca: 0,
        asistencia_trimestre_anterior_estaca: 0, diferencia_promedio_estaca: 0,
        promedios_mensuales: [], asistencias_semanales: [], detalles_barrios: []
      };
    }

    // Obtenemos las unidades dinámicamente desde la BD
    const unidades = await this.getUnidades();
    const idsRegistros = registros.map(r => r.id);

    const { data: detalles } = await this.supabase
      .from('detalle_barrios')
      .select('*')
      .in('registro_domingo_id', idsRegistros);

    const semanasCount = registros.length;
    const sumaAsistenciaEstaca = registros.reduce((acc, r) => acc + (r.asistencia_total || 0), 0);
    const promedioEstaca = Math.round(sumaAsistenciaEstaca / semanasCount);

    // Promedio real del trimestre anterior (calculado desde sus registros).
    // Antes se usaba el campo guardado `asistencia_trimestre_anterior`, que puede
    // venir desfasado respecto al promedio real y producía diferencias erróneas.
    const trimestreAnteriorEstaca = await this.getPromedioTrimestreAnterior(anio, trimestre);
    const promediosPrevPorUnidad = await this.getPromediosTrimestreAnteriorPorUnidad(anio, trimestre);

    const nombresMeses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const mesesMap = new Map<number, { suma: number; count: number }>();

    registros.forEach(r => {
      const mesIndex = new Date(r.fecha + 'T00:00:00').getMonth();
      const actual = mesesMap.get(mesIndex) || { suma: 0, count: 0 };
      mesesMap.set(mesIndex, { suma: actual.suma + (r.asistencia_total || 0), count: actual.count + 1 });
    });

    const promediosMensuales: PromedioMensual[] = Array.from(mesesMap.entries()).map(([mesIndex, val]) => ({
      mesNombre: nombresMeses[mesIndex],
      semanasActivas: val.count,
      promedioAsistencia: Math.round(val.suma / val.count)
    }));

    // Mapeo semanal cruzando por unidad_id
    const asistenciasSemanales: AsistenciaSemanalBarrio[] = registros.map(r => {
      const fObj = new Date(r.fecha + 'T00:00:00');
      const dia = String(fObj.getDate()).padStart(2, '0');
      const mes = String(fObj.getMonth() + 1).padStart(2, '0');
      const mesNombre = nombresMeses[fObj.getMonth()];

      const mapaBarrios: { [key: string]: number } = {};
      const detallesSemana = (detalles || []).filter(d => d.registro_domingo_id === r.id);

      unidades.forEach(u => {
        const item = detallesSemana.find(d => d.unidad_id === u.id);
        mapaBarrios[u.nombre] = item ? (item.asistencia_hoy || 0) : 0;
      });

      return {
        fecha: r.fecha,
        semanaEtiqueta: `${dia}/${mes}`,
        mesNombre: mesNombre,
        asistenciasPorBarrio: mapaBarrios,
        totalEstaca: r.asistencia_total || 0
      };
    });

    // Resumen por barrio cruzando por unidad_id
    const detallesBarrios: ResumenBarrioTrimestral[] = unidades.map(u => {
      const itemsBarrio = (detalles || []).filter(d => d.unidad_id === u.id);
      const sumaHoy = itemsBarrio.reduce((acc, item) => acc + (item.asistencia_hoy || 0), 0);
      const promHoy = itemsBarrio.length > 0 ? Math.round(sumaHoy / itemsBarrio.length) : 0;
      // Promedio real del trimestre anterior para esta unidad; si no hay datos,
      // se conserva el valor guardado como respaldo.
      const trimAnt = promediosPrevPorUnidad.get(u.id)
        ?? itemsBarrio[0]?.asistencia_trimestre_anterior
        ?? 0;

      const diaconosCount = itemsBarrio.filter(i => i.diaconos).length;
      const maestrosCount = itemsBarrio.filter(i => i.maestros).length;
      const presbiterosCount = itemsBarrio.filter(i => i.presbiteros).length;
      const actHhjjCount = itemsBarrio.filter(i => i.act_hhjj).length;
      const actMmjjCount = itemsBarrio.filter(i => i.act_mmjj).length;
      const reuClasCount = itemsBarrio.filter(i => i.reu_clas_mmjj).length;

      const totalCumplidas = diaconosCount + maestrosCount + presbiterosCount + actHhjjCount + actMmjjCount + reuClasCount;
      const totalPosibles = itemsBarrio.length * 6;
      const pctCumplimiento = totalPosibles > 0 ? Math.round((totalCumplidas / totalPosibles) * 100) : 0;

      return {
        barrio_nombre: u.nombre,
        total_asistencia: sumaHoy,
        promedio_asistencia: promHoy,
        asistencia_trimestre_anterior: trimAnt,
        incremento_promedio: promHoy - trimAnt,
        diaconos_cumplimiento: diaconosCount,
        maestros_cumplimiento: maestrosCount,
        presbiteros_cumplimiento: presbiterosCount,
        act_hhjj_cumplimiento: actHhjjCount,
        act_mmjj_cumplimiento: actMmjjCount,
        reu_clas_mmjj_cumplimiento: reuClasCount,
        total_actividades_cumplidas: totalCumplidas,
        total_actividades_posibles: totalPosibles,
        porcentaje_cumplimiento_actividades: pctCumplimiento
      };
    });

    return {
      trimestre, anio, semanas_registradas: semanasCount,
      asistencia_promedio_estaca: promedioEstaca,
      asistencia_trimestre_anterior_estaca: trimestreAnteriorEstaca,
      diferencia_promedio_estaca: promedioEstaca - trimestreAnteriorEstaca,
      promedios_mensuales: promediosMensuales,
      asistencias_semanales: asistenciasSemanales,
      detalles_barrios: detallesBarrios
    };
  }

  // 4. ACTUALIZAR: Limpiar campos visuales antes de insertar en detalle_barrios
  /**
   * Elimina un registro dominical por su id.
   * La tabla detalle_barrios tiene ON DELETE CASCADE sobre registro_domingo_id,
   * por lo que Supabase borra también sus detalles automáticamente.
   */
  async eliminarReporteDominical(id: string): Promise<void> {
    const { error } = await this.supabase
      .from('registros_domingo')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  async guardarReporteDominical(registro: RegistroDomingo, detalles: DetalleBarrio[]): Promise<boolean> {
    const { data: reg, error: errReg } = await this.supabase
      .from('registros_domingo')
      .upsert([registro], { onConflict: 'fecha' })
      .select();

    if (errReg) throw errReg;

    const registroId = reg && reg[0] ? reg[0].id : null;
    if (!registroId) throw new Error('No se pudo obtener el ID del registro.');

    // Excluimos barrio_nombre y estaca_unidades para insertar solo columnas reales de la tabla
    const detallesConId = detalles.map(({ barrio_nombre, estaca_unidades, ...resto }) => ({
      ...resto,
      registro_domingo_id: registroId
    }));

    await this.supabase.from('detalle_barrios').delete().eq('registro_domingo_id', registroId);

    const { error: errDet } = await this.supabase
      .from('detalle_barrios')
      .insert(detallesConId);

    if (errDet) throw errDet;
    return true;
  }

  // El Guard espera la carga inicial de sesión y luego lee de la bóveda
  async getUsuarioActual(): Promise<User | null> {
    await this.sesionInicial;
    return this.currentUser.value;
  }

  async login(email: string, password: string) {
    // supabase-js v2: signIn() → signInWithPassword(); el resultado es { data, error }
    const { data, error } = await this.supabase.auth.signInWithPassword({
      email,
      password
    });
    if (error) throw error;

    // Al hacer login, forzamos la actualización de la bóveda
    this.currentUser.next(data.user);
    return { user: data.user, session: data.session };
  }

  async logout() {
    await this.supabase.auth.signOut();
    this.currentUser.next(null); // Vaciamos la bóveda al salir
  }

  async getFechasRegistradas(): Promise<string[]> {
    const { data, error } = await this.supabase
      .from('registros_domingo')
      .select('fecha')
      .order('fecha', { ascending: false });

    if (error) throw error;
    return (data || []).map((item: any) => item.fecha);
  }


  async getPromedioTrimestreActual(fechaSeleccionada: string): Promise<{ promedioTotal: number, totalSemanasActivas: number }> {
    const { inicio, fin } = getRangoTrimestre(fechaSeleccionada);

    const { data, error } = await this.supabase
      .from('registros_domingo')
      .select('asistencia_total, es_semana_activa')
      .gte('fecha', inicio)
      .lte('fecha', fin)
      .eq('es_semana_activa', true);

    if (error || !data || data.length === 0) {
      return { promedioTotal: 0, totalSemanasActivas: 0 };
    }

    const sumaTotales = data.reduce((acc, curr) => acc + (curr.asistencia_total || 0), 0);
    const promedioTotal = Math.round(sumaTotales / data.length);

    return { promedioTotal, totalSemanasActivas: data.length };
  }
  // Importa EstacaConfig en la cabecera de asistencia.service.ts


  async getEstacaConfig(): Promise<EstacaConfig> {
    if (this.estacaConfigCache) {
      return this.estacaConfigCache;
    }

    const { data, error } = await this.supabase
      .from('estaca_config')
      .select('*')
      .eq('id', 1)
      .single();

    if (error || !data) {
      // Respaldo seguro en caso de falla de red
      return { id: 1, nombre_estaca: 'Estaca El Tigre', subtitulo: 'El Tigre' };
    }

    this.estacaConfigCache = data as EstacaConfig;
    return this.estacaConfigCache;
  }
}