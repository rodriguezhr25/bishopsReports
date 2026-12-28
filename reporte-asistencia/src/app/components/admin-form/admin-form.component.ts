import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { UntypedFormBuilder, UntypedFormGroup, UntypedFormArray, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AsistenciaService } from '../../services/asistencia.service';
import { UnidadEstaca } from '../../models/asistencia.model';
import { NotificacionService } from '../../shared/notificacion.service';

/** Convierte un valor (Date o 'yyyy-mm-dd') en Date local sin desfase horario. */
export function aFechaLocal(valor: unknown): Date | null {
  if (!valor) return null;
  if (valor instanceof Date) return isNaN(valor.getTime()) ? null : valor;
  const str = String(valor).substring(0, 10);
  const d = new Date(`${str}T00:00:00`);
  return isNaN(d.getTime()) ? null : d;
}

/** Formatea un Date a 'yyyy-mm-dd' (zona local). */
export function aIsoDia(d: Date | null): string {
  if (!d) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Valida que la fecha sea un domingo estricto (getDay() === 0). */
export function domingoValidator(control: AbstractControl): ValidationErrors | null {
  if (!control.value) return null; // required se encarga del vacío
  const fecha = aFechaLocal(control.value);
  if (!fecha) return { fechaInvalida: true };
  return fecha.getDay() === 0 ? null : { noEsDomingo: true };
}

/** Filtro de MatDatepicker: solo permite seleccionar domingos. */
export function soloDomingos(d: Date | null): boolean {
  return (d || new Date()).getDay() === 0;
}

@Component({
    selector: 'app-admin-form',
    templateUrl: './admin-form.component.html',
    styleUrls: ['./admin-form.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AdminFormComponent implements OnInit {
  form: UntypedFormGroup;
  unidades: UnidadEstaca[] = []; // 👈 Reemplaza barriosPredeterminados
  guardando: boolean = false;
  esEdicion: boolean = false;
  /** Filtro de MatDatepicker: solo domingos (y la fecha legada del registro en edición). */
  readonly soloDomingos = (d: Date | null): boolean => {
    if (!d) return true;
    if (d.getDay() === 0) return true;
    return !!this.fechaLegacy && aIsoDia(d) === this.fechaLegacy;
  };

  /**
   * Fecha (yyyy-mm-dd) de un registro ya guardado que no es domingo (datos
   * legados). Se permite conservarla al editar; cualquier otra fecha no
   * domingo sigue siendo inválida.
   */
  private fechaLegacy: string | null = null;

  /** Valida domingo, salvo que sea la fecha legada del registro en edición. */
  private validarFechaDomingo = (control: AbstractControl): ValidationErrors | null => {
    if (!control.value) return null; // Validators.required se encarga del vacío
    const fecha = aFechaLocal(control.value);
    if (!fecha) return { fechaInvalida: true };
    if (fecha.getDay() === 0) return null;
    if (this.fechaLegacy && aIsoDia(fecha) === this.fechaLegacy) return null;
    return { noEsDomingo: true };
  };

  constructor(
    private fb: UntypedFormBuilder,
    private asistenciaService: AsistenciaService,
    private router: Router,
    private route: ActivatedRoute,
    private notificacion: NotificacionService
  ) {
    this.form = this.fb.group({
      // Un registro nuevo debe arrancar en un domingo válido; de lo contrario el
      // botón Guardar nace deshabilitado (form.invalid = noEsDomingo).
      fecha: [aFechaLocal(this.getProximoDomingoLocal()), [Validators.required, this.validarFechaDomingo]],
      es_semana_activa: [true],
      asistencia_total: [0, [Validators.required, Validators.min(0)]],
      asistencia_trimestre_anterior: [0, Validators.required],
      asistencia_semana_pasada: [0, Validators.required],
      diferencia: [0, Validators.required],
      detalles: this.fb.array([])
    });
  }

  async ngOnInit() {
    // 1. Cargamos las unidades desde la BD antes de armar el formulario
    this.unidades = await this.asistenciaService.getUnidades();
    this.inicializarBarrios();

    const fechaParam = this.route.snapshot.queryParamMap.get('fecha');
    // Sin ?fecha= (nuevo registro) se parte del próximo domingo; con ?fecha= se respeta
    // el día recibido (p. ej. el domingo seleccionado en el dashboard).
    const fechaInicial = fechaParam ? fechaParam.substring(0, 10) : this.getProximoDomingoLocal();

    this.form.patchValue({ fecha: aFechaLocal(fechaInicial) }, { emitEvent: false });
    await this.cargarRegistroPorFecha(fechaInicial);

    this.form.get('fecha')?.valueChanges.subscribe(async (nuevaFecha) => {
      const iso = aIsoDia(nuevaFecha instanceof Date ? nuevaFecha : aFechaLocal(nuevaFecha));
      if (iso) {
        await this.cargarRegistroPorFecha(iso);
      }
    });

    this.form.get('es_semana_activa')?.valueChanges.subscribe((activa) => {
      if (!activa) {
        this.detallesFormArray.controls.forEach(group => {
          group.patchValue({
            asistencia_hoy: 0,
            diaconos: false,
            maestros: false,
            presbiteros: false,
            act_hhjj: false,
            act_mmjj: false,
            reu_clas_mmjj: false
          }, { emitEvent: false });
        });
        this.recalcularCalculosBarriosYEstaca();
      }
    });

    this.detallesFormArray.valueChanges.subscribe(() => {
      this.recalcularCalculosBarriosYEstaca();
    });
  }

  get detallesFormArray(): UntypedFormArray {
    return this.form.get('detalles') as UntypedFormArray;
  }

  getFechaHoyLocal(): string {
    const hoy = new Date();
    const year = hoy.getFullYear();
    const month = String(hoy.getMonth() + 1).padStart(2, '0');
    const day = String(hoy.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /** Próximo domingo (hoy si es domingo) en formato 'yyyy-mm-dd' local. */
  getProximoDomingoLocal(): string {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const diasHastaDomingo = (7 - hoy.getDay()) % 7;
    hoy.setDate(hoy.getDate() + diasHastaDomingo);
    return aIsoDia(hoy);
  }

  inicializarBarrios() {
    this.detallesFormArray.clear();
    this.unidades.forEach(unidad => {
      this.detallesFormArray.push(this.fb.group({
        unidad_id: [unidad.id], // 👈 ID relacional
        barrio_nombre: [unidad.nombre], // 👈 Solo para mostrar el título en el HTML
        porcentaje: [0],
        promedio: [0],
        asistencia_hoy: [0, Validators.required],
        asistencia_trimestre_anterior: [0, Validators.required],
        incremento: [0],
        diaconos: [false],
        maestros: [false],
        presbiteros: [false],
        act_hhjj: [false],
        act_mmjj: [false],
        reu_clas_mmjj: [false]
      }));
    });
  }

  async cargarRegistroPorFecha(fecha: string) {
    try {
      const registroExistente = await this.asistenciaService.getReportePorFecha(fecha);

      if (registroExistente) {
        this.esEdicion = true;
        // Si el registro legado tiene una fecha que no es domingo, se conserva
        // como válida para poder editarlo y guardarlo sin cambiarla.
        const fechaRegistro = aFechaLocal(registroExistente.fecha);
        const isoRegistro = aIsoDia(fechaRegistro);
        this.fechaLegacy = fechaRegistro && fechaRegistro.getDay() !== 0 ? isoRegistro : null;
        this.form.patchValue({
          fecha: aFechaLocal(registroExistente.fecha),
          es_semana_activa: registroExistente.es_semana_activa ?? true,
          asistencia_total: registroExistente.asistencia_total,
          asistencia_trimestre_anterior: registroExistente.asistencia_trimestre_anterior,
          asistencia_semana_pasada: registroExistente.asistencia_semana_pasada,
          diferencia: registroExistente.diferencia
        }, { emitEvent: false });

        const barriosExistentes = registroExistente.detalle_barrios || [];
        if (this.detallesFormArray.length === 0) {
          this.inicializarBarrios();
        }

        this.detallesFormArray.controls.forEach((control) => {
          // 👇 Emparejamos por unidad_id
          const detalle = barriosExistentes.find(
            d => d.unidad_id === control.value.unidad_id
          );
          if (detalle) {
            control.patchValue({
              porcentaje: detalle.porcentaje ?? 0,
              promedio: detalle.promedio ?? 0,
              asistencia_hoy: detalle.asistencia_hoy ?? 0,
              asistencia_trimestre_anterior: detalle.asistencia_trimestre_anterior ?? 0,
              incremento: detalle.incremento ?? 0,
              diaconos: detalle.diaconos ?? false,
              maestros: detalle.maestros ?? false,
              presbiteros: detalle.presbiteros ?? false,
              act_hhjj: detalle.act_hhjj ?? false,
              act_mmjj: detalle.act_mmjj ?? false,
              reu_clas_mmjj: detalle.reu_clas_mmjj ?? false
            }, { emitEvent: false });
          }
        });
      } else {
        this.esEdicion = false;
        this.fechaLegacy = null;
        await this.cargarSugerenciasRegistroAnterior();
      }
      // Revalida la fecha tras resolver si el registro es legado o no.
      this.form.get('fecha')?.updateValueAndValidity({ emitEvent: false });
    } catch (e) {
      console.error('Error al verificar registro existente:', e);
    }
  }

  async cargarSugerenciasRegistroAnterior() {
    if (this.detallesFormArray.length === 0) {
      this.inicializarBarrios();
    }

    const ultimoRegistro = await this.asistenciaService.getReportePorFecha();
    if (ultimoRegistro) {
      this.form.patchValue({
        asistencia_semana_pasada: ultimoRegistro.asistencia_total,
        asistencia_trimestre_anterior: ultimoRegistro.asistencia_trimestre_anterior
      }, { emitEvent: false });

      const barriosPrevios = ultimoRegistro.detalle_barrios || [];
      this.detallesFormArray.controls.forEach((control) => {
        // 👇 Emparejamos por unidad_id
        const detallePrevio = barriosPrevios.find(
          d => d.unidad_id === control.value.unidad_id
        );
        if (detallePrevio) {
          control.patchValue({
            asistencia_trimestre_anterior: detallePrevio.asistencia_trimestre_anterior,
            asistencia_hoy: 0,
            porcentaje: 0,
            promedio: 0,
            incremento: 0,
            diaconos: false,
            maestros: false,
            presbiteros: false,
            act_hhjj: false,
            act_mmjj: false,
            reu_clas_mmjj: false
          }, { emitEvent: false });
        }
      });
    }
  }

  recalcularCalculosBarriosYEstaca() {
    let totalHoy = 0;
    let totalTrimestre = 0;

    this.detallesFormArray.controls.forEach((group) => {
      const hoy = Number(group.get('asistencia_hoy')?.value) || 0;
      const trimestre = Number(group.get('asistencia_trimestre_anterior')?.value) || 0;
      const incrementoBarrio = hoy - trimestre;

      group.patchValue({ incremento: incrementoBarrio }, { emitEvent: false });

      totalHoy += hoy;
      totalTrimestre += trimestre;
    });

    const diferenciaEstaca = totalHoy - totalTrimestre;

    this.form.patchValue({
      asistencia_total: totalHoy,
      asistencia_trimestre_anterior: totalTrimestre,
      diferencia: diferenciaEstaca
    }, { emitEvent: false });
  }

  /** true cuando la fecha actual no es domingo (para pintar el error en la plantilla). */
  get fechaNoEsDomingo(): boolean {
    const control = this.form.get('fecha');
    return !!control && control.touched && control.hasError('noEsDomingo');
  }

  async onSubmit() {
    this.form.get('fecha')?.markAsTouched();
    if (this.form.invalid) return;
    if (this.form.get('fecha')?.hasError('noEsDomingo')) return;
    this.guardando = true;

    try {
      const { detalles, ...registro } = this.form.value;
      // El datepicker devuelve un Date; Supabase espera 'yyyy-mm-dd' para la columna `fecha`.
      registro.fecha = aIsoDia(registro.fecha instanceof Date ? registro.fecha : aFechaLocal(registro.fecha));
      await this.asistenciaService.guardarReporteDominical(registro, detalles);
      this.notificacion.exito('Registro guardado correctamente.');
      this.router.navigate(['/dashboard']);
    } catch (e) {
      console.error('Error al guardar:', e);
      this.notificacion.error('Error al guardar o actualizar el registro.');
    } finally {
      this.guardando = false;
    }
  }
}