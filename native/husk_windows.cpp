// Windows native backend shim for Husk (Win32 HWND + WebView2 COM).
// Implements the flat C ABI defined in `husk_native.h`.
// Build via `native/build.sh` on Windows (MSVC + WebView2 SDK headers).

#include "husk_native.h"

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shellapi.h>
#include <shobjidl.h>
#include <commdlg.h>
#include <wrl.h>
#include <WebView2.h>

#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;

static constexpr UINT WM_HUSK_DISPATCH = WM_APP + 1;
static constexpr UINT WM_HUSK_TRAY = WM_APP + 2;
static constexpr UINT IDM_TRAY_SHOW = 1001;
static constexpr UINT IDM_TRAY_QUIT = 1002;

struct DispatchPayload {
    HuskDispatchFn fn;
    void* task_data;
};

struct SchemeRequestHandle {
    ComPtr<ICoreWebView2Environment> env;
    ComPtr<ICoreWebView2WebResourceRequestedEventArgs> args;
};

struct HuskNativeWindow {
    HWND hwnd = nullptr;
    ComPtr<ICoreWebView2Environment> env;
    ComPtr<ICoreWebView2Controller> controller;
    ComPtr<ICoreWebView2> webview;
    HuskNativeCallbacks callbacks{};
    std::vector<std::wstring> init_scripts;
    std::wstring binding_script;
    std::vector<std::wstring> schemes;
    std::string pending_url;
    std::string pending_html;
    std::string pending_base_url;
    int32_t min_width = 0;
    int32_t min_height = 0;
    int32_t max_width = 0;
    int32_t max_height = 0;
    int32_t closed = 0;
    int32_t fullscreen = 0;
    WINDOWPLACEMENT prev_placement{};
    DWORD prev_style = 0;
    NOTIFYICONDATAW tray_data{};
    int32_t has_tray = 0;
    HuskTrayActionFn tray_show = nullptr;
    HuskTrayActionFn tray_quit = nullptr;
    void* tray_user_data = nullptr;
};

static std::wstring utf8_to_wide(const char* s) {
    if (!s || s[0] == '\0') return L"";
    int n = MultiByteToWideChar(CP_UTF8, 0, s, -1, nullptr, 0);
    if (n <= 1) return L"";
    std::wstring out(static_cast<size_t>(n - 1), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, s, -1, out.data(), n);
    return out;
}

static char* wide_to_utf8_dup(const wchar_t* w) {
    if (!w) return nullptr;
    int n = WideCharToMultiByte(CP_UTF8, 0, w, -1, nullptr, 0, nullptr, nullptr);
    if (n <= 0) return nullptr;
    char* out = static_cast<char*>(std::malloc(static_cast<size_t>(n)));
    if (!out) return nullptr;
    WideCharToMultiByte(CP_UTF8, 0, w, -1, out, n, nullptr, nullptr);
    return out;
}

static std::string wide_to_utf8(const std::wstring& w) {
    if (w.empty()) return "";
    int n = WideCharToMultiByte(CP_UTF8, 0, w.c_str(), static_cast<int>(w.size()), nullptr, 0, nullptr, nullptr);
    if (n <= 0) return "";
    std::string out(static_cast<size_t>(n), '\0');
    WideCharToMultiByte(CP_UTF8, 0, w.c_str(), static_cast<int>(w.size()), out.data(), n, nullptr, nullptr);
    return out;
}

static void resize_webview(HuskNativeWindow* win) {
    if (!win || !win->controller || !win->hwnd) return;
    RECT bounds{};
    GetClientRect(win->hwnd, &bounds);
    win->controller->put_Bounds(bounds);
}

static void register_pending_schemes(HuskNativeWindow* win) {
    if (!win || !win->webview) return;
    for (const auto& scheme : win->schemes) {
        std::wstring filter = scheme + L"://*";
        win->webview->AddWebResourceRequestedFilter(filter.c_str(), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
    }
}

static void sync_init_scripts(HuskNativeWindow* win) {
    if (!win || !win->webview) return;
    for (const auto& src : win->init_scripts) {
        win->webview->AddScriptToExecuteOnDocumentCreated(src.c_str(), nullptr);
    }
    if (!win->binding_script.empty()) {
        win->webview->AddScriptToExecuteOnDocumentCreated(win->binding_script.c_str(), nullptr);
    }
}

static LRESULT CALLBACK husk_wnd_proc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    auto* win = reinterpret_cast<HuskNativeWindow*>(GetWindowLongPtrW(hwnd, GWLP_USERDATA));
    if (!win) return DefWindowProcW(hwnd, msg, wParam, lParam);

    switch (msg) {
        case WM_SIZE: {
            resize_webview(win);
            if (win->callbacks.on_resize) {
                win->callbacks.on_resize(
                    win->callbacks.user_data,
                    static_cast<int32_t>(LOWORD(lParam)),
                    static_cast<int32_t>(HIWORD(lParam))
                );
            }
            return 0;
        }
        case WM_MOVE: {
            if (win->callbacks.on_move) {
                win->callbacks.on_move(
                    win->callbacks.user_data,
                    static_cast<int32_t>(static_cast<short>(LOWORD(lParam))),
                    static_cast<int32_t>(static_cast<short>(HIWORD(lParam)))
                );
            }
            return 0;
        }
        case WM_SETFOCUS:
            if (win->callbacks.on_focus) win->callbacks.on_focus(win->callbacks.user_data);
            return 0;
        case WM_KILLFOCUS:
            if (win->callbacks.on_blur) win->callbacks.on_blur(win->callbacks.user_data);
            return 0;
        case WM_GETMINMAXINFO: {
            auto* mmi = reinterpret_cast<MINMAXINFO*>(lParam);
            if (win->min_width > 0) mmi->ptMinTrackSize.x = win->min_width;
            if (win->min_height > 0) mmi->ptMinTrackSize.y = win->min_height;
            if (win->max_width > 0) mmi->ptMaxTrackSize.x = win->max_width;
            if (win->max_height > 0) mmi->ptMaxTrackSize.y = win->max_height;
            return 0;
        }
        case WM_HUSK_DISPATCH: {
            auto* payload = reinterpret_cast<DispatchPayload*>(lParam);
            if (payload) {
                if (payload->fn) payload->fn(payload->task_data);
                delete payload;
            }
            return 0;
        }
        case WM_HUSK_TRAY: {
            if (lParam == WM_LBUTTONUP || lParam == WM_LBUTTONDBLCLK) {
                if (win->tray_show) win->tray_show(win->tray_user_data);
            } else if (lParam == WM_RBUTTONUP) {
                POINT pt{};
                GetCursorPos(&pt);
                HMENU menu = CreatePopupMenu();
                AppendMenuW(menu, MF_STRING, IDM_TRAY_SHOW, L"Show");
                AppendMenuW(menu, MF_SEPARATOR, 0, nullptr);
                AppendMenuW(menu, MF_STRING, IDM_TRAY_QUIT, L"Quit");
                SetForegroundWindow(hwnd);
                UINT cmd = TrackPopupMenu(menu, TPM_RETURNCMD | TPM_NONOTIFY, pt.x, pt.y, 0, hwnd, nullptr);
                DestroyMenu(menu);
                if (cmd == IDM_TRAY_SHOW && win->tray_show) win->tray_show(win->tray_user_data);
                if (cmd == IDM_TRAY_QUIT && win->tray_quit) win->tray_quit(win->tray_user_data);
            }
            return 0;
        }
        case WM_CLOSE: {
            if (win->callbacks.on_before_close && !win->callbacks.on_before_close(win->callbacks.user_data)) {
                return 0;
            }
            DestroyWindow(hwnd);
            return 0;
        }
        case WM_DESTROY: {
            if (!win->closed) {
                win->closed = 1;
                if (win->callbacks.on_closed) win->callbacks.on_closed(win->callbacks.user_data);
            }
            PostQuitMessage(0);
            return 0;
        }
        default:
            return DefWindowProcW(hwnd, msg, wParam, lParam);
    }
}

