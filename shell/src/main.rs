#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod channel;
mod dialog;
mod download;
mod failure;
mod instance;
mod server;
mod theme;
mod window;

use std::process::ExitCode;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::Receiver;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use tauri::{AppHandle, Manager, RunEvent, WindowEvent};

use crate::channel::{ServerMessage, ShellMessage};
use crate::failure::Failure;
use crate::instance::Instance;
use crate::server::{Ready, Server, ServerEvent};
use crate::theme::{ThemeSetting, WindowTheme};

struct Shell {
    server: Arc<Server>,
    theme: Mutex<WindowTheme>,
    stopping: AtomicBool,
}

fn main() -> ExitCode {
    match run() {
        Ok(code) => code,
        Err(failure) => {
            eprintln!("{failure}");
            dialog::show_error(&failure.user_message());
            ExitCode::FAILURE
        }
    }
}

fn run() -> Result<ExitCode, Failure> {
    let port = instance::configured_port(std::env::var_os("JOBMANAGER_PORT").as_deref());
    let _lock = match port.map(instance::claim).transpose()? {
        Some(Instance::Running) => {
            let port = port.expect("a running instance was found by its port");
            return if instance::ask_running_instance_to_show(port) {
                Ok(ExitCode::SUCCESS)
            } else {
                Err(Failure::RunningInstanceSilent)
            };
        }
        Some(Instance::First(lock)) => Some(lock),
        None => None,
    };

    let (server, events) =
        Server::start(&server::path(std::env::var_os("JOBMANAGER_SERVER_PATH"))?)?;
    let server = Arc::new(server);
    let ready = server.wait_until_ready(&events, server::STARTUP_WAIT)?;
    let code = run_window(Arc::clone(&server), ready, events);
    server.stop();
    code
}

fn run_window(
    server: Arc<Server>,
    ready: Ready,
    events: Receiver<ServerEvent>,
) -> Result<ExitCode, Failure> {
    let app = tauri::Builder::default()
        .manage(Shell {
            server,
            theme: Mutex::new(WindowTheme::default()),
            stopping: AtomicBool::new(false),
        })
        .setup(move |app| {
            let handle = app.handle().clone();
            apply_theme(&handle, None, ready.theme.as_deref());
            let window = window::open(&handle, &ready)?;
            theme_of(&handle).apply_to_window(&window);
            std::thread::spawn(move || forward_server_events(&handle, &events));
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::ThemeChanged(_) = event
                && let Some(window) = window.app_handle().get_webview_window(window::LABEL)
            {
                theme_of(window.app_handle()).apply_to_window(&window);
            }
        })
        .build(tauri::generate_context!())
        .map_err(Failure::Window)?;
    let code = app.run_return(|handle, event| {
        if let RunEvent::Exit = event {
            let shell = handle.state::<Shell>();
            shell.stopping.store(true, Ordering::SeqCst);
            shell.server.stop();
        }
    });
    Ok(ExitCode::from(u8::try_from(code).unwrap_or(1)))
}

fn forward_server_events(handle: &AppHandle, events: &Receiver<ServerEvent>) {
    for event in events {
        let handle_on_main = handle.clone();
        let work: Box<dyn FnOnce() + Send> = match event {
            ServerEvent::Message(ServerMessage::Show) => Box::new(move || {
                let Some(window) = handle_on_main.get_webview_window(window::LABEL) else {
                    return;
                };
                if let Err(error) = window::bring_to_front(&window) {
                    eprintln!("The window could not come to the front: {error}");
                }
            }),
            ServerEvent::Message(ServerMessage::Theme { id, theme }) => {
                Box::new(move || apply_theme(&handle_on_main, Some(id), theme.as_deref()))
            }
            ServerEvent::Message(message) => {
                eprintln!("The server sent {message:?} after it was ready. It is ignored.");
                continue;
            }
            ServerEvent::Ended => {
                if !handle.state::<Shell>().stopping.load(Ordering::SeqCst) {
                    eprintln!("The server has ended, so the window closes.");
                    handle.exit(1);
                }
                return;
            }
        };
        if let Err(error) = handle.run_on_main_thread(work) {
            eprintln!("The window did not take the message of the server: {error}");
        }
    }
}

// The server waits for the answer, so it can report the system theme that the
// window now hides from the page. The answer at the start has no request.
fn apply_theme(handle: &AppHandle, request: Option<u64>, setting: Option<&str>) {
    let setting = ThemeSetting::from_setting(setting);
    let system_dark = {
        let mut theme = theme_of(handle);
        let system_dark = theme.apply_to_process(setting);
        if let Some(window) = handle.get_webview_window(window::LABEL) {
            theme.apply_to_window(&window);
        }
        system_dark
    };
    let answer = ShellMessage::SystemDark {
        id: request,
        value: system_dark,
    };
    if let Err(error) = handle.state::<Shell>().server.answer(&answer) {
        eprintln!("The server did not take the system theme: {error}");
    }
}

fn theme_of(handle: &AppHandle) -> MutexGuard<'_, WindowTheme> {
    handle
        .state::<Shell>()
        .inner()
        .theme
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
}
