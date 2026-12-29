#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

OS="$(uname -s)"
if [[ "$OS" == "Linux" ]]; then
    echo "Linux uses WebKitGTK directly via pkg-config; no native static shim needed."
elif [[ "$OS" == "Darwin" ]]; then
    clang -O2 -Wall -Wextra -fobjc-arc -c husk_macos.m -o husk_macos.o
    ar rcs libhusk_native.a husk_macos.o
    rm -f husk_macos.o
    echo "Built native/libhusk_native.a (macOS/WKWebView)"
elif [[ "$OS" == MINGW* || "$OS" == MSYS* || "$OS" == CYGWIN* ]]; then
    if command -v cl >/dev/null 2>&1; then
        WV2_FLAGS=()
        if [[ -n "${WEBVIEW2_INCLUDE:-}" ]]; then
            WV2_FLAGS+=("/I${WEBVIEW2_INCLUDE}")
        fi
        MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*' cl /O2 /W3 /EHsc /std:c++17 "${WV2_FLAGS[@]}" /c husk_windows.cpp /Fohusk_windows.obj
        MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*' lib /OUT:libhusk_native.a husk_windows.obj
        rm -f husk_windows.obj
        echo "Built native/libhusk_native.a (Windows/WebView2 via MSVC)"
    else
        echo "MSVC 'cl' not found in PATH. Run from a Visual Studio Developer Prompt." >&2
        exit 1
    fi
else
    echo "Unsupported platform: $OS" >&2
    exit 1
fi
