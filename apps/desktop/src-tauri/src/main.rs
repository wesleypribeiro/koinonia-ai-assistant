//! Binário do shell Tauri (desktop). Invólucro fino: toda a lógica
//! fica na biblioteca (`src/lib.rs`), porque o build Android do
//! Tauri compila o alvo `--lib` — sem `lib.rs` ele falha com "no
//! library targets found in package".

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    lili_ai_desktop::run();
}