// ---------------------------------------------------------------------------
// Config & Callbacks Builders
// ---------------------------------------------------------------------------

HuskNativeConfig* husk_native_config_new(void) {
    return static_cast<HuskNativeConfig*>(std::calloc(1, sizeof(HuskNativeConfig)));
}

void husk_native_config_free(HuskNativeConfig* cfg) {
    std::free(cfg);
}

void husk_native_config_set_title(HuskNativeConfig* cfg, const char* title) {
    if (cfg) cfg->title = title;
}

void husk_native_config_set_size(HuskNativeConfig* cfg, int32_t width, int32_t height) {
    if (cfg) {
        cfg->width = width;
        cfg->height = height;
    }
}

void husk_native_config_set_min_size(HuskNativeConfig* cfg, int32_t width, int32_t height) {
    if (cfg) {
        cfg->min_width = width;
        cfg->min_height = height;
    }
}

void husk_native_config_set_flags(
    HuskNativeConfig* cfg,
    int32_t resizable,
    int32_t decorated,
    int32_t maximized,
    int32_t fullscreen,
    int32_t centered,
    int32_t dev_tools
) {
    if (!cfg) return;
    cfg->resizable = resizable;
    cfg->decorated = decorated;
    cfg->maximized = maximized;
    cfg->fullscreen = fullscreen;
    cfg->centered = centered;
    cfg->dev_tools = dev_tools;
}

void husk_native_config_set_user_agent(HuskNativeConfig* cfg, const char* user_agent) {
    if (cfg) cfg->user_agent = user_agent;
}

void husk_native_config_set_init_script(HuskNativeConfig* cfg, const char* init_script) {
    if (cfg) cfg->init_script = init_script;
}

void husk_native_config_set_background_color(HuskNativeConfig* cfg, const char* hex_color) {
    if (cfg) cfg->background_color = hex_color;
}

void husk_native_config_set_icon_path(HuskNativeConfig* cfg, const char* icon_path) {
    if (cfg) cfg->icon_path = icon_path;
}

HuskNativeCallbacks* husk_native_callbacks_new(void* user_data) {
    auto* cbs = static_cast<HuskNativeCallbacks*>(std::calloc(1, sizeof(HuskNativeCallbacks)));
    if (cbs) cbs->user_data = user_data;
    return cbs;
}

void husk_native_callbacks_free(HuskNativeCallbacks* cbs) {
    std::free(cbs);
}

void husk_native_callbacks_set_resize(HuskNativeCallbacks* cbs, HuskResizeFn fn) {
    if (cbs) cbs->on_resize = fn;
}

void husk_native_callbacks_set_move(HuskNativeCallbacks* cbs, HuskMoveFn fn) {
    if (cbs) cbs->on_move = fn;
}

void husk_native_callbacks_set_focus(HuskNativeCallbacks* cbs, HuskFocusFn fn) {
    if (cbs) cbs->on_focus = fn;
}

void husk_native_callbacks_set_blur(HuskNativeCallbacks* cbs, HuskBlurFn fn) {
    if (cbs) cbs->on_blur = fn;
}

void husk_native_callbacks_set_script_message(HuskNativeCallbacks* cbs, HuskScriptMessageFn fn) {
    if (cbs) cbs->on_script_message = fn;
}

void husk_native_callbacks_set_title_changed(HuskNativeCallbacks* cbs, HuskTitleChangedFn fn) {
    if (cbs) cbs->on_title_changed = fn;
}

void husk_native_callbacks_set_new_window(HuskNativeCallbacks* cbs, HuskNewWindowFn fn) {
    if (cbs) cbs->on_new_window = fn;
}

void husk_native_callbacks_set_closed(HuskNativeCallbacks* cbs, HuskClosedFn fn) {
    if (cbs) cbs->on_closed = fn;
}

void husk_native_callbacks_set_before_close(HuskNativeCallbacks* cbs, HuskBeforeCloseFn fn) {
    if (cbs) cbs->on_before_close = fn;
}

void husk_native_callbacks_set_scheme_request(HuskNativeCallbacks* cbs, HuskSchemeRequestFn fn) {
    if (cbs) cbs->on_scheme_request = fn;
}

