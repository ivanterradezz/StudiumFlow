#![windows_subsystem = "windows"]
use std::{
    env, fs,
    io::{self, BufRead, BufReader},
    os::windows::process::CommandExt,
    path::PathBuf,
    process::{Child, Command, Stdio},
};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    window::WindowBuilder,
};
use wry::{NewWindowResponse, WebContext, WebViewBuilder, WebViewBuilderExtWindows};

struct Server(Child);
impl Drop for Server {
    fn drop(&mut self) {
        drop(self.0.stdin.take());
        let _ = self.0.wait();
    }
}

fn run() -> Result<(), Box<dyn std::error::Error>> {
    let dir = env::current_exe()?.parent().unwrap().to_owned();
    let ui_test = env::args().any(|a| a == "--ui-test");
    let smoke = ui_test || env::args().any(|a| a == "--smoke-test");
    let data = if smoke {
        PathBuf::from(env::var_os("SMOKE_DATA_ROOT").ok_or("Missing test folder")?)
    } else {
        PathBuf::from(env::var_os("APPDATA").ok_or("Missing APPDATA")?).join("StudiumFlow")
    };
    fs::create_dir_all(&data)?;
    let node = dir.join("node.exe");
    let mut server = Server(
        Command::new(if node.exists() {
            node
        } else {
            PathBuf::from("node.exe")
        })
        .current_dir(&dir)
        .arg("start.mjs")
        .env("STUDIUM_ROOT", &data)
        .env("PORT", if smoke { "0" } else { "32417" })
        .creation_flags(0x08000000)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::from(fs::File::create(data.join("startup.log"))?))
        .spawn()?,
    );
    let mut line = String::new();
    BufReader::new(server.0.stdout.take().unwrap()).read_line(&mut line)?;
    let port: u16 = line
        .trim()
        .strip_prefix("Estudio listo en http://127.0.0.1:")
        .ok_or("Revisa startup.log en %APPDATA%\\StudiumFlow y cierra otras instancias.")?
        .parse()?;
    let url = format!("http://127.0.0.1:{port}/");
    if smoke && !ui_test {
        use io::{Read, Write};
        let mut stream = std::net::TcpStream::connect(("127.0.0.1", port))?;
        write!(
            stream,
            "GET /api/state HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n"
        )?;
        let mut response = String::new();
        stream.read_to_string(&mut response)?;
        if !response.contains("200 OK") || !response.contains("\"subjects\"") {
            return Err("API failed".into());
        }
        return Ok(());
    }
    let events = EventLoopBuilder::<bool>::with_user_event().build();
    let proxy = events.create_proxy();
    let timeout = events.create_proxy();
    if ui_test {
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(15));
            let _ = timeout.send_event(false);
        });
    }
    let window = WindowBuilder::new()
        .with_visible(!ui_test)
        .with_title("StudiumFlow")
        .with_inner_size(LogicalSize::new(1320, 900))
        .build(&events)?;
    let mut context = WebContext::new(Some(data.join("WebView2")));
    let builder = WebViewBuilder::new_with_web_context(&mut context)
        .with_url(&url)
        .with_additional_browser_args(
            "--disk-cache-size=8388608 --media-cache-size=4194304 --disable-background-networking",
        )
        .with_navigation_handler(move |target| target.starts_with(&url))
        .with_new_window_req_handler(|_, _| NewWindowResponse::Deny);
    let builder = if ui_test {
        builder.with_initialization_script("const poll = setInterval(() => { if(document.querySelector('nav button')) { clearInterval(poll); window.ipc.postMessage('ready'); } }, 100);")
            .with_ipc_handler(move |req| { let _ = proxy.send_event(req.body() == "ready"); })
    } else {
        builder
    };
    let view = builder.build(&window)?;
    let mut resources = Some((view, window, server, context));
    events.run(move |event, _, flow| {
        *flow = ControlFlow::Wait;
        if let Event::UserEvent(ok) = event {
            drop(resources.take());
            std::process::exit(if ok { 0 } else { 2 });
        }
        if let Event::WindowEvent {
            event: WindowEvent::CloseRequested,
            ..
        } = event
        {
            drop(resources.take());
            *flow = ControlFlow::Exit;
        }
    })
}

fn main() {
    if let Err(error) = run() {
        if !env::args().any(|a| a == "--smoke-test" || a == "--ui-test") {
            #[link(name = "user32")]
            extern "system" {
                fn MessageBoxW(hwnd: usize, text: *const u16, title: *const u16, flags: u32)
                    -> i32;
            }
            let wide = |s: &str| s.encode_utf16().chain(Some(0)).collect::<Vec<_>>();
            unsafe {
                MessageBoxW(
                    0,
                    wide(&format!("No se pudo iniciar StudiumFlow. {error}")).as_ptr(),
                    wide("StudiumFlow").as_ptr(),
                    16,
                );
            }
        }
        std::process::exit(1);
    }
}
