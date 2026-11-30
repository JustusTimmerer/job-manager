use std::path::PathBuf;

use serde::{Deserialize, Serialize};

// The server writes one JSON message per line of its standard output, and the
// shell answers on the standard input of the server
// (`src/JobManager/Desktop/WindowChannel.cs`). The answer to a theme carries
// the id of the theme. The answer at the start has none.
#[derive(Debug, PartialEq, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum ServerMessage {
    Ready {
        url: String,
        web_view_directory: PathBuf,
        theme: Option<String>,
        window_key: String,
    },
    Failed {
        message: String,
    },
    Show,
    Theme {
        id: u64,
        theme: Option<String>,
    },
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum ShellMessage {
    SystemDark {
        id: Option<u64>,
        value: Option<bool>,
    },
}

pub fn read(line: &str) -> Option<ServerMessage> {
    serde_json::from_str(line).ok()
}

pub fn write(message: &ShellMessage) -> String {
    serde_json::to_string(message).expect("a shell message has only text, flags and no maps")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn read_ready_with_theme_gives_every_field() {
        let message = read(
            r#"{"type":"ready","url":"http://127.0.0.1:47890/","webViewDirectory":"/tmp/data/WebView","theme":"dark","windowKey":"0A1B2C"}"#,
        );

        assert_eq!(
            message,
            Some(ServerMessage::Ready {
                url: "http://127.0.0.1:47890/".to_owned(),
                web_view_directory: PathBuf::from("/tmp/data/WebView"),
                theme: Some("dark".to_owned()),
                window_key: "0A1B2C".to_owned(),
            })
        );
    }

    #[test]
    fn read_ready_with_null_theme_gives_no_theme() {
        let message = read(
            r#"{"type":"ready","url":"u","webViewDirectory":"w","theme":null,"windowKey":"k"}"#,
        );

        assert!(matches!(
            message,
            Some(ServerMessage::Ready { theme: None, .. })
        ));
    }

    #[test]
    fn read_failed_keeps_the_line_breaks_of_the_message() {
        let message =
            read(r#"{"type":"failed","message":"Job Manager could not start.\n\nFull."}"#);

        assert_eq!(
            message,
            Some(ServerMessage::Failed {
                message: "Job Manager could not start.\n\nFull.".to_owned()
            })
        );
    }

    #[test]
    fn read_show_and_theme_give_their_messages() {
        assert_eq!(read(r#"{"type":"show"}"#), Some(ServerMessage::Show));
        assert_eq!(
            read(r#"{"type":"theme","id":7,"theme":"light"}"#),
            Some(ServerMessage::Theme {
                id: 7,
                theme: Some("light".to_owned())
            })
        );
    }

    #[test]
    fn read_anything_else_gives_nothing() {
        for line in [
            "",
            "info: Now listening on: http://127.0.0.1:47890",
            r#"{"type":"unknown"}"#,
            r#"{"type":"ready","url":"u"}"#,
            r#"{"type":"ready","url":"u","webViewDirectory":"w","theme":null}"#,
            r#"{"type":"failed"}"#,
            r#"{"type":"theme","theme":"dark"}"#,
            r#"{"type":"theme","id":-1,"theme":"dark"}"#,
            "[]",
        ] {
            assert_eq!(read(line), None, "{line}");
        }
    }

    #[test]
    fn write_system_dark_gives_the_line_the_server_reads() {
        assert_eq!(
            write(&ShellMessage::SystemDark {
                id: Some(7),
                value: Some(true)
            }),
            r#"{"type":"systemDark","id":7,"value":true}"#
        );
        assert_eq!(
            write(&ShellMessage::SystemDark {
                id: None,
                value: None
            }),
            r#"{"type":"systemDark","id":null,"value":null}"#
        );
    }
}
