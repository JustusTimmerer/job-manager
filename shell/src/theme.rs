use tauri::WebviewWindow;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ThemeSetting {
    System,
    Light,
    Dark,
}

impl ThemeSetting {
    // The rule of the UI (`frontend/src/features/settings/logic/theme.ts`).
    pub fn from_setting(value: Option<&str>) -> Self {
        match value {
            Some("light") => Self::Light,
            Some("dark") => Self::Dark,
            _ => Self::System,
        }
    }
}

// Applies the theme of the app to what the page cannot style itself: on Linux
// the GTK theme of the process, on Windows the title bar.
#[derive(Default)]
pub struct WindowTheme {
    setting: Option<ThemeSetting>,
    #[cfg(target_os = "linux")]
    gtk: gtk_theme::GtkTheme,
}

impl WindowTheme {
    // Runs on the main thread, before the window exists. Returns whether the
    // system theme is dark, where the shell hides it from the page.
    pub fn apply_to_process(&mut self, setting: ThemeSetting) -> Option<bool> {
        self.setting = Some(setting);
        #[cfg(target_os = "linux")]
        {
            self.gtk.apply(setting);
            self.gtk.system_dark()
        }
        #[cfg(not(target_os = "linux"))]
        None
    }

    pub fn apply_to_window(&self, window: &WebviewWindow) {
        #[cfg(windows)]
        if let Some(setting) = self.setting {
            title_bar::apply(window, setting);
        }
        #[cfg(not(windows))]
        let _ = window;
    }
}

#[cfg(target_os = "linux")]
mod gtk_theme {
    use gtk::prelude::*;

    use super::ThemeSetting;

    const THEME_NAME: &str = "gtk-theme-name";
    const PREFER_DARK: &str = "gtk-application-prefer-dark-theme";

    #[derive(Clone, Debug, PartialEq, Eq)]
    pub struct GtkThemeSettings {
        pub theme_name: String,
        pub prefer_dark: bool,
    }

    impl GtkThemeSettings {
        fn adwaita(prefer_dark: bool) -> Self {
            Self {
                theme_name: "Adwaita".to_owned(),
                prefer_dark,
            }
        }

        // The rule of WebKitGTK for a dark page.
        pub fn is_dark(&self) -> bool {
            self.prefer_dark
                || self.theme_name.ends_with("-dark")
                || self.theme_name.ends_with("-Dark")
                || self.theme_name.ends_with(":dark")
        }
    }

    #[derive(Debug, PartialEq, Eq)]
    pub enum GtkThemeStep {
        Keep,
        Write(GtkThemeSettings),
        FollowDesktop,
    }

    // WebKitGTK draws the list of a select as a GTK menu with the GTK theme of
    // the process, not with the CSS of the page. GTK keeps a value that the
    // app wrote and stops following the desktop for it, and a reset follows
    // the desktop again. A GTK_THEME of the user wins over every setting, so
    // the app changes nothing then.
    pub fn step_for(
        setting: ThemeSetting,
        user_gtk_theme: Option<&str>,
        written: Option<&GtkThemeSettings>,
    ) -> GtkThemeStep {
        if user_gtk_theme.is_some_and(|theme| !theme.is_empty()) {
            return GtkThemeStep::Keep;
        }
        let wanted = match setting {
            ThemeSetting::Light => GtkThemeSettings::adwaita(false),
            ThemeSetting::Dark => GtkThemeSettings::adwaita(true),
            ThemeSetting::System if written.is_some() => return GtkThemeStep::FollowDesktop,
            ThemeSetting::System => return GtkThemeStep::Keep,
        };
        if written == Some(&wanted) {
            GtkThemeStep::Keep
        } else {
            GtkThemeStep::Write(wanted)
        }
    }

    // While the app holds a GTK theme of its own, the page sees that theme
    // and not the desktop theme. The desktop theme from before the first
    // write stays until the app follows the desktop again.
    #[derive(Default)]
    pub struct GtkTheme {
        written: Option<GtkThemeSettings>,
        desktop_before_write: Option<GtkThemeSettings>,
    }