HuskNativeWindow* husk_native_create(
    const HuskNativeConfig* config,
    const HuskNativeCallbacks* callbacks,
    const char** out_error
) {
    if (!config || !callbacks) {
        if (out_error) *out_error = "Invalid null config or callbacks";
        return nullptr;
    }

    CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);

    auto* win = new HuskNativeWindow();
    win->callbacks = *callbacks;
    win->min_width = config->min_width;
    win->min_height = config->min_height;

    const wchar_t* cls_name = L"HuskWebViewWindow";
    WNDCLASSEXW wc{};
    wc.cbSize = sizeof(wc);
    wc.lpfnWndProc = husk_wnd_proc;
    wc.hInstance = GetModuleHandleW(nullptr);
    wc.hCursor = LoadCursorW(nullptr, reinterpret_cast<LPCWSTR>(IDC_ARROW));
    wc.lpszClassName = cls_name;
    RegisterClassExW(&wc);

    DWORD style = config->decorated
        ? (WS_OVERLAPPEDWINDOW)
        : (WS_POPUP | WS_THICKFRAME);
    if (!config->resizable && config->decorated) {
        style &= ~(WS_THICKFRAME | WS_MAXIMIZEBOX);
    }

    int w = config->width > 0 ? config->width : 900;
    int h = config->height > 0 ? config->height : 640;
    std::wstring title = utf8_to_wide(config->title);

    win->hwnd = CreateWindowExW(
        0, cls_name, title.c_str(), style,
        CW_USEDEFAULT, CW_USEDEFAULT, w, h,
        nullptr, nullptr, GetModuleHandleW(nullptr), nullptr
    );
    if (!win->hwnd) {
        delete win;
        if (out_error) *out_error = "Failed to create Win32 window";
        return nullptr;
    }

    SetWindowLongPtrW(win->hwnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(win));

    if (config->init_script && config->init_script[0] != '\0') {
        win->init_scripts.push_back(utf8_to_wide(config->init_script));
    }
    if (config->centered) {
        husk_native_center(win);
    }
    if (config->maximized) {
        ShowWindow(win->hwnd, SW_SHOWMAXIMIZED);
    } else {
        ShowWindow(win->hwnd, SW_SHOW);
    }
    if (config->fullscreen) {
        husk_native_set_fullscreen(win, 1);
    }

    // Initialize WebView2 asynchronously on the Win32 UI thread.
    // Capture `dev_tools` by value so caller may free `config` immediately after return.
    int32_t dev_tools = config->dev_tools;
    std::string init_ua = config->user_agent ? config->user_agent : "";
    std::string init_bg = config->background_color ? config->background_color : "";
    CreateCoreWebView2EnvironmentWithOptions(
        nullptr, nullptr, nullptr,
        Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
            [win, dev_tools, init_ua, init_bg](HRESULT env_hr, ICoreWebView2Environment* env) -> HRESULT {
                if (FAILED(env_hr) || !env || win->closed) return env_hr;
                win->env = env;
                return env->CreateCoreWebView2Controller(
                    win->hwnd,
                    Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
                        [win, dev_tools, init_ua, init_bg](HRESULT ctrl_hr, ICoreWebView2Controller* ctrl) -> HRESULT {
                            if (FAILED(ctrl_hr) || !ctrl || win->closed) return ctrl_hr;
                            win->controller = ctrl;
                            ctrl->get_CoreWebView2(&win->webview);
                            resize_webview(win);

                            if (!init_bg.empty()) {
                                husk_native_set_background_color(win, init_bg.c_str());
                            }

                            if (win->webview) {
                                ComPtr<ICoreWebView2Settings> settings;
                                if (SUCCEEDED(win->webview->get_Settings(&settings)) && settings) {
                                    settings->put_AreDevToolsEnabled(dev_tools ? TRUE : FALSE);
                                    if (!init_ua.empty()) {
                                        ComPtr<ICoreWebView2Settings2> settings2;
                                        if (SUCCEEDED(settings.As(&settings2)) && settings2) {
                                            settings2->put_UserAgent(utf8_to_wide(init_ua.c_str()).c_str());
                                        }
                                    }
                                }
                                EventRegistrationToken token{};
                                win->webview->add_WebMessageReceived(
                                    Callback<ICoreWebView2WebMessageReceivedEventHandler>(
                                        [win](ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* args) -> HRESULT {
                                            if (win->closed || !win->callbacks.on_script_message) return S_OK;
                                            LPWSTR msg = nullptr;
                                            if (SUCCEEDED(args->TryGetWebMessageAsString(&msg)) && msg) {
                                                std::string utf8 = wide_to_utf8(msg);
                                                CoTaskMemFree(msg);
                                                win->callbacks.on_script_message(win->callbacks.user_data, utf8.c_str());
                                            }
                                            return S_OK;
                                        }
                                    ).Get(),
                                    &token
                                );
                                win->webview->add_DocumentTitleChanged(
                                    Callback<ICoreWebView2DocumentTitleChangedEventHandler>(
                                        [win](ICoreWebView2* sender, IUnknown*) -> HRESULT {
                                            if (win->closed || !win->callbacks.on_title_changed) return S_OK;
                                            LPWSTR title = nullptr;
                                            if (SUCCEEDED(sender->get_DocumentTitle(&title)) && title) {
                                                std::string utf8 = wide_to_utf8(title);
                                                CoTaskMemFree(title);
                                                win->callbacks.on_title_changed(win->callbacks.user_data, utf8.c_str());
                                            }
                                            return S_OK;
                                        }
                                    ).Get(),
                                    &token
                                );
                                win->webview->add_NewWindowRequested(
                                    Callback<ICoreWebView2NewWindowRequestedEventHandler>(
                                        [win](ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs* args) -> HRESULT {
                                            args->put_Handled(TRUE);
                                            if (win->closed || !win->callbacks.on_new_window) return S_OK;
                                            LPWSTR uri = nullptr;
                                            if (SUCCEEDED(args->get_Uri(&uri)) && uri) {
                                                std::string utf8 = wide_to_utf8(uri);
                                                CoTaskMemFree(uri);
                                                win->callbacks.on_new_window(win->callbacks.user_data, utf8.c_str());
                                            }
                                            return S_OK;
                                        }
                                    ).Get(),
                                    &token
                                );
                                win->webview->add_WebResourceRequested(
                                    Callback<ICoreWebView2WebResourceRequestedEventHandler>(
                                        [win](ICoreWebView2*, ICoreWebView2WebResourceRequestedEventArgs* args) -> HRESULT {
                                            if (win->closed || !win->callbacks.on_scheme_request) return S_OK;
                                            ComPtr<ICoreWebView2WebResourceRequest> req;
                                            if (FAILED(args->get_Request(&req)) || !req) return S_OK;
                                            LPWSTR raw_uri = nullptr;
                                            if (FAILED(req->get_Uri(&raw_uri)) || !raw_uri) return S_OK;
                                            std::string uri = wide_to_utf8(raw_uri);
                                            CoTaskMemFree(raw_uri);
                                            auto colon = uri.find("://");
                                            std::string scheme = colon != std::string::npos ? uri.substr(0, colon) : "";
                                            std::string rest = colon != std::string::npos ? uri.substr(colon + 3) : uri;
                                            auto slash = rest.find('/');
                                            std::string path_q = slash != std::string::npos ? rest.substr(slash) : "/";
                                            auto qpos = path_q.find('?');
                                            std::string path = qpos != std::string::npos ? path_q.substr(0, qpos) : path_q;
                                            std::string query = qpos != std::string::npos ? path_q.substr(qpos + 1) : "";
                                            auto* handle = new SchemeRequestHandle{ win->env, args };
                                            win->callbacks.on_scheme_request(
                                                win->callbacks.user_data,
                                                handle,
                                                scheme.c_str(),
                                                path.c_str(),
                                                query.c_str(),
                                                uri.c_str()
                                            );
                                            return S_OK;
                                        }
                                    ).Get(),
                                    &token
                                );
                                sync_init_scripts(win);
                                register_pending_schemes(win);
                                if (!win->pending_html.empty()) {
                                    win->webview->NavigateToString(utf8_to_wide(win->pending_html.c_str()).c_str());
                                    win->pending_html.clear();
                                } else if (!win->pending_url.empty()) {
                                    win->webview->Navigate(utf8_to_wide(win->pending_url.c_str()).c_str());
                                    win->pending_url.clear();
                                }
                            }
                            return S_OK;
                        }
                    ).Get()
                );
            }
        ).Get()
    );

    return win;
}

