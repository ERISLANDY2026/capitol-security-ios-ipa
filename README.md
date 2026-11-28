# Capitol Security — App v1.0 (iOS, IPA sin firmar)

App oficial de **Capitol Security Services** (Hialeah, FL): una sola app con
zona pública (inicio, nosotros, servicios, galería, contacto, chat en vivo y
empleo) y zona de trabajo local (supervisor, guardias y clientes).

- Carcasa nativa mínima en Swift con `WKWebView` que carga la interfaz local
  de la carpeta `web`.
- Empleo sin salir de la app: clon completo del formulario de SOS Online
  Solutions y «pase a SOS» — el formulario real de SOS se abre dentro de la
  app y se rellena con los datos del clon (`CapitolSecurity/sosfill.js`).
  El aplicante revisa, sube su foto, firma en SOS y pulsa «Save» ahí.
- Zona de trabajo v1.0 en modo local: cuentas y datos en el dispositivo
  (localStorage). El servidor compartido queda para la siguiente fase.
- Identidad: azul marino `#28176F` y dorado del sello oficial, en todas las
  pantallas.

Compilación: GitHub Actions (macOS) con `CODE_SIGNING_ALLOWED=NO`; el IPA
resultante va **sin firmar** y lo firma el propietario por su cuenta.

Bundle ID: `com.capitolsecurity.app` · Versión: 1.0 (1)
