#ifndef HUSK_NATIVE_H
#define HUSK_NATIVE_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/// Opaque native WebView window handle implemented by:
/// - macOS: `native/husk_macos.m` (AppKit `NSWindow` + WebKit `WKWebView`)
/// - Windows: `native/husk_windows.cpp` (Win32 `HWND` + `WebView2` COM)
typedef struct HuskNativeWindow HuskNativeWindow;

/// Creation configuration passed from Pace `HuskConfig`.
typedef struct HuskNativeConfig {
    const char* title;
    int32_t width;
    int32_t height;
    int32_t min_width;
    int32_t min_height;
    int32_t resizable;
    int32_t decorated;
    int32_t maximized;
    int32_t fullscreen;
    int32_t centered;
    int32_t dev_tools;
    const char* user_agent;
    const char* init_script;
    const char* background_color;
    const char* icon_path;
} HuskNativeConfig;

/// File-dialog filter descriptor (patterns is a pipe-separated string, e.g. "*.png|*.jpg").
typedef struct HuskNativeFileFilter {
    const char* name;
    const char* patterns;
} HuskNativeFileFilter;

/// Callback invoked by the native backend when JS posts an IPC message.
typedef void (*HuskScriptMessageFn)(void* user_data, const char* message_json);

/// Callback invoked when the WebView page title changes.
typedef void (*HuskTitleChangedFn)(void* user_data, const char* title);

/// Callback invoked when the WebView requests opening a new window / external URL.
typedef void (*HuskNewWindowFn)(void* user_data, const char* url);

/// Callback invoked after the native window has closed.
typedef void (*HuskClosedFn)(void* user_data);

/// Callback invoked before closing the native window. Return 0 to veto close, non-zero to allow.
typedef int32_t (*HuskBeforeCloseFn)(void* user_data);

/// Callback invoked when the window is resized.
typedef void (*HuskResizeFn)(void* user_data, int32_t width, int32_t height);

/// Callback invoked when the window is moved.
typedef void (*HuskMoveFn)(void* user_data, int32_t x, int32_t y);

/// Callback invoked when the window gains input focus.
typedef void (*HuskFocusFn)(void* user_data);

/// Callback invoked when the window loses input focus.
typedef void (*HuskBlurFn)(void* user_data);

/// Callback invoked when a custom URI scheme request arrives.
/// The implementation must call `husk_native_scheme_finish` or
/// `husk_native_scheme_finish_error` with `request_handle`.
typedef void (*HuskSchemeRequestFn)(
    void* user_data,
    void* request_handle,
    const char* scheme,
    const char* path,
    const char* query,
    const char* uri
);

/// Callback invoked on the main thread for `husk_native_dispatch`.
typedef void (*HuskDispatchFn)(void* task_data);

/// Callback invoked when a tray menu item is activated.
typedef void (*HuskTrayActionFn)(void* user_data);

/// Callback table passed to `husk_native_create`.
typedef struct HuskNativeCallbacks {
    void* user_data;
    HuskScriptMessageFn on_script_message;
    HuskTitleChangedFn on_title_changed;
    HuskNewWindowFn on_new_window;
    HuskClosedFn on_closed;
    HuskBeforeCloseFn on_before_close;
    HuskSchemeRequestFn on_scheme_request;
    HuskResizeFn on_resize;
    HuskMoveFn on_move;
    HuskFocusFn on_focus;
    HuskBlurFn on_blur;
} HuskNativeCallbacks;

// ---------------------------------------------------------------------------
// Config & Callbacks Builders (ABI-safe for FFI callers)
// ---------------------------------------------------------------------------

HuskNativeConfig* husk_native_config_new(void);
void husk_native_config_free(HuskNativeConfig* cfg);
void husk_native_config_set_title(HuskNativeConfig* cfg, const char* title);
void husk_native_config_set_size(HuskNativeConfig* cfg, int32_t width, int32_t height);
void husk_native_config_set_min_size(HuskNativeConfig* cfg, int32_t width, int32_t height);
void husk_native_config_set_flags(
    HuskNativeConfig* cfg,
    int32_t resizable,
    int32_t decorated,
    int32_t maximized,
    int32_t fullscreen,
    int32_t centered,
    int32_t dev_tools
);
void husk_native_config_set_user_agent(HuskNativeConfig* cfg, const char* user_agent);
void husk_native_config_set_init_script(HuskNativeConfig* cfg, const char* init_script);
void husk_native_config_set_background_color(HuskNativeConfig* cfg, const char* hex_color);
void husk_native_config_set_icon_path(HuskNativeConfig* cfg, const char* icon_path);

