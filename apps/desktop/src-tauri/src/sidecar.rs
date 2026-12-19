//! Backend acompanhante (`sidecar`, tarefa 3.3).
//!
//! Ao abrir o app, o sidecar sobe o uvicorn com o Python do ambiente
//! do Applio e as variáveis do `.env` de `apps/api`, e desliga junto
//! ao fechar o app. Se o acompanhante falhar (Python não encontrado,
//! `.env` ausente, porta ocupada...), o app avisa e continua
//! funcionando com o backend manual — o fluxo atual, sem mudança.
//!
//! Nesta VM não existe o ambiente do Applio: o caminho do Python é
//! configurável (`LILI_APPLIO_PYTHON`, ou `applio_python` na
//! configuração do app) e o fallback manual funciona sem ele — o
//! sidecar só tenta subir quando encontra um Python válido.

use std::io;
use std::net::{TcpStream, ToSocketAddrs};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use crate::config::DEFAULT_APPLIO_PYTHON_CANDIDATES;

/// Erro do sidecar, com mensagem em português para exibir no app.
#[derive(Debug)]
pub enum SidecarError {
    /// Nenhum Python do Applio encontrado (nenhum candidato existe).
    PythonNaoEncontrado(Vec<PathBuf>),
    /// Nenhum diretório de `apps/api` válido encontrado.
    ApiDirNaoEncontrado(Vec<PathBuf>),
    /// O processo não subiu (spawn falhou).
    SpawnFalhou(io::Error),
    /// O backend não respondeu no tempo limite.
    HealthTimeout { host: String, port: u16 },
}

impl std::fmt::Display for SidecarError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SidecarError::PythonNaoEncontrado(tried) => {
                write!(
                    f,
                    "Python do ambiente do Applio não encontrado. Tentados: {}. \
                     Configure LILI_APPLIO_PYTHON ou o campo applio_python, ou \
                     suba o backend manualmente (dois comandos, como hoje).",
                    tried
                        .iter()
                        .map(|p| p.display().to_string())
                        .collect::<Vec<_>>()
                        .join(", ")
                )
            }
            SidecarError::ApiDirNaoEncontrado(tried) => {
                write!(
                    f,
                    "Diretório de apps/api não encontrado. Tentados: {}. \
                     Configure LILI_API_DIR ou o campo api_dir, ou suba o \
                     backend manualmente.",
                    tried
                        .iter()
                        .map(|p| p.display().to_string())
                        .collect::<Vec<_>>()
                        .join(", ")
                )
            }
            SidecarError::SpawnFalhou(err) => {
                write!(f, "Não foi possível iniciar o backend: {err}")
            }
            SidecarError::HealthTimeout { host, port } => {
                write!(
                    f,
                    "O backend não respondeu em {host}:{port} no tempo limite. \
                     Verifique o .env de apps/api ou suba o backend manualmente."
                )
            }
        }
    }
}

impl std::error::Error for SidecarError {}

/// Resolve o Python do ambiente do Applio.
///
/// Ordem: (1) caminho configurado, (2) `LILI_APPLIO_PYTHON`, (3)
/// candidatos padrão do Fedora. Só vale um caminho que exista e seja
/// executável — um caminho configurado que não existe é erro, não
/// silêncio, para o usuário saber o que corrigir.
pub fn resolve_applio_python(configured: Option<&str>) -> Result<PathBuf, SidecarError> {
    let env_path = std::env::var("LILI_APPLIO_PYTHON").ok();
    resolve_python_from(
        configured,
        env_path.as_deref(),
        DEFAULT_APPLIO_PYTHON_CANDIDATES,
    )
}

fn resolve_python_from(
    configured: Option<&str>,
    env_path: Option<&str>,
    candidates: &[&str],
) -> Result<PathBuf, SidecarError> {
    let mut tried: Vec<PathBuf> = Vec::new();
    if let Some(path) = configured.filter(|p| !p.is_empty()) {
        let path = PathBuf::from(path);
        tried.push(path.clone());
        if is_executable_python(&path) {
            return Ok(path);
        }
        return Err(SidecarError::PythonNaoEncontrado(tried));
    }
    if let Some(env_path) = env_path {
        if !env_path.is_empty() {
            let path = PathBuf::from(env_path);
            tried.push(path.clone());
            if is_executable_python(&path) {
                return Ok(path);
            }
            return Err(SidecarError::PythonNaoEncontrado(tried));
        }
    }
    for candidate in candidates {
        let path = PathBuf::from(candidate);
        tried.push(path.clone());
        if is_executable_python(&path) {
            return Ok(path);
        }
    }
    Err(SidecarError::PythonNaoEncontrado(tried))
}

