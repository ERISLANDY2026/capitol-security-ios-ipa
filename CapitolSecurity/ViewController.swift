import UIKit
import WebKit
import LocalAuthentication
import UserNotifications

/// Carcasa principal de «Capitol Security»: un WKWebView con la aplicación
/// web local (carpeta `web`) y un puente nativo:
///
///   bridge.postMessage({action:"open",  url})        → abre fuera (tel:, mailto:, WhatsApp, mapas, redes)
///   bridge.postMessage({action:"modal", url, title}) → abre la página dentro de la app (chat Re:amaze)
///   bridge.postMessage({action:"sos",   data})       → pase a SOS VISIBLE ASISTIDO (v1.6):
///                                                       un WKWebView a pantalla completa muestra el
///                                                       formulario real de SOS llenándose en vivo y
///                                                       lo envía; si SOS se atasca en un paso, el
///                                                       aplicante lo completa y toca Next él mismo
///                                                       y el pase sigue solo (SOSVisibleRunner).
///   bridge.postMessage({action:"sosdiag", data})    → v1.4.1-diag: sonda de evidencia contra el SOS
///                                                       real en dos pasadas (WebView oculto y visible);
///                                                       no envía nada. Progreso por __capDiagProgress y
///                                                       reporte completo por __capDiagResult(texto).
///   bridge.postMessage({action:"bioStatus"})         → v1.3: ¿hay biometría (Face ID / Touch ID)?
///                                                       Responde por window.__capBioStatus({available, type}).
///   bridge.postMessage({action:"bioAuth", reason})   → v1.3: desbloqueo biométrico (LAContext, SOLO
///                                                       biometría; la contraseña de la app es el respaldo).
///                                                       Responde por window.__capBioResult({ok, error}).
///   bridge.postMessage({action:"notifySchedule", id, title, body, ts})
///                                                     → v1.3: notificación LOCAL (UNUserNotificationCenter;
///                                                       sin servidor ni APNs). El permiso se pide en
///                                                       contexto, la primera vez que se programa una.
///                                                       Responde por window.__capNotifyResult({op, ok, id, error}).
///   bridge.postMessage({action:"notifyCancel", id})  → cancela la notificación pendiente con ese id.
///   bridge.postMessage({action:"notifyList"})        → lista las pendientes ({op:"list", ok, items}).
///
///   La carcasa avisa a la web de los cambios de primer plano con
///   window.__capAppState('background' | 'foreground') para que la zona
///   de trabajo se vuelva a bloquear con biometría al pasar a segundo plano.
///
/// El WKWebView principal arranca DEBAJO del área segura superior (la barra
/// de estado / Dynamic Island queda sobre el fondo azul marino del
/// contenedor, nunca sobre el encabezado de la app).
///
/// Las navegaciones http(s) de marco principal provocadas por enlaces se
/// interceptan y se muestran en una vista modal con botón «Done», para que
/// el usuario nunca pierda el estado de la app.
class ViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {

    private var webView: WKWebView!
    static let navy = UIColor(red: 0.157, green: 0.090, blue: 0.435, alpha: 1) // #28176F

