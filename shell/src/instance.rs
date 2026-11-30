use std::ffi::OsStr;
use std::fs::{File, OpenOptions, TryLockError};
use std::io::{self, BufRead, BufReader, ErrorKind, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant};

use crate::failure::Failure;

// The extension and the add-ins have this port built in (README "Change the
// port").
const DEFAULT_PORT: u16 = 47811;
const STARTING_INSTANCE_WAIT: Duration = Duration::from_secs(10);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(3);
const RETRY_PAUSE: Duration = Duration::from_millis(500);

pub enum Instance {
    First(InstanceLock),
    Running,
}

// The system releases the lock when the process ends, however it ends.
pub struct InstanceLock {
    _file: File,
}

// One instance per user and port. A value that is no port gets no lock: the
// server refuses it and says why.
pub fn configured_port(value: Option<&OsStr>) -> Option<u16> {
    let Some(value) = value else {
        return Some(DEFAULT_PORT);
    };
    let digits = value.to_str()?;
    if digits.is_empty() || !digits.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    digits.parse::<u16>().ok().filter(|port| *port != 0)
}

pub fn claim(port: u16) -> Result<Instance, Failure> {
    let path = lock_path(
        port,
        std::env::var_os("XDG_RUNTIME_DIR"),
        std::env::var_os(if cfg!(windows) { "USERNAME" } else { "USER" }),
    );
    claim_at(&path).map_err(|error| Failure::InstanceLock { path, error })
}

fn claim_at(path: &Path) -> io::Result<Instance> {
    let file = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(path)?;
    match file.try_lock() {
        Ok(()) => Ok(Instance::First(InstanceLock { _file: file })),
        Err(TryLockError::WouldBlock) => Ok(Instance::Running),
        Err(TryLockError::Error(error)) => Err(error),
    }
}

// The runtime folder of the session belongs to the user. Without one, the
// temporary folder can be shared by all users, so the name holds the user.
fn lock_path(
    port: u16,
    runtime_folder: Option<std::ffi::OsString>,
    user: Option<std::ffi::OsString>,
) -> PathBuf {
    let folder = runtime_folder
        .map(PathBuf::from)
        .filter(|folder| cfg!(unix) && folder.is_absolute())
        .unwrap_or_else(std::env::temp_dir);
    let user: String = user
        .map(|user| user.to_string_lossy().into_owned())
        .unwrap_or_default()
        .chars()
        .filter(|character| character.is_ascii_alphanumeric() || "-_.".contains(*character))
        .collect();
    folder.join(format!("JobManager-{user}-{port}.lock"))
}

// The first instance refuses connections until its server has migrated the
// database, which can take seconds for a large backup.
pub fn ask_running_instance_to_show(port: u16) -> bool {
    ask_to_show(port, STARTING_INSTANCE_WAIT)
}

fn ask_to_show(port: u16, starting_wait: Duration) -> bool {
    let started = Instant::now();
    loop {
        match post_show(port) {
            Ok(status) => return (200..300).contains(&status),
            Err(error)
                if error.kind() == ErrorKind::ConnectionRefused
                    && started.elapsed() < starting_wait =>
            {
                thread::sleep(RETRY_PAUSE);
            }
            Err(error) => {
                eprintln!("The running instance did not answer: {error}");
                return false;
            }
        }
    }
}

fn post_show(port: u16) -> io::Result<u16> {
    let address = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    let mut connection = TcpStream::connect_timeout(&address, REQUEST_TIMEOUT)?;
    connection.set_read_timeout(Some(REQUEST_TIMEOUT))?;
    connection.set_write_timeout(Some(REQUEST_TIMEOUT))?;
    write!(
        connection,
        "POST /api/window/show HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n\
         Content-Length: 0\r\nConnection: close\r\n\r\n"
    )?;
    let mut status_line = String::new();
    BufReader::new(connection).read_line(&mut status_line)?;
    status_code(&status_line).ok_or_else(|| {
        io::Error::new(
            ErrorKind::InvalidData,
            format!("no HTTP answer: {status_line:?}"),
        )
    })
}

fn status_code(status_line: &str) -> Option<u16> {
    let mut parts = status_line.split_ascii_whitespace();
    parts
        .next()
        .filter(|version| version.starts_with("HTTP/"))?;
    parts.next()?.parse().ok()
}

#[cfg(test)]
mod tests {
    use std::ffi::OsString;
    use std::io::Read;
    use std::net::TcpListener;

    use super::*;

    #[test]
    fn configured_port_unset_is_the_port_of_the_real_app() {
        assert_eq!(configured_port(None), Some(47811));
    }

    #[test]
    fn configured_port_reads_the_ports_the_server_accepts() {
        for (value, port) in [
            ("1", 1),
            ("47890", 47890),
            ("65535", 65535),
            ("047890", 47890),
        ] {
            assert_eq!(
                configured_port(Some(OsStr::new(value))),
                Some(port),
                "{value}"
            );
        }
    }