void husk_native_destroy(HuskNativeWindow* win) {
    if (!win) return;
    husk_native_remove_tray(win);
    if (!win->closed && win->hwnd) {
        win->closed = 1;
        DestroyWindow(win->hwnd);
    }
    delete win;
}

void husk_native_run_loop(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    MSG msg{};
    while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
}

void husk_native_terminate(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    if (win->hwnd) {
        PostMessageW(win->hwnd, WM_CLOSE, 0, 0);
    }
}

int32_t husk_native_is_closed(HuskNativeWindow* win) {
    return (!win || win->closed) ? 1 : 0;
}

void husk_native_dispatch(HuskNativeWindow* win, HuskDispatchFn fn, void* task_data) {
    if (!win || !win->hwnd || !fn) return;
    auto* payload = new DispatchPayload{ fn, task_data };
    PostMessageW(win->hwnd, WM_HUSK_DISPATCH, 0, reinterpret_cast<LPARAM>(payload));
}

void husk_native_free_string(char* str) {
    std::free(str);
}

void husk_native_set_title(HuskNativeWindow* win, const char* title) {
    if (!win || win->closed || !win->hwnd) return;
    SetWindowTextW(win->hwnd, utf8_to_wide(title).c_str());
}

void husk_native_set_size(HuskNativeWindow* win, int32_t width, int32_t height) {
    if (!win || win->closed || !win->hwnd) return;
    SetWindowPos(win->hwnd, nullptr, 0, 0, width, height, SWP_NOMOVE | SWP_NOZORDER);
}

void husk_native_set_min_size(HuskNativeWindow* win, int32_t width, int32_t height) {
    if (!win) return;
    win->min_width = width;
    win->min_height = height;
}

void husk_native_set_max_size(HuskNativeWindow* win, int32_t width, int32_t height) {
    if (!win) return;
    win->max_width = width;
    win->max_height = height;
}

void husk_native_get_size(HuskNativeWindow* win, int32_t* out_width, int32_t* out_height) {
    if (!win || win->closed || !win->hwnd) {
        if (out_width) *out_width = 0;
        if (out_height) *out_height = 0;
        return;
    }
    RECT rc{};
    GetClientRect(win->hwnd, &rc);
    if (out_width) *out_width = rc.right - rc.left;
    if (out_height) *out_height = rc.bottom - rc.top;
}

void husk_native_set_position(HuskNativeWindow* win, int32_t x, int32_t y) {
    if (!win || win->closed || !win->hwnd) return;
    SetWindowPos(win->hwnd, nullptr, x, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER);
}

void husk_native_get_position(HuskNativeWindow* win, int32_t* out_x, int32_t* out_y) {
    if (!win || win->closed || !win->hwnd) {
        if (out_x) *out_x = 0;
        if (out_y) *out_y = 0;
        return;
    }
    RECT rc{};
    GetWindowRect(win->hwnd, &rc);
    if (out_x) *out_x = rc.left;
    if (out_y) *out_y = rc.top;
}

void husk_native_set_resizable(HuskNativeWindow* win, int32_t resizable) {
    if (!win || win->closed || !win->hwnd) return;
    LONG_PTR style = GetWindowLongPtrW(win->hwnd, GWL_STYLE);
    if (resizable) style |= (WS_THICKFRAME | WS_MAXIMIZEBOX);
    else style &= ~(WS_THICKFRAME | WS_MAXIMIZEBOX);
    SetWindowLongPtrW(win->hwnd, GWL_STYLE, style);
    SetWindowPos(win->hwnd, nullptr, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_FRAMECHANGED);
}

void husk_native_set_decorated(HuskNativeWindow* win, int32_t decorated) {
    if (!win || win->closed || !win->hwnd) return;
    LONG_PTR style = GetWindowLongPtrW(win->hwnd, GWL_STYLE);
    if (decorated) {
        style = (style & ~WS_POPUP) | WS_OVERLAPPEDWINDOW;
    } else {
        style = (style & ~WS_OVERLAPPEDWINDOW) | WS_POPUP | WS_THICKFRAME;
    }
    SetWindowLongPtrW(win->hwnd, GWL_STYLE, style);
    SetWindowPos(win->hwnd, nullptr, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_FRAMECHANGED);
}

void husk_native_set_icon(HuskNativeWindow* win, const char* path) {
    if (!win || !win->hwnd || !path || path[0] == '\0') return;
    HICON icon = reinterpret_cast<HICON>(
        LoadImageW(nullptr, utf8_to_wide(path).c_str(), IMAGE_ICON, 0, 0, LR_LOADFROMFILE | LR_DEFAULTSIZE)
    );
    if (icon) {
        SendMessageW(win->hwnd, WM_SETICON, ICON_BIG, reinterpret_cast<LPARAM>(icon));
        SendMessageW(win->hwnd, WM_SETICON, ICON_SMALL, reinterpret_cast<LPARAM>(icon));
    }
}

void husk_native_maximize(HuskNativeWindow* win) {
    if (win && !win->closed && win->hwnd) ShowWindow(win->hwnd, SW_MAXIMIZE);
}

