import { Injectable } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseService } from '../core/supabase.service';

@Injectable({
  providedIn: 'root'
})
export class EntrevistaReporteService {
  private supabase: SupabaseClient;

  constructor(supabaseService: SupabaseService) {
    this.supabase = supabaseService.client;
  }

  // 1. Obtener catálogo de unidades
  async getUnidades() {
    const { data, error } = await this.supabase
      .from('estaca_unidades')
      .select('*')
      .order('id');
    if (error) throw error;
    return data;
  }

  // 2. Cargar registros manuales de la hoja de seguimiento para un año y unidad
  async getMatrizMensual(unidadId: number | string, anio: number | string) {
    const id = Number(unidadId);
    const year = Number(anio);
    if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(year)) return [];

    const { data, error } = await this.supabase
      .from('seguimiento_obispos')
      .select('*')
      .eq('unidad_id', id)
      .eq('anio', year);
    if (error) throw error;
    return data || [];
  }

  // 3. Obtener asistencias dominicales del año para calcular el promedio mensual (Item 1 automático)
  async getAsistenciaAutomatica(unidadId: number | string, anio: number | string) {
    const id = Number(unidadId);
    const year = Number(anio);
    if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(year)) return [];

    const fechaInicio = `${year}-01-01`;
    const fechaFin = `${year}-12-31`;

    const { data, error } = await this.supabase
      .from('detalle_barrios')
      .select(`
        asistencia_hoy,
        registros_domingo!inner ( fecha )
      `)
      .eq('unidad_id', id)
      .gte('registros_domingo.fecha', fechaInicio)
      .lte('registros_domingo.fecha', fechaFin);
    if (error) throw error;
    return data || [];
  }
  // 5. Guardar/Actualizar la matriz completa (Upsert masivo)
  async guardarMatriz(registros: any[]) {
    // Filtrar solo los meses que tienen nombre_obispo definido o algún dato modificado
    const registrosAInsertar = registros.filter(r => r.nombre_obispo);

    if (registrosAInsertar.length === 0) return;

    const { error } = await this.supabase
      .from('seguimiento_obispos')
      .upsert(registrosAInsertar, { onConflict: 'unidad_id,anio,mes' });

    if (error) throw error;
  }

  // 4. Obtener conversos activos de la unidad para calcular el porcentaje global de la ruta del convenio (Item 5)
  //    La unidad llega desde un <select>/<option [value]> y en Angular 22 se entrega como string,
  //    por lo que se normaliza a número para comparar contra la columna integer `unidad_id`.
  async getConversosAutomatico(unidadId: number | string) {
    const id = Number(unidadId);
    if (!Number.isFinite(id) || id <= 0) return [];

    const { data, error } = await this.supabase
      .from('seguimiento_miembros')
      .select('*')
      .eq('unidad_id', id)
      .eq('activo', true); // Solo miembros activos
    if (error) throw error;
    return data || [];
  }

  async getMatrizAnualEstaca(anio: number): Promise<any[]> {
    const { data, error } = await this.supabase
      .from('seguimiento_obispos')
      .select('unidad_id, mes, sem_inscritos, sem_asistencia, inst_inscritos, inst_asistencia, pm_inscritos, pm_asistencia')
      .eq('anio', anio)
      .order('mes', { ascending: true });

    if (error) {
      console.error('Error al obtener matriz anual de la estaca:', error);
      return [];
    }
    return data || [];
  }
}