    override func loadView() {
        let container = UIView()
        container.backgroundColor = ViewController.navy
        view = container

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = [.all]
        let content = WKUserContentController()
        content.add(self, name: "bridge")
        config.userContentController = content
        webView = WKWebView(frame: .zero, configuration: config)
        webView.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: container.safeAreaLayoutGuide.topAnchor),
            webView.leadingAnchor.constraint(equalTo: container.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: container.bottomAnchor),
        ])
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = ViewController.navy
        webView.navigationDelegate = self
        webView.scrollView.bounces = false
        webView.isOpaque = false
        webView.backgroundColor = ViewController.navy

        /* v1.3: al pasar a segundo plano la zona de trabajo se bloquea;
           al volver a primer plano la web re-evalúa el bloqueo. */
        NotificationCenter.default.addObserver(self, selector: #selector(appWentBackground),
                                               name: UIApplication.willResignActiveNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(appCameForeground),
                                               name: UIApplication.didBecomeActiveNotification, object: nil)

        if let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web") {
            webView.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        }
    }

    @objc private func appWentBackground() { notifyAppState("background") }
    @objc private func appCameForeground() { notifyAppState("foreground") }
    private func notifyAppState(_ state: String) {
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript("window.__capAppState && window.__capAppState('\(state)')", completionHandler: nil)
        }
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { return .lightContent }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { return .allButUpsideDown }

    // MARK: - Puente JS → nativo

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard message.name == "bridge",
              let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }

        switch action {
        case "open":
            if let s = body["url"] as? String, let url = URL(string: s) {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
        case "modal":
            if let s = body["url"] as? String, let url = URL(string: s) {
                let title = body["title"] as? String ?? "Capitol Security"
                present(WebModalViewController(url: url, title: title), animated: true)
            }
        case "sos":
            // v1.6: pase VISIBLE asistido — el formulario real de SOS se
            // presenta a pantalla completa y se llena en vivo; el
            // resultado vuelve a la web principal al terminar.
            if let data = body["data"] {
                SOSVisibleRunner.start(data: data, hostView: view, mainWebView: webView)
            }
        case "sosdiag":
            // v1.4.1-diag: sonda de evidencia contra el SOS real (dos
            // pasadas: WebView oculto y visible). Nunca envía nada; el
            // reporte vuelve por window.__capDiagResult.
            if let data = body["data"] {
                SOSDiagnosticRunner.start(data: data, hostView: view, mainWebView: webView)
            }
        case "bioStatus":
            replyBioStatus()
        case "bioAuth":
            performBioAuth(reason: body["reason"] as? String ?? "Unlock the Capitol Security Work Zone")
        case "notifySchedule":
            if let id = body["id"] as? String, let ts = body["ts"] as? Double {
                scheduleNotification(id: id,
                                     title: body["title"] as? String ?? "Capitol Security",
                                     body: body["body"] as? String ?? "",
                                     ts: ts)
            } else {
                replyNotify(["op": "schedule", "ok": false, "error": "bad-request"])
            }
        case "notifyCancel":
            if let id = body["id"] as? String {
                UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [id])
                replyNotify(["op": "cancel", "ok": true, "id": id])
            }
        case "notifyList":
            listNotifications()
        default:
            break
        }
    }

    // MARK: - v1.3: biometría (Face ID / Touch ID)

    private func bioContext() -> (ctx: LAContext, available: Bool, type: String) {
        let ctx = LAContext()
        var err: NSError?
        let ok = ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err)
        var type = "none"
        if ok {
            switch ctx.biometryType {
            case .faceID: type = "face"
            case .touchID: type = "touch"
            case .opticID: type = "face"
            default: type = "none"
            }
        }
        return (ctx, ok, type)
    }

    private func replyBioStatus() {
        let bio = bioContext()
        replyJS("window.__capBioStatus", ["available": bio.available, "type": bio.type])
    }

    private func performBioAuth(reason: String) {
        let bio = bioContext()
        guard bio.available else {
            replyJS("window.__capBioResult", ["ok": false, "error": "Biometrics are not available on this device."])
            return
        }
        bio.ctx.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: reason) { [weak self] success, error in
            var payload: [String: Any] = ["ok": success]
            if let error = error { payload["error"] = error.localizedDescription }
            self?.replyJS("window.__capBioResult", payload)
        }
    }

    // MARK: - v1.3: notificaciones locales

    private func scheduleNotification(id: String, title: String, body: String, ts: Double) {
        let fireDate = Date(timeIntervalSince1970: ts / 1000.0)
        guard fireDate > Date().addingTimeInterval(5) else {
            replyNotify(["op": "schedule", "ok": false, "id": id, "error": "past"])
            return
        }
        let center = UNUserNotificationCenter.current()
        /* El permiso se pide EN CONTEXTO: la primera vez que el usuario
           programa un recordatorio (requestAuthorization solo muestra el
           aviso del sistema cuando aún no se ha decidido). */
        center.requestAuthorization(options: [.alert, .sound, .badge]) { [weak self] granted, _ in
            guard granted else {
                self?.replyNotify(["op": "schedule", "ok": false, "id": id, "error": "denied"])
                return
            }
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.sound = .default
            let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: fireDate)
            let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
            let request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
            center.add(request) { error in
                if let error = error {
                    self?.replyNotify(["op": "schedule", "ok": false, "id": id, "error": error.localizedDescription])
                } else {
                    self?.replyNotify(["op": "schedule", "ok": true, "id": id])
                }
            }
        }
    }

    private func listNotifications() {
        UNUserNotificationCenter.current().getPendingNotificationRequests { [weak self] requests in
            let items: [[String: Any]] = requests.map { req in
                var item: [String: Any] = ["id": req.identifier,
                                           "title": req.content.title,
                                           "body": req.content.body]
                if let trigger = req.trigger as? UNCalendarNotificationTrigger,
                   let next = trigger.nextTriggerDate() {
                    item["ts"] = next.timeIntervalSince1970 * 1000.0
                }
                return item
            }
            self?.replyNotify(["op": "list", "ok": true, "items": items])
        }
    }

    private func replyNotify(_ payload: [String: Any]) { replyJS("window.__capNotifyResult", payload) }

    private func replyJS(_ fn: String, _ payload: [String: Any]) {
        guard let bytes = try? JSONSerialization.data(withJSONObject: payload, options: []),
              let json = String(data: bytes, encoding: .utf8) else { return }
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript("\(fn) && \(fn)(\(json))", completionHandler: nil)
        }
    }

    // MARK: - Navegación

    func webView(_ webView: WKWebView,
                 decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.allow); return }
        let scheme = url.scheme?.lowercased() ?? ""

        if scheme == "file" || scheme == "about" || scheme == "data" {
            decisionHandler(.allow); return
        }
        if scheme == "tel" || scheme == "mailto" || scheme == "sms" {
            UIApplication.shared.open(url, options: [:], completionHandler: nil)
            decisionHandler(.cancel); return
        }
        if (scheme == "http" || scheme == "https"),
           navigationAction.targetFrame?.isMainFrame == true {
            // Enlace externo a pantalla completa: se muestra dentro de la app.
            present(WebModalViewController(url: url, title: "Capitol Security"), animated: true)
            decisionHandler(.cancel); return
        }
        decisionHandler(.allow)
    }
}