    impl GtkTheme {
        pub fn system_dark(&self) -> Option<bool> {
            self.desktop_before_write
                .as_ref()
                .map(GtkThemeSettings::is_dark)
        }

        pub fn apply(&mut self, setting: ThemeSetting) {
            let Some(settings) = gtk::Settings::default() else {
                eprintln!("GTK has no settings, so the lists keep the desktop theme.");
                return;
            };
            let user_gtk_theme = std::env::var("GTK_THEME").ok();
            match step_for(setting, user_gtk_theme.as_deref(), self.written.as_ref()) {
                GtkThemeStep::Keep => {}
                GtkThemeStep::Write(wanted) => {
                    self.desktop_before_write
                        .get_or_insert_with(|| GtkThemeSettings {
                            theme_name: settings
                                .gtk_theme_name()
                                .map(|name| name.to_string())
                                .unwrap_or_default(),
                            prefer_dark: settings.is_gtk_application_prefer_dark_theme(),
                        });
                    settings.set_gtk_theme_name(Some(&wanted.theme_name));
                    settings.set_gtk_application_prefer_dark_theme(wanted.prefer_dark);
                    self.written = Some(wanted);
                }
                GtkThemeStep::FollowDesktop => {
                    settings.reset_property(THEME_NAME);
                    settings.reset_property(PREFER_DARK);
                    self.written = None;
                    self.desktop_before_write = None;
                }
            }
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        fn light() -> GtkThemeSettings {
            GtkThemeSettings::adwaita(false)
        }

        fn dark() -> GtkThemeSettings {
            GtkThemeSettings::adwaita(true)
        }

        #[test]
        fn step_for_light_and_nothing_written_writes_light_adwaita() {
            assert_eq!(
                step_for(ThemeSetting::Light, None, None),
                GtkThemeStep::Write(light())
            );
        }

        #[test]
        fn step_for_dark_and_nothing_written_writes_dark_adwaita() {
            assert_eq!(
                step_for(ThemeSetting::Dark, None, None),
                GtkThemeStep::Write(dark())
            );
        }

        #[test]
        fn step_for_dark_after_light_writes_dark_adwaita() {
            assert_eq!(
                step_for(ThemeSetting::Dark, None, Some(&light())),
                GtkThemeStep::Write(dark())
            );
        }

        #[test]
        fn step_for_the_theme_written_before_keeps() {
            assert_eq!(
                step_for(ThemeSetting::Light, None, Some(&light())),
                GtkThemeStep::Keep
            );
        }

        #[test]
        fn step_for_system_and_nothing_written_keeps() {
            assert_eq!(
                step_for(ThemeSetting::System, None, None),
                GtkThemeStep::Keep
            );
        }

        #[test]
        fn step_for_system_after_a_write_follows_the_desktop() {
            assert_eq!(
                step_for(ThemeSetting::System, None, Some(&dark())),
                GtkThemeStep::FollowDesktop
            );
        }

        #[test]
        fn step_for_a_gtk_theme_of_the_user_keeps() {
            for (setting, written) in [
                (ThemeSetting::Light, None),
                (ThemeSetting::Dark, None),
                (ThemeSetting::System, Some(light())),
            ] {
                assert_eq!(
                    step_for(setting, Some("Adwaita:dark"), written.as_ref()),
                    GtkThemeStep::Keep,
                    "{setting:?}"
                );
            }
        }

        #[test]
        fn step_for_an_empty_gtk_theme_counts_as_not_set() {
            assert_eq!(
                step_for(ThemeSetting::Light, Some(""), None),
                GtkThemeStep::Write(light())
            );
        }

        #[test]
        fn is_dark_follows_the_rule_of_webkit() {
            for (theme_name, prefer_dark, expected) in [
                ("Adwaita", true, true),
                ("Adwaita-dark", false, true),
                ("Breeze-Dark", false, true),
                ("Adwaita:dark", false, true),
                ("Adwaita", false, false),
                ("Breeze", false, false),
                ("Darkness", false, false),
            ] {
                let desktop = GtkThemeSettings {
                    theme_name: theme_name.to_owned(),
                    prefer_dark,
                };
                assert_eq!(desktop.is_dark(), expected, "{theme_name} {prefer_dark}");
            }
        }
    }
}

#[cfg(windows)]
mod title_bar {
    use std::ffi::c_void;

