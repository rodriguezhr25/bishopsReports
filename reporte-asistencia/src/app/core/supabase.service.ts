import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

/**
 * Cliente Supabase único para toda la aplicación.
 *
 * Antes cada servicio (`AsistenciaService`, `SeguimientoService`,
 * `EntrevistaReporteService`) llamaba a `createClient`, generando varias
 * instancias de `GoTrueClient` (avisos en consola y sesiones desincronizadas).
 * Ahora todos inyectan este servicio y comparten el mismo cliente y la misma
 * sesión.
 */
@Injectable({
  providedIn: 'root'
})
export class SupabaseService {
  readonly client: SupabaseClient;

  constructor() {
    this.client = createClient(environment.supabaseUrl, environment.supabaseKey);
  }
}