HuskNativeCallbacks* husk_native_callbacks_new(void* user_data);
void husk_native_callbacks_free(HuskNativeCallbacks* cbs);
void husk_native_callbacks_set_script_message(HuskNativeCallbacks* cbs, HuskScriptMessageFn fn);
void husk_native_callbacks_set_title_changed(HuskNativeCallbacks* cbs, HuskTitleChangedFn fn);
void husk_native_callbacks_set_new_window(HuskNativeCallbacks* cbs, HuskNewWindowFn fn);
void husk_native_callbacks_set_closed(HuskNativeCallbacks* cbs, HuskClosedFn fn);
void husk_native_callbacks_set_before_close(HuskNativeCallbacks* cbs, HuskBeforeCloseFn fn);
void husk_native_callbacks_set_scheme_request(HuskNativeCallbacks* cbs, HuskSchemeRequestFn fn);
void husk_native_callbacks_set_resize(HuskNativeCallbacks* cbs, HuskResizeFn fn);
void husk_native_callbacks_set_move(HuskNativeCallbacks* cbs, HuskMoveFn fn);
void husk_native_callbacks_set_focus(HuskNativeCallbacks* cbs, HuskFocusFn fn);
void husk_native_callbacks_set_blur(HuskNativeCallbacks* cbs, HuskBlurFn fn);

// ---------------------------------------------------------------------------
// Lifecycle & Event Loop
// ---------------------------------------------------------------------------

HuskNativeWindow* husk_native_create(
    const HuskNativeConfig* config,
    const HuskNativeCallbacks* callbacks,
    const char** out_error
);

void husk_native_destroy(HuskNativeWindow* win);
void husk_native_run_loop(HuskNativeWindow* win);
void husk_native_terminate(HuskNativeWindow* win);
int32_t husk_native_is_closed(HuskNativeWindow* win);
void husk_native_dispatch(HuskNativeWindow* win, HuskDispatchFn fn, void* task_data);

/// Releases heap-allocated UTF-8 strings returned by `husk_native_*` functions.
void husk_native_free_string(char* str);

// ---------------------------------------------------------------------------
// Window Controls & Geometry
// ---------------------------------------------------------------------------

void husk_native_set_title(HuskNativeWindow* win, const char* title);
void husk_native_set_size(HuskNativeWindow* win, int32_t width, int32_t height);
void husk_native_set_min_size(HuskNativeWindow* win, int32_t width, int32_t height);
void husk_native_set_max_size(HuskNativeWindow* win, int32_t width, int32_t height);
void husk_native_get_size(HuskNativeWindow* win, int32_t* out_width, int32_t* out_height);
void husk_native_set_position(HuskNativeWindow* win, int32_t x, int32_t y);
void husk_native_get_position(HuskNativeWindow* win, int32_t* out_x, int32_t* out_y);
void husk_native_set_resizable(HuskNativeWindow* win, int32_t resizable);
void husk_native_set_decorated(HuskNativeWindow* win, int32_t decorated);
void husk_native_set_icon(HuskNativeWindow* win, const char* path);
void husk_native_set_always_on_top(HuskNativeWindow* win, int32_t enabled);
void husk_native_set_skip_taskbar(HuskNativeWindow* win, int32_t enabled);
void husk_native_set_opacity(HuskNativeWindow* win, double opacity);
void husk_native_maximize(HuskNativeWindow* win);
void husk_native_unmaximize(HuskNativeWindow* win);
void husk_native_minimize(HuskNativeWindow* win);
void husk_native_set_fullscreen(HuskNativeWindow* win, int32_t fullscreen);
void husk_native_center(HuskNativeWindow* win);
void husk_native_show(HuskNativeWindow* win);
void husk_native_hide(HuskNativeWindow* win);
void husk_native_focus(HuskNativeWindow* win);
void husk_native_start_drag(HuskNativeWindow* win);
int32_t husk_native_is_maximized(HuskNativeWindow* win);
int32_t husk_native_is_fullscreen(HuskNativeWindow* win);
void husk_native_set_background_color(HuskNativeWindow* win, const char* hex_color);
int32_t husk_native_open_external(HuskNativeWindow* win, const char* url);

