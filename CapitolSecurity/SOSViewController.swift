import UIKit
import WebKit

/// «Pase a SOS» v1.6 — PASE VISIBLE ASISTIDO (la solución final).
///
/// Hasta la v1.5.1 el pase corría en un WKWebView OCULTO. El pase real de
/// la v1.5.1 cometió los 17 campos del paso 1 en la página real y se
/// detuvo en el AVANCE: SOS no mostró ningún error y su «Next Step»
/// quedó inerte (sospecha principal: el ng-select de país del bloque de
/// Mobile, vacío, dejando el formulario inválido sin texto de error).
/// Adivinar requisito a requisito exigía un ciclo de prueba por cada
/// uno — impracticable. La v1.6 cambia la arquitectura:
///
/// Este corredor presenta un WKWebView VISIBLE a pantalla completa (la
/// misma configuración de la «pasada B» del diagnóstico, probada
/// idéntica en comportamiento) con interacción del usuario ACTIVADA.
/// El aplicante ve el formulario REAL de SOS llenándose en vivo con el
/// motor `sosfill.js` (preludio con window.__CAP_ASSISTED = true):
/// rellena los 10 pasos — incluido el selector de país del teléfono —,
/// inyecta la foto y las fotos de credenciales (DataTransfer),
/// reproduce los trazos de la firma y pulsa el «Save» final. Si SOS no
/// avanza en un paso (o no confirma el Save), el motor muestra una
/// franja sobre el formulario pidiendo al aplicante que revise la
/// pantalla, complete lo que falte y toque el botón él mismo; el motor
/// detecta el avance y sigue solo. Ningún requisito escondido de SOS
/// puede ya bloquear el envío ni exigir otro ciclo de reportes.
///
/// La franja del motor y el botón «Cancel» de esta cabecera detienen el
/// pase limpiamente (window.__capRequestCancel → el motor publica el
/// resultado «cancelled» con su reporte; si el motor no responde, este
/// corredor sintetiza ese mismo resultado).
///
/// El motor reporta progreso y resultado por el canal `sosbg`
/// (window.webkit.messageHandlers.sosbg), y este corredor los reenvía a
/// la web principal de la app (__capSOSProgress / __capSOSResult): al
/// terminar el pase, la vista de SOS se retira y el aplicante ve el
/// resultado en la app, como siempre.
class SOSVisibleRunner: NSObject, WKNavigationDelegate, WKScriptMessageHandler {

    static let sosURL = URL(string: "https://my.securityonlinesolutions.com#/employmentApplication/6ef6ec2d6b315206254897a74ab8374a77")!

    private static var current: SOSVisibleRunner?

    private let dataJSON: String
    private weak var mainWebView: WKWebView?
    private var webView: WKWebView?
    private var container: UIView?
    private var watchdog: Timer?
    private var cancelGrace: Timer?
    private var finished = false

    static func start(data: Any, hostView: UIView, mainWebView: WKWebView) {
        current?.cancel()
        let runner = SOSVisibleRunner(data: data, mainWebView: mainWebView)
        current = runner
        runner.begin(in: hostView)
    }

    private init(data: Any, mainWebView: WKWebView) {
        if let s = data as? String {
            self.dataJSON = s
        } else if let obj = data as? [String: Any],
                  let bytes = try? JSONSerialization.data(withJSONObject: obj, options: []),
                  let s = String(data: bytes, encoding: .utf8) {
            self.dataJSON = s
        } else {
            self.dataJSON = "{}"
        }
        self.mainWebView = mainWebView
        super.init()
    }

