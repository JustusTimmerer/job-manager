# A Linux desktop without a screen: Xvfb is a virtual display, WebKitGTK shows the React UI.
FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       libwebkit2gtk-4.1-0 libgtk-3-0 libicu74 xvfb imagemagick dbus dbus-x11 xdotool \
       curl ca-certificates fonts-dejavu-core fonts-noto-color-emoji \
       xsettingsd gnome-themes-extra openbox x11-utils \
    && rm -rf /var/lib/apt/lists/*

# A stand-in for the default browser. It only writes down the links that Job Manager asks it to open.
# It has no program for .eml files, and it reports that with exit code 4, as xdg-open does.
RUN printf '#!/bin/sh\necho "$@" >> /tmp/xdg-open.log\ncase "$1" in *.eml) exit 4 ;; esac\n' \
    > /usr/local/bin/xdg-open && chmod +x /usr/local/bin/xdg-open

# PowerShell 7 runs tools/start-dev.ps1 in the container.
RUN curl -sSfL -o /tmp/packages-microsoft-prod.deb \
       https://packages.microsoft.com/config/ubuntu/24.04/packages-microsoft-prod.deb \
    && dpkg -i /tmp/packages-microsoft-prod.deb && rm /tmp/packages-microsoft-prod.deb \
    && apt-get update && apt-get install -y --no-install-recommends powershell \
    && rm -rf /var/lib/apt/lists/*

COPY inside.sh /inside.sh
RUN sed -i 's/\r$//' /inside.sh && chmod +x /inside.sh
ENTRYPOINT ["/inside.sh"]