// ---------------------------------------------------------------------------
// WebView Navigation & Scripts
// ---------------------------------------------------------------------------

void husk_native_navigate(HuskNativeWindow* win, const char* url);
void husk_native_set_html(HuskNativeWindow* win, const char* html, const char* base_url);
void husk_native_reload(HuskNativeWindow* win);
void husk_native_go_back(HuskNativeWindow* win);
void husk_native_go_forward(HuskNativeWindow* win);
void husk_native_stop_loading(HuskNativeWindow* win);
int32_t husk_native_can_go_back(HuskNativeWindow* win);
int32_t husk_native_can_go_forward(HuskNativeWindow* win);
char* husk_native_get_title(HuskNativeWindow* win);
char* husk_native_get_url(HuskNativeWindow* win);
void husk_native_set_zoom(HuskNativeWindow* win, double zoom);
double husk_native_get_zoom(HuskNativeWindow* win);
void husk_native_open_dev_tools(HuskNativeWindow* win);
void husk_native_close_dev_tools(HuskNativeWindow* win);
int32_t husk_native_eval(HuskNativeWindow* win, const char* js);
void husk_native_add_init_script(HuskNativeWindow* win, const char* js);
void husk_native_set_binding_script(HuskNativeWindow* win, const char* js);

// ---------------------------------------------------------------------------
// Custom URI Schemes
// ---------------------------------------------------------------------------

void husk_native_register_scheme(HuskNativeWindow* win, const char* scheme);
char* husk_native_scheme_request_get_method(void* request_handle);
void husk_native_scheme_finish(
    void* request_handle,
    const uint8_t* data,
    size_t len,
    const char* mime_type
);
void husk_native_scheme_finish_with_response(
    void* request_handle,
    const uint8_t* data,
    size_t len,
    const char* mime_type,
    int32_t status_code,
    const char* headers_crlf
);
void husk_native_scheme_finish_error(void* request_handle, const char* message);

// ---------------------------------------------------------------------------
// Native Dialogs
// ---------------------------------------------------------------------------

typedef struct HuskNativeFilterList HuskNativeFilterList;
HuskNativeFilterList* husk_native_filters_new(void);
void husk_native_filters_add(HuskNativeFilterList* list, const char* name, const char* patterns);
const HuskNativeFileFilter* husk_native_filters_data(const HuskNativeFilterList* list);
int32_t husk_native_filters_count(const HuskNativeFilterList* list);
void husk_native_filters_free(HuskNativeFilterList* list);

char* husk_native_open_file_dialog(
    HuskNativeWindow* win,
    const char* title,
    const HuskNativeFileFilter* filters,
    int32_t filter_count
);
/// Returns a newline-separated list of selected file paths (UTF-8), or NULL if cancelled.
char* husk_native_open_files_dialog(
    HuskNativeWindow* win,
    const char* title,
    const HuskNativeFileFilter* filters,
    int32_t filter_count
);
char* husk_native_open_folder_dialog(HuskNativeWindow* win, const char* title);
char* husk_native_save_file_dialog(
    HuskNativeWindow* win,
    const char* title,
    const char* default_name,
    const HuskNativeFileFilter* filters,
    int32_t filter_count
);
void husk_native_alert_dialog(
    HuskNativeWindow* win,
    const char* title,
    const char* message,
    const char* kind
);
int32_t husk_native_confirm_dialog(
    HuskNativeWindow* win,
    const char* title,
    const char* message
);

// ---------------------------------------------------------------------------
// Clipboard
// ---------------------------------------------------------------------------

void husk_native_set_clipboard(HuskNativeWindow* win, const char* text);
char* husk_native_get_clipboard(HuskNativeWindow* win);

// ---------------------------------------------------------------------------
// System Tray
// ---------------------------------------------------------------------------

void husk_native_set_tray(
    HuskNativeWindow* win,
    const char* tooltip,
    const char* icon_path,
    HuskTrayActionFn on_show,
    HuskTrayActionFn on_quit,
    void* user_data
);
void husk_native_remove_tray(HuskNativeWindow* win);

#ifdef __cplusplus
}
#endif

#endif // HUSK_NATIVE_H