    use tauri::{Theme, WebviewWindow};
    use windows::Win32::Foundation::{COLORREF, HWND};
    use windows::Win32::Graphics::Dwm::{
        DWMWA_CAPTION_COLOR, DWMWA_COLOR_DEFAULT, DWMWA_USE_IMMERSIVE_DARK_MODE,
        DWMWINDOWATTRIBUTE, DwmSetWindowAttribute,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SetWindowPos,
    };

    use windows::core::BOOL;

    use super::ThemeSetting;

    // DWMWA_USE_IMMERSIVE_DARK_MODE before Windows 10 20H1.
    const IMMERSIVE_DARK_MODE_BEFORE_20H1: DWMWINDOWATTRIBUTE = DWMWINDOWATTRIBUTE(19);
    // --surface under :root[data-theme='dark'] in frontend/src/app/global.css,
    // as 0x00BBGGRR.
    const DARK_SURFACE: COLORREF = COLORREF(0x0026_1F1C);

    // Without a theme of its own, Tauri follows the system theme in the title
    // bar and in the page. Windows 11 matches the caption to the top bar of
    // the UI. Windows 10 ignores the caption color.
    pub fn apply(window: &WebviewWindow, setting: ThemeSetting) {
        let dark = match setting {
            ThemeSetting::Dark => true,
            ThemeSetting::Light => false,
            ThemeSetting::System => matches!(window.theme(), Ok(Theme::Dark)),
        };
        let window_handle = match window.hwnd() {
            Ok(window_handle) => window_handle,
            Err(error) => {
                eprintln!("The title bar keeps its theme: {error}");
                return;
            }
        };
        if let Err(error) = set_title_bar(window_handle, dark) {
            eprintln!("The title bar keeps its theme: {error}");
        }
    }

    fn set_title_bar(window: HWND, dark: bool) -> windows::core::Result<()> {
        let use_dark_mode = BOOL::from(dark);
        let caption_color = if dark {
            DARK_SURFACE
        } else {
            COLORREF(DWMWA_COLOR_DEFAULT)
        };
        // SAFETY: the window handle belongs to a window of this process that
        // is open while its events run, and each value points to a local of
        // the size that is passed with it.
        unsafe {
            if set_attribute(window, DWMWA_USE_IMMERSIVE_DARK_MODE, &use_dark_mode).is_err() {
                set_attribute(window, IMMERSIVE_DARK_MODE_BEFORE_20H1, &use_dark_mode)?;
            }
            // Windows 10 refuses the attribute, and its title bar keeps the
            // default color.
            let _ = set_attribute(window, DWMWA_CAPTION_COLOR, &caption_color);
            SetWindowPos(
                window,
                None,
                0,
                0,
                0,
                0,
                SWP_NOSIZE | SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
            )
        }
    }

    // SAFETY: the caller passes a valid window handle.
    unsafe fn set_attribute<T>(
        window: HWND,
        attribute: DWMWINDOWATTRIBUTE,
        value: &T,
    ) -> windows::core::Result<()> {
        let size = u32::try_from(size_of::<T>()).expect("an attribute value is a few bytes");
        // SAFETY: value points to a T of the passed size, which DWM only
        // reads during the call.
        unsafe {
            DwmSetWindowAttribute(
                window,
                attribute,
                std::ptr::from_ref(value).cast::<c_void>(),
                size,
            )
        }
    }
}
