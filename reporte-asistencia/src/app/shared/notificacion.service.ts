import { Injectable } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

/**
 * Wrapper simple sobre MatSnackBar para mensajes de éxito/error.
 * Sustituye el uso de `alert()` en toda la aplicación.
 */
@Injectable({ providedIn: 'root' })
export class NotificacionService {
  constructor(private snackBar: MatSnackBar) {}

  exito(mensaje: string): void {
    this.snackBar.open(mensaje, 'Cerrar', {
      duration: 3500,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
      panelClass: ['snack-exito']
    });
  }

  error(mensaje: string): void {
    this.snackBar.open(mensaje, 'Cerrar', {
      duration: 5000,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
      panelClass: ['snack-error']
    });
  }
}
