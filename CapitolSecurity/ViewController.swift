import UIKit
import WebKit

/// Carcasa principal de «Capitol Security»: un WKWebView a pantalla completa
/// con la aplicación web local (carpeta `web`) y un puente nativo mínimo:
///
///   bridge.postMessage({action:"open",  url})        → abre fuera (tel:, mailto:, WhatsApp, mapas, redes)
///   bridge.postMessage({action:"modal", url, title}) → abre la página dentro de la app (chat Re:amaze)
///   bridge.postMessage({action:"sos",   data})       → abre el formulario real de SOS dentro de la app
///                                                       y lo rellena con los datos del clon (sosfill.js)
///
/// Las navegaciones http(s) de marco principal provocadas por enlaces se
/// interceptan y se muestran en una vista modal con botón «Done», para que
/// el usuario nunca pierda el estado de la app.
class ViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {

    private var webView: WKWebView!

    override func loadView() {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = [.all]
        let content = WKUserContentController()
        content.add(self, name: "bridge")
        config.userContentController = content
        webView = WKWebView(frame: .zero, configuration: config)
        view = webView
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        let navy = UIColor(red: 0.157, green: 0.090, blue: 0.435, alpha: 1) // #28176F
        view.backgroundColor = navy
        webView.navigationDelegate = self
        webView.scrollView.bounces = false
        webView.isOpaque = false
        webView.backgroundColor = navy

        if let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web") {
            webView.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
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
            if let data = body["data"] {
                present(SOSViewController(data: data), animated: true)
            }
        default:
            break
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
