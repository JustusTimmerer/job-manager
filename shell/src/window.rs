use tauri::webview::DownloadEvent;
use tauri::{AppHandle, LogicalSize, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::download;
use crate::server::Ready;

pub const LABEL: &str = "main";
const TITLE: &str = "Job Manager";
const SIZE: LogicalSize<f64> = LogicalSize::new(1320.0, 860.0);
const MINIMUM_SIZE: LogicalSize<f64> = LogicalSize::new(900.0, 560.0);
const WORK_AREA_SHARE: f64 = 0.9;

// The page gets no Tauri functions: the shell grants no capability, and so no
// command, to a remote page. It gets the key of the window in the fragment of
// its first address, which a browser extension cannot read and which stays
// through a reload. The page handles dropped files itself, so Tauri
// must not take the drops. Links to other sites open outside, through the
// server, so the window itself never leaves the UI.
pub fn open(app: &AppHandle, ready: &Ready) -> tauri::Result<WebviewWindow> {
    let ui = ready.url.clone();
    // The window opens on the primary monitor.
    let work_area = app.primary_monitor()?.map(|monitor| {
        monitor
            .work_area()
            .size
            .to_logical::<f64>(monitor.scale_factor())
    });
    let (size, minimum_size) = work_area.map_or((SIZE, MINIMUM_SIZE), start_size);
    let start = start_url(&ready.url, &ready.window_key);
    let window = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::External(start))
        .title(TITLE)
        .inner_size(size.width, size.height)
        .min_inner_size(minimum_size.width, minimum_size.height)
        .center()
        .data_directory(ready.web_view_directory.clone())
        .disable_drag_drop_handler()
        // WebView2 zooms with Ctrl and the mouse wheel, as it does by default.
        // Elsewhere Tauri would zoom through a command that the page may not
        // call.
        .zoom_hotkeys_enabled(cfg!(windows))
        .on_navigation(move |target| is_navigation_allowed(target, &ui))
        .on_download(|webview, event| match event {
            DownloadEvent::Requested { destination, .. } => {
                download::choose_destination(&webview.window(), destination)
            }
            _ => true,
        })
        .build()?;
    if let Err(error) = download::allow_replacing(&window) {
        eprintln!("A download cannot replace a file: {error}");
    }
    window.set_focus()?;
    Ok(window)
}

// Windows does not let a background program take the focus. Staying on top
// for a moment comes close.
pub fn bring_to_front(window: &WebviewWindow) -> tauri::Result<()> {
    if window.is_minimized()? {
        window.unminimize()?;
    }
    window.show()?;
    window.set_always_on_top(true)?;
    window.set_always_on_top(false)?;
    window.set_focus()
}

fn start_size(work_area: LogicalSize<f64>) -> (LogicalSize<f64>, LogicalSize<f64>) {
    let size = LogicalSize::new(
        SIZE.width.min(work_area.width * WORK_AREA_SHARE),
        SIZE.height.min(work_area.height * WORK_AREA_SHARE),
    );
    let minimum_size = LogicalSize::new(
        MINIMUM_SIZE.width.min(size.width),
        MINIMUM_SIZE.height.min(size.height),
    );
    (size, minimum_size)
}

// The page reads the fragment with URLSearchParams, which turns `+` into a
// space and `%XX` into its byte, so every other byte of the key is encoded.
fn start_url(ui: &Url, window_key: &str) -> Url {
    let mut start = ui.clone();
    start.set_fragment(Some(&format!("windowKey={}", encode(window_key))));
    start
}

fn encode(value: &str) -> String {
    value
        .bytes()
        .map(|byte| {
            if byte.is_ascii_alphanumeric() || b"-._~".contains(&byte) {
                char::from(byte).to_string()
            } else {
                format!("%{byte:02X}")
            }
        })
        .collect()
}

// A mail frame loads as about:srcdoc.
fn is_navigation_allowed(target: &Url, ui: &Url) -> bool {
    target.scheme() == "about" || target.origin() == ui.origin()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(text: &str) -> Url {
        Url::parse(text).expect("the test names a URL")
    }

    #[test]
    fn start_size_on_a_large_screen_is_the_full_size() {
        let (size, minimum_size) = start_size(LogicalSize::new(2560.0, 1400.0));

        assert_eq!(size, SIZE);
        assert_eq!(minimum_size, MINIMUM_SIZE);
    }

    #[test]
    fn start_size_on_a_small_screen_fits_into_the_work_area() {
        let (size, minimum_size) = start_size(LogicalSize::new(1280.0, 720.0));

        assert_eq!(size, LogicalSize::new(1152.0, 648.0));
        assert_eq!(minimum_size, LogicalSize::new(900.0, 560.0));
    }

    #[test]
    fn start_size_on_a_tiny_screen_lowers_the_minimum_size() {
        let (size, minimum_size) = start_size(LogicalSize::new(800.0, 600.0));

        assert_eq!(size, LogicalSize::new(720.0, 540.0));
        assert_eq!(minimum_size, size);
    }

    #[test]
    fn start_url_carries_the_key_in_the_fragment_only() {
        let start = start_url(&url("http://127.0.0.1:47890/"), "0A1B2C");

        assert_eq!(start.as_str(), "http://127.0.0.1:47890/#windowKey=0A1B2C");
        assert!(is_navigation_allowed(
            &start,
            &url("http://127.0.0.1:47890/")
        ));
    }

    #[test]
    fn start_url_encodes_the_characters_that_the_page_would_change() {
        let start = start_url(&url("http://127.0.0.1:47890/"), "a+b&c%d=e f");

        assert_eq!(start.fragment(), Some("windowKey=a%2Bb%26c%25d%3De%20f"));
    }

    #[test]
    fn is_navigation_allowed_inside_the_ui() {
        let ui = url("http://127.0.0.1:47890/");

        for target in [
            "http://127.0.0.1:47890/",
            "http://127.0.0.1:47890/api/activity-files/1/original",
            "about:srcdoc",
            "about:blank",
        ] {
            assert!(is_navigation_allowed(&url(target), &ui), "{target}");
        }
    }

    #[test]
    fn is_navigation_allowed_refuses_every_other_address() {
        let ui = url("http://127.0.0.1:47890/");

        for target in [
            "https://jobs.example/contoso",
            "http://127.0.0.1:47811/",
            "http://localhost:47890/",
            "https://127.0.0.1:47890/",
            "file:///etc/passwd",
            "data:text/html,hello",
        ] {
            assert!(!is_navigation_allowed(&url(target), &ui), "{target}");
        }
    }
}
