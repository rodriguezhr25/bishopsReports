import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { AsistenciaService } from '../../services/asistencia.service';
import { RegistroDomingo } from '../../models/asistencia.model';
import html2canvas from 'html2canvas';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog.component';
import { NotificacionService } from '../../shared/notificacion.service';

@Component({
    selector: 'app-dashboard',
    templateUrl: './dashboard.component.html',
    styleUrls: ['./dashboard.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class DashboardComponent implements OnInit {
  reporte: RegistroDomingo | null = null;
  fechasDisponibles: string[] = [];
  fechaSeleccionada: string = '';
  cargando: boolean = true;
  exportando: boolean = false;
  eliminando: boolean = false;
  promedioTrimestral: number = 0;
  semanasContabilizadas: number = 0;
  nombreEstacaSubtitulo: string = '';

  constructor(
    private asistenciaService: AsistenciaService,
    private router: Router,
    private dialog: MatDialog,
    private notificacion: NotificacionService
  ) { }

  async ngOnInit() {
    const config = await this.asistenciaService.getEstacaConfig();
    this.nombreEstacaSubtitulo = config.subtitulo;

    await this.cargarFechas();
    await this.cargarDatos();
  }

  async cerrarSesion() {
    try {
      await this.asistenciaService.logout();
      this.router.navigate(['/login']);
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  }

  async cargarFechas() {
    try {
      this.fechasDisponibles = await this.asistenciaService.getFechasRegistradas();
      if (this.fechasDisponibles.length > 0) {
        this.fechaSeleccionada = this.fechasDisponibles[0];
      }
    } catch (e) {
      console.error('Error al cargar historial de fechas:', e);
    }
  }

  async cargarDatos(fecha?: string) {
    this.cargando = true;
    try {
      const f = fecha || this.fechaSeleccionada;
      this.reporte = await this.asistenciaService.getReportePorFecha(f);

      const resProm = await this.asistenciaService.getPromedioTrimestreActual(f);
      this.promedioTrimestral = resProm.promedioTotal;
      this.semanasContabilizadas = resProm.totalSemanasActivas;
    } catch (e) {
      console.error('Error al cargar reporte:', e);
    } finally {
      this.cargando = false;
    }
  }

  async eliminarReporte() {
    if (!this.reporte || !this.reporte.id || this.eliminando) return;

    const ref = this.dialog.open(ConfirmDialogComponent, {
      width: '420px',
      data: {
        titulo: 'Eliminar registro dominical',
        mensaje: `¿Eliminar el registro del domingo ${this.fechaSeleccionada}? También se borrarán los detalles por barrio. Esta acción no se puede deshacer.`,
        textoConfirmar: 'Eliminar',
        textoCancelar: 'Cancelar',
        peligro: true
      }
    });

    const confirmado = await ref.afterClosed().toPromise();
    if (!confirmado) return;

    this.eliminando = true;
    try {
      await this.asistenciaService.eliminarReporteDominical(this.reporte.id);

      // Recargamos la lista de fechas y volvemos al domingo disponible más reciente.
      await this.cargarFechas();
      if (this.fechasDisponibles.length > 0) {
        this.fechaSeleccionada = this.fechasDisponibles[0];
        await this.cargarDatos(this.fechaSeleccionada);
      } else {
        this.reporte = null;
        this.fechaSeleccionada = '';
        this.promedioTrimestral = 0;
        this.semanasContabilizadas = 0;
      }
      this.notificacion.exito('Registro dominical eliminado.');
    } catch (e) {
      console.error('Error al eliminar el registro:', e);
      this.notificacion.error('No se pudo eliminar el registro dominical.');
    } finally {
      this.eliminando = false;
    }
  }

  onFechaChange(event: any) {
    this.fechaSeleccionada = event.target.value;
    this.cargarDatos(this.fechaSeleccionada);
  }

  onFechaSeleccionChange(fecha: string) {
    this.fechaSeleccionada = fecha;
    this.cargarDatos(fecha);
  }

  getBarrioCumplimiento(barrio: any): number {
    let count = 0;
    if (barrio?.diaconos) count++;
    if (barrio?.maestros) count++;
    if (barrio?.presbiteros) count++;
    if (barrio?.act_hhjj) count++;
    if (barrio?.act_mmjj) count++;
    if (barrio?.reu_clas_mmjj) count++;
    return count;
  }

  async exportarAImagen() {
    const elemento = document.getElementById('dashboard-to-export');
    if (!elemento) return;

    this.exportando = true;
    try {
      const canvas = await html2canvas(elemento, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff'
      });

      const imagenData = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = imagenData;
      link.download = `Reporte_Estaca_${this.fechaSeleccionada}.png`;
      link.click();
    } catch (error) {
      console.error('Error al exportar a imagen:', error);
      this.notificacion.error('Ocurrió un error al generar la imagen.');
    } finally {
      this.exportando = false;
    }
  }
}