// macOS native backend shim for Husk (AppKit NSWindow + WebKit WKWebView).
// Implements the flat C ABI defined in `husk_native.h`.
// Build via `native/build.sh` on macOS (links Cocoa, WebKit, UniformTypeIdentifiers).

#import "husk_native.h"

#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#if __has_include(<UniformTypeIdentifiers/UniformTypeIdentifiers.h>)
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#endif
#include <stdlib.h>
#include <string.h>

@class HuskWindowDelegate;
@class HuskScriptHandler;
@class HuskSchemeHandler;
@class HuskTrayTarget;

struct HuskNativeWindow {
    NSWindow* window;
    WKWebView* webview;
    WKWebViewConfiguration* config;
    WKUserContentController* content_controller;
    HuskWindowDelegate* delegate;
    HuskScriptHandler* script_handler;
    HuskSchemeHandler* scheme_handler;
    NSStatusItem* status_item;
    HuskTrayTarget* tray_target;
    NSMutableArray<NSString*>* init_scripts;
    NSString* binding_script;
    HuskNativeCallbacks callbacks;
    int32_t closed;
    int32_t fullscreen;
    int32_t owns_loop;
};

static char* husk_strdup_ns(NSString* s) {
    if (!s) return NULL;
    const char* utf8 = [s UTF8String];
    if (!utf8) return NULL;
    size_t len = strlen(utf8);
    char* out = (char*)malloc(len + 1);
    if (!out) return NULL;
    memcpy(out, utf8, len + 1);
    return out;
}

static NSString* husk_ns(const char* s) {
    if (!s) return @"";
    return [NSString stringWithUTF8String:s] ?: @"";
}

static NSColor* husk_color_from_hex(const char* hex) {
    if (!hex || hex[0] == '\0') return nil;
    const char* p = hex[0] == '#' ? hex + 1 : hex;
    size_t len = strlen(p);
    unsigned int r = 0, g = 0, b = 0, a = 255;
    if (len == 6) {
        if (sscanf(p, "%02x%02x%02x", &r, &g, &b) != 3) return nil;
    } else if (len == 8) {
        if (sscanf(p, "%02x%02x%02x%02x", &r, &g, &b, &a) != 4) return nil;
    } else {
        return nil;
    }
    return [NSColor colorWithSRGBRed:(CGFloat)r / 255.0
                               green:(CGFloat)g / 255.0
                                blue:(CGFloat)b / 255.0
                               alpha:(CGFloat)a / 255.0];
}

static void husk_rebuild_user_scripts(HuskNativeWindow* win) {
    if (!win || !win->content_controller) return;
    [win->content_controller removeAllUserScripts];
    for (NSString* src in win->init_scripts) {
        WKUserScript* us = [[WKUserScript alloc] initWithSource:src
                                                  injectionTime:WKUserScriptInjectionTimeAtDocumentStart
                                               forMainFrameOnly:YES];
        [win->content_controller addUserScript:us];
    }
    if (win->binding_script && win->binding_script.length > 0) {
        WKUserScript* us = [[WKUserScript alloc] initWithSource:win->binding_script
                                                  injectionTime:WKUserScriptInjectionTimeAtDocumentStart
                                               forMainFrameOnly:YES];
        [win->content_controller addUserScript:us];
    }
}

static NSString* husk_extract_query(NSURL* url) {
    return url.query ?: @"";
}

// ---------------------------------------------------------------------------
// Objective-C Delegates & Handlers
// ---------------------------------------------------------------------------

@interface HuskWindowDelegate : NSObject <NSWindowDelegate, WKUIDelegate, WKNavigationDelegate>
@property (nonatomic, assign) HuskNativeWindow* owner;
@end

@implementation HuskWindowDelegate

- (BOOL)windowShouldClose:(NSWindow*)sender {
    (void)sender;
    if (self.owner && self.owner->callbacks.on_before_close) {
        return self.owner->callbacks.on_before_close(self.owner->callbacks.user_data) != 0;
    }
    return YES;
}

- (void)windowWillClose:(NSNotification*)notification {
    (void)notification;
    if (!self.owner || self.owner->closed) return;
    self.owner->closed = 1;
    if (self.owner->callbacks.on_closed) {
        self.owner->callbacks.on_closed(self.owner->callbacks.user_data);
    }
    if (self.owner->owns_loop) {
        [NSApp stop:nil];
        NSEvent* event = [NSEvent otherEventWithType:NSEventTypeApplicationDefined
                                            location:NSZeroPoint
                                       modifierFlags:0
                                           timestamp:0
                                        windowNumber:0
                                             context:nil
                                             subtype:0
                                               data1:0
                                               data2:0];
        [NSApp postEvent:event atStart:YES];
    }
}

- (void)windowDidEnterFullScreen:(NSNotification*)notification {
    (void)notification;
    if (self.owner) self.owner->fullscreen = 1;
}

