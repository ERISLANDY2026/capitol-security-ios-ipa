import UIKit
import WebKit

/// «Pase a SOS» v1.1 — 100% EN SEGUNDO PLANO.
///
/// El aplicante nunca ve SOS: llenó el clon dentro de la app y pulsó
/// «Send My Application». Este corredor crea un WKWebView OCULTO (fuera de
/// pantalla, sin interacción) que carga el formulario REAL de SOS y ejecuta
/// el motor `sosfill.js`: rellena los 10 pasos, inyecta la foto del
/// aplicante y las fotos de credenciales (DataTransfer), reproduce los
/// trazos de la firma en el panel de firma de SOS, pulsa el «Save» final
/// y captura la confirmación que SOS devuelve.
///
/// El motor reporta progreso y resultado por el canal `sosbg`
/// (window.webkit.messageHandlers.sosbg), y este corredor los reenvía a la
/// web principal de la app (__capSOSProgress / __capSOSResult) para que el
/// aplicante vea el avance y el resultado sin salir de la app.
///
/// Si SOS cambia, rechaza o no confirma, el motor lo reporta como error
/// concreto (paso/campo) y el borrador del clon queda intacto para
/// reintentar sin rellenar.
class SOSBackgroundRunner: NSObject, WKNavigationDelegate, WKScriptMessageHandler, WKUIDelegate {

    static let sosURL = URL(string: "https://my.securityonlinesolutions.com#/employmentApplication/6ef6ec2d6b315206254897a74ab8374a77")!

    // MARK: - Captura de medios de la página (cámara / micrófono)

    /// v1.16 — POLÍTICA DE CAPTURA DE MEDIOS (PUNTO ÚNICO DE DECISIÓN,
    /// INFORME §24). El panel «Take Photo» de SOS pide la cámara en vivo
    /// (getUserMedia) al abrirse, y WKWebView trasladaba esa pregunta al
    /// aplicante — «Allow "my.securityonlinesolutions.com" to use your
    /// camera?» — a mitad del pase que debe ser invisible. El aplicante
    /// NUNCA usa la cámara de SOS: su foto ya viene de la app de Capitol
    /// y el motor la inyecta por la opción de subida del panel. Por eso
    /// la app responde la petición ELLA MISMA con esta política, sin
    /// mostrar aviso alguno: DENEGAR. Sin cámara en vivo, el panel cae
    /// a su opción de subida — exactamente la que el motor usa desde la
    /// v1.10. Si la página real algún día exigiera la cámara en vivo,
    /// el arreglo es UNA línea: cambiar esta constante a `.grant`
    /// (concedería en silencio; tampoco aparecería aviso).
    static let sosMediaCaptureDecision: WKPermissionDecision = .deny

    /// Delegado de captura de medios de WKWebView (iOS 15+): se invoca
    /// ANTES de que WebKit pregunte al usuario, y responder aquí hace
    /// que el aviso del sistema nunca exista.
    func webView(_ webView: WKWebView,
                 requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo,
                 type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        // Este WebView oculto solo carga SOS: para su origen manda la
        // política de arriba; cualquier otro origen también se deniega
        // (nada en este corredor necesita cámara ni micrófono).
        if origin.host == SOSBackgroundRunner.sosURL.host {
            decisionHandler(SOSBackgroundRunner.sosMediaCaptureDecision)
        } else {
            decisionHandler(.deny)
        }
    }

    private static var current: SOSBackgroundRunner?

    private let dataJSON: String
    private weak var mainWebView: WKWebView?
    private var webView: WKWebView?
    private var watchdog: Timer?
    private var finished = false

    static func start(data: Any, hostView: UIView, mainWebView: WKWebView) {
        current?.cancel()
        let runner = SOSBackgroundRunner(data: data, mainWebView: mainWebView)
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

        // Oculto: dentro de la jerarquía (para que iOS no lo pause) pero
        // fuera de la pantalla visible y sin interacción del usuario.
        let wv = WKWebView(frame: CGRect(x: 0, y: hostView.bounds.height + 400, width: 390, height: 844),
                           configuration: config)
        wv.navigationDelegate = self
        wv.uiDelegate = self
        wv.isUserInteractionEnabled = false
        hostView.addSubview(wv)
        webView = wv

        watchdog = Timer.scheduledTimer(withTimeInterval: 420, repeats: false) { [weak self] _ in
            self?.finishWithError("The submission timed out before SOS confirmed. Your answers are saved in the app — please try again.")
        }

        wv.load(URLRequest(url: SOSBackgroundRunner.sosURL))
    }

    func cancel() {
        finished = true
        teardown()
    }

    private func teardown() {
        watchdog?.invalidate()
        watchdog = nil
        webView?.stopLoading()
        webView?.removeFromSuperview()
        webView = nil
        if SOSBackgroundRunner.current === self { SOSBackgroundRunner.current = nil }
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
        let prelude = "window.__CAP_DATA = \(dataJSON);"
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

        if type == "result" {
            let ok = (body["ok"] as? Bool) == true
            forward("window.__capSOSResult && window.__capSOSResult(\(json))")
            finished = true
            // Dar tiempo a que la app pinte el resultado y limpiar la vista oculta.
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in
                self?.teardown()
            }
            _ = ok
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
        wv.load(URLRequest(url: SOSBackgroundRunner.sosURL))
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
        full += "App version: 1.5.1 (build 9)\n"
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
