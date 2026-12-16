import { Component, ChangeDetectionStrategy } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AppComponent {
  title = 'reporte-asistencia';
  mostrarNavbar = false;

  constructor(private router: Router) {
    this.actualizarVisibilidadNavbar(this.router.url);
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event: NavigationEnd) => this.actualizarVisibilidadNavbar(event.urlAfterRedirects));
  }

  private actualizarVisibilidadNavbar(url: string) {
    this.mostrarNavbar = !url.startsWith('/login');
  }
}