- (void)windowDidExitFullScreen:(NSNotification*)notification {
    (void)notification;
    if (self.owner) self.owner->fullscreen = 0;
}

- (void)windowDidResize:(NSNotification*)notification {
    (void)notification;
    if (self.owner && self.owner->callbacks.on_resize) {
        NSRect f = self.owner->window.frame;
        self.owner->callbacks.on_resize(
            self.owner->callbacks.user_data,
            (int32_t)f.size.width,
            (int32_t)f.size.height
        );
    }
}

- (void)windowDidMove:(NSNotification*)notification {
    (void)notification;
    if (self.owner && self.owner->callbacks.on_move) {
        NSRect f = self.owner->window.frame;
        self.owner->callbacks.on_move(
            self.owner->callbacks.user_data,
            (int32_t)f.origin.x,
            (int32_t)f.origin.y
        );
    }
}

- (void)windowDidBecomeKey:(NSNotification*)notification {
    (void)notification;
    if (self.owner && self.owner->callbacks.on_focus) {
        self.owner->callbacks.on_focus(self.owner->callbacks.user_data);
    }
}

- (void)windowDidResignKey:(NSNotification*)notification {
    (void)notification;
    if (self.owner && self.owner->callbacks.on_blur) {
        self.owner->callbacks.on_blur(self.owner->callbacks.user_data);
    }
}

- (void)observeValueForKeyPath:(NSString*)keyPath
                      ofObject:(id)object
                        change:(NSDictionary<NSKeyValueChangeKey, id>*)change
                       context:(void*)context {
    (void)object;
    (void)change;
    (void)context;
    if (!self.owner || self.owner->closed) return;
    if ([keyPath isEqualToString:@"title"] && self.owner->callbacks.on_title_changed) {
        NSString* title = self.owner->webview.title ?: @"";
        self.owner->callbacks.on_title_changed(self.owner->callbacks.user_data, [title UTF8String]);
    }
}

- (WKWebView*)webView:(WKWebView*)webView
createWebViewWithConfiguration:(WKWebViewConfiguration*)configuration
   forNavigationAction:(WKNavigationAction*)navigationAction
        windowFeatures:(WKWindowFeatures*)windowFeatures {
    (void)webView;
    (void)configuration;
    (void)windowFeatures;
    if (navigationAction.request.URL && self.owner && self.owner->callbacks.on_new_window) {
        NSString* url = navigationAction.request.URL.absoluteString ?: @"";
        self.owner->callbacks.on_new_window(self.owner->callbacks.user_data, [url UTF8String]);
    }
    return nil;
}

@end

@interface HuskScriptHandler : NSObject <WKScriptMessageHandler>
@property (nonatomic, assign) HuskNativeWindow* owner;
@end

@implementation HuskScriptHandler

- (void)userContentController:(WKUserContentController*)userContentController
      didReceiveScriptMessage:(WKScriptMessage*)message {
    (void)userContentController;
    if (!self.owner || self.owner->closed || !self.owner->callbacks.on_script_message) return;
    NSString* body = nil;
    if ([message.body isKindOfClass:[NSString class]]) {
        body = (NSString*)message.body;
    } else if (message.body) {
        NSData* data = [NSJSONSerialization dataWithJSONObject:message.body options:0 error:nil];
        if (data) {
            body = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
        }
    }
    if (body) {
        self.owner->callbacks.on_script_message(self.owner->callbacks.user_data, [body UTF8String]);
    }
}

@end

@interface HuskSchemeHandler : NSObject <WKURLSchemeHandler>
@property (nonatomic, assign) HuskNativeWindow* owner;
@end

@implementation HuskSchemeHandler

- (void)webView:(WKWebView*)webView startURLSchemeTask:(id<WKURLSchemeTask>)urlSchemeTask {
    (void)webView;
    if (!self.owner || !self.owner->callbacks.on_scheme_request) {
        NSError* err = [NSError errorWithDomain:@"husk-uri-scheme" code:404 userInfo:nil];
        [urlSchemeTask didFailWithError:err];
        return;
    }
    NSURL* url = urlSchemeTask.request.URL;
    NSString* scheme = url.scheme ?: @"";
    NSString* path = url.path ?: @"/";
    NSString* query = husk_extract_query(url);
    NSString* fullUri = url.absoluteString ?: @"";
    void* handle = (__bridge_retained void*)urlSchemeTask;
    self.owner->callbacks.on_scheme_request(
        self.owner->callbacks.user_data,
        handle,
        [scheme UTF8String],
        [path UTF8String],
        [query UTF8String],
        [fullUri UTF8String]
    );
}

- (void)webView:(WKWebView*)webView stopURLSchemeTask:(id<WKURLSchemeTask>)urlSchemeTask {
    (void)webView;
    (void)urlSchemeTask;
}

@end