    #[test]
    fn configured_port_refuses_what_is_no_port() {
        for value in [
            "",
            " 47890",
            "+47890",
            "-1",
            "0",
            "65536",
            "4789O",
            "99999999999999999999",
        ] {
            assert_eq!(configured_port(Some(OsStr::new(value))), None, "{value:?}");
        }
    }

    #[test]
    fn claim_at_a_held_lock_finds_the_running_instance() {
        let path = test_folder("held").join("instance.lock");

        let first = claim_at(&path).expect("the lock file can be created");
        let second = claim_at(&path).expect("the lock file can be opened");

        assert!(matches!(first, Instance::First(_)));
        assert!(matches!(second, Instance::Running));
    }

    #[test]
    fn claim_at_a_released_lock_is_the_first_instance() {
        let path = test_folder("released").join("instance.lock");
        drop(claim_at(&path).expect("the lock file can be created"));

        let again = claim_at(&path).expect("the lock file can be opened");

        assert!(matches!(again, Instance::First(_)));
    }

    #[test]
    fn claim_at_a_missing_folder_fails() {
        let path = test_folder("missing")
            .join("no-folder")
            .join("instance.lock");

        assert!(claim_at(&path).is_err());
    }

    #[test]
    fn lock_path_holds_user_and_port() {
        let path = lock_path(47890, None, Some(OsString::from("anna")));

        assert_eq!(
            path,
            std::env::temp_dir().join("JobManager-anna-47890.lock")
        );
    }

    #[test]
    fn lock_path_keeps_only_safe_characters_of_the_user() {
        let path = lock_path(47890, None, Some(OsString::from("../an na")));

        assert_eq!(
            path.file_name(),
            Some(OsStr::new("JobManager-..anna-47890.lock"))
        );
        assert_eq!(path.parent(), Some(std::env::temp_dir().as_path()));
    }

    #[cfg(unix)]
    #[test]
    fn lock_path_prefers_the_runtime_folder_of_the_session() {
        let path = lock_path(47890, Some(OsString::from("/run/user/1000")), None);

        assert_eq!(path, PathBuf::from("/run/user/1000/JobManager--47890.lock"));
    }

    #[test]
    fn lock_path_ignores_a_relative_runtime_folder() {
        let path = lock_path(47890, Some(OsString::from("relative")), None);

        assert_eq!(path.parent(), Some(std::env::temp_dir().as_path()));
    }

    #[test]
    fn ask_to_show_an_instance_that_shows_succeeds() {
        let (port, request) = answer_once("HTTP/1.1 204 No Content\r\n\r\n");

        assert!(ask_to_show(port, Duration::ZERO));
        let request = request.join().expect("the test server ends");
        assert!(
            request.starts_with("POST /api/window/show HTTP/1.1\r\n"),
            "{request}"
        );
    }

    #[test]
    fn ask_to_show_an_instance_that_refuses_fails() {
        let (port, _request) = answer_once("HTTP/1.1 403 Forbidden\r\n\r\n");

        assert!(!ask_to_show(port, Duration::ZERO));
    }

    #[test]
    fn ask_to_show_without_an_instance_fails_after_the_wait() {
        let port = free_port();
        let started = Instant::now();

        assert!(!ask_to_show(port, Duration::from_millis(600)));
        assert!(started.elapsed() >= Duration::from_millis(600));
    }

    #[test]
    fn status_code_reads_only_http_status_lines() {
        assert_eq!(status_code("HTTP/1.1 204 No Content\r\n"), Some(204));
        assert_eq!(status_code("HTTP/1.0 500\r\n"), Some(500));
        assert_eq!(status_code("SSH-2.0-OpenSSH\r\n"), None);
        assert_eq!(status_code(""), None);
    }

    fn answer_once(answer: &'static str) -> (u16, thread::JoinHandle<String>) {
        let listener =
            TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).expect("a free port can be bound");
        let port = listener
            .local_addr()
            .expect("a bound port has an address")
            .port();
        let request = thread::spawn(move || {
            let (mut connection, _) = listener.accept().expect("the client connects");
            let mut received = [0; 1024];
            let length = connection.read(&mut received).expect("the client sends");
            connection
                .write_all(answer.as_bytes())
                .expect("the client reads");
            String::from_utf8_lossy(&received[..length]).into_owned()
        });
        (port, request)
    }

    fn free_port() -> u16 {
        TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
            .and_then(|listener| listener.local_addr())
            .expect("a free port can be bound")
            .port()
    }

    fn test_folder(name: &str) -> PathBuf {
        let folder = std::env::temp_dir()
            .join(format!("job-manager-shell-tests-{}", std::process::id()))
            .join(name);
        std::fs::create_dir_all(&folder).expect("the test folder can be created");
        folder
    }
}
