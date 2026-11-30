const TITLE: &str = "Job Manager";

// Without a display the message stays on standard error, where the caller
// writes it.
#[cfg(target_os = "linux")]
pub fn show_error(message: &str) {
    use gtk::prelude::*;

    if let Err(error) = gtk::init() {
        eprintln!("The message could not be shown: {error}");
        return;
    }
    let dialog = gtk::MessageDialog::new(
        None::<&gtk::Window>,
        gtk::DialogFlags::MODAL,
        gtk::MessageType::Error,
        gtk::ButtonsType::Ok,
        message,
    );
    dialog.set_title(TITLE);
    dialog.set_position(gtk::WindowPosition::Center);
    dialog.run();
    // SAFETY: the dialog is a top-level window that nothing else holds.
    unsafe { dialog.destroy() };
}

#[cfg(windows)]
pub fn show_error(message: &str) {
    use windows::Win32::UI::WindowsAndMessaging::{MB_ICONERROR, MB_OK, MessageBoxW};
    use windows::core::HSTRING;

    // SAFETY: both texts are wide strings that live until the box is closed.
    unsafe {
        MessageBoxW(
            None,
            &HSTRING::from(message),
            &HSTRING::from(TITLE),
            MB_OK | MB_ICONERROR,
        );
    }
}

#[cfg(not(any(target_os = "linux", windows)))]
pub fn show_error(_message: &str) {}
