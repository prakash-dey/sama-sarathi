//! The two window behaviours that exist for guiding a REAL task (PRD F1 "never blocking the task"):
//! the transparent click-through pointer overlay, and the compact always-on-top companion panel.

use saarthi_contracts::ScreenRect;
use std::sync::Mutex;
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Monitor, PhysicalPosition, PhysicalSize, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder,
};

pub const MAIN_WINDOW_LABEL: &str = "main";
pub const POINTER_WINDOW_LABEL: &str = "pointer";
/// Page the overlay shows (second Vite entry).
const POINTER_PAGE: &str = "pointer.html";
/// Event the overlay listens for; payload is a `ScreenRect` in the overlay's logical pixels.
pub const POINTER_TARGET_EVENT: &str = "pointer-target";

/// Compact panel size and its distance from the work-area corner, in logical pixels.
pub const COMPANION_WIDTH: f64 = 400.0;
pub const COMPANION_HEIGHT: f64 = 560.0;
pub const COMPANION_MARGIN: f64 = 16.0;
/// Must equal `minWidth` / `minHeight` of the main window in tauri.conf.json (restored after companion mode).
pub const MAIN_MIN_WIDTH: f64 = 1024.0;
pub const MAIN_MIN_HEIGHT: f64 = 700.0;

/// Window layout remembered while the companion panel is showing.
struct SavedLayout {
    size: PhysicalSize<u32>,
    position: PhysicalPosition<i32>,
    was_maximized: bool,
}

#[derive(Default)]
pub struct CompanionMemory(Mutex<Option<SavedLayout>>);

/// Rectangle in the overlay's logical coordinates: the overlay covers one monitor, so subtract the
/// monitor origin from the physical screen position, then divide by that monitor's scale factor.
pub fn to_overlay_logical(rect: ScreenRect, monitor_origin: (f64, f64), scale_factor: f64) -> ScreenRect {
    ScreenRect {
        x: (rect.x - monitor_origin.0) / scale_factor,
        y: (rect.y - monitor_origin.1) / scale_factor,
        width: rect.width / scale_factor,
        height: rect.height / scale_factor,
    }
}

/// Top-left (physical px) that puts a panel in the bottom-right of the work area, `margin` in from the edges.
pub fn bottom_right_position(work_origin: (f64, f64), work_size: (f64, f64), panel_size: (f64, f64), margin: f64) -> (f64, f64) {
    (work_origin.0 + work_size.0 - panel_size.0 - margin, work_origin.1 + work_size.1 - panel_size.1 - margin)
}

fn window_error(operation: &str, error: impl std::fmt::Display) -> String {
    log::warn!("window operation failed ({operation}): {error}");
    format!("window operation failed: {operation}")
}

fn find_window(app: &AppHandle, label: &str) -> Result<WebviewWindow, String> {
    app.get_webview_window(label).ok_or_else(|| format!("window not found: {label}"))
}

// ---------------------------------------------------------------------------------------------
// Pointer overlay
// ---------------------------------------------------------------------------------------------

/// Created hidden at startup; shown only while a real task points at something.
pub fn create_pointer_window(app: &AppHandle) -> Result<(), String> {
    let window = WebviewWindowBuilder::new(app, POINTER_WINDOW_LABEL, WebviewUrl::App(POINTER_PAGE.into()))
        .title("Saarthi pointer")
        .transparent(true)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focusable(false)
        .focused(false)
        .resizable(false)
        .shadow(false)
        .visible(false)
        .build()
        .map_err(|error| window_error("create pointer window", error))?;
    // On Linux a hidden window has no native surface yet and tao panics; it is applied after show instead.
    #[cfg(not(target_os = "linux"))]
    window.set_ignore_cursor_events(true).map_err(|error| window_error("click-through", error))?;
    #[cfg(target_os = "linux")]
    drop(window);
    Ok(())
}

fn target_monitor(app: &AppHandle) -> Result<Monitor, String> {
    app.primary_monitor()
        .map_err(|error| window_error("read monitor", error))?
        .ok_or_else(|| "no monitor found".to_string())
}

/// Cover the primary monitor exactly (monitors can change while the app runs).
fn fit_to_monitor(window: &WebviewWindow, monitor: &Monitor) -> Result<(), String> {
    window.set_position(*monitor.position()).map_err(|error| window_error("position overlay", error))?;
    window.set_size(*monitor.size()).map_err(|error| window_error("size overlay", error))
}