/// Um "Python válido" é um arquivo existente com permissão de execução.
/// (No Unix, o venv do Applio tem `env/bin/python` executável.)
pub fn is_executable_python(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    match path.metadata() {
        Ok(meta) => meta.is_file() && meta.permissions().mode() & 0o111 != 0,
        Err(_) => false,
    }
}

/// Um diretório de `apps/api` válido contém `app/main.py`.
pub fn is_api_dir(path: &Path) -> bool {
    path.join("app").join("main.py").is_file()
}

/// Resolve o diretório de `apps/api`.
///
/// Ordem: (1) caminho configurado, (2) `LILI_API_DIR`, (3) recurso
/// empacotado pelo Tauri (`<resource_dir>/api` ou
/// `<resource_dir>/app` — o empacotador preserva o caminho relativo
/// de `../api/app` de formas diferentes conforme a plataforma),
/// (4) `../api` a partir do diretório de trabalho (desenvolvimento,
/// com `cargo tauri dev` rodando em `src-tauri`).
pub fn resolve_api_dir(
    configured: Option<&str>,
    resource_dir: Option<&Path>,
    current_dir: &Path,
) -> Result<PathBuf, SidecarError> {
    let mut tried: Vec<PathBuf> = Vec::new();
    let check = |tried: &mut Vec<PathBuf>, path: PathBuf| -> Option<PathBuf> {
        tried.push(path.clone());
        if is_api_dir(&path) {
            Some(path)
        } else {
            None
        }
    };
    if let Some(path) = configured.filter(|p| !p.is_empty()) {
        if let Some(found) = check(&mut tried, PathBuf::from(path)) {
            return Ok(found);
        }
        return Err(SidecarError::ApiDirNaoEncontrado(tried));
    }
    if let Ok(env_path) = std::env::var("LILI_API_DIR") {
        if !env_path.is_empty() {
            if let Some(found) = check(&mut tried, PathBuf::from(env_path)) {
                return Ok(found);
            }
            return Err(SidecarError::ApiDirNaoEncontrado(tried));
        }
    }
    if let Some(resource_dir) = resource_dir {
        // Recurso empacotado como `api/` (caminho `../api/app`).
        if let Some(found) = check(&mut tried, resource_dir.join("api")) {
            return Ok(found);
        }
        // Recurso empacotado como `app/` direto (caminho achatado).
        if let Some(found) = check(&mut tried, resource_dir.to_path_buf()) {
            return Ok(found);
        }
    }
    // Desenvolvimento: `cargo tauri dev` roda com cwd em
    // `apps/desktop/src-tauri`; o backend está em `apps/api`.
    if let Some(found) = check(&mut tried, current_dir.join("..").join("..").join("api")) {
        return Ok(found);
    }
    Err(SidecarError::ApiDirNaoEncontrado(tried))
}