@interface HuskTrayTarget : NSObject
@property (nonatomic, assign) HuskTrayActionFn onShow;
@property (nonatomic, assign) HuskTrayActionFn onQuit;
@property (nonatomic, assign) void* userData;
@end

@implementation HuskTrayTarget
- (void)showAction:(id)sender {
    (void)sender;
    if (self.onShow) self.onShow(self.userData);
}
- (void)quitAction:(id)sender {
    (void)sender;
    if (self.onQuit) self.onQuit(self.userData);
}
@end

// ---------------------------------------------------------------------------
// Config & Callbacks Builders
// ---------------------------------------------------------------------------

HuskNativeConfig* husk_native_config_new(void) {
    return (HuskNativeConfig*)calloc(1, sizeof(HuskNativeConfig));
}

void husk_native_config_free(HuskNativeConfig* cfg) {
    free(cfg);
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
    HuskNativeCallbacks* cbs = (HuskNativeCallbacks*)calloc(1, sizeof(HuskNativeCallbacks));
    if (cbs) cbs->user_data = user_data;
    return cbs;
}

void husk_native_callbacks_free(HuskNativeCallbacks* cbs) {
    free(cbs);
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

// ---------------------------------------------------------------------------
// Public C ABI Implementation
// ---------------------------------------------------------------------------

HuskNativeWindow* husk_native_create(
    const HuskNativeConfig* config,
    const HuskNativeCallbacks* callbacks,
    const char** out_error
) {
    @autoreleasepool {
        if (!config || !callbacks) {
            if (out_error) *out_error = "Invalid null config or callbacks";
            return NULL;
        }

        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];

        HuskNativeWindow* win = (HuskNativeWindow*)calloc(1, sizeof(HuskNativeWindow));
        if (!win) {
            if (out_error) *out_error = "Out of memory allocating HuskNativeWindow";
            return NULL;
        }

        win->callbacks = *callbacks;
        win->init_scripts = [NSMutableArray array];

        win->content_controller = [[WKUserContentController alloc] init];
        win->script_handler = [[HuskScriptHandler alloc] init];
        win->script_handler.owner = win;
        [win->content_controller addScriptMessageHandler:win->script_handler name:@"husk"];

        win->config = [[WKWebViewConfiguration alloc] init];
        win->config.userContentController = win->content_controller;
        if (config->dev_tools) {
            [win->config.preferences setValue:@YES forKey:@"developerExtrasEnabled"];
        }

        win->scheme_handler = [[HuskSchemeHandler alloc] init];
        win->scheme_handler.owner = win;

        NSWindowStyleMask mask = NSWindowStyleMaskTitled | NSWindowStyleMaskClosable |
                                 NSWindowStyleMaskMiniaturizable | NSWindowStyleMaskResizable;
        if (!config->decorated) {
            mask = NSWindowStyleMaskBorderless | NSWindowStyleMaskResizable;
        } else if (!config->resizable) {
            mask &= ~NSWindowStyleMaskResizable;
        }

        CGFloat w = config->width > 0 ? (CGFloat)config->width : 900.0;
        CGFloat h = config->height > 0 ? (CGFloat)config->height : 640.0;
        NSRect rect = NSMakeRect(0, 0, w, h);

        win->window = [[NSWindow alloc] initWithContentRect:rect
                                                  styleMask:mask
                                                    backing:NSBackingStoreBuffered
                                                      defer:NO];
        win->delegate = [[HuskWindowDelegate alloc] init];
        win->delegate.owner = win;
        win->window.delegate = win->delegate;

        if (config->title && config->title[0] != '\0') {
            win->window.title = husk_ns(config->title);
        }
        if (config->min_width > 0 || config->min_height > 0) {
            win->window.minSize = NSMakeSize(config->min_width, config->min_height);
        }

        win->webview = [[WKWebView alloc] initWithFrame:NSMakeRect(0, 0, w, h)
                                          configuration:win->config];
        win->webview.UIDelegate = win->delegate;
        win->webview.navigationDelegate = win->delegate;
        win->webview.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
        [win->webview addObserver:win->delegate
                       forKeyPath:@"title"
                          options:NSKeyValueObservingOptionNew
                          context:nil];

        if (config->user_agent && config->user_agent[0] != '\0') {
            win->webview.customUserAgent = husk_ns(config->user_agent);
        }
        if (config->init_script && config->init_script[0] != '\0') {
            [win->init_scripts addObject:husk_ns(config->init_script)];
            husk_rebuild_user_scripts(win);
        }
        if (config->background_color && config->background_color[0] != '\0') {
            NSColor* c = husk_color_from_hex(config->background_color);
            if (c) {
                win->window.backgroundColor = c;
                [win->webview setValue:@NO forKey:@"drawsBackground"];
            }
        }
        if (config->icon_path && config->icon_path[0] != '\0') {
            NSImage* img = [[NSImage alloc] initWithContentsOfFile:husk_ns(config->icon_path)];
            if (img) [NSApp setApplicationIconImage:img];
        }

        win->window.contentView = win->webview;

        if (config->centered) {
            [win->window center];
        }
        if (config->maximized) {
            [win->window zoom:nil];
        }
        if (config->fullscreen) {
            [win->window toggleFullScreen:nil];
            win->fullscreen = 1;
        }

        [win->window makeKeyAndOrderFront:nil];
        [NSApp activateIgnoringOtherApps:YES];

        return win;
    }
}

