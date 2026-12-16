// @ts-check
const eslint = require("@eslint/js");
const { defineConfig } = require("eslint/config");
const tseslint = require("typescript-eslint");
const angular = require("angular-eslint");

module.exports = defineConfig([
  {
    files: ["**/*.ts"],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      "@angular-eslint/directive-selector": [
        "error",
        {
          type: "attribute",
          prefix: "app",
          style: "camelCase",
        },
      ],
      "@angular-eslint/component-selector": [
        "error",
        {
          type: "element",
          prefix: "app",
          style: "kebab-case",
        },
      ],
      // Proyecto basado en NgModule (no standalone): se permite `standalone: false`.
      "@angular-eslint/prefer-standalone": "off",
      // El proyecto usa inyección por constructor; migrar a inject() queda fuera de alcance.
      "@angular-eslint/prefer-inject": "off",
      // Los tipos de Supabase aún no están tipados; `any` es puntual y no rompe el build.
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/no-unused-expressions": "warn",
      // Estilo: el proyecto usa firmas de índice y otras formas heredadas; no bloquean.
      "@typescript-eslint/consistent-indexed-object-style": "off",
      "@typescript-eslint/consistent-generic-constructors": "off",
      "@typescript-eslint/no-empty-function": "off",
      "@typescript-eslint/ban-ts-comment": "off",
      "@typescript-eslint/no-require-imports": "off",
      "@typescript-eslint/no-inferrable-types": "off",
      // Se mantiene ChangeDetectionStrategy.Eager (migración v22); no forzamos OnPush.
      "@angular-eslint/prefer-on-push-component-change-detection": "off",
      // Los overlays de modal cierran con click y con el botón de cerrar; se tolera.
      "@angular-eslint/template/click-events-have-key-events": "off",
      "@angular-eslint/template/interactive-supports-focus": "off",
    },
  },
  {
    files: ["**/*.html"],
    extends: [
      angular.configs.templateRecommended,
      angular.configs.templateAccessibility,
    ],
    rules: {
      // Los overlay de modal cierran con click; se mantiene el patrón existente.
      "@angular-eslint/template/click-events-have-key-events": "off",
      "@angular-eslint/template/interactive-supports-focus": "off",
      // Hay labels con <mat-label>/campos custom; no se exige un control asociado por for.
      "@angular-eslint/template/label-has-associated-control": "off",
    },
  }
]);
