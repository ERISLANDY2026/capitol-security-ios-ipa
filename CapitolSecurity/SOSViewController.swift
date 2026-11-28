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
class SOSBackgroundRunner: NSObject, WKNavigationDelegate, WKScriptMessageHandler {

    static let sosURL = URL(string: "https://my.securityonlinesolutions.com#/employmentApplication/6ef6ec2d6b315206254897a74ab8374a77")!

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