void husk_native_unmaximize(HuskNativeWindow* win) {
    if (win && !win->closed && win->hwnd) ShowWindow(win->hwnd, SW_RESTORE);
}

void husk_native_minimize(HuskNativeWindow* win) {
    if (win && !win->closed && win->hwnd) ShowWindow(win->hwnd, SW_MINIMIZE);
}

void husk_native_set_fullscreen(HuskNativeWindow* win, int32_t fullscreen) {
    if (!win || win->closed || !win->hwnd) return;
    if ((fullscreen != 0) == (win->fullscreen != 0)) return;
    if (fullscreen) {
        win->prev_style = static_cast<DWORD>(GetWindowLongPtrW(win->hwnd, GWL_STYLE));
        win->prev_placement.length = sizeof(win->prev_placement);
        GetWindowPlacement(win->hwnd, &win->prev_placement);
        MONITORINFO mi{ sizeof(mi) };
        if (GetMonitorInfoW(MonitorFromWindow(win->hwnd, MONITOR_DEFAULTTOPRIMARY), &mi)) {
            SetWindowLongPtrW(win->hwnd, GWL_STYLE, win->prev_style & ~WS_OVERLAPPEDWINDOW);
            SetWindowPos(
                win->hwnd, HWND_TOP,
                mi.rcMonitor.left, mi.rcMonitor.top,
                mi.rcMonitor.right - mi.rcMonitor.left,
                mi.rcMonitor.bottom - mi.rcMonitor.top,
                SWP_NOOWNERZORDER | SWP_FRAMECHANGED
            );
            win->fullscreen = 1;
        }
    } else {
        SetWindowLongPtrW(win->hwnd, GWL_STYLE, win->prev_style);
        SetWindowPlacement(win->hwnd, &win->prev_placement);
        SetWindowPos(win->hwnd, nullptr, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_FRAMECHANGED);
        win->fullscreen = 0;
    }
}

void husk_native_center(HuskNativeWindow* win) {
    if (!win || win->closed || !win->hwnd) return;
    RECT rc{};
    GetWindowRect(win->hwnd, &rc);
    int w = rc.right - rc.left;
    int h = rc.bottom - rc.top;
    int sw = GetSystemMetrics(SM_CXSCREEN);
    int sh = GetSystemMetrics(SM_CYSCREEN);
    SetWindowPos(win->hwnd, nullptr, (sw - w) / 2, (sh - h) / 2, 0, 0, SWP_NOSIZE | SWP_NOZORDER);
}

void husk_native_show(HuskNativeWindow* win) {
    if (win && !win->closed && win->hwnd) ShowWindow(win->hwnd, SW_SHOW);
}

void husk_native_hide(HuskNativeWindow* win) {
    if (win && !win->closed && win->hwnd) ShowWindow(win->hwnd, SW_HIDE);
}

void husk_native_focus(HuskNativeWindow* win) {
    if (!win || win->closed || !win->hwnd) return;
    ShowWindow(win->hwnd, SW_SHOW);
    SetForegroundWindow(win->hwnd);
}

int32_t husk_native_is_maximized(HuskNativeWindow* win) {
    return (win && !win->closed && win->hwnd && IsZoomed(win->hwnd)) ? 1 : 0;
}

int32_t husk_native_is_fullscreen(HuskNativeWindow* win) {
    return (win && !win->closed && win->fullscreen) ? 1 : 0;
}

void husk_native_set_background_color(HuskNativeWindow* win, const char* hex_color) {
    if (!win || !win->controller || !hex_color || hex_color[0] == '\0') return;
    const char* p = hex_color[0] == '#' ? hex_color + 1 : hex_color;
    unsigned int r = 0, g = 0, b = 0, a = 255;
    size_t len = std::strlen(p);
    if (len == 6 && std::sscanf(p, "%02x%02x%02x", &r, &g, &b) == 3) {
        a = 255;
    } else if (len == 8 && std::sscanf(p, "%02x%02x%02x%02x", &r, &g, &b, &a) == 4) {
    } else {
        return;
    }
    ComPtr<ICoreWebView2Controller2> ctrl2;
    if (SUCCEEDED(win->controller.As(&ctrl2)) && ctrl2) {
        COREWEBVIEW2_COLOR color{
            static_cast<BYTE>(a),
            static_cast<BYTE>(r),
            static_cast<BYTE>(g),
            static_cast<BYTE>(b)
        };
        ctrl2->put_DefaultBackgroundColor(color);
    }
}

int32_t husk_native_open_external(HuskNativeWindow* win, const char* url) {
    (void)win;
    if (!url || url[0] == '\0') return 0;
    auto res = reinterpret_cast<INT_PTR>(
        ShellExecuteW(nullptr, L"open", utf8_to_wide(url).c_str(), nullptr, nullptr, SW_SHOWNORMAL)
    );
    return res > 32 ? 1 : 0;
}

void husk_native_navigate(HuskNativeWindow* win, const char* url) {
    if (!win || win->closed || !url) return;
    if (win->webview) {
        win->webview->Navigate(utf8_to_wide(url).c_str());
    } else {
        win->pending_url = url;
        win->pending_html.clear();
    }
}

void husk_native_set_html(HuskNativeWindow* win, const char* html, const char* base_url) {
    if (!win || win->closed || !html) return;
    (void)base_url;
    if (win->webview) {
        win->webview->NavigateToString(utf8_to_wide(html).c_str());
    } else {
        win->pending_html = html;
        win->pending_url.clear();
    }
}

void husk_native_reload(HuskNativeWindow* win) {
    if (win && !win->closed && win->webview) win->webview->Reload();
}

void husk_native_go_back(HuskNativeWindow* win) {
    if (win && !win->closed && win->webview) win->webview->GoBack();
}

void husk_native_go_forward(HuskNativeWindow* win) {
    if (win && !win->closed && win->webview) win->webview->GoForward();
}

void husk_native_stop_loading(HuskNativeWindow* win) {
    if (win && !win->closed && win->webview) win->webview->Stop();
}

void husk_native_set_always_on_top(HuskNativeWindow* win, int32_t enabled) {
    if (!win || win->closed || !win->hwnd) return;
    SetWindowPos(
        win->hwnd,
        enabled ? HWND_TOPMOST : HWND_NOTOPMOST,
        0, 0, 0, 0,
        SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE
    );
}

