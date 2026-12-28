import { Injectable, NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';

import { MatDialogModule } from '@angular/material/dialog';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDatepickerModule } from '@angular/material/datepicker';
import {
  MAT_DATE_FORMATS,
  MAT_DATE_LOCALE,
  MatNativeDateModule,
  NativeDateAdapter,
  DateAdapter
} from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSortModule } from '@angular/material/sort';

import { AppRoutingModule } from './app-routing.module';
import { ConfirmDialogComponent } from './shared/confirm-dialog/confirm-dialog.component';
import { AppComponent } from './app.component';
import { DashboardComponent } from './components/dashboard/dashboard.component';
import { AdminFormComponent } from './components/admin-form/admin-form.component';
import { DashboardTrimestralComponent } from './components/dashboard-trimestral/dashboard-trimestral.component';
import { LoginComponent } from './components/login/login.component'; // 👈 Importar
import { SeguimientoComponent } from './components/seguimiento/seguimiento.component';
import { DashboardSeguimientoComponent } from './components/dashboard-seguimiento/dashboard-seguimiento.component';
import { EntrevistaObispoComponent } from './components/entrevista-obispo/entrevista-obispo.component';
import { ResumenObispoComponent } from './components/resumen-obispo/resumen-obispo.component';
import { NavbarComponent } from './components/navbar/navbar.component';

/**
 * Adaptador de fechas en español (dd/MM/yyyy).
 * NativeDateAdapter.parse() usa Date.parse(), que NO entiende dd/MM/yyyy;
 * aquí se parsea manualmente para que escribir "31/12/2026" funcione y el
 * input muestre el formato local venezolano.
 */
@Injectable()
export class FechaEsDateAdapter extends NativeDateAdapter {
  override parse(value: any): Date | null {
    if (typeof value === 'string') {
      const texto = value.trim();
      if (!texto) return null;
      const match = texto.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
      if (match) {
        const dia = Number(match[1]);
        const mes = Number(match[2]) - 1;
        const anio = Number(match[3]);
        const fecha = new Date(anio, mes, dia);
        return this.isValid(fecha) ? fecha : null;
      }
    }
    return super.parse(value);
  }
}

export const FORMATOS_FECHA_ES = {
  parse: {
    dateInput: { day: 'numeric', month: 'numeric', year: 'numeric' }
  },
  display: {
    dateInput: { day: '2-digit', month: '2-digit', year: 'numeric' },
    monthYearLabel: { year: 'numeric', month: 'short' },
    dateA11yLabel: { year: 'numeric', month: 'long', day: 'numeric' },
    monthYearA11yLabel: { year: 'numeric', month: 'long' }
  }
};

@NgModule({
  declarations: [
    AppComponent,
    NavbarComponent,
    DashboardComponent,
    AdminFormComponent,
    DashboardTrimestralComponent,
    LoginComponent,
    SeguimientoComponent,
    DashboardSeguimientoComponent,
    EntrevistaObispoComponent,
    ResumenObispoComponent,
    ConfirmDialogComponent
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    FormsModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatSnackBarModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatButtonModule,
    MatSlideToggleModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule
  ],
  providers: [
    provideAnimationsAsync(),
    { provide: MAT_DATE_LOCALE, useValue: 'es-ES' },
    { provide: MAT_DATE_FORMATS, useValue: FORMATOS_FECHA_ES },
    { provide: DateAdapter, useClass: FechaEsDateAdapter }
  ],
  bootstrap: [AppComponent]
})
export class AppModule { }