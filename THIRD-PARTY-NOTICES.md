# Third-party notices

Job Manager is under the [PolyForm Noncommercial License 1.0.0](LICENSE). The Windows setup and the Linux package also contain the components below. Each component keeps its own license. The installers include the texts and copyright notices in the `licenses` directory. On Linux this is under `/usr/share/doc/job-manager` (inside the AppImage for a portable install).

The versions are those of the files `src/*/*.csproj`, `frontend/package-lock.json`, `shell/Cargo.lock`, and the build in the repository today.

This list holds only what ships. It leaves out analyzers, test tools, and build tools.

## .NET runtime

The setup and the Linux package contain their own .NET runtime, so you do not need to install .NET. The runtime version is the one of the .NET 10 SDK that builds the release.

| Component | Version | License | Project |
| --- | --- | --- | --- |
| .NET runtime (Microsoft.NETCore.App) | 10.0.x | MIT | https://github.com/dotnet/runtime |
| ASP.NET Core runtime (Microsoft.AspNetCore.App) | 10.0.x | MIT | https://github.com/dotnet/aspnetcore |

The runtime packages carry their own `THIRD-PARTY-NOTICES.TXT` for the code inside the runtime. The installer includes the license and third-party notices of both runtime packs under their exact package versions.

## NuGet packages in the app

| Component | Version | License | Project |
| --- | --- | --- | --- |
| Microsoft.Data.Sqlite | 11.0.0 | MIT | https://learn.microsoft.com/dotnet/standard/data/sqlite/ |
| Microsoft.Data.Sqlite.Core | 11.0.0 | MIT | https://learn.microsoft.com/dotnet/standard/data/sqlite/ |
| Microsoft.EntityFrameworkCore | 10.0.15 | MIT | https://github.com/dotnet/efcore |
| Microsoft.EntityFrameworkCore.Abstractions | 10.0.15 | MIT | https://github.com/dotnet/efcore |
| Microsoft.EntityFrameworkCore.Relational | 10.0.15 | MIT | https://github.com/dotnet/efcore |
| Microsoft.EntityFrameworkCore.Sqlite | 10.0.15 | MIT | https://github.com/dotnet/efcore |
| Microsoft.EntityFrameworkCore.Sqlite.Core | 10.0.15 | MIT | https://github.com/dotnet/efcore |
| Microsoft.Extensions.Caching.Abstractions | 10.0.15 | MIT | https://github.com/dotnet/runtime |
| Microsoft.Extensions.Caching.Memory | 10.0.15 | MIT | https://github.com/dotnet/runtime |
| Microsoft.Extensions.Configuration.Abstractions | 11.0.0 | MIT | https://github.com/dotnet/runtime |
| Microsoft.Extensions.DependencyInjection | 10.0.15 | MIT | https://github.com/dotnet/runtime |
| Microsoft.Extensions.DependencyInjection.Abstractions | 11.0.0 | MIT | https://github.com/dotnet/runtime |
| Microsoft.Extensions.DependencyModel | 10.0.15 | MIT | https://github.com/dotnet/runtime |
| Microsoft.Extensions.Logging | 10.0.15 | MIT | https://github.com/dotnet/runtime |
| Microsoft.Extensions.Logging.Abstractions | 10.0.15 | MIT | https://github.com/dotnet/runtime |
| Microsoft.Extensions.Options | 11.0.0 | MIT | https://github.com/dotnet/runtime |
| Microsoft.Extensions.Primitives | 11.0.0 | MIT | https://github.com/dotnet/runtime |
| System.Security.Cryptography.Pkcs | 10.0.13 | MIT | https://github.com/dotnet/runtime |
| Microsoft.IO.RecyclableMemoryStream | 3.0.1 | MIT | https://github.com/microsoft/Microsoft.IO.RecyclableMemoryStream |
| Microsoft.Maui.Graphics | 10.0.110 | MIT | https://github.com/dotnet/maui |
| MsgReader (reads `.msg` and `.eml` files) | 6.1.3 | MIT | https://github.com/Sicos1977/MSGReader |
| OpenMcdf (used by MsgReader) | 3.3.0 | MPL-2.0 | https://openmcdf.github.io/openmcdf/ |
| RtfPipe (used by MsgReader) | 2.0.7677.4303 | MIT (see note) | https://github.com/erdomke/RtfPipe |
| UTF.Unknown (used by MsgReader) | 2.7.0 | MPL-1.1 | https://github.com/CharsetDetector/UTF-unknown |
| SQLite (native database engine) | 3.53.4 | Public domain | https://sqlite.org/ |
| SQLitePCLRaw.bundle_e_sqlite3 | 3.0.5 | Apache-2.0 | https://github.com/ericsink/SQLitePCL.raw |
| SQLitePCLRaw.config.e_sqlite3 | 3.0.5 | Apache-2.0 | https://github.com/ericsink/SQLitePCL.raw |
| SQLitePCLRaw.core | 3.0.5 | Apache-2.0 | https://github.com/ericsink/SQLitePCL.raw |
| SQLitePCLRaw.provider.e_sqlite3 | 3.0.5 | Apache-2.0 | https://github.com/ericsink/SQLitePCL.raw |