void husk_native_destroy(HuskNativeWindow* win) {
    if (!win) return;
    @autoreleasepool {
        if (!win->closed) {
            win->closed = 1;
            [win->webview removeObserver:win->delegate forKeyPath:@"title"];
            [win->content_controller removeScriptMessageHandlerForName:@"husk"];
            [win->window close];
        }
        husk_native_remove_tray(win);
        free(win);
    }
}

void husk_native_run_loop(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    win->owns_loop = 1;
    [NSApp run];
    win->owns_loop = 0;
}

void husk_native_terminate(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    @autoreleasepool {
        win->closed = 1;
        [win->webview removeObserver:win->delegate forKeyPath:@"title"];
        [win->content_controller removeScriptMessageHandlerForName:@"husk"];
        [win->window orderOut:nil];
        if (win->callbacks.on_closed) {
            win->callbacks.on_closed(win->callbacks.user_data);
        }
        if (win->owns_loop) {
            [NSApp stop:nil];
        }
    }
}

int32_t husk_native_is_closed(HuskNativeWindow* win) {
    return (!win || win->closed) ? 1 : 0;
}

void husk_native_dispatch(HuskNativeWindow* win, HuskDispatchFn fn, void* task_data) {
    (void)win;
    if (!fn) return;
    dispatch_async(dispatch_get_main_queue(), ^{
        fn(task_data);
    });
}

void husk_native_free_string(char* str) {
    free(str);
}

void husk_native_set_title(HuskNativeWindow* win, const char* title) {
    if (!win || win->closed) return;
    win->window.title = husk_ns(title);
}

void husk_native_set_size(HuskNativeWindow* win, int32_t width, int32_t height) {
    if (!win || win->closed) return;
    [win->window setContentSize:NSMakeSize(width, height)];
}

void husk_native_set_min_size(HuskNativeWindow* win, int32_t width, int32_t height) {
    if (!win || win->closed) return;
    win->window.minSize = NSMakeSize(width > 0 ? width : 0, height > 0 ? height : 0);
}

void husk_native_set_max_size(HuskNativeWindow* win, int32_t width, int32_t height) {
    if (!win || win->closed) return;
    CGFloat mw = width > 0 ? (CGFloat)width : CGFLOAT_MAX;
    CGFloat mh = height > 0 ? (CGFloat)height : CGFLOAT_MAX;
    win->window.maxSize = NSMakeSize(mw, mh);
}

void husk_native_get_size(HuskNativeWindow* win, int32_t* out_width, int32_t* out_height) {
    if (!win || win->closed) {
        if (out_width) *out_width = 0;
        if (out_height) *out_height = 0;
        return;
    }
    NSSize sz = win->window.contentView.frame.size;
    if (out_width) *out_width = (int32_t)sz.width;
    if (out_height) *out_height = (int32_t)sz.height;
}

void husk_native_set_position(HuskNativeWindow* win, int32_t x, int32_t y) {
    if (!win || win->closed) return;
    [win->window setFrameTopLeftPoint:NSMakePoint(x, y)];
}

void husk_native_get_position(HuskNativeWindow* win, int32_t* out_x, int32_t* out_y) {
    if (!win || win->closed) {
        if (out_x) *out_x = 0;
        if (out_y) *out_y = 0;
        return;
    }
    NSRect frame = win->window.frame;
    if (out_x) *out_x = (int32_t)frame.origin.x;
    if (out_y) *out_y = (int32_t)frame.origin.y;
}

void husk_native_set_resizable(HuskNativeWindow* win, int32_t resizable) {
    if (!win || win->closed) return;
    NSWindowStyleMask mask = win->window.styleMask;
    if (resizable) mask |= NSWindowStyleMaskResizable;
    else mask &= ~NSWindowStyleMaskResizable;
    win->window.styleMask = mask;
}

void husk_native_set_decorated(HuskNativeWindow* win, int32_t decorated) {
    if (!win || win->closed) return;
    NSWindowStyleMask mask = win->window.styleMask;
    if (decorated) {
        mask |= NSWindowStyleMaskTitled | NSWindowStyleMaskClosable | NSWindowStyleMaskMiniaturizable;
        mask &= ~NSWindowStyleMaskBorderless;
    } else {
        mask &= ~(NSWindowStyleMaskTitled | NSWindowStyleMaskClosable | NSWindowStyleMaskMiniaturizable);
        mask |= NSWindowStyleMaskBorderless;
    }
    win->window.styleMask = mask;
}