    private func begin(in hostView: UIView) {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        let content = WKUserContentController()
        content.add(self, name: "sosbg")
        config.userContentController = content

        /* Visible a pantalla completa, CON interacción: el aplicante
           tiene que poder tocar el formulario cuando el motor se lo
           pide (la red de seguridad humana de la v1.6). La cabecera
           azul marino lleva el título y el «Cancel» del pase. */
        let container = UIView(frame: hostView.bounds)
        container.backgroundColor = ViewController.navy
        container.autoresizingMask = [.flexibleWidth, .flexibleHeight]

        let title = UILabel()
        title.text = "SOS Application — Capitol Security"
        title.textColor = UIColor(red: 0.788, green: 0.635, blue: 0.153, alpha: 1)
        title.font = UIFont.systemFont(ofSize: 15, weight: .semibold)
        title.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(title)

        let cancelBtn = UIButton(type: .system)
        cancelBtn.setTitle("Cancel", for: .normal)
        cancelBtn.setTitleColor(.white, for: .normal)
        cancelBtn.titleLabel?.font = UIFont.systemFont(ofSize: 15, weight: .semibold)
        cancelBtn.translatesAutoresizingMaskIntoConstraints = false
        cancelBtn.addTarget(self, action: #selector(userTappedCancel), for: .touchUpInside)
        container.addSubview(cancelBtn)

        let wv = WKWebView(frame: .zero, configuration: config)
        wv.navigationDelegate = self
        wv.isUserInteractionEnabled = true
        wv.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(wv)
        NSLayoutConstraint.activate([
            title.topAnchor.constraint(equalTo: container.safeAreaLayoutGuide.topAnchor, constant: 10),
            title.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 14),
            title.trailingAnchor.constraint(lessThanOrEqualTo: cancelBtn.leadingAnchor, constant: -10),
            cancelBtn.centerYAnchor.constraint(equalTo: title.centerYAnchor),
            cancelBtn.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -14),
            wv.topAnchor.constraint(equalTo: title.bottomAnchor, constant: 10),
            wv.leadingAnchor.constraint(equalTo: container.leadingAnchor),
            wv.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            wv.bottomAnchor.constraint(equalTo: container.bottomAnchor),
        ])
        hostView.addSubview(container)
        self.container = container
        webView = wv

        /* El pase asistido puede esperar a una persona: 16 minutos de
           margen total antes de declarar tiempo agotado. */
        watchdog = Timer.scheduledTimer(withTimeInterval: 960, repeats: false) { [weak self] _ in
            self?.finishWithError("The submission timed out before SOS confirmed. Your answers are saved in the app — please try again.")
        }