Note on RtfPipe: its package states no license. The `LICENSE` file in its repository holds the MIT License.

## Source for MPL-covered components

The following revisions contain the source used to build the distributed components. Recipients may obtain and use their source under each component's own MPL terms.

- [OpenMcdf 3.3.0 source](https://github.com/openmcdf/openmcdf/tree/11b5d876cdebb472f1845dfa55e9e9b953aed65f) (MPL-2.0)
- [UTF.Unknown 2.7.0 source](https://github.com/CharsetDetector/UTF-unknown/tree/fd4c6fab634ef3783f8b5cb88e9ae9b2cc295ad5) (MPL-1.1)
- [option-ext 0.2.0 source](https://github.com/soc/option-ext/tree/272f22fc9ea1ac6b08f01704af52c4ac338df4e2) (MPL-2.0)

## SQLite

The `SQLite` NuGet package contains the SQLite database engine as a native library. SQLite is in the public domain. See https://sqlite.org/copyright.html.

## Rust crates in the window program

The window program is `JobManager.exe` in the Windows setup and `job-manager` on Linux. It is built with [Tauri](https://tauri.app) from the crates below. The list is the output of `cargo tree` for `shell/Cargo.lock` and the targets `x86_64-unknown-linux-gnu` and `x86_64-pc-windows-msvc`, without the crates that only run during the build. The column In names the platforms whose program contains the crate.

| Component | Version | License | Project | In |
| --- | --- | --- | --- | --- |
| aho-corasick | 1.1.5 | Unlicense OR MIT | https://github.com/BurntSushi/aho-corasick | both |
| anyhow | 1.0.105 | MIT OR Apache-2.0 | https://github.com/dtolnay/anyhow | both |
| async-channel | 2.5.0 | Apache-2.0 OR MIT | https://github.com/smol-rs/async-channel | Linux |
| atk | 0.19.0 | MIT | https://github.com/gtk-rs/gtk3-rs | Linux |
| atk-sys | 0.19.0 | MIT | https://github.com/gtk-rs/gtk3-rs | Linux |
| base64 | 0.23.1 | MIT OR Apache-2.0 | https://github.com/marshallpierce/rust-base64 | both |
| bitflags | 2.13.2 | MIT OR Apache-2.0 | https://github.com/bitflags/bitflags | both |
| bytes | 1.12.2 | MIT | https://github.com/tokio-rs/bytes | both |
| cairo-rs | 0.22.11 | MIT | https://github.com/gtk-rs/gtk-rs-core | Linux |
| cairo-sys-rs | 0.22.9 | MIT | https://github.com/gtk-rs/gtk-rs-core | Linux |
| cfb | 0.14.0 | MIT | https://github.com/mdsteele/rust-cfb | both |
| cfg-if | 1.0.5 | MIT OR Apache-2.0 | https://github.com/rust-lang/cfg-if | both |
| concurrent-queue | 2.5.0 | Apache-2.0 OR MIT | https://github.com/smol-rs/concurrent-queue | Linux |
| cookie | 0.18.3 | MIT OR Apache-2.0 | https://github.com/SergioBenitez/cookie-rs | both |
| crossbeam-channel | 0.5.17 | MIT OR Apache-2.0 | https://github.com/crossbeam-rs/crossbeam | both |
| crossbeam-utils | 0.8.23 | MIT OR Apache-2.0 | https://github.com/crossbeam-rs/crossbeam | both |
| ctor | 1.0.14 | Apache-2.0 OR MIT | https://github.com/mmastrac/linktime | both |
| deranged | 0.5.9 | MIT OR Apache-2.0 | https://github.com/jhpratt/deranged | both |
| dirs | 7.0.0 | MIT OR Apache-2.0 | https://codeberg.org/dirs/dirs-rs | both |
| dirs-sys | 0.5.0 | MIT OR Apache-2.0 | https://github.com/dirs-dev/dirs-sys-rs | both |
| dlopen2 | 0.8.2 | MIT | https://github.com/OpenByteDev/dlopen2 | Linux |
| dpi | 0.1.2 | Apache-2.0 AND MIT | https://github.com/rust-windowing/winit | both |
| dunce | 1.0.5 | CC0-1.0 OR MIT-0 OR Apache-2.0 | https://gitlab.com/kornelski/dunce | both |
| equivalent | 1.0.3 | Apache-2.0 OR MIT | https://github.com/indexmap-rs/equivalent | both |
| erased-serde | 0.4.11 | MIT OR Apache-2.0 | https://github.com/dtolnay/erased-serde | both |
| event-listener | 5.4.2 | Apache-2.0 OR MIT | https://github.com/smol-rs/event-listener | Linux |
| event-listener-strategy | 0.5.4 | Apache-2.0 OR MIT | https://github.com/smol-rs/event-listener-strategy | Linux |
| field-offset | 0.3.6 | MIT OR Apache-2.0 | https://github.com/Diggsey/rust-field-offset | Linux |
| fnv | 1.0.7 | Apache-2.0 / MIT | https://github.com/servo/rust-fnv | both |
| form_urlencoded | 1.2.3 | MIT OR Apache-2.0 | https://github.com/servo/rust-url | both |
| futures-channel | 0.3.34 | MIT OR Apache-2.0 | https://github.com/rust-lang/futures-rs | Linux |
| futures-core | 0.3.34 | MIT OR Apache-2.0 | https://github.com/rust-lang/futures-rs | Linux |
| futures-executor | 0.3.34 | MIT OR Apache-2.0 | https://github.com/rust-lang/futures-rs | Linux |
| futures-io | 0.3.34 | MIT OR Apache-2.0 | https://github.com/rust-lang/futures-rs | Linux |
| futures-task | 0.3.34 | MIT OR Apache-2.0 | https://github.com/rust-lang/futures-rs | Linux |
| futures-util | 0.3.34 | MIT OR Apache-2.0 | https://github.com/rust-lang/futures-rs | Linux |
| gdk | 0.19.0 | MIT | https://github.com/gtk-rs/gtk3-rs | Linux |
| gdk-pixbuf | 0.22.11 | MIT | https://github.com/gtk-rs/gtk-rs-core | Linux |
| gdk-pixbuf-sys | 0.22.9 | MIT | https://github.com/gtk-rs/gtk-rs-core | Linux |
| gdk-sys | 0.19.0 | MIT | https://github.com/gtk-rs/gtk3-rs | Linux |
| gdkwayland-sys | 0.19.0 | MIT | https://github.com/gtk-rs/gtk3-rs | Linux |
| gdkx11 | 0.19.0 | MIT | https://github.com/gtk-rs/gtk3-rs | Linux |
| gdkx11-sys | 0.19.0 | MIT | https://github.com/gtk-rs/gtk3-rs | Linux |
| getrandom | 0.3.4 | MIT OR Apache-2.0 | https://github.com/rust-random/getrandom | both |
| gio | 0.22.11 | MIT | https://github.com/gtk-rs/gtk-rs-core | Linux |
| gio-sys | 0.22.11 | MIT | https://github.com/gtk-rs/gtk-rs-core | Linux |
| glib | 0.22.11 | MIT | https://github.com/gtk-rs/gtk-rs-core | Linux |
| glib-sys | 0.22.11 | MIT | https://github.com/gtk-rs/gtk-rs-core | Linux |
| glob | 0.3.4 | MIT OR Apache-2.0 | https://github.com/rust-lang/glob | both |
| gobject-sys | 0.22.9 | MIT | https://github.com/gtk-rs/gtk-rs-core | Linux |
| gtk | 0.19.0 | MIT | https://github.com/gtk-rs/gtk3-rs | Linux |
| gtk-sys | 0.19.0 | MIT | https://github.com/gtk-rs/gtk3-rs | Linux |
| hashbrown | 0.17.2 | MIT OR Apache-2.0 | https://github.com/rust-lang/hashbrown | both |
| http | 1.5.0 | MIT OR Apache-2.0 | https://github.com/hyperium/http | both |
| icu_collections | 2.4.0 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| icu_locale_core | 2.4.0 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| icu_normalizer | 2.4.0 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| icu_normalizer_data | 2.4.0 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| icu_properties | 2.4.0 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| icu_properties_data | 2.4.0 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| icu_provider | 2.4.0 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| idna | 1.1.0 | MIT OR Apache-2.0 | https://github.com/servo/rust-url | both |
| idna_adapter | 1.2.2 | Apache-2.0 OR MIT | https://github.com/hsivonen/idna_adapter | both |
| indexmap | 2.14.2 | Apache-2.0 OR MIT | https://github.com/indexmap-rs/indexmap | both |
| infer | 0.22.0 | MIT | https://github.com/bojand/infer | both |
| itoa | 1.0.19 | MIT OR Apache-2.0 | https://github.com/dtolnay/itoa | both |
| javascriptcore-rs | 2.0.0 | MIT | https://github.com/tauri-apps/javascriptcore-rs | Linux |
| javascriptcore-rs-sys | 2.0.0 | MIT | https://github.com/tauri-apps/javascriptcore-rs | Linux |
| json-patch | 5.0.0 | MIT/Apache-2.0 | https://github.com/idubrov/json-patch | both |
| jsonptr | 0.8.2 | MIT OR Apache-2.0 | https://github.com/chanced/jsonptr | both |
| keyboard-types | 0.8.3 | MIT OR Apache-2.0 | https://github.com/rust-windowing/keyboard-types | both |
| libc | 0.2.191 | MIT OR Apache-2.0 | https://github.com/rust-lang/libc | both |
| litemap | 0.8.3 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| lock_api | 0.4.14 | MIT OR Apache-2.0 | https://github.com/Amanieu/parking_lot | both |
| log | 0.4.35 | MIT OR Apache-2.0 | https://github.com/rust-lang/log | both |
| memchr | 2.8.3 | Unlicense OR MIT | https://github.com/BurntSushi/memchr | both |
| memoffset | 0.9.1 | MIT | https://github.com/Gilnaa/memoffset | Linux |
| mime | 0.3.18 | MIT OR Apache-2.0 | https://github.com/hyperium/mime | both |
| muda | 0.22.0 | Apache-2.0 OR MIT | https://github.com/tauri-apps/muda | both |
| num-conv | 0.2.2 | MIT OR Apache-2.0 | https://github.com/jhpratt/num-conv | both |
| once_cell | 1.21.4 | MIT OR Apache-2.0 | https://github.com/matklad/once_cell | Linux |
| option-ext | 0.2.0 | MPL-2.0 | https://github.com/soc/option-ext.git | both |
| pango | 0.22.9 | MIT | https://github.com/gtk-rs/gtk-rs-core | Linux |
| pango-sys | 0.22.11 | MIT | https://github.com/gtk-rs/gtk-rs-core | Linux |
| parking | 2.2.1 | Apache-2.0 OR MIT | https://github.com/smol-rs/parking | Linux |
| parking_lot | 0.12.5 | MIT OR Apache-2.0 | https://github.com/Amanieu/parking_lot | both |
| parking_lot_core | 0.9.12 | MIT OR Apache-2.0 | https://github.com/Amanieu/parking_lot | both |
| percent-encoding | 2.3.2 | MIT OR Apache-2.0 | https://github.com/servo/rust-url | both |
| phf | 0.14.0 | MIT | https://github.com/rust-phf/rust-phf | both |
| phf_shared | 0.14.0 | MIT | https://github.com/rust-phf/rust-phf | both |
| pin-project-lite | 0.2.18 | Apache-2.0 OR MIT | https://github.com/taiki-e/pin-project-lite | both |
| plist | 1.10.5 | MIT | https://github.com/ebarnard/rust-plist | both |
| potential_utf | 0.1.6 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| powerfmt | 0.2.1 | MIT OR Apache-2.0 | https://github.com/jhpratt/powerfmt | both |
| quick-xml | 0.42.0 | MIT | https://github.com/tafia/quick-xml | both |
| raw-window-handle | 0.6.2 | MIT OR Apache-2.0 OR Zlib | https://github.com/rust-windowing/raw-window-handle | both |
| regex | 1.13.2 | MIT OR Apache-2.0 | https://github.com/rust-lang/regex | both |
| regex-automata | 0.4.19 | MIT OR Apache-2.0 | https://github.com/rust-lang/regex | both |
| regex-syntax | 0.8.12 | MIT OR Apache-2.0 | https://github.com/rust-lang/regex | both |
| same-file | 1.0.6 | Unlicense/MIT | https://github.com/BurntSushi/same-file | both |
| scopeguard | 1.2.0 | MIT OR Apache-2.0 | https://github.com/bluss/scopeguard | both |
| semver | 1.0.28 | MIT OR Apache-2.0 | https://github.com/dtolnay/semver | both |
| serde | 1.0.229 | MIT OR Apache-2.0 | https://github.com/serde-rs/serde | both |
| serde-untagged | 0.1.9 | MIT OR Apache-2.0 | https://github.com/dtolnay/serde-untagged | both |
| serde_core | 1.0.229 | MIT OR Apache-2.0 | https://github.com/serde-rs/serde | both |
| serde_json | 1.0.154 | MIT OR Apache-2.0 | https://github.com/serde-rs/json | both |
| serde_spanned | 1.1.3 | MIT OR Apache-2.0 | https://github.com/toml-rs/toml | both |
| serde_with | 3.25.0 | MIT OR Apache-2.0 | https://github.com/jonasbb/serde_with | both |
| serialize-to-javascript | 0.1.2 | MIT OR Apache-2.0 | https://github.com/chippers/serialize-to-javascript | both |
| siphasher | 1.0.4 | MIT OR Apache-2.0 | https://github.com/jedisct1/rust-siphash | both |
| slab | 0.4.12 | MIT | https://github.com/tokio-rs/slab | Linux |
| smallvec | 1.16.6 | MIT OR Apache-2.0 | https://github.com/smallvec/smallvec | both |
| softbuffer | 0.4.8 | MIT OR Apache-2.0 | https://github.com/rust-windowing/softbuffer | Windows |
| soup3 | 0.9.0 | MIT | https://gitlab.gnome.org/World/Rust/soup3-rs | Linux |
| soup3-sys | 0.9.0 | MIT | https://gitlab.gnome.org/World/Rust/soup3-rs | Linux |
| stable_deref_trait | 1.2.1 | MIT OR Apache-2.0 | https://github.com/storyyeller/stable_deref_trait | both |
| tao | 0.38.0 | Apache-2.0 | https://github.com/tauri-apps/tao | both |
| tauri | 2.13.0 | Apache-2.0 OR MIT | https://github.com/tauri-apps/tauri | both |
| tauri-runtime | 2.13.0 | Apache-2.0 OR MIT | https://github.com/tauri-apps/tauri | both |
| tauri-runtime-wry | 2.13.0 | Apache-2.0 OR MIT | https://github.com/tauri-apps/tauri | both |
| tauri-utils | 2.11.0 | Apache-2.0 OR MIT | https://github.com/tauri-apps/tauri | both |
| thiserror | 2.0.21 | MIT OR Apache-2.0 | https://github.com/dtolnay/thiserror | both |
| time | 0.3.55 | MIT OR Apache-2.0 | https://github.com/time-rs/time | both |
| time-core | 0.1.9 | MIT OR Apache-2.0 | https://github.com/time-rs/time | both |
| tinystr | 0.8.5 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| tokio | 1.54.1 | MIT | https://github.com/tokio-rs/tokio | both |
| toml | 1.2.3+spec-1.1.0 | MIT OR Apache-2.0 | https://github.com/toml-rs/toml | both |
| toml_datetime | 1.1.3+spec-1.1.0 | MIT OR Apache-2.0 | https://github.com/toml-rs/toml | both |
| toml_parser | 1.1.7+spec-1.1.0 | MIT OR Apache-2.0 | https://github.com/toml-rs/toml | both |
| toml_writer | 1.2.0+spec-1.1.0 | MIT OR Apache-2.0 | https://github.com/toml-rs/toml | both |
| tracing | 0.1.44 | MIT | https://github.com/tokio-rs/tracing | Windows |
| tracing-core | 0.1.36 | MIT | https://github.com/tokio-rs/tracing | Windows |
| typeid | 1.0.3 | MIT OR Apache-2.0 | https://github.com/dtolnay/typeid | both |
| unicode-segmentation | 1.13.3 | MIT OR Apache-2.0 | https://github.com/unicode-rs/unicode-segmentation | Windows |
| url | 2.5.9 | MIT OR Apache-2.0 | https://github.com/servo/rust-url | both |
| urlpattern | 0.6.0 | MIT | https://github.com/denoland/rust-urlpattern | both |
| utf8_iter | 1.1.0 | Apache-2.0 OR MIT | https://github.com/hsivonen/utf8_iter | both |
| utf_types | 1.0.0 | Apache-2.0 OR MIT | https://github.com/hsivonen/utf_types | both |
| uuid | 1.29.3 | Apache-2.0 OR MIT | https://github.com/uuid-rs/uuid | both |
| walkdir | 2.5.1 | Unlicense/MIT | https://github.com/BurntSushi/walkdir | both |
| web-time | 1.1.0 | MIT OR Apache-2.0 | https://github.com/daxpedda/web-time | both |
| webkit2gtk | 3.0.0 | MIT | https://github.com/tauri-apps/webkit2gtk-rs | Linux |
| webkit2gtk-sys | 3.0.0 | MIT | https://github.com/tauri-apps/webkit2gtk-rs | Linux |
| webview2-com | 0.39.1 | MIT | https://github.com/wravery/webview2-rs | Windows |
| webview2-com-sys | 0.39.1 | MIT | https://github.com/wravery/webview2-rs | Windows |
| winapi-util | 0.1.11 | Unlicense OR MIT | https://github.com/BurntSushi/winapi-util | Windows |
| window-vibrancy | 0.8.1 | Apache-2.0 OR MIT | https://github.com/tauri-apps/tauri-plugin-vibrancy | Windows |
| windows | 0.62.2 | MIT OR Apache-2.0 | https://github.com/microsoft/windows-rs | Windows |
| windows-collections | 0.3.2 | MIT OR Apache-2.0 | https://github.com/microsoft/windows-rs | Windows |
| windows-core | 0.62.2 | MIT OR Apache-2.0 | https://github.com/microsoft/windows-rs | Windows |
| windows-future | 0.3.2 | MIT OR Apache-2.0 | https://github.com/microsoft/windows-rs | Windows |
| windows-link | 0.2.1 | MIT OR Apache-2.0 | https://github.com/microsoft/windows-rs | Windows |
| windows-numerics | 0.3.1 | MIT OR Apache-2.0 | https://github.com/microsoft/windows-rs | Windows |
| windows-result | 0.4.1 | MIT OR Apache-2.0 | https://github.com/microsoft/windows-rs | Windows |
| windows-strings | 0.5.1 | MIT OR Apache-2.0 | https://github.com/microsoft/windows-rs | Windows |
| windows-sys | 0.61.2 | MIT OR Apache-2.0 | https://github.com/microsoft/windows-rs | Windows |
| windows-threading | 0.2.1 | MIT OR Apache-2.0 | https://github.com/microsoft/windows-rs | Windows |
| windows-version | 0.1.7 | MIT OR Apache-2.0 | https://github.com/microsoft/windows-rs | Windows |
| winnow | 1.0.5 | MIT | https://github.com/winnow-rs/winnow | both |
| writeable | 0.6.4 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| wry | 0.58.2 | Apache-2.0 OR MIT | https://github.com/tauri-apps/wry | both |
| x11 | 2.21.0 | MIT | https://github.com/AltF02/x11-rs.git | Linux |
| x11-dl | 2.21.0 | MIT | https://github.com/AltF02/x11-rs.git | Linux |
| yoke | 0.8.4 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| zerofrom | 0.1.8 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| zerotrie | 0.2.5 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| zerovec | 0.11.9 | Unicode-3.0 | https://github.com/unicode-org/icu4x | both |
| zmij | 1.0.23 | MIT | https://github.com/dtolnay/zmij | both |

## React UI

The build packs these npm packages into the UI files of the app. The list holds the `dependencies` of `frontend/package.json` and the packages that they need.

| Component | Version | License | Project |
| --- | --- | --- | --- |
| react | 19.3.0 | MIT | https://react.dev/ |
| react-dom | 19.3.0 | MIT | https://react.dev/ |
| scheduler (used by react-dom) | 0.28.0 | MIT | https://react.dev/ |
| @tanstack/react-query | 5.108.4 | MIT | https://tanstack.com/query |
| @tanstack/query-core (used by react-query) | 5.108.4 | MIT | https://tanstack.com/query |

The settings gear is adapted from [Google Material Icons, settings](https://github.com/google/material-design-icons/blob/master/src/action/settings/materialicons/24px.svg). Job Manager uses a modified SVG path. The Apache 2.0 license is included in `licenses/Material-Icons-Apache-2.0.txt`.

## Only in the Windows setup

| Component | Version | License | Project |
| --- | --- | --- | --- |
| WebView2LoaderStatic.lib (inside webview2-com-sys, from the Microsoft WebView2 SDK) | of webview2-com-sys 0.39.1 | BSD-3-Clause (text below) | https://www.nuget.org/packages/Microsoft.Web.WebView2 |
| Microsoft Edge WebView2 Runtime bootstrapper | latest at build time | Microsoft Software License Terms for the Microsoft Edge WebView2 Runtime | https://developer.microsoft.com/microsoft-edge/webview2/ |
| Inno Setup (the setup program itself) | 6 | Inno Setup License | https://jrsoftware.org/isinfo.php |

`WebView2LoaderStatic.lib` is the library that lets the app window find and start WebView2. The crate `webview2-com-sys` carries it, and the build links it into `JobManager.exe`. Its license is the license file of the package `Microsoft.Web.WebView2`. The text below is the file of version 1.0.4258.31 of that package:

```
Copyright (C) Microsoft Corporation. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

   * Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.
   * Redistributions in binary form must reproduce the above
copyright notice, this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the
distribution.
   * The name of Microsoft Corporation, or the names of its contributors
may not be used to endorse or promote products derived from this
software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

Windows setup displays the WebView2 Runtime terms and SmartScreen disclosure. It installs the terms and the Inno Setup license in its `licenses` directory.

The script `installer/build-windows.ps1` downloads the WebView2 bootstrapper from Microsoft and checks its signature. If WebView2 is missing, the setup runs the bootstrapper. The Microsoft Software License Terms for the Microsoft Edge WebView2 Runtime govern the bootstrapper and the runtime that it installs. Microsoft shows these terms on the WebView2 download page. The [distribution guide](https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution) of Microsoft says that an app can package the bootstrapper with its setup.

The Outlook add-in and the Chrome extension in the setup use no third-party package.

## Only in the Linux package

The Linux package does not contain WebKitGTK, GTK, or libsoup. Apt installs them as separate packages, each under its own license.


## Only in the AppImage

The [type-2 runtime](https://github.com/AppImage/type2-runtime/tree/fedfad51acc2860b2916a1eef32ba4a500ff31ef) includes musl, libfuse, squashfuse, zstd, zlib and mimalloc. Extract the image with `--appimage-extract`. Its `usr/share/doc/job-manager/appimage-runtime` folder contains the licenses, the runtime and library source needed to relink libfuse, the upstream patch, and rebuilding instructions in `RELINK.md`.
