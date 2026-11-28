import UIKit
import WebKit

/// «Pase a SOS»: abre el formulario REAL de empleo de SOS Online Solutions
/// dentro de la app y lo rellena automáticamente con los datos capturados en
/// el clon (script `sosfill.js` incluido en el bundle).
///
/// Flujo exacto (declarado en el informe): la app rellena los campos paso a
/// paso; el aplicante revisa cada pantalla, sube su foto en el paso de
/// credenciales (un selector de archivos no se puede rellenar por código),
/// dibuja su firma en el paso final de SOS y pulsa «Save» ahí. La app NUNCA
/// pulsa «Save» por el usuario.
class SOSViewController: UIViewController, WKNavigationDelegate {

    static let sosURL = URL(string: "https://my.securityonlinesolutions.com#/employmentApplication/6ef6ec2d6b315206254897a74ab8374a77")!

    private let dataJSON: String
    private var webView: WKWebView!
    private var didInject = false

    init(data: Any) {
        if let s = data as? String {
            self.dataJSON = s
        } else if let obj = data as? [String: Any],
                  let bytes = try? JSONSerialization.data(withJSONObject: obj, options: []),
                  let s = String(data: bytes, encoding: .utf8) {
            self.dataJSON = s
        } else {
            self.dataJSON = "{}"
        }
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .fullScreen
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) no usado") }

    override func viewDidLoad() {
        super.viewDidLoad()
        let navy = UIColor(red: 0.157, green: 0.090, blue: 0.435, alpha: 1) // #28176F
        let gold = UIColor(red: 0.788, green: 0.635, blue: 0.153, alpha: 1)
        view.backgroundColor = navy

        let bar = UIView()
        bar.backgroundColor = navy
        bar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bar)

        let titleLabel = UILabel()
        titleLabel.text = "SOS — Employment Application"
        titleLabel.textColor = gold
        titleLabel.font = UIFont.systemFont(ofSize: 15, weight: .semibold)
        titleLabel.translatesAutoresizingMaskIntoConstraints = false
        bar.addSubview(titleLabel)

        let fillButton = UIButton(type: .system)
        fillButton.setTitle("Auto-Fill", for: .normal)
        fillButton.setTitleColor(.white, for: .normal)
        fillButton.titleLabel?.font = UIFont.systemFont(ofSize: 15, weight: .semibold)
        fillButton.translatesAutoresizingMaskIntoConstraints = false
        fillButton.addTarget(self, action: #selector(refill), for: .touchUpInside)
        bar.addSubview(fillButton)

        let done = UIButton(type: .system)
        done.setTitle("Done", for: .normal)
        done.setTitleColor(.white, for: .normal)
        done.titleLabel?.font = UIFont.systemFont(ofSize: 15, weight: .semibold)
        done.translatesAutoresizingMaskIntoConstraints = false
        done.addTarget(self, action: #selector(close), for: .touchUpInside)
        bar.addSubview(done)

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)

        NSLayoutConstraint.activate([
            bar.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            bar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            bar.heightAnchor.constraint(equalToConstant: 48),
            titleLabel.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            titleLabel.leadingAnchor.constraint(equalTo: bar.leadingAnchor, constant: 14),
            fillButton.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            fillButton.trailingAnchor.constraint(equalTo: done.leadingAnchor, constant: -14),
            done.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            done.trailingAnchor.constraint(equalTo: bar.trailingAnchor, constant: -14),
            webView.topAnchor.constraint(equalTo: bar.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])

        webView.load(URLRequest(url: SOSViewController.sosURL))
    }

    @objc private func close() { dismiss(animated: true) }

    @objc private func refill() {
        didInject = false
        injectFill()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // La SPA de SOS tarda en montar el formulario: inyectar al terminar la
        // carga y reintentar una vez a los 3 s (el script es idempotente).
        injectFill()
        DispatchQueue.main.asyncAfter(deadline: .now() + 3.0) { [weak self] in
            self?.injectFill()
        }
    }

    private func injectFill() {
        guard !didInject else { return }
        didInject = true
        guard let path = Bundle.main.path(forResource: "sosfill", ofType: "js"),
              let script = try? String(contentsOfFile: path, encoding: .utf8) else { return }
        let prelude = "window.__CAP_DATA = \(dataJSON); window.__capFillRunning = false;"
        webView.evaluateJavaScript(prelude) { [weak self] _, _ in
            self?.webView.evaluateJavaScript(script, completionHandler: nil)
        }
    }
}