        wv.load(URLRequest(url: SOSVisibleRunner.sosURL))
    }

    /// Cancelación pedida por el usuario (cabecera nativa): se le pide
    /// al motor que pare limpiamente — publica su resultado
    /// «cancelled» con el reporte de llenado — y si en 3 s no llega,
    /// este corredor sintetiza el mismo resultado y retira la vista.
    @objc private func userTappedCancel() {
        guard !finished else { return }
        webView?.evaluateJavaScript("window.__capRequestCancel && window.__capRequestCancel()", completionHandler: nil)
        cancelGrace?.invalidate()
        cancelGrace = Timer.scheduledTimer(withTimeInterval: 3, repeats: false) { [weak self] _ in
            self?.finishCancelled()
        }
    }

    private func finishCancelled() {
        guard !finished else { return }
        finished = true
        let body: [String: Any] = ["type": "result", "ok": false, "cancelled": true,
                                   "error": "You cancelled the submission. Nothing more was sent — your answers are saved in the app."]
        if let bytes = try? JSONSerialization.data(withJSONObject: body, options: []),
           let json = String(data: bytes, encoding: .utf8) {
            forward("window.__capSOSResult && window.__capSOSResult(\(json))")
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { [weak self] in
            self?.teardown()
        }
    }

    func cancel() {
        finished = true
        teardown()
    }

    private func teardown() {
        watchdog?.invalidate()
        watchdog = nil
        cancelGrace?.invalidate()
        cancelGrace = nil
        webView?.stopLoading()
        webView?.removeFromSuperview()
        webView = nil
        container?.removeFromSuperview()
        container = nil
        if SOSVisibleRunner.current === self { SOSVisibleRunner.current = nil }
    }

    // MARK: - Inyección del motor

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        injectEngine()
        // La SPA de SOS monta tarde: si a los 5 s el motor no arrancó, reinyectar.
        DispatchQueue.main.asyncAfter(deadline: .now() + 5.0) { [weak self] in
            guard let self = self, !self.finished else { return }
            self.webView?.evaluateJavaScript("window.__capFillRunning === true") { [weak self] result, _ in
                if (result as? Bool) != true { self?.injectEngine() }
            }
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        finishWithError("The SOS form could not be loaded. Check the internet connection and try again.")
    }

    private func injectEngine() {
        guard let wv = webView, !finished else { return }
        guard let path = Bundle.main.path(forResource: "sosfill", ofType: "js"),
              let script = try? String(contentsOfFile: path, encoding: .utf8) else {
            finishWithError("Internal error: the submission engine is missing from the app.")
            return
        }
        /* __CAP_ASSISTED = true: el motor corre en modo VISIBLE
           ASISTIDO (franja de ayuda + avance con red humana). */
        let prelude = "window.__CAP_DATA = \(dataJSON); window.__CAP_ASSISTED = true;"
        wv.evaluateJavaScript(prelude) { [weak self] _, _ in
            self?.webView?.evaluateJavaScript(script, completionHandler: nil)
        }
    }

    // MARK: - Reportes del motor → app principal

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard message.name == "sosbg",
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }
        guard let bytes = try? JSONSerialization.data(withJSONObject: body, options: []),
              let json = String(data: bytes, encoding: .utf8) else { return }

        if type == "cancel" {
            /* El motor ya está parando (la franja «Cancel» o esta
               cabecera vía __capRequestCancel): su resultado
               «cancelled» llega enseguida; la gracia de 3 s cubre el
               caso de que no llegue. */
            cancelGrace?.invalidate()
            cancelGrace = Timer.scheduledTimer(withTimeInterval: 3, repeats: false) { [weak self] _ in
                self?.finishCancelled()
            }
            return
        }
        if type == "result" {
            forward("window.__capSOSResult && window.__capSOSResult(\(json))")
            finished = true
            // Dar tiempo a que la app pinte el resultado y retirar la vista de SOS.
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in
                self?.teardown()
            }
        } else {
            forward("window.__capSOSProgress && window.__capSOSProgress(\(json))")
        }
    }

    private func forward(_ js: String) {
        DispatchQueue.main.async { [weak self] in
            self?.mainWebView?.evaluateJavaScript(js, completionHandler: nil)
        }
    }

    private func finishWithError(_ message: String) {
        guard !finished else { return }
        finished = true
        let body: [String: Any] = ["type": "result", "ok": false, "error": message]
        if let bytes = try? JSONSerialization.data(withJSONObject: body, options: []),
           let json = String(data: bytes, encoding: .utf8) {
            forward("window.__capSOSResult && window.__capSOSResult(\(json))")
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in
            self?.teardown()
        }
    }
}

/// «Diagnóstico SOS» v1.4.2-diag — SOLO EVIDENCIA, NUNCA ENVÍA.
///
/// La v1.4 falló en el iPhone real (SOS marcó los 11 Required del paso 1:
/// el motor no registró NADA en la página real aunque pasaba el mock).
/// La sonda v1 (1.4.1-diag) aportó evidencia parcial: la página carga
/// bien en oculto y visible y el paso 0 SÍ comete, pero su detector de
/// paso por contador murió tras Start (currentStep=-1) y nunca probó el
/// paso 1. La sonda v2 (`sosdiag.js`) corrige eso: detecta los pasos
/// POR CONTENIDO (etiquetas y banderas «is Required», nunca por
/// contador; si el paso 1 no aparece en 20 s, el reporte trae el texto
/// de la pantalla resultante) y prueba cada componente del paso 1 con
/// las técnicas de su arquitectura real ya identificada (Angular 9:
/// ng-select, NgbDatepicker, máscara de teléfono, radioboxes),
/// registrando por técnica el valor visible al instante y a los 2 s y
/// si el «is Required» del campo desaparece. Corre en DOS pasadas —
///   Pasada A: el WKWebView OCULTO de producción (misma geometría).
///   Pasada B: un WKWebView VISIBLE a pantalla completa.
/// NUNCA pulsa «Next» en el paso 1 ni «Save»: no se envía nada. El
/// reporte completo (ambas pasadas) vuelve a la web principal por
/// window.__capDiagResult(texto) para mostrarlo en pantalla con botón
/// «Copy report».
class SOSDiagnosticRunner: NSObject, WKNavigationDelegate, WKScriptMessageHandler {

