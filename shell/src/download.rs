use std::path::{Path, PathBuf};

use tauri::Window;

const TITLE: &str = "Save As";

// A download of the page, for example an exported database, asks where to
// save it. The webview proposes the download folder and the file name of the
// page. A closed dialog cancels the download.
pub fn choose_destination(window: &Window, destination: &mut PathBuf) -> bool {
    let (folder, file_name) = proposal(destination);
    match ask(window, folder, &file_name) {
        Some(chosen) => {
            *destination = chosen;
            true
        }
        None => false,
    }
}

fn proposal(destination: &Path) -> (Option<&Path>, String) {
    let folder = destination
        .parent()
        .filter(|folder| !folder.as_os_str().is_empty());
    let file_name = destination
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_default();
    (folder, file_name)
}

// The dialog asks before it replaces a file. WebKitGTK refuses to replace a
// file unless the download allows it, so the window allows it for every
// download, and the dialog has asked by then.
#[cfg(target_os = "linux")]
fn ask(window: &Window, folder: Option<&Path>, file_name: &str) -> Option<PathBuf> {
    use gtk::prelude::*;

    let parent = window
        .gtk_window()
        .map_err(|error| eprintln!("The dialog opens without its window: {error}"))
        .ok();
    let dialog = gtk::FileChooserDialog::with_buttons(
        Some(TITLE),
        parent.as_ref(),
        gtk::FileChooserAction::Save,
        &[
            ("_Cancel", gtk::ResponseType::Cancel),
            ("_Save", gtk::ResponseType::Accept),
        ],
    );
    dialog.set_do_overwrite_confirmation(true);
    if let Some(folder) = folder {
        dialog.set_current_folder(folder);
    }
    dialog.set_current_name(file_name);
    let chosen = (dialog.run() == gtk::ResponseType::Accept)
        .then(|| dialog.filename())
        .flatten();
    // SAFETY: the dialog is a top-level window that nothing else holds.
    unsafe { dialog.destroy() };
    chosen
}

#[cfg(target_os = "linux")]
pub fn allow_replacing(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    window.with_webview(|webview| {
        use webkit2gtk::{DownloadExt, WebContextExt, WebViewExt};

        match webview.inner().context() {
            Some(context) => {
                context.connect_download_started(|_, download| download.set_allow_overwrite(true));
            }
            None => eprintln!("The webview has no context, so a download cannot replace a file."),
        }
    })
}

#[cfg(windows)]
pub fn allow_replacing(_window: &tauri::WebviewWindow) -> tauri::Result<()> {
    Ok(())
}

#[cfg(windows)]
fn ask(window: &Window, folder: Option<&Path>, file_name: &str) -> Option<PathBuf> {
    use std::ffi::OsString;
    use std::os::windows::ffi::{OsStrExt, OsStringExt};

    use windows::Win32::UI::Controls::Dialogs::{
        CommDlgExtendedError, GetSaveFileNameW, OFN_EXPLORER, OFN_NOCHANGEDIR, OFN_OVERWRITEPROMPT,
        OFN_PATHMUSTEXIST, OPENFILENAMEW,
    };
    use windows::core::{PCWSTR, PWSTR};

    // Room for the longest path that Windows allows.
    const CAPACITY: usize = 32_768;

    let mut path: Vec<u16> = file_name.encode_utf16().take(CAPACITY - 1).collect();
    path.resize(CAPACITY, 0);
    let folder: Option<Vec<u16>> = folder.map(|folder| {
        folder
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    });
    let title: Vec<u16> = TITLE.encode_utf16().chain(std::iter::once(0)).collect();
    let owner = window
        .hwnd()
        .map_err(|error| eprintln!("The dialog opens without its window: {error}"))
        .ok();
    let mut dialog = OPENFILENAMEW {
        lStructSize: u32::try_from(size_of::<OPENFILENAMEW>())
            .expect("the structure has a few hundred bytes"),
        hwndOwner: owner.unwrap_or_default(),
        lpstrFile: PWSTR(path.as_mut_ptr()),
        nMaxFile: u32::try_from(CAPACITY).expect("the capacity fits into 32 bits"),
        lpstrInitialDir: folder
            .as_ref()
            .map_or(PCWSTR::null(), |folder| PCWSTR(folder.as_ptr())),
        lpstrTitle: PCWSTR(title.as_ptr()),
        Flags: OFN_EXPLORER | OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR,
        ..Default::default()
    };
    // SAFETY: the structure has its own size, and every pointer in it points
    // to a buffer of this function that outlives the call. The file buffer
    // holds nMaxFile characters and ends with zeros.
    let chosen = unsafe { GetSaveFileNameW(&mut dialog) }.as_bool();
    if !chosen {
        // SAFETY: the call has no arguments and reads the error of this thread.
        let error = unsafe { CommDlgExtendedError() };
        if error.0 != 0 {
            eprintln!("The Save As dialog failed with error {:#x}.", error.0);
        }
        return None;
    }
    let length = path.iter().position(|&unit| unit == 0).unwrap_or(CAPACITY);
    Some(PathBuf::from(OsString::from_wide(&path[..length])))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn proposal_splits_the_folder_and_the_file_name_of_the_page() {
        let destination = Path::new("/home/anna/Downloads/jobs-2026-11-30.db");

        let (folder, file_name) = proposal(destination);

        assert_eq!(folder, Some(Path::new("/home/anna/Downloads")));
        assert_eq!(file_name, "jobs-2026-11-30.db");
    }

    #[test]
    fn proposal_of_a_bare_file_name_has_no_folder() {
        let (folder, file_name) = proposal(Path::new("jobs.db"));

        assert_eq!(folder, None);
        assert_eq!(file_name, "jobs.db");
    }

    #[test]
    fn proposal_of_an_empty_path_has_neither() {
        let (folder, file_name) = proposal(Path::new(""));

        assert_eq!(folder, None);
        assert_eq!(file_name, "");
    }
}