/// Monta o comando do backend: o Python do Applio roda o uvicorn com
/// o app FastAPI, no diretório de `apps/api` (o `.env` de lá é lido
/// pelo próprio backend, via `load_dotenv` — nenhuma variável é
/// passada por aqui, e nenhuma chave sai do `.env`).
pub fn build_backend_command(python: &Path, api_dir: &Path, host: &str, port: u16) -> Command {
    let mut command = Command::new(python);
    command
        .arg("-m")
        .arg("uvicorn")
        .arg("app.main:app")
        .arg("--host")
        .arg(host)
        .arg("--port")
        .arg(port.to_string())
        .current_dir(api_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    command
}

/// Espera o backend responder numa conexão TCP (o `/health` só existe
/// depois do uvicorn subir). Testa a porta, sem HTTP — basta saber
/// que algo escuta ali. Retorna `true` quando conecta, `false` no
/// tempo limite. Só existe fora do Android: no Android não há sidecar
/// (o backend fica no Fedora) e o item ficaria sem uso no alvo móvel.
#[cfg(not(target_os = "android"))]
pub fn wait_for_backend(host: &str, port: u16, timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    let interval = Duration::from_millis(250);
    while Instant::now() < deadline {
        let addr = (host, port).to_socket_addrs();
        if let Ok(mut addrs) = addr {
            if let Some(addr) = addrs.next() {
                if TcpStream::connect_timeout(&addr, Duration::from_millis(200)).is_ok() {
                    return true;
                }
            }
        }
        std::thread::sleep(interval);
    }
    false
}

/// Tempo limite padrão da espera pelo backend (30 s — o Applio pode
/// demorar a importar na primeira subida). Só existe fora do Android,
/// pelo mesmo motivo de `wait_for_backend`.
#[cfg(not(target_os = "android"))]
pub const BACKEND_WAIT_TIMEOUT: Duration = Duration::from_secs(30);

/// Estado do sidecar guardado no app: o processo filho, para desligar
/// junto ao fechar o app.
pub struct SidecarState {
    pub child: Option<Child>,
}

impl SidecarState {
    pub fn new() -> Self {
        Self { child: None }
    }

    /// Desliga o backend acompanhante, se estiver rodando.
    pub fn stop(&mut self) {
        if let Some(mut child) = self.child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

impl Default for SidecarState {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    fn make_fake_python(dir: &Path, name: &str) -> PathBuf {
        let path = dir.join(name);
        std::fs::write(&path, "#!/bin/sh\nexec python3 \"$@\"\n").unwrap();
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
        path
    }

    fn make_fake_api_dir(dir: &Path) -> PathBuf {
        let api = dir.join("api");
        std::fs::create_dir_all(api.join("app")).unwrap();
        std::fs::write(api.join("app").join("main.py"), "# fake\n").unwrap();
        api
    }

    #[test]
    fn resolve_python_prefere_o_configurado() {
        let dir = tempfile::tempdir().unwrap();
        let configured = make_fake_python(dir.path(), "python-config");
        let other = make_fake_python(dir.path(), "python-outro");
        // Mesmo com outro Python no ambiente, o configurado vence.
        let found = resolve_python_from(configured.to_str(), other.to_str(), &[]).unwrap();
        assert_eq!(found, configured);
    }

    #[test]
    fn resolve_python_usa_a_variavel_de_ambiente() {
        let dir = tempfile::tempdir().unwrap();
        let python = make_fake_python(dir.path(), "python-env");
        let found = resolve_python_from(None, python.to_str(), &[]).unwrap();
        assert_eq!(found, python);
    }

    #[test]
    fn resolve_python_sem_nada_falha_listando_os_tentados() {
        let dir = tempfile::tempdir().unwrap();
        let missing = dir.path().join("python-ausente");
        let err = resolve_python_from(None, None, &[missing.to_str().unwrap()]).unwrap_err();
        match err {
            SidecarError::PythonNaoEncontrado(tried) => {
                assert_eq!(tried, vec![missing]);
            }
            other => panic!("erro inesperado: {other}"),
        }
    }

    #[test]
    fn resolve_python_configurado_inexistente_falha() {
        let err = resolve_applio_python(Some("/caminho/que/nao/existe/python")).unwrap_err();
        assert!(matches!(err, SidecarError::PythonNaoEncontrado(_)));
    }

    #[test]
    fn is_executable_python_exige_permissao_de_execucao() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("python");
        std::fs::write(&path, "x").unwrap();
        assert!(!is_executable_python(&path));
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
        assert!(is_executable_python(&path));
    }

    #[test]
    fn resolve_api_dir_acha_o_diretorio_em_desenvolvimento() {
        let dir = tempfile::tempdir().unwrap();
        // Simula o repo: <repo>/apps/api com app/main.py, e o cwd em
        // <repo>/apps/desktop/src-tauri.
        let repo = dir.path().join("repo");
        let api = make_fake_api_dir(&repo.join("apps"));
        let src_tauri = repo.join("apps").join("desktop").join("src-tauri");
        std::fs::create_dir_all(&src_tauri).unwrap();
        let found = resolve_api_dir(None, None, &src_tauri).unwrap();
        // current_dir = src-tauri; ../../api = <repo>/apps/api.
        assert_eq!(found.canonicalize().unwrap(), api.canonicalize().unwrap());
    }

    #[test]
    fn resolve_api_dir_acha_o_recurso_empacotado() {
        let dir = tempfile::tempdir().unwrap();
        let resource_api = make_fake_api_dir(&dir.path().join("resources"));
        let found = resolve_api_dir(
            None,
            Some(dir.path().join("resources").as_path()),
            dir.path(),
        )
        .unwrap();
        assert_eq!(found, resource_api);
    }

    #[test]
    fn build_backend_command_monta_uvicorn() {
        let dir = tempfile::tempdir().unwrap();
        let python = make_fake_python(dir.path(), "python");
        let api = make_fake_api_dir(dir.path());
        let command = build_backend_command(&python, &api, "0.0.0.0", 8000);
        let args: Vec<String> = command
            .get_args()
            .map(|a| a.to_string_lossy().into_owned())
            .collect();
        assert_eq!(
            args,
            [
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "0.0.0.0",
                "--port",
                "8000"
            ]
        );
        assert_eq!(command.get_current_dir(), Some(api.as_path()));
    }

    #[test]
    fn wait_for_backend_detecta_a_porta_aberta() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        assert!(wait_for_backend("127.0.0.1", port, Duration::from_secs(5)));
        drop(listener);
        assert!(!wait_for_backend(
            "127.0.0.1",
            port,
            Duration::from_millis(600)
        ));
    }

    #[test]
    fn wait_for_backend_porta_fechada_retorna_falso() {
        assert!(!wait_for_backend(
            "127.0.0.1",
            59999,
            Duration::from_millis(600)
        ));
    }
}
