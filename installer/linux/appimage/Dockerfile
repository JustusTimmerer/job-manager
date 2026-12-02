FROM alpine:3.21
RUN apk add --no-cache bash alpine-sdk util-linux file autoconf automake libtool xz eudev-dev gettext-dev linux-headers meson zstd-dev zstd-static zlib-dev zlib-static clang musl-dev mimalloc-dev
COPY fuse /src/fuse
RUN cd /src/fuse && meson setup --prefix=/usr --default-library=static -Duseroot=false build && ninja -C build install
COPY squashfuse /src/squashfuse
RUN cd /src/squashfuse && ./autogen.sh && CFLAGS="-ffunction-sections -fdata-sections -Os" ./configure LDFLAGS="-static" && make -j2 && make install && install -d /usr/local/include/squashfuse && install -m644 ./*.h /usr/local/include/squashfuse/
COPY runtime /build
WORKDIR /build
RUN bash scripts/build-runtime.sh