void husk_native_set_skip_taskbar(HuskNativeWindow* win, int32_t enabled) {
    if (!win || win->closed || !win->hwnd) return;
    LONG_PTR ex = GetWindowLongPtrW(win->hwnd, GWL_EXSTYLE);
    if (enabled) {
        ex = (ex | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW;
    } else {
        ex = (ex & ~WS_EX_TOOLWINDOW) | WS_EX_APPWINDOW;
    }
    SetWindowLongPtrW(win->hwnd, GWL_EXSTYLE, ex);
}

void husk_native_set_opacity(HuskNativeWindow* win, double opacity) {
    if (!win || win->closed || !win->hwnd) return;
    LONG_PTR ex = GetWindowLongPtrW(win->hwnd, GWL_EXSTYLE);
    if (opacity < 1.0) {
        SetWindowLongPtrW(win->hwnd, GWL_EXSTYLE, ex | WS_EX_LAYERED);
        SetLayeredWindowAttributes(win->hwnd, 0, static_cast<BYTE>(opacity * 255.0), LWA_ALPHA);
    } else {
        SetWindowLongPtrW(win->hwnd, GWL_EXSTYLE, ex & ~WS_EX_LAYERED);
    }
}

void husk_native_start_drag(HuskNativeWindow* win) {
    if (!win || win->closed || !win->hwnd) return;
    ReleaseCapture();
    SendMessageW(win->hwnd, WM_NCLBUTTONDOWN, HTCAPTION, 0);
}

void husk_native_set_zoom(HuskNativeWindow* win, double zoom) {
    if (win && !win->closed && win->controller) {
        win->controller->put_ZoomFactor(zoom);
    }
}

double husk_native_get_zoom(HuskNativeWindow* win) {
    if (!win || win->closed || !win->controller) return 1.0;
    double z = 1.0;
    win->controller->get_ZoomFactor(&z);
    return z;
}

void husk_native_open_dev_tools(HuskNativeWindow* win) {
    if (win && !win->closed && win->webview) {
        win->webview->OpenDevToolsWindow();
    }
}

void husk_native_close_dev_tools(HuskNativeWindow* win) {
    (void)win;
}

int32_t husk_native_can_go_back(HuskNativeWindow* win) {
    if (!win || win->closed || !win->webview) return 0;
    BOOL can = FALSE;
    win->webview->get_CanGoBack(&can);
    return can ? 1 : 0;
}

int32_t husk_native_can_go_forward(HuskNativeWindow* win) {
    if (!win || win->closed || !win->webview) return 0;
    BOOL can = FALSE;
    win->webview->get_CanGoForward(&can);
    return can ? 1 : 0;
}

char* husk_native_get_title(HuskNativeWindow* win) {
    if (!win || win->closed || !win->webview) return nullptr;
    LPWSTR title = nullptr;
    if (SUCCEEDED(win->webview->get_DocumentTitle(&title)) && title) {
        char* out = wide_to_utf8_dup(title);
        CoTaskMemFree(title);
        return out;
    }
    return nullptr;
}

char* husk_native_get_url(HuskNativeWindow* win) {
    if (!win || win->closed || !win->webview) return nullptr;
    LPWSTR uri = nullptr;
    if (SUCCEEDED(win->webview->get_Source(&uri)) && uri) {
        char* out = wide_to_utf8_dup(uri);
        CoTaskMemFree(uri);
        return out;
    }
    return nullptr;
}

int32_t husk_native_eval(HuskNativeWindow* win, const char* js) {
    if (!win || win->closed || !win->webview || !js) return 0;
    win->webview->ExecuteScript(utf8_to_wide(js).c_str(), nullptr);
    return 1;
}

void husk_native_add_init_script(HuskNativeWindow* win, const char* js) {
    if (!win || win->closed || !js) return;
    std::wstring wjs = utf8_to_wide(js);
    win->init_scripts.push_back(wjs);
    if (win->webview) {
        win->webview->AddScriptToExecuteOnDocumentCreated(wjs.c_str(), nullptr);
    }
}

void husk_native_set_binding_script(HuskNativeWindow* win, const char* js) {
    if (!win || win->closed) return;
    win->binding_script = js ? utf8_to_wide(js) : L"";
    if (win->webview && !win->binding_script.empty()) {
        win->webview->AddScriptToExecuteOnDocumentCreated(win->binding_script.c_str(), nullptr);
    }
}

void husk_native_register_scheme(HuskNativeWindow* win, const char* scheme) {
    if (!win || !scheme || scheme[0] == '\0') return;
    std::wstring ws = utf8_to_wide(scheme);
    win->schemes.push_back(ws);
    if (win->webview) {
        std::wstring filter = ws + L"://*";
        win->webview->AddWebResourceRequestedFilter(filter.c_str(), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
    }
}

char* husk_native_scheme_request_get_method(void* request_handle) {
    if (!request_handle) return nullptr;
    auto* handle = static_cast<SchemeRequestHandle*>(request_handle);
    ComPtr<ICoreWebView2WebResourceRequest> req;
    if (FAILED(handle->args->get_Request(&req)) || !req) return nullptr;
    LPWSTR raw_method = nullptr;
    if (FAILED(req->get_Method(&raw_method)) || !raw_method) return nullptr;
    char* out = wide_to_utf8_dup(raw_method);
    CoTaskMemFree(raw_method);
    return out;
}

static const wchar_t* http_reason_phrase(int32_t status_code) {
    switch (status_code) {
        case 200: return L"OK";
        case 201: return L"Created";
        case 204: return L"No Content";
        case 301: return L"Moved Permanently";
        case 302: return L"Found";
        case 304: return L"Not Modified";
        case 400: return L"Bad Request";
        case 401: return L"Unauthorized";
        case 403: return L"Forbidden";
        case 404: return L"Not Found";
        case 405: return L"Method Not Allowed";
        case 500: return L"Internal Server Error";
        default: return L"OK";
    }
}

void husk_native_scheme_finish(
    void* request_handle,
    const uint8_t* data,
    size_t len,
    const char* mime_type
) {
    husk_native_scheme_finish_with_response(request_handle, data, len, mime_type, 200, nullptr);
}

void husk_native_scheme_finish_with_response(
    void* request_handle,
    const uint8_t* data,
    size_t len,
    const char* mime_type,
    int32_t status_code,
    const char* headers_crlf
) {
    if (!request_handle) return;
    auto* handle = static_cast<SchemeRequestHandle*>(request_handle);
    HGLOBAL mem = GlobalAlloc(GMEM_MOVEABLE, len > 0 ? len : 1);
    if (mem && data && len > 0) {
        void* ptr = GlobalLock(mem);
        if (ptr) {
            std::memcpy(ptr, data, len);
            GlobalUnlock(mem);
        }
    }
    ComPtr<IStream> stream;
    CreateStreamOnHGlobal(mem, TRUE, &stream);
    int32_t code = status_code > 0 ? status_code : 200;
    std::wstring headers = L"Content-Type: " + utf8_to_wide(mime_type ? mime_type : "application/octet-stream");
    if (headers_crlf && headers_crlf[0] != '\0') {
        headers += L"\r\n";
        headers += utf8_to_wide(headers_crlf);
    }
    ComPtr<ICoreWebView2WebResourceResponse> resp;
    if (SUCCEEDED(handle->env->CreateWebResourceResponse(
            stream.Get(),
            code,
            http_reason_phrase(code),
            headers.c_str(),
            &resp)) && resp) {
        handle->args->put_Response(resp.Get());
    }
    delete handle;
}

void husk_native_scheme_finish_error(void* request_handle, const char* message) {
    if (!request_handle) return;
    auto* handle = static_cast<SchemeRequestHandle*>(request_handle);
    std::wstring reason = utf8_to_wide(message ? message : "Not Found");
    ComPtr<ICoreWebView2WebResourceResponse> resp;
    if (SUCCEEDED(handle->env->CreateWebResourceResponse(nullptr, 404, reason.c_str(), L"Content-Type: text/plain", &resp)) && resp) {
        handle->args->put_Response(resp.Get());
    }
    delete handle;
}

struct HuskNativeFilterList {
    std::vector<std::string> names;
    std::vector<std::string> patterns;
    std::vector<HuskNativeFileFilter> items;
};

HuskNativeFilterList* husk_native_filters_new(void) {
    return new HuskNativeFilterList();
}

void husk_native_filters_add(HuskNativeFilterList* list, const char* name, const char* patterns) {
    if (!list) return;
    list->names.emplace_back(name ? name : "");
    list->patterns.emplace_back(patterns ? patterns : "");
    list->items.clear();
    list->items.reserve(list->names.size());
    for (size_t i = 0; i < list->names.size(); ++i) {
        HuskNativeFileFilter f{};
        f.name = list->names[i].c_str();
        f.patterns = list->patterns[i].c_str();
        list->items.push_back(f);
    }
}

const HuskNativeFileFilter* husk_native_filters_data(const HuskNativeFilterList* list) {
    if (!list || list->items.empty()) return nullptr;
    return list->items.data();
}

int32_t husk_native_filters_count(const HuskNativeFilterList* list) {
    return list ? static_cast<int32_t>(list->items.size()) : 0;
}

void husk_native_filters_free(HuskNativeFilterList* list) {
    delete list;
}

static void apply_dialog_filters(
    IFileDialog* dlg,
    const HuskNativeFileFilter* filters,
    int32_t filter_count
) {
    if (!dlg || !filters || filter_count <= 0) return;
    std::vector<std::wstring> wide_names;
    std::vector<std::wstring> wide_specs;
    wide_names.reserve(static_cast<size_t>(filter_count));
    wide_specs.reserve(static_cast<size_t>(filter_count));
    for (int32_t i = 0; i < filter_count; ++i) {
        std::string spec = filters[i].patterns ? filters[i].patterns : "";
        for (char& ch : spec) {
            if (ch == '|') ch = ';';
        }
        if (spec.empty()) continue;
        std::string label = filters[i].name && filters[i].name[0] != '\0'
            ? filters[i].name
            : spec;
        wide_names.push_back(utf8_to_wide(label.c_str()));
        wide_specs.push_back(utf8_to_wide(spec.c_str()));
    }
    if (wide_specs.empty()) return;
    std::vector<COMDLG_FILTERSPEC> com_specs;
    com_specs.reserve(wide_specs.size());
    for (size_t i = 0; i < wide_specs.size(); ++i) {
        COMDLG_FILTERSPEC fs{};
        fs.pszName = wide_names[i].c_str();
        fs.pszSpec = wide_specs[i].c_str();
        com_specs.push_back(fs);
    }
    dlg->SetFileTypes(static_cast<UINT>(com_specs.size()), com_specs.data());
}

char* husk_native_open_file_dialog(
    HuskNativeWindow* win,
    const char* title,
    const HuskNativeFileFilter* filters,
    int32_t filter_count
) {
    ComPtr<IFileOpenDialog> dlg;
    if (FAILED(CoCreateInstance(CLSID_FileOpenDialog, nullptr, CLSCTX_ALL, IID_PPV_ARGS(&dlg)))) return nullptr;
    if (title && title[0] != '\0') dlg->SetTitle(utf8_to_wide(title).c_str());
    apply_dialog_filters(dlg.Get(), filters, filter_count);
    if (SUCCEEDED(dlg->Show(win ? win->hwnd : nullptr))) {
        ComPtr<IShellItem> item;
        if (SUCCEEDED(dlg->GetResult(&item)) && item) {
            PWSTR path = nullptr;
            if (SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH, &path)) && path) {
                char* out = wide_to_utf8_dup(path);
                CoTaskMemFree(path);
                return out;
            }
        }
    }
    return nullptr;
}

