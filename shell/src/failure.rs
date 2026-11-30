use std::fmt;
use std::io;
use std::path::PathBuf;
use std::process::ExitStatus;
use std::time::Duration;

#[derive(Debug)]
pub enum Failure {
    InstanceLock { path: PathBuf, error: io::Error },
    RunningInstanceSilent,
    ServerNotFound(io::Error),
    ServerNotStarted { path: PathBuf, error: io::Error },
    ServerRefused(String),
    ServerEnded(Option<ExitStatus>),
    ServerSilent(Duration),
    ServerAddress(String),
    Window(tauri::Error),
}

impl Failure {
    pub fn user_message(&self) -> String {
        match self {
            Self::RunningInstanceSilent => "Job Manager is already running, but it does not \
                answer. Wait a moment and start it again. If it still does not answer, end the \
                JobManager process and start it again."
                .to_owned(),
            Self::ServerRefused(message) => message.clone(),
            Self::Window(error) => format!(
                "Job Manager could not open its window.{}\n\n{error}",
                WINDOW_HELP
            ),
            _ => format!("Job Manager could not start.\n\n{self}"),
        }
    }
}

#[cfg(windows)]
const WINDOW_HELP: &str = " Install the Microsoft Edge WebView2 Runtime.";
#[cfg(not(windows))]
const WINDOW_HELP: &str = "";

impl fmt::Display for Failure {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InstanceLock { path, error } => write!(
                formatter,
                "The lock file {} that keeps Job Manager to one instance could not be \
                 used: {error}",
                path.display()
            ),
            Self::RunningInstanceSilent => {
                write!(formatter, "The running instance does not answer.")
            }
            Self::ServerNotFound(error) => {
                write!(
                    formatter,
                    "The folder of the program could not be found: {error}"
                )
            }
            Self::ServerNotStarted { path, error } => {
                write!(
                    formatter,
                    "The server {} did not start: {error}",
                    path.display()
                )
            }
            Self::ServerRefused(message) => write!(formatter, "{message}"),
            Self::ServerEnded(Some(status)) => {
                write!(
                    formatter,
                    "The server ended before it was ready ({status})."
                )
            }
            Self::ServerEnded(None) => write!(formatter, "The server ended before it was ready."),
            Self::ServerSilent(wait) => write!(
                formatter,
                "The server was not ready within {} seconds.",
                wait.as_secs()
            ),
            Self::ServerAddress(url) => {
                write!(
                    formatter,
                    "The server named an address that is no URL: {url}"
                )
            }
            Self::Window(error) => write!(formatter, "The window could not be opened: {error}"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn user_message_of_a_refusal_is_the_message_of_the_server() {
        let failure = Failure::ServerRefused("Another account uses port 47890.".to_owned());

        assert_eq!(failure.user_message(), "Another account uses port 47890.");
    }

    #[test]
    fn user_message_of_a_silent_instance_says_what_to_do() {
        let message = Failure::RunningInstanceSilent.user_message();

        assert!(message.starts_with("Job Manager is already running, but it does not answer."));
        assert!(message.contains("end the JobManager process"));
    }

    #[test]
    fn user_message_of_a_server_that_did_not_start_names_the_cause() {
        let failure = Failure::ServerSilent(Duration::from_secs(120));

        assert_eq!(
            failure.user_message(),
            "Job Manager could not start.\n\nThe server was not ready within 120 seconds."
        );
    }
}