pub fn show_pointer(app: &AppHandle, rect: ScreenRect) -> Result<(), String> {
    let window = find_window(app, POINTER_WINDOW_LABEL)?;
    let monitor = target_monitor(app)?;
    fit_to_monitor(&window, &monitor)?;
    let origin = (f64::from(monitor.position().x), f64::from(monitor.position().y));
    let local = to_overlay_logical(rect, origin, monitor.scale_factor());
    app.emit_to(POINTER_WINDOW_LABEL, POINTER_TARGET_EVENT, local).map_err(|error| window_error("send pointer target", error))?;
    window.show().map_err(|error| window_error("show overlay", error))?;
    // After show: the native surface exists by now on every OS. Clicks must always pass through.
    window.set_ignore_cursor_events(true).map_err(|error| window_error("click-through", error))
}

pub fn hide_pointer(app: &AppHandle) -> Result<(), String> {
    find_window(app, POINTER_WINDOW_LABEL)?.hide().map_err(|error| window_error("hide overlay", error))
}

// ---------------------------------------------------------------------------------------------
// Companion mode
// ---------------------------------------------------------------------------------------------

pub fn set_companion_mode(app: &AppHandle, memory: &CompanionMemory, enabled: bool) -> Result<(), String> {
    let window = find_window(app, MAIN_WINDOW_LABEL)?;
    let mut saved = memory.0.lock().map_err(|_| "companion state unavailable".to_string())?;
    if enabled {
        if saved.is_some() {
            return Ok(()); // already compact: keep the ORIGINAL layout
        }
        *saved = Some(remember_layout(&window)?);
        enter_compact(app, &window)
    } else {
        match saved.take() {
            Some(layout) => restore_layout(&window, &layout),
            None => Ok(()),
        }
    }
}

fn remember_layout(window: &WebviewWindow) -> Result<SavedLayout, String> {
    Ok(SavedLayout {
        size: window.outer_size().map_err(|error| window_error("read size", error))?,
        position: window.outer_position().map_err(|error| window_error("read position", error))?,
        was_maximized: window.is_maximized().map_err(|error| window_error("read maximized", error))?,
    })
}

fn enter_compact(app: &AppHandle, window: &WebviewWindow) -> Result<(), String> {
    if window.is_maximized().unwrap_or(false) {
        window.unmaximize().map_err(|error| window_error("unmaximize", error))?;
    }
    // The normal minimum size would stop the panel from shrinking.
    window.set_min_size(None::<LogicalSize<f64>>).map_err(|error| window_error("clear minimum size", error))?;
    window.set_size(LogicalSize::new(COMPANION_WIDTH, COMPANION_HEIGHT)).map_err(|error| window_error("resize", error))?;
    window.set_always_on_top(true).map_err(|error| window_error("always on top", error))?;
    let monitor = target_monitor(app)?;
    let scale = monitor.scale_factor();
    let work_area = monitor.work_area();
    let (x, y) = bottom_right_position(
        (f64::from(work_area.position.x), f64::from(work_area.position.y)),
        (f64::from(work_area.size.width), f64::from(work_area.size.height)),
        (COMPANION_WIDTH * scale, COMPANION_HEIGHT * scale),
        COMPANION_MARGIN * scale,
    );
    // The monitor reports physical pixels; convert for the logical setter.
    window.set_position(LogicalPosition::new(x / scale, y / scale)).map_err(|error| window_error("position panel", error))
}

fn restore_layout(window: &WebviewWindow, layout: &SavedLayout) -> Result<(), String> {
    window.set_always_on_top(false).map_err(|error| window_error("always on top", error))?;
    window
        .set_min_size(Some(LogicalSize::new(MAIN_MIN_WIDTH, MAIN_MIN_HEIGHT)))
        .map_err(|error| window_error("restore minimum size", error))?;
    window.set_size(layout.size).map_err(|error| window_error("restore size", error))?;
    window.set_position(layout.position).map_err(|error| window_error("restore position", error))?;
    if layout.was_maximized {
        window.maximize().map_err(|error| window_error("maximize", error))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn overlay_coordinates_subtract_the_monitor_origin_then_divide_by_scale() {
        let rect = ScreenRect { x: 2000.0, y: 300.0, width: 150.0, height: 75.0 };
        let local = to_overlay_logical(rect, (1920.0, 0.0), 1.5);
        assert_eq!(local, ScreenRect { x: ((2000.0 - 1920.0) / 1.5), y: 200.0, width: 100.0, height: 50.0 });
    }

    #[test]
    fn the_panel_sits_in_the_bottom_right_of_the_work_area() {
        let (x, y) = bottom_right_position((0.0, 0.0), (1920.0, 1040.0), (400.0, 560.0), 16.0);
        assert_eq!((x, y), (1504.0, 464.0));
    }
}
