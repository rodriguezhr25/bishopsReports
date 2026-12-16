# bishopsReports — Guía del proyecto

Aplicación web Angular 22 + Supabase para registrar asistencia dominical, análisis
trimestral y seguimiento de conversos/liderazgo de una estaca (barrios y ramas).

## Estructura

```
bishopsReports/
├── CLAUDE.md                  ← este archivo
├── README.md                  ← guía de despliegue (Supabase + Vercel)
├── vercel.json
└── reporte-asistencia/        ← app Angular (Root Directory en Vercel)
    ├── angular.json
    ├── package.json
    └── src/
        ├── index.html
        ├── material-theme.scss ← tema M3 de Material (primario #00838f)
        ├── styles.css         ← base global: tokens, botones, toolbar, selects
        ├── schema.sql         ← esquema de Supabase
        ├── environments/
        └── app/
            ├── app.module.ts
            ├── app-routing.module.ts
            ├── app.component.*        ← shell: navbar + <router-outlet>
            ├── components/
            │   ├── navbar/            ← barra de navegación global
            │   ├── login/
            │   ├── dashboard/                 (semanal)
            │   ├── dashboard-trimestral/
            │   ├── dashboard-seguimiento/     (estadísticas de conversos)
            │   ├── seguimiento/               (lista de conversos)
            │   ├── admin-form/                (alta/edición de domingo)
            │   ├── resumen-obispo/            (resumen de liderazgo)
            │   └── entrevista-obispo/         (matriz mensual)
            ├── guards/auth.guard.ts
            ├── core/
            │   └── supabase.service.ts        (cliente Supabase único, providedIn root)
            ├── models/
            ├── shared/
            │   ├── confirm-dialog/            (diálogo MatDialog reutilizable)
            │   └── notificacion.service.ts    (MatSnackBar: éxito/error)
            └── services/
                ├── asistencia.service.ts      (Supabase; login/logout/sesión)
                ├── seguimiento.service.ts
                └── entrevista-reporte.service.ts
```

## Entorno de ejecución

**Angular 22 requiere Node 22 (LTS) o superior.** La versión fijada en
`reporte-asistencia/.nvmrc` es **22.22.3**. Node 16 ya **no** sirve:
Angular 17+ usa el builder de Webpack/ESBuild moderno y el CLI rechaza versiones antiguas.

```bash
nvm use 22.22.3           # activar (actualiza el symlink NVM_SYMLINK)
node -v                   # v22.22.3 (dentro de reporte-asistencia)
npm start                 # ng serve → http://localhost:4300
npm run build             # ng build → dist/reporte-asistencia
```

**Volta tapa a nvm.** Este equipo tiene **Volta** y **nvm-windows** a la vez. Volta
está primero en el PATH del sistema (`C:\Program Files\Volta\`) y su versión por
defecto es `node@16.7.0`, así que `node -v` puede seguir mostrando 16.7.0 aunque
`nvm use 22.22.3` haya movido el symlink `C:\nvm4w\nodejs`. Para que Angular 22
arranque, la versión está fijada con **`volta pin node@22.22.3`** en
`reporte-asistencia/package.json` (`"volta": { "node": "22.22.3" }`): Volta la
respeta dentro de esa carpeta y `node -v` da v22.22.3. Si alguna vez vuelve a
salir `Node.js version v16.x detected / requires v22.22.3`, ejecuta
`volta pin node@22.22.3` dentro de `reporte-asistencia/`.

**Puerto 4300, no 4200.** El puerto está fijado en `angular.json` →
`projects["reporte-asistencia"].architect.serve.options.port`, así que **cualquier**
invocación de `ng serve` (incluido correr `ng serve` a mano desde `node_modules/.bin`)
usa 4300. El 4200 lo ocupa otro proyecto (pulsoGym) en esta máquina; si algún día
`localhost:4200` muestra la app equivocada, es que otro dev server está escuchando ahí.

### Si aparece `No such module: http_parser`

Era el síntoma de Angular 10 corriendo con Node 17+. Con Angular 22 desaparece por diseño,
pero si aparece sigue significando que el terminal está usando una versión de Node antigua
o un binario suelto (`C:\Program Files\nodejs`). Comprueba:

```bash
where node                # debe apuntar a la versión de nvm (v22.22.3)
node -v                   # debe ser v22.22.3
```

Existe una instalación suelta de Node 26 en `C:\Program Files\nodejs` que **no** está en el
PATH del registro, pero que algunas sesiones antiguas de terminal/IDE heredaron. El PATH
persistido es correcto (`%NVM_HOME%;%NVM_SYMLINK%` → `C:\nvm4w\nodejs`). Para corregirlo,
cierra **todas** las terminales y reinicia VS Code por completo (una terminal nueva dentro
de la misma sesión del IDE conserva el PATH viejo).

## Estilos y convenciones

- **Tokens en `src/styles.css`** (`--color-primary: #00838f`, radios, sombras,
  `--app-max-width`, `--navbar-height`). Usa las variables en lugar de hex sueltos.