void husk_native_set_icon(HuskNativeWindow* win, const char* path) {
    (void)win;
    if (!path || path[0] == '\0') return;
    NSImage* img = [[NSImage alloc] initWithContentsOfFile:husk_ns(path)];
    if (img) [NSApp setApplicationIconImage:img];
}

void husk_native_maximize(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    if (!win->window.isZoomed) [win->window zoom:nil];
}

void husk_native_unmaximize(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    if (win->window.isZoomed) [win->window zoom:nil];
}

void husk_native_minimize(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    [win->window miniaturize:nil];
}

void husk_native_set_fullscreen(HuskNativeWindow* win, int32_t fullscreen) {
    if (!win || win->closed) return;
    if ((fullscreen != 0) != (win->fullscreen != 0)) {
        [win->window toggleFullScreen:nil];
        win->fullscreen = fullscreen ? 1 : 0;
    }
}

void husk_native_center(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    [win->window center];
}

void husk_native_show(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    [win->window makeKeyAndOrderFront:nil];
}

void husk_native_hide(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    [win->window orderOut:nil];
}

void husk_native_focus(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    [NSApp activateIgnoringOtherApps:YES];
    [win->window makeKeyAndOrderFront:nil];
}

void husk_native_set_always_on_top(HuskNativeWindow* win, int32_t enabled) {
    if (!win || win->closed) return;
    win->window.level = enabled ? NSFloatingWindowLevel : NSNormalWindowLevel;
}

void husk_native_set_skip_taskbar(HuskNativeWindow* win, int32_t enabled) {
    (void)win;
    (void)enabled;
}

void husk_native_set_opacity(HuskNativeWindow* win, double opacity) {
    if (!win || win->closed) return;
    win->window.alphaValue = (CGFloat)opacity;
}

void husk_native_start_drag(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    NSEvent* ev = [NSApp currentEvent];
    if (ev) {
        [win->window performWindowDragWithEvent:ev];
    }
}

void husk_native_set_zoom(HuskNativeWindow* win, double zoom) {
    if (!win || win->closed) return;
    if (@available(macOS 11.0, *)) {
        win->webview.pageZoom = (CGFloat)zoom;
    }
}

double husk_native_get_zoom(HuskNativeWindow* win) {
    if (!win || win->closed) return 1.0;
    if (@available(macOS 11.0, *)) {
        return (double)win->webview.pageZoom;
    }
    return 1.0;
}

void husk_native_open_dev_tools(HuskNativeWindow* win) {
    (void)win;
}

void husk_native_close_dev_tools(HuskNativeWindow* win) {
    (void)win;
}

int32_t husk_native_is_maximized(HuskNativeWindow* win) {
    return (win && !win->closed && win->window.isZoomed) ? 1 : 0;
}

int32_t husk_native_is_fullscreen(HuskNativeWindow* win) {
    return (win && !win->closed && win->fullscreen) ? 1 : 0;
}

void husk_native_set_background_color(HuskNativeWindow* win, const char* hex_color) {
    if (!win || win->closed) return;
    NSColor* c = husk_color_from_hex(hex_color);
    if (c) {
        win->window.backgroundColor = c;
        [win->webview setValue:@NO forKey:@"drawsBackground"];
    }
}

int32_t husk_native_open_external(HuskNativeWindow* win, const char* url) {
    (void)win;
    if (!url || url[0] == '\0') return 0;
    NSURL* nsurl = [NSURL URLWithString:husk_ns(url)];
    if (!nsurl) return 0;
    return [[NSWorkspace sharedWorkspace] openURL:nsurl] ? 1 : 0;
}

void husk_native_navigate(HuskNativeWindow* win, const char* url) {
    if (!win || win->closed || !url) return;
    NSURL* nsurl = [NSURL URLWithString:husk_ns(url)];
    if (nsurl) {
        [win->webview loadRequest:[NSURLRequest requestWithURL:nsurl]];
    }
}

void husk_native_set_html(HuskNativeWindow* win, const char* html, const char* base_url) {
    if (!win || win->closed || !html) return;
    NSURL* base = (base_url && base_url[0] != '\0') ? [NSURL URLWithString:husk_ns(base_url)] : nil;
    [win->webview loadHTMLString:husk_ns(html) baseURL:base];
}

void husk_native_reload(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    [win->webview reload];
}

void husk_native_go_back(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    [win->webview goBack];
}

void husk_native_go_forward(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    [win->webview goForward];
}

void husk_native_stop_loading(HuskNativeWindow* win) {
    if (!win || win->closed) return;
    [win->webview stopLoading];
}

int32_t husk_native_can_go_back(HuskNativeWindow* win) {
    return (win && !win->closed && win->webview.canGoBack) ? 1 : 0;
}