char* husk_native_open_files_dialog(
    HuskNativeWindow* win,
    const char* title,
    const HuskNativeFileFilter* filters,
    int32_t filter_count
) {
    ComPtr<IFileOpenDialog> dlg;
    if (FAILED(CoCreateInstance(CLSID_FileOpenDialog, nullptr, CLSCTX_ALL, IID_PPV_ARGS(&dlg)))) return nullptr;
    DWORD opts = 0;
    dlg->GetOptions(&opts);
    dlg->SetOptions(opts | FOS_ALLOWMULTISELECT);
    if (title && title[0] != '\0') dlg->SetTitle(utf8_to_wide(title).c_str());
    apply_dialog_filters(dlg.Get(), filters, filter_count);
    if (SUCCEEDED(dlg->Show(win ? win->hwnd : nullptr))) {
        ComPtr<IShellItemArray> items;
        if (SUCCEEDED(dlg->GetResults(&items)) && items) {
            DWORD count = 0;
            items->GetCount(&count);
            std::string joined;
            for (DWORD i = 0; i < count; ++i) {
                ComPtr<IShellItem> item;
                if (SUCCEEDED(items->GetItemAt(i, &item)) && item) {
                    PWSTR path = nullptr;
                    if (SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH, &path)) && path) {
                        if (!joined.empty()) joined += "\n";
                        joined += wide_to_utf8(path);
                        CoTaskMemFree(path);
                    }
                }
            }
            if (!joined.empty()) {
                char* out = static_cast<char*>(std::malloc(joined.size() + 1));
                if (out) std::memcpy(out, joined.c_str(), joined.size() + 1);
                return out;
            }
        }
    }
    return nullptr;
}