- **Botones compartidos**: `.btn-primary`, `.btn-secondary`, `.btn-export`,
  `.btn-logout`, `.btn-danger`. No los redefinas por componente; agrega clases
  específicas solo si hay una variante real.
- **Toolbar de página**: `.page-toolbar` + `.toolbar-actions` + `.selector-container`.
  Solo contiene acciones propias de la pantalla (filtros, exportar, guardar).
  La navegación entre pantallas vive en `NavbarComponent`.
- **Navbar**: `app-navbar` se muestra en todas las rutas excepto `/login`
  (controlado en `AppComponent.mostrarNavbar`). En ≤1024px colapsa a menú
  hamburguesa; `routerLinkActive` marca la ruta activa.
- **Ancho único de contenido: `--app-max-width` (1150px).** Todo lo que debe alinearse
  verticalmente usa ese ancho centrado: `.page-toolbar` (toolbar de página), `.dashboard-card`,
  `.form-container` (admin), y en obispo `.dashboard-container` como
  `max-width: calc(var(--app-max-width) + 40px)` porque su padding (20px) forma parte del ancho.
  El navbar usa la misma fórmula (+40px por su padding interno). **No introduzcas otros anchos
  (1080, 1200…)**: desalinean el toolbar respecto a la tarjeta.
- **No dupliques** el bloque de `:host` de las páginas: usa
  `min-height: calc(100vh - var(--navbar-height))`.
- Responsive: breakpoints existentes `900/600/400px` (páginas) y `1024/480px`
  (navbar). En móvil los toolbars usan `grid` para no apilar botones en columna.
- **Angular Material**: primario del tema = `#00838f` (vía `--mat-sys-primary`). Usa
  `MatDialog` (a través de `ConfirmDialogComponent`) en lugar de `window.confirm()` y
  `MatSnackBar` (vía `NotificacionService`) en lugar de `alert()`. El `EntrevistaObispo`
  conserva su tabla HTML nativa con `position: sticky` (no MatTable).

## Rutas

| Ruta | Componente | Guard |
|------|-----------|-------|
| `/login` | LoginComponent | — |
| `/dashboard` | DashboardComponent (semanal) | AuthGuard |
| `/dashboard-trimestral` | DashboardTrimestralComponent | AuthGuard |
| `/dashboard-seguimiento` | DashboardSeguimientoComponent | AuthGuard |
| `/seguimiento` | SeguimientoComponent | AuthGuard |
| `/admin` | AdminFormComponent | AuthGuard |
| `/resumen-obispo` | ResumenObispoComponent | AuthGuard |
| `/entrevista-obispo` | EntrevistaObispoComponent | AuthGuard |

## Notas

- La sesión se guarda en un `BehaviorSubject` dentro de `AsistenciaService`;
  el guard lee de ahí (no de Supabase en cada navegación).
- **Supabase singleton:** `core/supabase.service.ts` (`providedIn: 'root'`) crea el
  `SupabaseClient` UNA sola vez. `AsistenciaService`, `SeguimientoService` y
  `EntrevistaReporteService` lo inyectan; ninguno llama a `createClient` (evita los
  avisos de múltiples `GoTrueClient`). La inicialización de sesión y `onAuthStateChange`
  viven solo en `AsistenciaService`. API v2: `auth.getSession()`,
  `auth.signInWithPassword()` y `onAuthStateChange` devuelve `{ data: { subscription } }`.
- Exportación a imagen con `html2canvas` sobre el elemento con `id` (`dashboard-to-export`, etc.).
- Las gráficas usan Chart.js 4 (`registerables`).

## Verificación antes de cerrar un cambio

1. `npm run build` sin errores (el warning CommonJS de `html2canvas` es aceptable).
2. `npm run lint` sin errores (ESLint vía `@angular-eslint`; los warnings de imports no usados son aceptables).
3. Revisar que navbar siga visible/oculto según ruta y que ningún componente
   vuelva a introducir `.top-nav`/`.nav-actions` locales.
4. Probar layout en 1440px y en ≤400px.
