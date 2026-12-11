//! UI Automation: is a labelled element visible, and where is it on screen (physical pixels).

use super::com::{describe_failure, Reason};
use crate::language::label_search_order;
use crate::ui_roles::UiaRoleMap;
use saarthi_contracts::{Lang, ScreenRect, UiTarget};
use std::time::{Duration, Instant};
use windows::core::{Interface, BSTR, VARIANT};
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_INPROC_SERVER};

use windows::Win32::UI::Accessibility::{
    CUIAutomation, IUIAutomation, IUIAutomation6, IUIAutomationCondition, PropertyConditionFlags_IgnoreCase, TreeScope_Descendants,
    UIA_BoundingRectanglePropertyId, UIA_ControlTypePropertyId, UIA_IsOffscreenPropertyId, UIA_NamePropertyId,
};

/// A search over a big window (a browser page) can be slow; past this the answer is "unknown", not "no".
pub const SEARCH_TIME_BUDGET: Duration = Duration::from_millis(400);
/// Bounds how long UI Automation waits for one unresponsive application.
const PROVIDER_TIMEOUT_MS: u32 = 400;

pub struct UiAutomationReader {
    automation: IUIAutomation,
    roles: UiaRoleMap,
}

/// Outcome of looking for one element.
pub enum Found {
    At(ScreenRect),
    NotThere,
}

impl UiAutomationReader {
    pub fn new(roles: UiaRoleMap) -> Result<Self, Reason> {
        // SAFETY: standard COM activation on an STA thread.
        let automation: IUIAutomation =
            unsafe { CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER) }.map_err(|error| describe_failure("starting UI Automation", &error))?;
        bound_provider_waits(&automation);
        Ok(Self { automation, roles })
    }

    /// Looks for `target` below `root_window`, trying the OS language label first, then the other.
    pub fn find(&self, root_window: HWND, target: &UiTarget, os_language: Lang) -> Result<Found, Reason> {
        let control_type = self.roles.control_type_id(&target.role).ok_or_else(|| format!("role {} is not mapped", target.role))?;
        let started = Instant::now();
        for lang in label_search_order(os_language) {
            if let Some(rect) = self.find_by_label(root_window, control_type, target.name.get(lang))? {
                return Ok(Found::At(rect));
            }
            if started.elapsed() > SEARCH_TIME_BUDGET {
                return Err("searching the window took too long".to_owned());
            }
        }
        Ok(Found::NotThere)
    }

    fn find_by_label(&self, root_window: HWND, control_type: i32, label: &str) -> Result<Option<ScreenRect>, Reason> {
        // SAFETY: COM calls on interfaces owned by `self` (STA thread); every result is checked.
        unsafe {
            let root = self.automation.ElementFromHandle(root_window).map_err(|error| describe_failure("reading the window", &error))?;
            let condition = self.label_condition(control_type, label)?;
            let cache = self.automation.CreateCacheRequest().map_err(|error| describe_failure("preparing the search", &error))?;
            cache.AddProperty(UIA_BoundingRectanglePropertyId).map_err(|error| describe_failure("preparing the search", &error))?;
            match root.FindFirstBuildCache(TreeScope_Descendants, &condition, &cache) {
                Ok(element) => {
                    let rect = element.CachedBoundingRectangle().map_err(|error| describe_failure("reading the element position", &error))?;
                    Ok(Some(ScreenRect {
                        x: f64::from(rect.left),
                        y: f64::from(rect.top),
                        width: f64::from(rect.right - rect.left),
                        height: f64::from(rect.bottom - rect.top),
                    }))
                }
                // "Nothing matched" comes back as success with no element, which the bindings report as an empty error.
                Err(error) if error.code().is_ok() => Ok(None),
                Err(error) => Err(describe_failure("searching the window", &error)),
            }
        }
    }

    /// ControlType AND Name (case-insensitive) AND not off-screen.
    fn label_condition(&self, control_type: i32, label: &str) -> Result<IUIAutomationCondition, Reason> {
        // SAFETY: COM calls on interfaces owned by `self`; every result is checked.
        unsafe {
            let of_type = self
                .automation
                .CreatePropertyCondition(UIA_ControlTypePropertyId, &VARIANT::from(control_type))
                .map_err(|error| describe_failure("building the search", &error))?;
            let named = self
                .automation
                .CreatePropertyConditionEx(UIA_NamePropertyId, &VARIANT::from(BSTR::from(label)), PropertyConditionFlags_IgnoreCase)
                .map_err(|error| describe_failure("building the search", &error))?;
            let on_screen = self
                .automation
                .CreatePropertyCondition(UIA_IsOffscreenPropertyId, &VARIANT::from(false))
                .map_err(|error| describe_failure("building the search", &error))?;
            let type_and_name = self.automation.CreateAndCondition(&of_type, &named).map_err(|error| describe_failure("building the search", &error))?;
            self.automation.CreateAndCondition(&type_and_name, &on_screen).map_err(|error| describe_failure("building the search", &error))
        }
    }
}

/// Best effort: older Windows builds lack IUIAutomation6, and then only the request time budget applies.
fn bound_provider_waits(automation: &IUIAutomation) {
    if let Ok(newer) = automation.cast::<IUIAutomation6>() {
        // SAFETY: plain COM setters.
        unsafe {
            let _ = newer.SetConnectionTimeout(PROVIDER_TIMEOUT_MS);
            let _ = newer.SetTransactionTimeout(PROVIDER_TIMEOUT_MS);
        }
    }
}