/// Vista modal sencilla con barra «Done» para páginas externas dentro de la app
/// (chat en vivo Re:amaze y cualquier enlace http/https).
class WebModalViewController: UIViewController, WKNavigationDelegate {

    private let url: URL
    private let navTitle: String
    private var webView: WKWebView!

    init(url: URL, title: String) {
        self.url = url
        self.navTitle = title
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .fullScreen
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) no usado") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.157, green: 0.090, blue: 0.435, alpha: 1)

        let bar = UIView()
        bar.backgroundColor = UIColor(red: 0.157, green: 0.090, blue: 0.435, alpha: 1)
        bar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bar)

        let titleLabel = UILabel()
        titleLabel.text = navTitle
        titleLabel.textColor = UIColor(red: 0.788, green: 0.635, blue: 0.153, alpha: 1) // dorado
        titleLabel.font = UIFont.systemFont(ofSize: 16, weight: .semibold)
        titleLabel.translatesAutoresizingMaskIntoConstraints = false
        bar.addSubview(titleLabel)

        let done = UIButton(type: .system)
        done.setTitle("Done", for: .normal)
        done.setTitleColor(.white, for: .normal)
        done.titleLabel?.font = UIFont.systemFont(ofSize: 16, weight: .semibold)
        done.translatesAutoresizingMaskIntoConstraints = false
        done.addTarget(self, action: #selector(close), for: .touchUpInside)
        bar.addSubview(done)

        webView = WKWebView(frame: .zero)
        webView.navigationDelegate = self
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)

        NSLayoutConstraint.activate([
            bar.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            bar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            bar.heightAnchor.constraint(equalToConstant: 48),
            titleLabel.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            titleLabel.leadingAnchor.constraint(equalTo: bar.leadingAnchor, constant: 16),
            done.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            done.trailingAnchor.constraint(equalTo: bar.trailingAnchor, constant: -16),
            webView.topAnchor.constraint(equalTo: bar.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])

        webView.load(URLRequest(url: url))
    }

    @objc private func close() { dismiss(animated: true) }
}
