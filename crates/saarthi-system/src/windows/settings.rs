//! Reading OS settings: master volume, mute, Wi-Fi connection. Comparison lives in `crate::settings`.

use super::com::{describe_failure, Reason};
use crate::settings::{setting_result, SETTING_AUDIO_MUTED, SETTING_AUDIO_VOLUME, SETTING_WIFI_CONNECTED};
use saarthi_contracts::{CheckResult, SettingValue};
use windows::Win32::Foundation::HANDLE;
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
use windows::Win32::NetworkManagement::WiFi::{
    wlan_interface_state_connected, WlanCloseHandle, WlanEnumInterfaces, WlanFreeMemory, WlanOpenHandle, WLAN_INTERFACE_INFO_LIST,
};
use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_ALL};

/// WLAN API client version 2 is the Windows Vista and later API.
const WLAN_CLIENT_VERSION: u32 = 2;

pub fn evaluate_setting(key: &str, expected: &SettingValue) -> CheckResult {
    match read_setting(key) {
        Ok(Some(actual)) => setting_result(key, &actual, expected),
        Ok(None) => CheckResult::unknown(format!("setting {key} is not supported yet")),
        Err(reason) => CheckResult::unknown(reason),
    }
}

/// `Ok(None)` for a key this reader does not know.
fn read_setting(key: &str) -> Result<Option<SettingValue>, Reason> {
    match key {
        SETTING_AUDIO_VOLUME => Ok(Some(SettingValue::Number(master_volume_percent()?))),
        SETTING_AUDIO_MUTED => Ok(Some(SettingValue::Bool(master_muted()?))),
        SETTING_WIFI_CONNECTED => Ok(Some(SettingValue::Bool(wifi_connected()?))),
        _ => Ok(None),
    }
}

fn default_endpoint_volume() -> Result<IAudioEndpointVolume, Reason> {
    // SAFETY: standard COM activation on an STA thread; every result is checked.
    unsafe {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(|error| describe_failure("opening the audio devices", &error))?;
        let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia).map_err(|error| describe_failure("finding the speakers", &error))?;
        device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None).map_err(|error| describe_failure("opening the volume control", &error))
    }
}

fn master_volume_percent() -> Result<f64, Reason> {
    let endpoint = default_endpoint_volume()?;
    // SAFETY: plain COM getter.
    let scalar = unsafe { endpoint.GetMasterVolumeLevelScalar() }.map_err(|error| describe_failure("reading the volume", &error))?;
    Ok((f64::from(scalar) * 100.0).round())
}

fn master_muted() -> Result<bool, Reason> {
    let endpoint = default_endpoint_volume()?;
    // SAFETY: plain COM getter.
    unsafe { endpoint.GetMute() }.map(|muted| muted.as_bool()).map_err(|error| describe_failure("reading mute", &error))
}

struct WlanClient(HANDLE);

impl Drop for WlanClient {
    fn drop(&mut self) {
        // SAFETY: the handle came from `WlanOpenHandle`; closed once. Nothing useful to do on failure.
        let _ = unsafe { WlanCloseHandle(self.0, None) };
    }
}

fn wifi_connected() -> Result<bool, Reason> {
    let mut negotiated_version = 0u32;
    let mut client_handle = HANDLE::default();
    // SAFETY: out-pointers are valid locals.
    let opened = unsafe { WlanOpenHandle(WLAN_CLIENT_VERSION, None, &mut negotiated_version, &mut client_handle) };
    if opened != 0 {
        return Err(format!("opening the Wi-Fi service failed (code {opened})"));
    }
    let client = WlanClient(client_handle);
    let mut interface_list: *mut WLAN_INTERFACE_INFO_LIST = std::ptr::null_mut();
    // SAFETY: on success the API stores a list we must free with `WlanFreeMemory`.
    let enumerated = unsafe { WlanEnumInterfaces(client.0, None, &mut interface_list) };
    if enumerated != 0 || interface_list.is_null() {
        return Err(format!("listing Wi-Fi adapters failed (code {enumerated})"));
    }
    // SAFETY: the list is valid until freed; `InterfaceInfo` is a variable-length array of `dwNumberOfItems` entries.
    let connected = unsafe {
        let list = &*interface_list;
        let adapters = std::slice::from_raw_parts(list.InterfaceInfo.as_ptr(), list.dwNumberOfItems as usize);
        let any_connected = adapters.iter().any(|adapter| adapter.isState == wlan_interface_state_connected);
        WlanFreeMemory(interface_list as *const std::ffi::c_void);
        any_connected
    };
    Ok(connected)
}