int32_t husk_native_can_go_forward(HuskNativeWindow* win) {
    return (win && !win->closed && win->webview.canGoForward) ? 1 : 0;
}

char* husk_native_get_title(HuskNativeWindow* win) {
    if (!win || win->closed) return NULL;
    return husk_strdup_ns(win->webview.title ?: @"");
}

char* husk_native_get_url(HuskNativeWindow* win) {
    if (!win || win->closed) return NULL;
    return husk_strdup_ns(win->webview.URL.absoluteString ?: @"");
}

int32_t husk_native_eval(HuskNativeWindow* win, const char* js) {
    if (!win || win->closed || !js) return 0;
    [win->webview evaluateJavaScript:husk_ns(js) completionHandler:nil];
    return 1;
}

void husk_native_add_init_script(HuskNativeWindow* win, const char* js) {
    if (!win || win->closed || !js) return;
    [win->init_scripts addObject:husk_ns(js)];
    husk_rebuild_user_scripts(win);
}

void husk_native_set_binding_script(HuskNativeWindow* win, const char* js) {
    if (!win || win->closed) return;
    win->binding_script = js ? husk_ns(js) : @"";
    husk_rebuild_user_scripts(win);
}

void husk_native_register_scheme(HuskNativeWindow* win, const char* scheme) {
    if (!win || !win->config || !scheme || scheme[0] == '\0') return;
    // Note: WKWebViewConfiguration freezes URL scheme handlers once the WKWebView is
    // created. For schemes registered before navigation, attach on configuration.
    [win->config setURLSchemeHandler:win->scheme_handler forURLScheme:husk_ns(scheme)];
}

char* husk_native_scheme_request_get_method(void* request_handle) {
    if (!request_handle) return husk_strdup_ns(@"GET");
    id<WKURLSchemeTask> task = (__bridge id<WKURLSchemeTask>)request_handle;
    NSString* method = task.request.HTTPMethod ?: @"GET";
    return husk_strdup_ns(method);
}

void husk_native_scheme_finish(
    void* request_handle,
    const uint8_t* data,
    size_t len,
    const char* mime_type
) {
    husk_native_scheme_finish_with_response(request_handle, data, len, mime_type, 200, NULL);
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
    id<WKURLSchemeTask> task = (__bridge_transfer id<WKURLSchemeTask>)request_handle;
    NSString* mime = mime_type ? husk_ns(mime_type) : @"application/octet-stream";
    int32_t code = status_code > 0 ? status_code : 200;
    NSMutableDictionary<NSString*, NSString*>* headers = [NSMutableDictionary dictionary];
    headers[@"Content-Type"] = mime;
    if (headers_crlf && headers_crlf[0] != '\0') {
        NSArray<NSString*>* lines = [husk_ns(headers_crlf) componentsSeparatedByString:@"\r\n"];
        for (NSString* line in lines) {
            NSRange colon = [line rangeOfString:@":"];
            if (colon.location == NSNotFound) continue;
            NSString* key = [[line substringToIndex:colon.location]
                stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceCharacterSet]];
            NSString* val = [[line substringFromIndex:colon.location + 1]
                stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceCharacterSet]];
            if (key.length > 0) {
                headers[key] = val;
            }
        }
    }
    NSHTTPURLResponse* resp = [[NSHTTPURLResponse alloc] initWithURL:task.request.URL
                                                          statusCode:(NSInteger)code
                                                         HTTPVersion:@"HTTP/1.1"
                                                        headerFields:headers];
    [task didReceiveResponse:resp];
    if (data && len > 0) {
        [task didReceiveData:[NSData dataWithBytes:data length:len]];
    }
    [task didFinish];
}

void husk_native_scheme_finish_error(void* request_handle, const char* message) {
    if (!request_handle) return;
    id<WKURLSchemeTask> task = (__bridge_transfer id<WKURLSchemeTask>)request_handle;
    NSDictionary* info = message ? @{ NSLocalizedDescriptionKey: husk_ns(message) } : nil;
    NSError* err = [NSError errorWithDomain:@"husk-uri-scheme" code:404 userInfo:info];
    [task didFailWithError:err];
}

struct HuskNativeFilterList {
    HuskNativeFileFilter* items;
    char** owned_strings;
    int32_t count;
    int32_t cap;
    int32_t str_count;
    int32_t str_cap;
};

static char* husk_cstrdup(const char* s) {
    if (!s) s = "";
    size_t len = strlen(s);
    char* copy = (char*)malloc(len + 1);
    if (copy) memcpy(copy, s, len + 1);
    return copy;
}

HuskNativeFilterList* husk_native_filters_new(void) {
    return (HuskNativeFilterList*)calloc(1, sizeof(HuskNativeFilterList));
}

