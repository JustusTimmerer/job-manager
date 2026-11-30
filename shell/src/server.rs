use std::ffi::OsString;
use std::io::{self, BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, ExitStatus, Stdio};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::{Mutex, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use tauri::Url;

use crate::channel::{self, ServerMessage, ShellMessage};
use crate::failure::Failure;

// A migration of a large database takes seconds, not minutes.
pub const STARTUP_WAIT: Duration = Duration::from_secs(120);
// The server gives its requests two seconds to end.
const STOP_WAIT: Duration = Duration::from_secs(5);
const EXIT_POLL: Duration = Duration::from_millis(50);
const SERVER_NAME: &str = "JobManager.Server";

pub enum ServerEvent {
    Message(ServerMessage),
    Ended,
}

pub struct Ready {
    pub url: Url,
    pub web_view_directory: PathBuf,
    pub theme: Option<String>,
    pub window_key: String,
}

// The server reads its settings from the environment, which it inherits
// (JOBMANAGER_PORT, JOBMANAGER_DATA_DIR, JOBMANAGER_UI_URL). The end of its
// standard input tells it that the shell has ended, so a killed shell leaves
// no server behind.
pub struct Server {
    process: Mutex<Option<Child>>,
    input: Mutex<Option<ChildStdin>>,
}

impl Server {
    pub fn start(path: &Path) -> Result<(Self, Receiver<ServerEvent>), Failure> {
        let mut command = Command::new(path);
        command
            .env("JOBMANAGER_WINDOW_CHANNEL", "stdio")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            command.creation_flags(CREATE_NO_WINDOW);
        }
        let mut process = command.spawn().map_err(|error| Failure::ServerNotStarted {
            path: path.to_owned(),
            error,
        })?;
        let input = process.stdin.take().expect("the standard input is piped");
        let output = process.stdout.take().expect("the standard output is piped");
        let (events, received) = mpsc::channel();
        thread::spawn(move || read_messages(BufReader::new(output), &events));
        let server = Self {
            process: Mutex::new(Some(process)),
            input: Mutex::new(Some(input)),
        };
        Ok((server, received))
    }

    pub fn wait_until_ready(
        &self,
        events: &Receiver<ServerEvent>,
        wait: Duration,
    ) -> Result<Ready, Failure> {
        wait_for_ready(events, wait).map_err(|failure| match failure {
            Failure::ServerEnded(None) => Failure::ServerEnded(self.exit_status()),
            failure => failure,
        })
    }

    pub fn answer(&self, message: &ShellMessage) -> io::Result<()> {
        let mut input = self.input.lock().unwrap_or_else(PoisonError::into_inner);
        let Some(input) = input.as_mut() else {
            return Err(io::Error::new(
                io::ErrorKind::BrokenPipe,
                "the server is stopped",
            ));
        };
        writeln!(input, "{}", channel::write(message))?;
        input.flush()
    }

    // Closing standard input asks the server to stop. A server that does not
    // stop in time is killed.
    pub fn stop(&self) {
        drop(
            self.input
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .take(),
        );
        let Some(mut process) = self
            .process
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .take()
        else {
            return;
        };
        if wait_for_exit(&mut process, STOP_WAIT).is_none() {
            eprintln!("The server did not stop within {STOP_WAIT:?}, so it is killed.");
            if let Err(error) = process.kill().and_then(|()| process.wait().map(drop)) {
                eprintln!("The server could not be killed: {error}");
            }
        }
    }

    fn exit_status(&self) -> Option<ExitStatus> {
        let mut process = self.process.lock().unwrap_or_else(PoisonError::into_inner);
        wait_for_exit(process.as_mut()?, STOP_WAIT)
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        self.stop();
    }
}

// Next to the shell, unless JOBMANAGER_SERVER_PATH names another one, as a
// development build does.
pub fn path(configured: Option<OsString>) -> Result<PathBuf, Failure> {
    if let Some(configured) = configured.filter(|configured| !configured.is_empty()) {
        return Ok(PathBuf::from(configured));
    }
    let shell = std::env::current_exe().map_err(Failure::ServerNotFound)?;
    let folder = shell.parent().ok_or_else(|| {
        Failure::ServerNotFound(io::Error::new(
            io::ErrorKind::NotFound,
            format!("{} has no folder", shell.display()),
        ))
    })?;
    Ok(folder.join(format!("{SERVER_NAME}{}", std::env::consts::EXE_SUFFIX)))
}