    private static var current: SOSDiagnosticRunner?

    private let dataJSON: String
    private weak var mainWebView: WKWebView?
    private weak var hostView: UIView?
    private var webView: WKWebView?
    private var visibleContainer: UIView?
    private var watchdog: Timer?
    private var pass = "A"
    private var reportA: String?
    private var reportB: String?
    private var finished = false

    static func start(data: Any, hostView: UIView, mainWebView: WKWebView) {
        current?.cancel()
        let runner = SOSDiagnosticRunner(data: data, mainWebView: mainWebView)
        current = runner
        runner.begin(hostView: hostView)
    }

    private init(data: Any, mainWebView: WKWebView) {
        if let s = data as? String {
            self.dataJSON = s
        } else if let obj = data as? [String: Any],
                  let bytes = try? JSONSerialization.data(withJSONObject: obj, options: []),
                  let s = String(data: bytes, encoding: .utf8) {
            self.dataJSON = s
        } else {
            self.dataJSON = "{}"
        }
        self.mainWebView = mainWebView
        super.init()
    }

    private func begin(hostView: UIView) {
        self.hostView = hostView
        beginPass("A")
    }

    // MARK: - Pasadas

    private func makeWebView() -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        let content = WKUserContentController()
        content.add(self, name: "sosdiag")
        config.userContentController = content
        let wv = WKWebView(frame: .zero, configuration: config)
        wv.navigationDelegate = self
        wv.isUserInteractionEnabled = false
        return wv
    }

    private func beginPass(_ p: String) {
        guard let hostView = hostView, !finished else { return }
        pass = p
        teardownWebView()
        let wv = makeWebView()
        if p == "A" {
            /* Idéntico a producción: dentro de la jerarquía pero fuera
               de la pantalla visible, 390×844, sin interacción. */
            wv.frame = CGRect(x: 0, y: hostView.bounds.height + 400, width: 390, height: 844)
            hostView.addSubview(wv)
        } else {
            /* Visible a pantalla completa, con aviso de no tocar. */
            let container = UIView(frame: hostView.bounds)
            container.backgroundColor = ViewController.navy
            container.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            let label = UILabel()
            label.text = "SOS Diagnostic — Pass B (visible WebView)\nPlease do not touch the screen"
            label.numberOfLines = 2
            label.textAlignment = .center
            label.textColor = UIColor(red: 0.788, green: 0.635, blue: 0.153, alpha: 1)
            label.font = UIFont.systemFont(ofSize: 15, weight: .semibold)
            label.translatesAutoresizingMaskIntoConstraints = false
            container.addSubview(label)
            wv.translatesAutoresizingMaskIntoConstraints = false
            container.addSubview(wv)
            NSLayoutConstraint.activate([
                label.topAnchor.constraint(equalTo: container.safeAreaLayoutGuide.topAnchor, constant: 10),
                label.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 12),
                label.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -12),
                wv.topAnchor.constraint(equalTo: label.bottomAnchor, constant: 10),
                wv.leadingAnchor.constraint(equalTo: container.leadingAnchor),
                wv.trailingAnchor.constraint(equalTo: container.trailingAnchor),
                wv.bottomAnchor.constraint(equalTo: container.bottomAnchor),
            ])
            hostView.addSubview(container)
            visibleContainer = container
        }
        webView = wv

        watchdog?.invalidate()
        watchdog = Timer.scheduledTimer(withTimeInterval: 360, repeats: false) { [weak self] _ in
            guard let self = self else { return }
            self.storeReport("PASS \(self.pass) — NO REPORT: the probe did not report back within 6 minutes (watchdog). The page may not have loaded, or the probe could not run in this WebView configuration.")
            self.advancePass()
        }

        forwardProgress(pass: p, note: p == "A"
            ? "Pass A (hidden WebView): loading the real SOS form…"
            : "Pass B (visible WebView): loading the real SOS form…")
        wv.load(URLRequest(url: SOSVisibleRunner.sosURL))
    }

    private func teardownWebView() {
        watchdog?.invalidate()
        watchdog = nil
        webView?.stopLoading()
        webView?.removeFromSuperview()
        webView = nil
        visibleContainer?.removeFromSuperview()
        visibleContainer = nil
    }

    func cancel() {
        finished = true
        teardownWebView()
        if SOSDiagnosticRunner.current === self { SOSDiagnosticRunner.current = nil }
    }

    // MARK: - Inyección de la sonda

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        injectProbe()
        DispatchQueue.main.asyncAfter(deadline: .now() + 5.0) { [weak self] in
            guard let self = self, !self.finished else { return }
            self.webView?.evaluateJavaScript("window.__capDiagRunning === true") { [weak self] result, _ in
                if (result as? Bool) != true { self?.injectProbe() }
            }
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        storeReport("PASS \(pass) — NAVIGATION FAILED: the SOS form could not be loaded (\(error.localizedDescription)).")
        advancePass()
    }

    private func injectProbe() {
        guard let wv = webView, !finished else { return }
        guard let path = Bundle.main.path(forResource: "sosdiag", ofType: "js"),
              let script = try? String(contentsOfFile: path, encoding: .utf8) else {
            storeReport("PASS \(pass) — INTERNAL ERROR: sosdiag.js is missing from the app bundle.")
            advancePass()
            return
        }
        let prelude = "window.__CAP_DATA = \(dataJSON); window.__CAP_DIAG_PASS = '\(pass)';"
        wv.evaluateJavaScript(prelude) { [weak self] _, _ in
            self?.webView?.evaluateJavaScript(script, completionHandler: nil)
        }
    }

    // MARK: - Reportes de la sonda

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard message.name == "sosdiag",
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }
        if type == "progress" {
            forwardProgress(pass: (body["pass"] as? String) ?? pass,
                            note: (body["note"] as? String) ?? "")
        } else if type == "report" {
            storeReport((body["text"] as? String) ?? "PASS \(pass) — EMPTY REPORT")
            advancePass()
        }
    }

    private func storeReport(_ text: String) {
        if pass == "A" { if reportA == nil { reportA = text } }
        else { if reportB == nil { reportB = text } }
    }

    private func advancePass() {
        guard !finished else { return }
        if pass == "A" {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [weak self] in
                guard let self = self, !self.finished else { return }
                self.beginPass("B")
            }
        } else {
            finished = true
            teardownWebView()
            deliverCombinedReport()
            if SOSDiagnosticRunner.current === self { SOSDiagnosticRunner.current = nil }
        }
    }

    private func deliverCombinedReport() {
        let fmt = ISO8601DateFormatter()
        var full = "CAPITOL SECURITY — SOS DIAGNOSTIC (FULL REPORT, BOTH PASSES)\n"
        full += "App version: 1.6 (build 10)\n"
        full += "Generated: \(fmt.string(from: Date()))\n"
        full += "================================================================\n\n"
        full += (reportA ?? "PASS A — NO REPORT RECEIVED") + "\n\n"
        full += "================================================================\n\n"
        full += (reportB ?? "PASS B — NO REPORT RECEIVED") + "\n"
        guard let bytes = try? JSONSerialization.data(withJSONObject: [full], options: []),
              let arr = String(data: bytes, encoding: .utf8),
              arr.count >= 2 else { return }
        let jsonString = String(arr.dropFirst().dropLast()) /* the string, JSON-escaped */
        DispatchQueue.main.async { [weak self] in
            self?.mainWebView?.evaluateJavaScript("window.__capDiagResult && window.__capDiagResult(\(jsonString))", completionHandler: nil)
        }
    }

    private func forwardProgress(pass: String, note: String) {
        let payload: [String: Any] = ["pass": pass, "note": note]
        guard let bytes = try? JSONSerialization.data(withJSONObject: payload, options: []),
              let json = String(data: bytes, encoding: .utf8) else { return }
        DispatchQueue.main.async { [weak self] in
            self?.mainWebView?.evaluateJavaScript("window.__capDiagProgress && window.__capDiagProgress(\(json))", completionHandler: nil)
        }
    }
}
