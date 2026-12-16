import { Component, OnInit, ElementRef, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { AsistenciaService } from '../../services/asistencia.service';
import { ReporteTrimestral } from '../../models/asistencia.model';
import html2canvas from 'html2canvas';
import { Chart, registerables } from 'chart.js';
import { Router } from '@angular/router';

Chart.register(...registerables);

@Component({
    selector: 'app-dashboard-trimestral',
    templateUrl: './dashboard-trimestral.component.html',
    styleUrls: ['./dashboard-trimestral.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class DashboardTrimestralComponent implements OnInit {
  @ViewChild('chartEstacaCanvas') chartEstacaCanvas!: ElementRef<HTMLCanvasElement>;

  reporte: ReporteTrimestral | null = null;
  charts: { [key: string]: Chart } = {};

  anioSeleccionado: number = new Date().getFullYear();
  trimestreSeleccionado: number = this.trimestreActual();
  cargando: boolean = true;
  exportando: boolean = false;
  nombreEstaca: string = '';

  aniosDisponibles: number[] = [];
  trimestres = [
    { num: 1, label: 'T1 (Ene - Mar)' },
    { num: 2, label: 'T2 (Abr - Jun)' },
    { num: 3, label: 'T3 (Jul - Sep)' },
    { num: 4, label: 'T4 (Oct - Dic)' }
  ];

  // Paleta dinámica para asignar color automáticamente sin importar cuántos barrios/ramas existan
  paletaColores: string[] = [
    '#3b82f6', // Azul
    '#10b981', // Verde esmeralda
    '#f59e0b', // Ámbar
    '#ef4444', // Rojo
    '#8b5cf6', // Violeta
    '#06b6d4', // Cian
    '#ec4899'  // Rosa
  ];

  constructor(private asistenciaService: AsistenciaService, private router: Router) {}

  async cerrarSesion() {
    try {
      await this.asistenciaService.logout();
      this.router.navigate(['/login']);
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  }

 async ngOnInit() {
  const config = await this.asistenciaService.getEstacaConfig();
  this.nombreEstaca = config.nombre_estaca;

  await this.cargarAniosDisponibles();
  await this.cargarReporteTrimestral();
}

  /** Trimestre (1-4) correspondiente a la fecha actual. */
  private trimestreActual(fecha: Date = new Date()): number {
    return Math.floor(fecha.getMonth() / 3) + 1;
  }

  /**
   * Construye los años del selector a partir de los registros reales
   * e incluye siempre el año actual (aunque aún no tenga datos).
   */
  private async cargarAniosDisponibles() {
    const anioActual = new Date().getFullYear();
    let anios = [anioActual];

    try {
      const fechas = await this.asistenciaService.getFechasRegistradas();
      const deDatos = fechas
        .map(f => Number(f.substring(0, 4)))
        .filter(anio => Number.isFinite(anio));
      anios = Array.from(new Set([...deDatos, anioActual]));
    } catch (e) {
      console.error('Error al cargar años disponibles:', e);
    }

    // Más reciente primero
    this.aniosDisponibles = anios.sort((a, b) => b - a);
  }

  async cargarReporteTrimestral() {
    this.cargando = true;
    this.reporte = null;
    this.destruirGraficas();

    try {
      this.reporte = await this.asistenciaService.getReporteTrimestral(
        Number(this.anioSeleccionado),
        Number(this.trimestreSeleccionado)
      );

      setTimeout(() => {
        this.renderizarGraficas();
      }, 150);
    } catch (e) {
      console.error('Error al cargar reporte trimestral:', e);
    } finally {
      this.cargando = false;
    }
  }

  destruirGraficas() {
    Object.keys(this.charts).forEach(key => {
      if (this.charts[key]) {
        this.charts[key].destroy();
      }
    });
    this.charts = {};
  }

  renderizarGraficas() {
    if (!this.reporte || !this.reporte.asistencias_semanales || this.reporte.asistencias_semanales.length === 0) return;

    const semanas = this.reporte.asistencias_semanales;
    const labels = semanas.map(s => `${s.semanaEtiqueta}`);

    // 1. Gráfica Principal de la Estaca (Escala fija de 0 a 500 sin decimales)
    if (this.chartEstacaCanvas) {
      const dataEstaca = semanas.map(s => s.totalEstaca);
      this.charts['estaca'] = new Chart(this.chartEstacaCanvas.nativeElement, {
        type: 'line',
        data: {
          labels: labels,
          datasets: [{
            label: 'Asistencia Total Estaca',
            data: dataEstaca,
            borderColor: '#00838f',
            backgroundColor: 'rgba(0, 131, 143, 0.12)',
            borderWidth: 3,
            pointRadius: 5,
            pointHoverRadius: 7,
            pointBackgroundColor: '#00838f',
            fill: true,
            tension: 0.25
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: true },
            title: { display: true, text: 'Tendencia General de la Estaca', font: { size: 16, weight: 'bold' } }
          },
          scales: {
            y: {
              beginAtZero: true,
              min: 0,
              max: 500,
              ticks: {
                precision: 0,
                stepSize: 100
              },
              grid: { color: '#f1f5f9' }
            },
            x: { grid: { color: '#f1f5f9' } }
          }
        }
      });
    }

    // 2. Gráficas individuales dinámicas por Unidad (Escala fija de 0 a 150 sin decimales)
    this.reporte.detalles_barrios.forEach((barrio, index) => {
      const canvasId = `chart-barrio-${index}`;
      const canvas = document.getElementById(canvasId) as HTMLCanvasElement;

      if (canvas) {
        const color = this.paletaColores[index % this.paletaColores.length];
        const dataBarrio = semanas.map(s => s.asistenciasPorBarrio[barrio.barrio_nombre] || 0);

        this.charts[canvasId] = new Chart(canvas, {
          type: 'line',
          data: {
            labels: labels,
            datasets: [{
              label: barrio.barrio_nombre,
              data: dataBarrio,
              borderColor: color,
              backgroundColor: `${color}1e`,
              borderWidth: 2.5,
              pointRadius: 4,
              pointBackgroundColor: color,
              fill: true,
              tension: 0.25
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              title: { display: true, text: barrio.barrio_nombre, font: { size: 14, weight: 'bold' } }
            },
            scales: {
              y: {
                beginAtZero: true,
                min: 0,
                max: 150,
                ticks: {
                  precision: 0,
                  stepSize: 30
                },
                grid: { color: '#f1f5f9' }
              },
              x: { grid: { color: '#f1f5f9' } }
            }
          }
        });
      }
    });
  }

  async exportarAImagen() {
    const elemento = document.getElementById('dashboard-trimestral-export');
    if (!elemento) return;

    this.exportando = true;
    try {
      const canvas = await html2canvas(elemento, { scale: 2, backgroundColor: '#ffffff' });
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `Reporte_Trimestral_T${this.trimestreSeleccionado}_${this.anioSeleccionado}.png`;
      link.click();
    } finally {
      this.exportando = false;
    }
  }
}