void husk_native_filters_add(HuskNativeFilterList* list, const char* name, const char* patterns) {
    if (!list) return;
    if (list->count >= list->cap) {
        int32_t next_cap = list->cap == 0 ? 4 : list->cap * 2;
        HuskNativeFileFilter* next = (HuskNativeFileFilter*)realloc(
            list->items,
            (size_t)next_cap * sizeof(HuskNativeFileFilter)
        );
        if (!next) return;
        list->items = next;
        list->cap = next_cap;
    }
    if (list->str_count + 2 > list->str_cap) {
        int32_t next_cap = list->str_cap == 0 ? 8 : list->str_cap * 2;
        char** next = (char**)realloc(list->owned_strings, (size_t)next_cap * sizeof(char*));
        if (!next) return;
        list->owned_strings = next;
        list->str_cap = next_cap;
    }
    char* name_copy = husk_cstrdup(name);
    char* pat_copy = husk_cstrdup(patterns);
    if (!name_copy || !pat_copy) {
        free(name_copy);
        free(pat_copy);
        return;
    }
    list->owned_strings[list->str_count++] = name_copy;
    list->owned_strings[list->str_count++] = pat_copy;
    list->items[list->count].name = name_copy;
    list->items[list->count].patterns = pat_copy;
    list->count++;
}

const HuskNativeFileFilter* husk_native_filters_data(const HuskNativeFilterList* list) {
    return list ? list->items : NULL;
}

int32_t husk_native_filters_count(const HuskNativeFilterList* list) {
    return list ? list->count : 0;
}

void husk_native_filters_free(HuskNativeFilterList* list) {
    if (!list) return;
    for (int32_t i = 0; i < list->str_count; i++) {
        free(list->owned_strings[i]);
    }
    free(list->owned_strings);
    free(list->items);
    free(list);
}

static void husk_apply_panel_filters(
    NSSavePanel* panel,
    const HuskNativeFileFilter* filters,
    int32_t filter_count
) {
    if (!panel || !filters || filter_count <= 0) return;
    NSMutableArray<NSString*>* exts = [NSMutableArray array];
    BOOL allowAll = NO;
    for (int32_t i = 0; i < filter_count; i++) {
        const char* raw = filters[i].patterns;
        if (!raw || raw[0] == '\0') continue;
        NSArray<NSString*>* parts = [husk_ns(raw) componentsSeparatedByString:@"|"];
        for (NSString* part in parts) {
            NSString* pat = [part stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceCharacterSet]];
            if (pat.length == 0) continue;
            if ([pat isEqualToString:@"*"] || [pat isEqualToString:@"*.*"]) {
                allowAll = YES;
                break;
            }
            if ([pat hasPrefix:@"*."]) pat = [pat substringFromIndex:2];
            else if ([pat hasPrefix:@"."]) pat = [pat substringFromIndex:1];
            if (pat.length > 0 && ![exts containsObject:pat]) {
                [exts addObject:pat];
            }
        }
        if (allowAll) break;
    }
    if (allowAll || exts.count == 0) return;
    if (@available(macOS 11.0, *)) {
        NSMutableArray<UTType*>* types = [NSMutableArray array];
        for (NSString* ext in exts) {
            UTType* t = [UTType typeWithFilenameExtension:ext];
            if (t) [types addObject:t];
        }
        if (types.count > 0) {
            panel.allowedContentTypes = types;
        }
    } else {
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
        panel.allowedFileTypes = exts;
#pragma clang diagnostic pop
    }
}

char* husk_native_open_file_dialog(
    HuskNativeWindow* win,
    const char* title,
    const HuskNativeFileFilter* filters,
    int32_t filter_count
) {
    (void)win;
    NSOpenPanel* panel = [NSOpenPanel openPanel];
    panel.canChooseFiles = YES;
    panel.canChooseDirectories = NO;
    panel.allowsMultipleSelection = NO;
    if (title && title[0] != '\0') panel.title = husk_ns(title);
    husk_apply_panel_filters(panel, filters, filter_count);
    if ([panel runModal] == NSModalResponseOK && panel.URL) {
        return husk_strdup_ns(panel.URL.path);
    }
    return NULL;
}

char* husk_native_open_files_dialog(
    HuskNativeWindow* win,
    const char* title,
    const HuskNativeFileFilter* filters,
    int32_t filter_count
) {
    (void)win;
    NSOpenPanel* panel = [NSOpenPanel openPanel];
    panel.canChooseFiles = YES;
    panel.canChooseDirectories = NO;
    panel.allowsMultipleSelection = YES;
    if (title && title[0] != '\0') panel.title = husk_ns(title);
    husk_apply_panel_filters(panel, filters, filter_count);
    if ([panel runModal] == NSModalResponseOK && panel.URLs.count > 0) {
        NSMutableArray<NSString*>* paths = [NSMutableArray array];
        for (NSURL* u in panel.URLs) {
            if (u.path) [paths addObject:u.path];
        }
        return husk_strdup_ns([paths componentsJoinedByString:@"\n"]);
    }
    return NULL;
}

