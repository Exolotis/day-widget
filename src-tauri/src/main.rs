// Day, the desktop widget for Windows and Mac.
// One frameless, see-through window showing the Day card on your desktop. It stays out of the
// taskbar, remembers where you put it, starts when you log in, and has a small icon near the clock.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{Manager, PhysicalPosition, Position};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_opener::OpenerExt;

// puts the widget in the top right corner of the screen it is on
fn to_corner(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        if let (Ok(Some(screen)), Ok(size)) = (win.current_monitor(), win.outer_size()) {
            let gap = (24.0 * screen.scale_factor()) as i32;
            let x = screen.position().x + screen.size().width as i32 - size.width as i32 - gap;
            let y = screen.position().y + gap;
            let _ = win.set_position(Position::Physical(PhysicalPosition { x, y }));
        }
    }
}

fn show(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.set_focus();
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show(app)))   // only one Day at a time
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .plugin(tauri_plugin_window_state::Builder::default().build())             // remembers where you put it
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);       // a widget, not a dock app

            // the very first time: start at login, and sit in the top right corner
            let handle = app.handle().clone();
            if let Ok(dir) = app.path().app_data_dir() {
                let flag = dir.join("first-run-done");
                if !flag.exists() {
                    let _ = std::fs::create_dir_all(&dir);
                    let _ = std::fs::write(&flag, "1");
                    let _ = handle.autolaunch().enable();
                    to_corner(&handle);
                }
            }

            // the small icon near the clock, with the options
            let show_item = MenuItem::with_id(app, "show", "Show Day", true, None::<&str>)?;
            let top = CheckMenuItem::with_id(app, "top", "Keep on top of other windows", true, false, None::<&str>)?;
            let login_on = app.autolaunch().is_enabled().unwrap_or(false);
            let login = CheckMenuItem::with_id(app, "login", "Start when I log in", true, login_on, None::<&str>)?;
            let corner = MenuItem::with_id(app, "corner", "Move back to the corner", true, None::<&str>)?;
            let site = MenuItem::with_id(app, "site", "Made by Prasanna, prasanna.lol", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit Day", true, None::<&str>)?;
            let line = PredefinedMenuItem::separator(app)?;
            let menu = Menu::with_items(app, &[&show_item, &top, &login, &corner, &line, &site, &quit])?;

            let top_item = top.clone();
            let login_item = login.clone();
            TrayIconBuilder::with_id("day")
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Day")
                .menu(&menu)
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "show" => show(app),
                    "top" => {
                        let on = top_item.is_checked().unwrap_or(false);
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.set_always_on_top(on);
                        }
                    }
                    "login" => {
                        let on = login_item.is_checked().unwrap_or(false);
                        let _ = if on { app.autolaunch().enable() } else { app.autolaunch().disable() };
                    }
                    "corner" => to_corner(app),
                    "site" => {
                        let _ = app.opener().open_url("https://prasanna.lol", None::<&str>);
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Day could not start");
}
