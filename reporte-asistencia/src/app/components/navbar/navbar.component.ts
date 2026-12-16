import { Component, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { AsistenciaService } from '../../services/asistencia.service';

interface NavItem {
  label: string;
  icon: string;
  link: string;
}

@Component({
    selector: 'app-navbar',
    templateUrl: './navbar.component.html',
    styleUrls: ['./navbar.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class NavbarComponent {
  menuAbierto = false;

  navItems: NavItem[] = [
    { label: 'Semanal', icon: '📊', link: '/dashboard' },
    { label: 'Trimestral', icon: '📈', link: '/dashboard-trimestral' },
    { label: 'Seguimiento', icon: '🛤️', link: '/dashboard-seguimiento' },
    { label: 'Conversos', icon: '📋', link: '/seguimiento' },
    { label: 'Liderazgo Obispo', icon: '🏛️', link: '/resumen-obispo' },
    { label: 'Nuevo Registro', icon: '➕', link: '/admin' }
  ];

  constructor(private asistenciaService: AsistenciaService, private router: Router) {}

  toggleMenu() {
    this.menuAbierto = !this.menuAbierto;
  }

  cerrarMenu() {
    this.menuAbierto = false;
  }

  async cerrarSesion() {
    this.cerrarMenu();
    try {
      await this.asistenciaService.logout();
      this.router.navigate(['/login']);
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  }
}