fn read_messages(output: impl BufRead, events: &Sender<ServerEvent>) {
    for line in output.lines() {
        let line = match line {
            Ok(line) => line,
            Err(error) => {
                eprintln!("The output of the server could not be read: {error}");
                break;
            }
        };
        match channel::read(&line) {
            Some(message) => {
                if events.send(ServerEvent::Message(message)).is_err() {
                    return;
                }
            }
            None => eprintln!("The server wrote a line that is no message: {line}"),
        }
    }
    // The receiver is gone only when the shell has ended.
    let _ = events.send(ServerEvent::Ended);
}

fn wait_for_ready(events: &Receiver<ServerEvent>, wait: Duration) -> Result<Ready, Failure> {
    let deadline = Instant::now() + wait;
    loop {
        let left = deadline.saturating_duration_since(Instant::now());
        match events.recv_timeout(left) {
            Ok(ServerEvent::Message(ServerMessage::Ready {
                url,
                web_view_directory,
                theme,
                window_key,
            })) => {
                let url = Url::parse(&url).map_err(|_| Failure::ServerAddress(url))?;
                return Ok(Ready {
                    url,
                    web_view_directory,
                    theme,
                    window_key,
                });
            }
            Ok(ServerEvent::Message(ServerMessage::Failed { message })) => {
                return Err(Failure::ServerRefused(message));
            }
            Ok(ServerEvent::Message(message)) => {
                eprintln!("The server sent {message:?} before it was ready. It is ignored.");
            }
            Ok(ServerEvent::Ended) | Err(RecvTimeoutError::Disconnected) => {
                return Err(Failure::ServerEnded(None));
            }
            Err(RecvTimeoutError::Timeout) => return Err(Failure::ServerSilent(wait)),
        }
    }
}

