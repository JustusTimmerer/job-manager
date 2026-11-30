# Builds the shell for Linux. Tauri builds on the oldest system that it is
# meant to run on, and names Ubuntu 22.04: the program then runs on systems
# with this glibc and this WebKitGTK or newer.
FROM ubuntu:22.04

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       build-essential ca-certificates curl pkg-config \
       libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev libjavascriptcoregtk-4.1-dev \
    && rm -rf /var/lib/apt/lists/*

# llvm-rc compiles the Windows resources (icon, version) for cargo check of the
# Windows target.
RUN apt-get update \
    && apt-get install -y --no-install-recommends llvm \
    && rm -rf /var/lib/apt/lists/*

# The toolchain of shell/rust-toolchain.toml, and the Windows target for
# cargo check. Every user of the container may run it.
ENV RUSTUP_HOME=/opt/rustup CARGO_HOME=/opt/cargo PATH=/opt/cargo/bin:$PATH
RUN curl -sSf https://sh.rustup.rs \
    | sh -s -- -y --no-modify-path --profile minimal --default-toolchain 1.100.1 \
         --component clippy,rustfmt --target x86_64-pc-windows-msvc \
    && chmod -R a+rwX /opt/rustup /opt/cargo

# Named volumes take the owner and the mode of these folders, so the cache of
# the crates and the build output stay writable for the calling user.
RUN mkdir -p /opt/cargo/registry /build/target && chmod a+rwx /opt/cargo/registry /build/target