char* husk_native_open_folder_dialog(HuskNativeWindow* win, const char* title) {
    (void)win;
    NSOpenPanel* panel = [NSOpenPanel openPanel];
    panel.canChooseFiles = NO;
    panel.canChooseDirectories = YES;
    panel.allowsMultipleSelection = NO;
    if (title && title[0] != '\0') panel.title = husk_ns(title);
    if ([panel runModal] == NSModalResponseOK && panel.URL) {
        return husk_strdup_ns(panel.URL.path);
    }
    return NULL;
}

char* husk_native_save_file_dialog(
    HuskNativeWindow* win,
    const char* title,
    const char* default_name,
    const HuskNativeFileFilter* filters,
    int32_t filter_count
) {
    (void)win;
    NSSavePanel* panel = [NSSavePanel savePanel];
    if (title && title[0] != '\0') panel.title = husk_ns(title);
    if (default_name && default_name[0] != '\0') panel.nameFieldStringValue = husk_ns(default_name);
    husk_apply_panel_filters(panel, filters, filter_count);
    if ([panel runModal] == NSModalResponseOK && panel.URL) {
        return husk_strdup_ns(panel.URL.path);
    }
    return NULL;
}

void husk_native_alert_dialog(
    HuskNativeWindow* win,
    const char* title,
    const char* message,
    const char* kind
) {
    (void)win;
    NSAlert* alert = [[NSAlert alloc] init];
    if (title) alert.messageText = husk_ns(title);
    if (message) alert.informativeText = husk_ns(message);
    if (kind && strcmp(kind, "error") == 0) {
        alert.alertStyle = NSAlertStyleCritical;
    } else if (kind && strcmp(kind, "warning") == 0) {
        alert.alertStyle = NSAlertStyleWarning;
    } else {
        alert.alertStyle = NSAlertStyleInformational;
    }
    [alert runModal];
}

int32_t husk_native_confirm_dialog(
    HuskNativeWindow* win,
    const char* title,
    const char* message
) {
    (void)win;
    NSAlert* alert = [[NSAlert alloc] init];
    if (title) alert.messageText = husk_ns(title);
    if (message) alert.informativeText = husk_ns(message);
    [alert addButtonWithTitle:@"OK"];
    [alert addButtonWithTitle:@"Cancel"];
    return [alert runModal] == NSAlertFirstButtonReturn ? 1 : 0;
}

void husk_native_set_clipboard(HuskNativeWindow* win, const char* text) {
    (void)win;
    NSPasteboard* pb = [NSPasteboard generalPasteboard];
    [pb clearContents];
    if (text) {
        [pb setString:husk_ns(text) forType:NSPasteboardTypeString];
    }
}

char* husk_native_get_clipboard(HuskNativeWindow* win) {
    (void)win;
    NSPasteboard* pb = [NSPasteboard generalPasteboard];
    NSString* str = [pb stringForType:NSPasteboardTypeString];
    return str ? husk_strdup_ns(str) : NULL;
}

void husk_native_set_tray(
    HuskNativeWindow* win,
    const char* tooltip,
    const char* icon_path,
    HuskTrayActionFn on_show,
    HuskTrayActionFn on_quit,
    void* user_data
) {
    if (!win) return;
    husk_native_remove_tray(win);
    win->status_item = [[NSStatusBar systemStatusBar] statusItemWithLength:NSVariableStatusItemLength];
    if (icon_path && icon_path[0] != '\0') {
        NSImage* img = [[NSImage alloc] initWithContentsOfFile:husk_ns(icon_path)];
        if (img) {
            img.size = NSMakeSize(18, 18);
            win->status_item.button.image = img;
        }
    }
    if (tooltip && tooltip[0] != '\0') {
        win->status_item.button.toolTip = husk_ns(tooltip);
    }
    win->tray_target = [[HuskTrayTarget alloc] init];
    win->tray_target.onShow = on_show;
    win->tray_target.onQuit = on_quit;
    win->tray_target.userData = user_data;

    NSMenu* menu = [[NSMenu alloc] init];
    NSMenuItem* showItem = [[NSMenuItem alloc] initWithTitle:@"Show"
                                                      action:@selector(showAction:)
                                               keyEquivalent:@""];
    showItem.target = win->tray_target;
    [menu addItem:showItem];
    [menu addItem:[NSMenuItem separatorItem]];
    NSMenuItem* quitItem = [[NSMenuItem alloc] initWithTitle:@"Quit"
                                                      action:@selector(quitAction:)
                                               keyEquivalent:@""];
    quitItem.target = win->tray_target;
    [menu addItem:quitItem];
    win->status_item.menu = menu;
}

void husk_native_remove_tray(HuskNativeWindow* win) {
    if (!win || !win->status_item) return;
    [[NSStatusBar systemStatusBar] removeStatusItem:win->status_item];
    win->status_item = nil;
    win->tray_target = nil;
}