char* husk_native_open_folder_dialog(HuskNativeWindow* win, const char* title) {
    ComPtr<IFileOpenDialog> dlg;
    if (FAILED(CoCreateInstance(CLSID_FileOpenDialog, nullptr, CLSCTX_ALL, IID_PPV_ARGS(&dlg)))) return nullptr;
    DWORD opts = 0;
    dlg->GetOptions(&opts);
    dlg->SetOptions(opts | FOS_PICKFOLDERS);
    if (title && title[0] != '\0') dlg->SetTitle(utf8_to_wide(title).c_str());
    if (SUCCEEDED(dlg->Show(win ? win->hwnd : nullptr))) {
        ComPtr<IShellItem> item;
        if (SUCCEEDED(dlg->GetResult(&item)) && item) {
            PWSTR path = nullptr;
            if (SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH, &path)) && path) {
                char* out = wide_to_utf8_dup(path);
                CoTaskMemFree(path);
                return out;
            }
        }
    }
    return nullptr;
}

char* husk_native_save_file_dialog(
    HuskNativeWindow* win,
    const char* title,
    const char* default_name,
    const HuskNativeFileFilter* filters,
    int32_t filter_count
) {
    ComPtr<IFileSaveDialog> dlg;
    if (FAILED(CoCreateInstance(CLSID_FileSaveDialog, nullptr, CLSCTX_ALL, IID_PPV_ARGS(&dlg)))) return nullptr;
    if (title && title[0] != '\0') dlg->SetTitle(utf8_to_wide(title).c_str());
    if (default_name && default_name[0] != '\0') dlg->SetFileName(utf8_to_wide(default_name).c_str());
    apply_dialog_filters(dlg.Get(), filters, filter_count);
    if (SUCCEEDED(dlg->Show(win ? win->hwnd : nullptr))) {
        ComPtr<IShellItem> item;
        if (SUCCEEDED(dlg->GetResult(&item)) && item) {
            PWSTR path = nullptr;
            if (SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH, &path)) && path) {
                char* out = wide_to_utf8_dup(path);
                CoTaskMemFree(path);
                return out;
            }
        }
    }
    return nullptr;
}

void husk_native_alert_dialog(
    HuskNativeWindow* win,
    const char* title,
    const char* message,
    const char* kind
) {
    UINT flags = MB_OK | MB_ICONINFORMATION;
    if (kind && std::strcmp(kind, "error") == 0) flags = MB_OK | MB_ICONERROR;
    else if (kind && std::strcmp(kind, "warning") == 0) flags = MB_OK | MB_ICONWARNING;
    MessageBoxW(
        win ? win->hwnd : nullptr,
        utf8_to_wide(message).c_str(),
        utf8_to_wide(title).c_str(),
        flags
    );
}

int32_t husk_native_confirm_dialog(
    HuskNativeWindow* win,
    const char* title,
    const char* message
) {
    int res = MessageBoxW(
        win ? win->hwnd : nullptr,
        utf8_to_wide(message).c_str(),
        utf8_to_wide(title).c_str(),
        MB_OKCANCEL | MB_ICONQUESTION
    );
    return res == IDOK ? 1 : 0;
}

void husk_native_set_clipboard(HuskNativeWindow* win, const char* text) {
    if (!OpenClipboard(win ? win->hwnd : nullptr)) return;
    EmptyClipboard();
    if (text) {
        std::wstring w = utf8_to_wide(text);
        size_t bytes = (w.size() + 1) * sizeof(wchar_t);
        HGLOBAL mem = GlobalAlloc(GMEM_MOVEABLE, bytes);
        if (mem) {
            void* ptr = GlobalLock(mem);
            if (ptr) {
                std::memcpy(ptr, w.c_str(), bytes);
                GlobalUnlock(mem);
                SetClipboardData(CF_UNICODETEXT, mem);
            }
        }
    }
    CloseClipboard();
}

char* husk_native_get_clipboard(HuskNativeWindow* win) {
    if (!OpenClipboard(win ? win->hwnd : nullptr)) return nullptr;
    char* out = nullptr;
    HANDLE data = GetClipboardData(CF_UNICODETEXT);
    if (data) {
        const wchar_t* w = static_cast<const wchar_t*>(GlobalLock(data));
        if (w) {
            out = wide_to_utf8_dup(w);
            GlobalUnlock(data);
        }
    }
    CloseClipboard();
    return out;
}

void husk_native_set_tray(
    HuskNativeWindow* win,
    const char* tooltip,
    const char* icon_path,
    HuskTrayActionFn on_show,
    HuskTrayActionFn on_quit,
    void* user_data
) {
    if (!win || !win->hwnd) return;
    husk_native_remove_tray(win);
    win->tray_show = on_show;
    win->tray_quit = on_quit;
    win->tray_user_data = user_data;
    NOTIFYICONDATAW nid{};
    nid.cbSize = sizeof(nid);
    nid.hWnd = win->hwnd;
    nid.uID = 1;
    nid.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP;
    nid.uCallbackMessage = WM_HUSK_TRAY;
    if (icon_path && icon_path[0] != '\0') {
        nid.hIcon = reinterpret_cast<HICON>(
            LoadImageW(nullptr, utf8_to_wide(icon_path).c_str(), IMAGE_ICON, 16, 16, LR_LOADFROMFILE)
        );
    }
    if (!nid.hIcon) nid.hIcon = LoadIconW(nullptr, reinterpret_cast<LPCWSTR>(IDI_APPLICATION));
    if (tooltip && tooltip[0] != '\0') {
        std::wstring tip = utf8_to_wide(tooltip);
        wcsncpy_s(nid.szTip, tip.c_str(), _TRUNCATE);
    }
    if (Shell_NotifyIconW(NIM_ADD, &nid)) {
        win->tray_data = nid;
        win->has_tray = 1;
    }
}

void husk_native_remove_tray(HuskNativeWindow* win) {
    if (!win || !win->has_tray) return;
    Shell_NotifyIconW(NIM_DELETE, &win->tray_data);
    win->has_tray = 0;
}