fn wait_for_exit(process: &mut Child, wait: Duration) -> Option<ExitStatus> {
    let deadline = Instant::now() + wait;
    loop {
        match process.try_wait() {
            Ok(Some(status)) => return Some(status),
            Ok(None) if Instant::now() < deadline => thread::sleep(EXIT_POLL),
            Ok(None) => return None,
            Err(error) => {
                eprintln!("The state of the server could not be read: {error}");
                return None;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use std::io::Cursor;

    use super::*;

    fn events_of(output: &str) -> Receiver<ServerEvent> {
        let (events, received) = mpsc::channel();
        read_messages(Cursor::new(output.to_owned()), &events);
        received
    }

    #[test]
    fn wait_for_ready_after_log_lines_gives_the_ready_message() {
        let events = events_of(concat!(
            "info: Now listening\n",
            r#"{"type":"ready","url":"http://127.0.0.1:47890/","webViewDirectory":"/d/WebView","theme":"dark","windowKey":"0A1B2C"}"#,
            "\n",
        ));

        let ready = wait_for_ready(&events, Duration::from_secs(1)).expect("the server is ready");

        assert_eq!(ready.url.as_str(), "http://127.0.0.1:47890/");
        assert_eq!(ready.web_view_directory, PathBuf::from("/d/WebView"));
        assert_eq!(ready.theme.as_deref(), Some("dark"));
        assert_eq!(ready.window_key, "0A1B2C");
    }

    #[test]
    fn wait_for_ready_of_a_server_that_refuses_gives_its_message() {
        let events = events_of("{\"type\":\"failed\",\"message\":\"Port 47890 is held.\"}\n");

        let failure = wait_for_ready(&events, Duration::from_secs(1)).err();

        assert!(
            matches!(failure, Some(Failure::ServerRefused(message)) if message == "Port 47890 is held.")
        );
    }

    #[test]
    fn wait_for_ready_of_a_server_that_ends_early_reports_the_end() {
        let events = events_of("{\"type\":\"show\"}\n");

        let failure = wait_for_ready(&events, Duration::from_secs(1)).err();

        assert!(matches!(failure, Some(Failure::ServerEnded(None))));
    }

    #[test]
    fn wait_for_ready_of_a_silent_server_gives_up_after_the_wait() {
        let (_events, received) = mpsc::channel();

        let failure = wait_for_ready(&received, Duration::from_millis(50)).err();

        assert!(matches!(failure, Some(Failure::ServerSilent(_))));
    }

    #[test]
    fn wait_for_ready_with_an_address_that_is_no_url_fails() {
        let events = events_of(
            "{\"type\":\"ready\",\"url\":\"no url\",\"webViewDirectory\":\"w\",\"theme\":null,\"windowKey\":\"k\"}\n",
        );

        let failure = wait_for_ready(&events, Duration::from_secs(1)).err();

        assert!(matches!(failure, Some(Failure::ServerAddress(url)) if url == "no url"));
    }

    #[test]
    fn read_messages_ends_with_the_end_of_the_output() {
        let events =
            events_of("{\"type\":\"show\"}\n{\"type\":\"theme\",\"id\":3,\"theme\":null}\n");

        assert!(matches!(
            events.recv(),
            Ok(ServerEvent::Message(ServerMessage::Show))
        ));
        assert!(matches!(
            events.recv(),
            Ok(ServerEvent::Message(ServerMessage::Theme {
                id: 3,
                theme: None
            }))
        ));
        assert!(matches!(events.recv(), Ok(ServerEvent::Ended)));
    }

    #[test]
    fn path_configured_wins() {
        let path = path(Some(OsString::from("/opt/server/JobManager.Server")));

        assert!(matches!(path, Ok(path) if path == Path::new("/opt/server/JobManager.Server")));
    }

    #[test]
    fn path_unset_or_empty_is_next_to_the_shell() {
        let shell = std::env::current_exe().expect("the test knows its program");
        let expected = shell
            .parent()
            .expect("a program lies in a folder")
            .join(format!("JobManager.Server{}", std::env::consts::EXE_SUFFIX));

        for configured in [None, Some(OsString::new())] {
            assert!(matches!(path(configured), Ok(ref path) if *path == expected));
        }
    }

    #[cfg(unix)]
    #[test]
    fn stop_closes_the_input_and_the_server_ends() {
        let (server, events) = Server::start(&script("cat-input", "exec cat")).expect("starts");
        server
            .answer(&ShellMessage::SystemDark {
                id: None,
                value: Some(true),
            })
            .expect("the server reads");
        let started = Instant::now();

        server.stop();

        assert!(started.elapsed() < STOP_WAIT);
        assert!(matches!(events.recv(), Ok(ServerEvent::Ended)));
        assert!(
            server
                .answer(&ShellMessage::SystemDark {
                    id: None,
                    value: None,
                })
                .is_err()
        );
    }

    #[cfg(unix)]
    #[test]
    fn stop_kills_a_server_that_ignores_the_end_of_its_input() {
        let (server, events) =
            Server::start(&script("ignore-input", "exec sleep 60")).expect("starts");
        let started = Instant::now();

        server.stop();

        assert!(started.elapsed() >= STOP_WAIT);
        assert!(started.elapsed() < STOP_WAIT + Duration::from_secs(2));
        assert!(matches!(events.recv(), Ok(ServerEvent::Ended)));
    }

    #[cfg(unix)]
    fn script(name: &str, body: &str) -> PathBuf {
        use std::os::unix::fs::PermissionsExt;

        let folder =
            std::env::temp_dir().join(format!("job-manager-shell-tests-{}", std::process::id()));
        std::fs::create_dir_all(&folder).expect("the test folder can be created");
        let path = folder.join(name);
        std::fs::write(&path, format!("#!/bin/sh\n{body}\n")).expect("the script is written");
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755))
            .expect("the script can be made executable");
        path
    }

    #[test]
    fn start_of_a_missing_server_names_the_path() {
        let failure = Server::start(Path::new("/no/such/JobManager.Server")).err();

        assert!(matches!(
            failure,
            Some(Failure::ServerNotStarted { path, .. }) if path == Path::new("/no/such/JobManager.Server")
        ));
    }
}
