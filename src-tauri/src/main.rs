#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{fs::{self, OpenOptions}, io::Write, path::{Path, PathBuf}};
use tauri::{command, Manager};

mod local_bundles;
use local_bundles::BundlePreview;

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WreathDriftResult { drift: bool, door_hash: Option<String>, manifest_slot_hash: Option<String>, details: Vec<String> }
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WreathVerifyResult { status: String, total: usize, matched: usize }
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CaseEvent { event_id:String, case_id:String, sequence:u64, #[serde(rename="type")] event_type:String, occurred_at:String, actor:String, previous_hash:Option<String>, payload:Value, hash:String }

pub(crate) fn canonical(value:&Value)->Value { match value { Value::Array(xs)=>Value::Array(xs.iter().map(canonical).collect()), Value::Object(map)=>{let mut out=serde_json::Map::new();let mut keys=map.keys().collect::<Vec<_>>();keys.sort();for key in keys{out.insert(key.clone(),canonical(&map[key]));}Value::Object(out)}, other=>other.clone() } }
pub(crate) fn hash_event(event:&CaseEvent)->String { let mut value=serde_json::to_value(event).unwrap();value.as_object_mut().unwrap().remove("hash");format!("{:x}",Sha256::digest(serde_json::to_string(&canonical(&value)).unwrap().as_bytes())) }
fn uuid()->String { uuid::Uuid::new_v4().to_string() }
fn read_events(root:&Path)->Result<Vec<CaseEvent>,String>{let path=root.join("REGISTER-PREVERJANJ.jsonl");let text=match fs::read_to_string(path){Ok(text)=>text,Err(e)if e.kind()==std::io::ErrorKind::NotFound=>return Ok(Vec::new()),Err(e)=>return Err(e.to_string())};let mut out=Vec::new();for(i,line)in text.lines().enumerate(){if line.trim().is_empty(){continue}let row:Value=serde_json::from_str(line).map_err(|e|format!("Register line {}: {e}",i+1))?;if let Some(event)=row.get("case_event"){out.push(serde_json::from_value(event.clone()).map_err(|e|e.to_string())?)}}Ok(out)}
fn append_event(root:&Path,id:&str,kind:&str,actor:&str,payload:Value)->Result<(),String>{let events=read_events(root)?.into_iter().filter(|e|e.case_id==id).collect::<Vec<_>>();if events.is_empty()&&kind!="case.created"{return Err("Case not found".into())}if !events.is_empty()&&kind=="case.created"{return Err("Case already exists".into())}let previous=events.last();let mut event=CaseEvent{event_id:uuid(),case_id:id.into(),sequence:events.len()as u64+1,event_type:kind.into(),occurred_at:Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis,true),actor:actor.into(),previous_hash:previous.map(|e|e.hash.clone()),payload:payload.clone(),hash:String::new()};event.hash=hash_event(&event);let result=if kind=="review.recorded"{payload["outcome"].as_str().unwrap_or("UNVERIFIED")}else{"UNVERIFIED"};let witnesses=payload.get("evidenceIds").cloned().unwrap_or_else(||payload.get("sourcePath").map(|v|json!([v])).unwrap_or_else(||json!([])));let row=json!({"claim_id":format!("CASE-{id}-{:06}",event.sequence),"subject":format!("case:{id}"),"claim":if kind=="case.created"{payload["claim"].as_str().unwrap_or("Case created")}else{"Case event"},"witnesses":witnesses,"method":kind,"result":result,"reviewer":actor,"timestamp":event.occurred_at,"limitations":"Operational record; not proof of identity, truth, legal effect, or delivery.","case_event":event});let mut out=OpenOptions::new().create(true).append(true).open(root.join("REGISTER-PREVERJANJ.jsonl")).map_err(|e|e.to_string())?;writeln!(out,"{row}").map_err(|e|e.to_string())}
fn capture_source(root:&Path,title:&str,body:&str,note:&str)->Result<Value,String>{let manifest_path=root.join("book.workbench.json");let old_manifest=fs::read(&manifest_path).ok();let mut manifest:Value=match &old_manifest{Some(b)=>serde_json::from_slice(b).map_err(|e|e.to_string())?,None=>json!({"manifestVersion":"2","incomingTexts":[],"fragments":[],"insertions":[],"concepts":[]})};let entries=manifest["incomingTexts"].as_array_mut().ok_or("incomingTexts missing")?;let mut n=1;let id=loop{let candidate=format!("incoming-{n:04}");if !entries.iter().any(|e|e["id"].as_str()==Some(candidate.as_str()))&&!root.join(format!("incoming/{candidate}.txt")).exists(){break candidate}n+=1};let relative=format!("incoming/{id}.txt");entries.push(json!({"id":id,"sourcePath":relative,"status":"new","title":title,"note":note}));let source_path=root.join(&relative);if !source_path.starts_with(root){return Err("Source path escapes project root".into())}let seal_path=root.join("book.workbench.seal.json");let old_seal=fs::read(&seal_path).ok();fs::create_dir_all(source_path.parent().unwrap()).map_err(|e|e.to_string())?;let compact=serde_json::to_string(&manifest).map_err(|e|e.to_string())?;let pretty=format!("{}\n",serde_json::to_string_pretty(&manifest).map_err(|e|e.to_string())?);let tx=(||->Result<(),String>{fs::write(&source_path,body).map_err(|e|e.to_string())?;fs::write(&manifest_path,pretty).map_err(|e|e.to_string())?;let mut clock=json!({"sealedAt":Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis,true),"receivedAt":null,"ci":false,"cli":false});if let Some(old)=old_seal.as_ref().and_then(|b|serde_json::from_slice::<Value>(b).ok()){if let Some(head)=old["clock"]["gitHead"].as_str(){clock["gitHead"]=json!(head)}}let seal=json!({"manifestPath":manifest_path.to_string_lossy(),"manifestSha256":format!("{:x}",Sha256::digest(compact.as_bytes())),"receipts":{"manifest":true,"seal":true,"cli":false,"ci":false},"clock":clock});fs::write(&seal_path,format!("{}\n",serde_json::to_string_pretty(&seal).map_err(|e|e.to_string())?)).map_err(|e|e.to_string())})();if let Err(e)=tx{let _=fs::remove_file(source_path);restore_bytes(&manifest_path,old_manifest);restore_bytes(&seal_path,old_seal);return Err(e)}Ok(json!({"id":id,"sourcePath":relative}))}
fn restore_bytes(path:&Path,bytes:Option<Vec<u8>>){match bytes{Some(b)=>{let _=fs::write(path,b);},None=>{let _=fs::remove_file(path);}}}
fn case_value(id:&str,events:Vec<CaseEvent>)->Result<Value,String>{let mut errors=Vec::new();let mut previous=None;for(i,e)in events.iter().enumerate(){if e.sequence!=i as u64+1||e.previous_hash!=previous||e.hash!=hash_event(e){errors.push(format!("Broken chain at {}",i+1))}previous=Some(e.hash.clone())}let first=events.iter().find(|e|e.event_type=="case.created").ok_or("Case creation missing")?;let(mut evidence,mut actions,mut latest_review,mut status)=(Vec::new(),serde_json::Map::new(),None,"UNVERIFIED");for e in &events{match e.event_type.as_str(){"evidence.added"=>evidence.push(json!({"id":e.payload["evidenceId"],"label":e.payload["label"],"source":e.payload["source"],"contentHash":e.payload["contentHash"],"addedBy":e.actor,"eventId":e.event_id})),"review.recorded"=>{latest_review=Some(json!({"reviewer":e.payload["reviewer"],"executor":e.payload["executor"],"outcome":e.payload["outcome"],"scope":e.payload["scope"],"findings":e.payload["findings"],"eventId":e.event_id}));status=e.payload["outcome"].as_str().unwrap_or("INCONCLUSIVE")},"action.created"=>{actions.insert(e.payload["actionId"].as_str().unwrap_or("").into(),json!({"id":e.payload["actionId"],"description":e.payload["description"],"owner":e.payload["owner"],"status":"OPEN","eventId":e.event_id}));},"action.updated"=>if let Some(a)=actions.get_mut(e.payload["actionId"].as_str().unwrap_or("")){a["status"]=e.payload["status"].clone();a["eventId"]=json!(e.event_id)},_=>()}}let mut v=json!({"id":id,"title":first.payload["title"],"claim":first.payload["claim"],"reporter":first.payload["reporter"],"status":status,"createdAt":first.occurred_at,"evidence":evidence,"actions":actions.values().collect::<Vec<_>>(),"events":events,"integrity":{"valid":errors.is_empty(),"errors":errors}});if let Some(review)=latest_review{v["latestReview"]=review}Ok(v)}
fn cases(root:&Path)->Result<Vec<Value>,String>{let events=read_events(root)?;let mut ids=Vec::new();for e in &events{if !ids.contains(&e.case_id){ids.push(e.case_id.clone())}}ids.into_iter().map(|id|case_value(&id,events.iter().filter(|e|e.case_id==id).cloned().collect())).collect()}
fn get_case(root:&Path,id:&str)->Result<Value,String>{cases(root)?.into_iter().find(|v|v["id"].as_str()==Some(id)).ok_or_else(||format!("Case not found: {id}"))}

#[command]fn list_cases(project_root:String)->Result<Vec<Value>,String>{cases(Path::new(&project_root))}
#[command]fn create_case(project_root:String,title:String,claim:String,reporter:String)->Result<Value,String>{if title.trim().is_empty()||claim.trim().is_empty()||reporter.trim().is_empty(){return Err("title, claim, reporter required".into())}let root=Path::new(&project_root);let id=uuid::Uuid::new_v4().to_string();let src=capture_source(root,&format!("Case {id}: claim"),&claim,"Original claim; case intake")?;append_event(root,&id,"case.created",&reporter,json!({"title":title,"claim":claim,"reporter":reporter,"incomingTextId":src["id"],"sourcePath":src["sourcePath"]}))?;get_case(root,&id)}
#[command]fn add_case_evidence(project_root:String,case_id:String,label:String,source:String,content:String,actor:String)->Result<Value,String>{let root=Path::new(&project_root);get_case(root,&case_id)?;let src=capture_source(root,&format!("Case {case_id}: {label}"),&content,&format!("Evidence: {source}"))?;append_event(root,&case_id,"evidence.added",&actor,json!({"evidenceId":uuid::Uuid::new_v4().to_string(),"label":label,"source":source,"incomingTextId":src["id"],"sourcePath":src["sourcePath"],"contentHash":format!("{:x}",Sha256::digest(content.as_bytes()))}))?;get_case(root,&case_id)}
#[command]fn record_case_review(project_root:String,case_id:String,reviewer:String,executor:String,outcome:String,scope:String,findings:Vec<String>)->Result<Value,String>{if reviewer.trim().eq_ignore_ascii_case(executor.trim()){return Err("Reviewer must differ from executor".into())}if !["SUPPORTED","DISPUTED","INCONCLUSIVE"].contains(&outcome.as_str()){return Err("Invalid outcome".into())}let root=Path::new(&project_root);let c=get_case(root,&case_id)?;let ids=c["evidence"].as_array().into_iter().flatten().filter_map(|e|e["id"].as_str()).collect::<Vec<_>>();append_event(root,&case_id,"review.recorded",&reviewer,json!({"reviewer":reviewer,"executor":executor,"outcome":outcome,"scope":scope,"findings":findings,"evidenceIds":ids}))?;get_case(root,&case_id)}
#[command]fn add_case_action(project_root:String,case_id:String,description:String,owner:String,actor:String)->Result<Value,String>{let root=Path::new(&project_root);get_case(root,&case_id)?;append_event(root,&case_id,"action.created",&actor,json!({"actionId":uuid::Uuid::new_v4().to_string(),"description":description,"owner":owner,"status":"OPEN"}))?;get_case(root,&case_id)}
#[command]fn update_case_action(project_root:String,case_id:String,action_id:String,status:String,actor:String)->Result<Value,String>{let root=Path::new(&project_root);let c=get_case(root,&case_id)?;if !c["actions"].as_array().into_iter().flatten().any(|a|a["id"].as_str()==Some(&action_id)){return Err("Action not found".into())}if !["OPEN","DONE"].contains(&status.as_str()){return Err("Invalid status".into())}append_event(root,&case_id,"action.updated",&actor,json!({"actionId":action_id,"status":status}))?;get_case(root,&case_id)}

#[command]fn export_project_backup(project_root:String,destination:String)->Result<BundlePreview,String>{let s=local_bundles::export_project(Path::new(&project_root))?;fs::write(&destination,&s).map_err(|e|e.to_string())?;local_bundles::preview_text(&s)}
#[command]fn preview_backup(bundle_path:String)->Result<BundlePreview,String>{local_bundles::preview_file(Path::new(&bundle_path))}
#[command]fn restore_backup(bundle_path:String,destination:String,overwrite:bool)->Result<BundlePreview,String>{let s=fs::read_to_string(&bundle_path).map_err(|e|e.to_string())?;local_bundles::restore_project(Path::new(&destination),&s,overwrite)}
#[command]fn export_case_bundle(project_root:String,case_id:String,destination:String)->Result<BundlePreview,String>{let s=local_bundles::export_case(Path::new(&project_root),&case_id)?;fs::write(&destination,&s).map_err(|e|e.to_string())?;local_bundles::preview_text(&s)}
#[command]fn preview_case_import(bundle_path:String)->Result<BundlePreview,String>{local_bundles::preview_file(Path::new(&bundle_path))}
#[command]fn import_case_bundle(project_root:String,bundle_path:String)->Result<BundlePreview,String>{local_bundles::import_case(Path::new(&project_root),&fs::read_to_string(bundle_path).map_err(|e|e.to_string())?)}

/// Koren repozitorija iz poti exeja: <root>/src-tauri/target/release/atmavictu.exe → <root>
fn repo_root() -> Result<PathBuf, String> {
  let exe = std::env::current_exe().map_err(|e| e.to_string())?;
  let mut root = exe.parent().ok_or("exe has no parent dir")?;
  for _ in 0..4 { root = root.parent().ok_or("exe path too shallow to contain src-tauri/target/release")?; }
  Ok(root.to_path_buf())
}

/// Pot do prevedenega TS jedra (build/src/atmaCli.js). Brez njega aplikacija ne more klicati delovnega toka.
#[command]
fn cli_script_path() -> Result<String, String> {
  let root = repo_root()?;
  let script = root.join("build").join("src").join("atmaCli.js");
  if !script.is_file() { return Err("manjka build/src/atmaCli.js — najprej: npm install && npm test".into()); }
  Ok(script.to_string_lossy().into_owned())
}

/// Splošni klic TS jedra: dovoljen je SAMO podukaz "svc" (enkratni klic delovnega toka
/// prek kratkoživeče povratne zanke znotraj CLI procesa — stalni strežnik se ne zažene).
/// Vrne stdout CLI-ja (JSON: {"status":<http>,"body":<odgovor>}).
#[command]
fn run_cli(args: Vec<String>) -> Result<String, String> {
  if args.first().map(|a| a.as_str()) != Some("svc") {
    return Err("run_cli dovoljuje samo podukaz svc".into());
  }
  if args.iter().any(|a| a.starts_with("--")) { return Err("run_cli zavrača node zastavice".into()); }
  let root = repo_root()?;
  let script = root.join("build").join("src").join("atmaCli.js");
  if !script.is_file() { return Err("manjka build/src/atmaCli.js — najprej: npm install && npm test".into()); }
  let mut cmd = std::process::Command::new("node");
  cmd.arg(&script).args(&args).current_dir(&root);
  let output = cmd.output().map_err(|e| format!("node se ni zagnal: {e}"))?;
  let stdout = String::from_utf8_lossy(&output.stdout).into_owned();
  if !output.status.success() {
    let stderr = String::from_utf8_lossy(&output.stderr);
    return Err(format!("cli exit {}: {}", output.status.code().unwrap_or(-1), format!("{stdout}{stderr}").trim()));
  }
  Ok(stdout.trim().to_string())
}

/// Privzeti projekt (koren repozitorija) za namizno aplikacijo.
#[command]
fn default_project_root() -> Result<String, String> {
  repo_root().map(|p| p.to_string_lossy().into_owned())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct SnippetResult { ok: bool, timed_out: bool, exit_code: Option<i32>, stdout: String, stderr: String, duration_ms: u128, language: String, ran: bool }

/// Izvede prilepljeno kodo lokalno v omejenem podprocesu (brez lupine, brez omrežja naše strani).
/// Dovoljeni jeziki: python, js, bash, txt (txt se ne izvede, samo preveri). Časovna omejitev 30 s,
/// koda do 1 MB, izhod do 100k znakov. Vrne zajet stdout/stderr in exit kodo.
#[command]
fn run_snippet(project_root: String, language: String, code: String) -> Result<SnippetResult, String> {
  let lang = language.to_lowercase();
  let (prog, ext): (&str, &str) = match lang.as_str() {
    "python" | "py" => ("python", "py"),
    "js" | "javascript" | "node" => ("node", "js"),
    "bash" | "sh" => ("bash", "sh"),
    "txt" | "text" | "prose" => ("", "txt"),
    other => return Err(format!("nepodprt jezik: {other} (dovoljeni: python, js, bash, txt)")),
  };
  if code.len() > 1_000_000 { return Err("koda presega 1 MB".into()); }
  let root = Path::new(&project_root);
  if !root.is_dir() { return Err("projectRoot ni mapa".into()); }
  let work = root.join(".atma").join("izvedbe");
  fs::create_dir_all(&work).map_err(|e| e.to_string())?;
  if prog.is_empty() {
    return Ok(SnippetResult { ok: true, timed_out: false, exit_code: Some(0), stdout: String::new(), stderr: String::new(), duration_ms: 0, language: lang, ran: false });
  }
  let file = work.join(format!("vnos-{}.{}", uuid::Uuid::new_v4(), ext));
  fs::write(&file, &code).map_err(|e| e.to_string())?;
  let start = std::time::Instant::now();
  let mut cmd = std::process::Command::new(prog);
  cmd.arg(&file).current_dir(&work);
  let mut child = cmd.stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped()).spawn()
    .map_err(|e| format!("interpreter {prog} ni na voljo: {e}"))?;
  let timeout = std::time::Duration::from_secs(30);
  let (status, timed_out) = loop {
    match child.try_wait() {
      Ok(Some(s)) => break (s.code(), false),
      Ok(None) => {
        if start.elapsed() >= timeout { let _ = child.kill(); let _ = child.wait(); break (None, true); }
        std::thread::sleep(std::time::Duration::from_millis(50));
      }
      Err(e) => return Err(e.to_string()),
    }
  };
  let out = child.wait_with_output().map_err(|e| e.to_string())?;
  let _ = fs::remove_file(&file);
  let cap = |s: Vec<u8>| String::from_utf8_lossy(&s).chars().take(100_000).collect::<String>();
  let dur = start.elapsed().as_millis();
  Ok(SnippetResult {
    ok: !timed_out && status == Some(0),
    timed_out,
    exit_code: status,
    stdout: cap(out.stdout),
    stderr: cap(out.stderr),
    duration_ms: dur,
    language: lang,
    ran: true,
  })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct RegisterSummary { vrstic: usize, zadnji_hash: Option<String>, po_vrsti: Vec<(String, usize)> }

/// Povzetek hash-vezanega registra (verige dogodkov) projekta — samo branje.
#[command]
fn register_summary(project_root: String) -> Result<RegisterSummary, String> {
  let events = read_events(Path::new(&project_root))?;
  let mut counts: std::collections::BTreeMap<String, usize> = std::collections::BTreeMap::new();
  for e in &events { *counts.entry(e.event_type.clone()).or_insert(0) += 1; }
  Ok(RegisterSummary { vrstic: events.len(), zadnji_hash: events.last().map(|e| e.hash.clone()), po_vrsti: counts.into_iter().collect() })
}

fn urlencoding_escape(s: &str) -> String {
  s.chars().map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' || c == '~' { c.to_string() } else { format!("%{:02X}", c as u32) }).collect()
}

/// Postavi glavno okno aplikacije v ospredje.
#[command]
fn focus_main_window(app: tauri::AppHandle) -> Result<(), String> {
  let w = app.get_webview_window("main").ok_or("glavnega okna ni")?;
  w.set_focus().map_err(|e| e.to_string())?;
  Ok(())
}

/// Odpre svoje okno "Mapa" (vse, kar aplikacija počne, očitno mapirano in razloženo).
#[command]
fn open_mapa_window(app: tauri::AppHandle) -> Result<(), String> {
  use tauri::{WebviewWindowBuilder, WebviewUrl};
  if let Some(w) = app.get_webview_window("mapa") {
    w.set_focus().map_err(|e| e.to_string())?;
    return Ok(());
  }
  WebviewWindowBuilder::new(&app, "mapa", WebviewUrl::App("index.html#/mapa".into()))
    .title("Atmavictu · mapa aplikacije")
    .inner_size(1000.0, 820.0)
    .build()
    .map_err(|e| e.to_string())?;
  Ok(())
}

/// Odpre svoje okno "Vnos kode" (prilepi kodo/tekst, jo aplikacija izvede, knjiži in sortira).
#[command]
fn open_vnos_window(app: tauri::AppHandle, incoming_id: Option<String>) -> Result<(), String> {
  use tauri::{WebviewWindowBuilder, WebviewUrl};
  let hash = match &incoming_id {
    Some(id) if !id.is_empty() => format!("#/vnos?id={}", urlencoding_escape(id)),
    _ => "#/vnos".to_string(),
  };
  if let Some(w) = app.get_webview_window("vnos") {
    let url = WebviewUrl::App(format!("index.html{hash}").into());
    let _ = w.eval(format!("window.location.hash = {:?};", hash));
    w.set_focus().map_err(|e| e.to_string())?;
    let _ = url;
    return Ok(());
  }
  WebviewWindowBuilder::new(&app, "vnos", WebviewUrl::App(format!("index.html{hash}").into()))
    .title("Atmavictu · vnos kode (izvedi, knjiži, sortira)")
    .inner_size(900.0, 760.0)
    .build()
    .map_err(|e| e.to_string())?;
  Ok(())
}

/// Odpre svoje okno "Struktura" (mreža, s katero operira aplikacija).
#[command]
fn open_structure_window(app: tauri::AppHandle) -> Result<(), String> {
  use tauri::{WebviewWindowBuilder, WebviewUrl};
  if let Some(w) = app.get_webview_window("struktura") {
    w.set_focus().map_err(|e| e.to_string())?;
    return Ok(());
  }
  WebviewWindowBuilder::new(&app, "struktura", WebviewUrl::App("index.html#/struktura".into()))
    .title("Atmavictu · struktura (mreža)")
    .inner_size(1000.0, 780.0)
    .build()
    .map_err(|e| e.to_string())?;
  Ok(())
}

#[command]
fn read_manifest(project_root:String)->Result<Value,String>{let root=PathBuf::from(project_root);let path=root.join("book.workbench.json");match fs::read_to_string(&path){Ok(s)=>serde_json::from_str(&s).map_err(|e|e.to_string()),Err(e)if e.kind()==std::io::ErrorKind::NotFound=>{fs::create_dir_all(&root).map_err(|e|e.to_string())?;let m=json!({"manifestVersion":"2","incomingTexts":[],"fragments":[],"insertions":[],"concepts":[]});let compact=serde_json::to_string(&m).map_err(|e|e.to_string())?;fs::write(&path,format!("{}\n",serde_json::to_string_pretty(&m).map_err(|e|e.to_string())?)).map_err(|e|e.to_string())?;let seal=json!({"manifestPath":path.to_string_lossy(),"manifestSha256":format!("{:x}",Sha256::digest(compact.as_bytes())),"receipts":{"manifest":true,"seal":true,"cli":false,"ci":false},"clock":{"sealedAt":Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis,true),"receivedAt":null,"ci":false,"cli":false}});fs::write(root.join("book.workbench.seal.json"),format!("{}\n",serde_json::to_string_pretty(&seal).map_err(|e|e.to_string())?)).map_err(|e|e.to_string())?;Ok(m)},Err(e)=>Err(e.to_string())}}
#[command]fn verify_manifest(project_root:String)->Result<Value,String>{let m=read_manifest(project_root)?;let mut errors=Vec::new();if m["manifestVersion"].as_str()!=Some("2"){errors.push("manifestVersion must be 2".into())}for k in ["incomingTexts","fragments","insertions"]{if !m[k].is_array(){errors.push(format!("{k} must be array"))}}Ok(json!({"isValid":errors.is_empty(),"errors":errors}))}
#[command]fn read_seal(project_root:String)->Result<Option<Value>,String>{match fs::read_to_string(Path::new(&project_root).join("book.workbench.seal.json")){Ok(s)=>serde_json::from_str(&s).map(Some).map_err(|e|e.to_string()),Err(e)if e.kind()==std::io::ErrorKind::NotFound=>Ok(None),Err(e)=>Err(e.to_string())}}
#[command]fn verify_wreath(project_root:String)->Result<WreathVerifyResult,String>{let root=Path::new(&project_root);let text=match fs::read_to_string(root.join("LICENSE-MANIFEST")){Ok(x)=>x,Err(_)=>return Ok(WreathVerifyResult{status:"UNVERIFIED".into(),total:0,matched:0})};let m:Value=serde_json::from_str(&text).map_err(|e|e.to_string())?;let items=m["items"].as_array().or_else(||m["files"].as_array()).ok_or("items/files missing")?;let(mut total,mut matched)=(0,0);for item in items{let p=item["path"].as_str().unwrap_or("");if !p.starts_with("LICENSE")||p=="LICENSE-MANIFEST"{continue}let rel=Path::new(p);if rel.is_absolute()||rel.components().any(|c|!matches!(c,std::path::Component::Normal(_))){continue}total+=1;if let Ok(bytes)=fs::read(root.join(rel)){let size=item["size_bytes"].as_u64().or_else(||item["size"].as_u64()).unwrap_or(0);if bytes.len()as u64==size&&format!("{:x}",Sha256::digest(bytes))==item["sha256"].as_str().unwrap_or(""){matched+=1}}}let status=if total==0{"UNVERIFIED"}else if total==matched{"PASS"}else{"FAIL"};Ok(WreathVerifyResult{status:status.into(),total,matched})}
#[command]fn detect_drift(project_root:String)->Result<WreathDriftResult,String>{let root=Path::new(&project_root);let hash=fs::read(root.join("LICENSE.md")).ok().map(|b|format!("{:x}",Sha256::digest(b)));let text=fs::read_to_string(root.join("LICENSE-MANIFEST")).unwrap_or_default();let m:Value=serde_json::from_str(&text).unwrap_or(Value::Null);let items=m["items"].as_array().or_else(||m["files"].as_array());let slot=items.and_then(|a|a.iter().find(|e|e["path"]=="LICENSE.md")).and_then(|e|e["sha256"].as_str()).map(str::to_owned);let drift=hash!=slot;Ok(WreathDriftResult{drift,door_hash:hash,manifest_slot_hash:slot,details:if drift{vec!["LICENSE.md hash differs from manifest".into()]}else{vec![]}})}
/// ---------- Igra: ward (ai stem cells) ----------
/// Lokalna igra brez AI: celice so zapecatene v LICENSE-OSNOVA.md, poteze se
/// zapisujejo hash-vezano v igra.jsonl v projektni mapi.

fn osnova_json(root:&Path)->Result<Value,String>{
  let text=fs::read_to_string(root.join("LICENSE-OSNOVA.md")).map_err(|e|format!("LICENSE-OSNOVA.md manjka ali ni berljiva: {e}"))?;
  let start=text.find("```json").ok_or("OSNOVA nima strojno berljivega json bloka")?;
  let rest=&text[start+7..];
  let end=rest.find("```").ok_or("OSNOVA json blok ni zaprt")?;
  serde_json::from_str(&rest[..end]).map_err(|e|format!("OSNOVA json blok ni veljaven: {e}"))
}
fn osnova_celice(root:&Path)->Result<Vec<String>,String>{Ok(osnova_json(root)?["celice"].as_array().map(|a|a.iter().filter_map(|c|c.as_str().map(String::from)).collect()).unwrap_or_default())}

/// Prebere igra.jsonl in preveri hash-verigo. Vrne (poteze, veriga_ok, zadnji_hash).
fn igra_preberi_verigo(root:&Path)->Result<(Vec<Value>,bool,String),String>{
  let path=root.join("igra.jsonl");
  let text=match fs::read_to_string(&path){Ok(t)=>t,Err(e)if e.kind()==std::io::ErrorKind::NotFound=>return Ok((Vec::new(),true,"0".repeat(64))),Err(e)=>return Err(e.to_string())};
  let mut prev="0".repeat(64);let mut entries=Vec::new();let mut ok=true;
  for line in text.lines(){
    if line.trim().is_empty(){continue}
    let v:Value=serde_json::from_str(line).map_err(|e|e.to_string())?;
    let hash=v["hash"].as_str().unwrap_or("").to_string();
    let mut payload=v.clone();if let Some(o)=payload.as_object_mut(){o.remove("hash");}
    let expect=format!("{:x}",Sha256::digest(format!("{}{}",prev,serde_json::to_string(&canonical(&payload)).unwrap()).as_bytes()));
    if hash!=expect{ok=false}
    prev=hash;entries.push(v);
  }
  Ok((entries,ok,prev))
}

#[command]
fn igra_stanje(project_root:String)->Result<Value,String>{
  let root=Path::new(&project_root);
  let celice=osnova_celice(root)?;
  let (poteze,veriga_ok,zadnji)=igra_preberi_verigo(root)?;
  Ok(json!({"celice":celice,"poteze":poteze,"veriga":if veriga_ok{"PASS"}else{"FAIL"},"zadnjiHash":zadnji,"steviloPotez":poteze.len()}))
}

#[command]
/// Validacija poteze po pravilih OSNOVE (skupna za igra_poteza in igra_simuliraj).
fn validiraj_potezo(root:&Path,celice:&[String],pravilo:&str,dokaz:&[String],znani:&[String])->Result<(),String>{
  let mut dovoljene=osnova_celice(root)?;
  // meta-celice, ki so jih prejšnje poteze dodale igri od znotraj ("nova celica: X")
  let (poteze,_,_)=igra_preberi_verigo(root)?;
  for p in &poteze{
    if let Some(pr)=p["pravilo"].as_str(){
      if let Some(ime)=pr.strip_prefix("nova celica:"){
        let ime=ime.trim();
        if !ime.is_empty()&&!dovoljene.iter().any(|d|d==ime){dovoljene.push(ime.to_string())}
      }
    }
  }
  if celice.is_empty(){return Err("poteza potrebuje vsaj eno celico".into())}
  for c in celice{if !dovoljene.iter().any(|d|d==c){return Err(format!("neznana celica '{c}' - ni v LICENSE-OSNOVA.md niti med meta-celicami verige"))}}
  let pravila=osnova_json(root)?["pravila"].clone();
  if let Some(rabiti)=pravila["poteza_rabiti_celice"].as_array(){
    for r in rabiti{if let Some(rs)=r.as_str(){if !celice.iter().any(|c|c==rs){return Err(format!("poteza mora vsebovati celico '{rs}' (pravilo OSNOVE)"))}}}
  }
  let max_c=pravila["poteza_najvec_celic"].as_u64().unwrap_or(6) as usize;
  if celice.len()>max_c{return Err(format!("prevec celic: {} > {max_c}",celice.len()))}
  let n_znakov=pravilo.chars().count();
  let max_z=pravila["pravilo_najvec_znakov"].as_u64().unwrap_or(500) as usize;
  if n_znakov==0||n_znakov>max_z{return Err(format!("pravilo mora imeti 1..{max_z} znakov (ima {n_znakov})"))}
  if celice.iter().any(|c|c=="dokaz") && pravila["dokaz_mora_biti_v_verigi"].as_bool().unwrap_or(false){
    if dokaz.is_empty(){return Err("poteza s celico 'dokaz' potrebuje vsaj en hash obstoječe poteze v verigi".into())}
    for d in dokaz{if !znani.iter().any(|z|z==d){return Err(format!("dokaz '{d}' ni hash nobene poteze v verigi"))}}
  }
  Ok(())
}

#[command]
fn igra_poteza(project_root:String,celice:Vec<String>,pravilo:String,dokaz:Option<Vec<String>>)->Result<Value,String>{
  let root=Path::new(&project_root);
  let dokaz_vec=dokaz.clone().unwrap_or_default();
  let (poteze,_,prev)=igra_preberi_verigo(root)?;
  let znani:Vec<String>=poteze.iter().filter_map(|p|p["hash"].as_str().map(String::from)).collect();
  validiraj_potezo(root,&celice,&pravilo,&dokaz_vec,&znani)?;
  let seq=poteze.len() as u64+1;
  let mut entry=json!({"seq":seq,"celice":celice,"pravilo":pravilo,"occurredAt":Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis,true),"previousHash":prev});
  if !dokaz_vec.is_empty(){entry.as_object_mut().unwrap().insert("dokaz".into(),json!(dokaz_vec));}
  let hash=format!("{:x}",Sha256::digest(format!("{}{}",prev,serde_json::to_string(&canonical(&entry)).unwrap()).as_bytes()));
  let mut full=entry.clone();full.as_object_mut().unwrap().insert("hash".into(),json!(hash));
  let mut f=OpenOptions::new().create(true).append(true).open(root.join("igra.jsonl")).map_err(|e|e.to_string())?;
  writeln!(f,"{}",serde_json::to_string(&full).unwrap()).map_err(|e|e.to_string())?;
  let (_,veriga_ok,zadnji)=igra_preberi_verigo(root)?;
  Ok(json!({"poteza":full,"veriga":if veriga_ok{"PASS"}else{"FAIL"},"zadnjiHash":zadnji}))
}

/// Pregled celic znanja (canon datoteke): naslov, opis (prvi odstavek), formula
/// (math/latex/formula blok ali vrstica z $...$). Izlušči samo kar je zapisano.
#[command]
fn celice_pregled(project_root:String)->Result<Value,String>{
  let root=Path::new(&project_root);
  let mut files=list_canon(project_root.clone())?;
  files.sort();
  let mut celice:Vec<Value>=Vec::new();
  for f in files.iter().take(MAX_DATOTEK_BRANJE){
    let Ok(content)=read_canon_file(project_root.clone(),f.clone()) else {continue};
    if content.len()>MAX_BAJTOV_DATOTEKE{continue}
    let vrstic=content.lines().count();
    let mut naslov=String::new();
    let mut opis_vrstice:Vec<String>=Vec::new();
    let mut formula=String::new();
    let mut v_bloku=false;
    for line in content.lines(){
      let t=line.trim();
      if v_bloku{
        if t.starts_with("```"){v_bloku=false}
        else if formula.is_empty()&&!t.is_empty(){formula=t.to_string()}
        continue;
      }
      let low=t.to_lowercase();
      if low.starts_with("```math")||low.starts_with("```latex")||low.starts_with("```formula"){v_bloku=true;continue}
      if formula.is_empty()&&t.contains('$')&&t.len()<400{formula=t.to_string();continue}
      if naslov.is_empty()&&t.starts_with('#'){naslov=t.trim_start_matches('#').trim().to_string();continue}
      if naslov.is_empty(){continue}
      if t.is_empty(){continue}
      if t.starts_with('#'){continue}
      if opis_vrstice.is_empty()||opis_vrstice.iter().map(|s|s.len()).sum::<usize>()<=280{
        opis_vrstice.push(t.to_string());
      }
    }
    let mut opis=opis_vrstice.join(" ");
    if opis.chars().count()>280{opis=opis.chars().take(280).collect::<String>()+"…"}
    let mut stevila:std::collections::HashMap<String,u64>=std::collections::HashMap::new();
    for line in content.lines(){for w in tokeniziraj_vrstico(line){if w.chars().count()>=3{*stevila.entry(w).or_insert(0)+=1}}}
    let mut kljucne:Vec<(String,u64)>=stevila.into_iter().collect();
    kljucne.sort_by(|a,b|b.1.cmp(&a.1).then_with(||a.0.cmp(&b.0)));
    celice.push(json!({"datoteka":f,"naslov":naslov,"opis":opis,"formula":formula,"vrstic":vrstic,"kljucneBesede":kljucne}));
  }
  Ok(json!({"celice":celice,"stevilo":celice.len()}))
}

/// Razbije vrstico na besede: zaporedja Unicode črk (dolžina >= 2), male črke.
fn tokeniziraj_vrstico(vrstica:&str)->Vec<String>{
  let mut out:Vec<String>=Vec::new();
  let mut word=String::new();
  for ch in vrstica.chars().chain(std::iter::once(' ')){
    if ch.is_alphabetic(){word.extend(ch.to_lowercase())}
    else{
      if word.chars().count()>=2{out.push(std::mem::take(&mut word))}
      word.clear();
    }
  }
  out
}

/// Varnostne meje samo branja (ne omejujejo izpisa besed): max datotek, max bajtov na datoteko.
const MAX_DATOTEK_BRANJE:usize=2000;
const MAX_BAJTOV_DATOTEKE:usize=1_000_000;

/// Zbiranje in luščenje besed iz canon datotek: VSE besede (skupaj, unikatne, vse po
/// pogostosti), poizvedba pa VSE zadetke med besedami in VSE vrstice v datotekah.
/// Brez argumenta `limit` se nič ne odrezuje; če je limit > 0, se seznami skrajšajo nanj.
/// Odgovor nosi števce (vseh/prikazanih), da je vsak morebitni rez izrecno viden.
#[command]
fn besede_pregled(project_root:String,query:Option<String>,limit:Option<u64>)->Result<Value,String>{
  let mut files=list_canon(project_root.clone())?;
  files.sort();
  let q=query.unwrap_or_default().trim().to_lowercase();
  let mut counts:std::collections::HashMap<String,u64>=std::collections::HashMap::new();
  let mut skupaj=0u64;
  let mut zadetki:std::collections::HashMap<String,u64>=std::collections::HashMap::new();
  let mut vrstice:Vec<Value>=Vec::new();
  let mut vseh_vrstic=0u64;
  let mut prebranih=0u64;
  let cap=files.len().min(MAX_DATOTEK_BRANJE);
  let presekanih_datotek=(files.len()-cap) as u64;
  for f in files.iter().take(cap){
    let Ok(content)=read_canon_file(project_root.clone(),f.clone()) else {continue};
    if content.len()>MAX_BAJTOV_DATOTEKE{continue}
    prebranih+=1;
    for (i,line) in content.lines().enumerate(){
      for word in tokeniziraj_vrstico(line){
        skupaj+=1;
        *counts.entry(word.clone()).or_insert(0)+=1;
        if !q.is_empty()&&word.contains(&q){
          *zadetki.entry(word.clone()).or_insert(0)+=1;
          vseh_vrstic+=1;
          vrstice.push(json!({"datoteka":format!("canon/{f}"),"vrstica":i+1,"predogled":line.trim().chars().take(200).collect::<String>()}));
        }
      }
    }
  }
  let mut top:Vec<(String,u64)>=counts.iter().map(|(k,v)|(k.clone(),*v)).collect();
  top.sort_by(|a,b|b.1.cmp(&a.1).then_with(||a.0.cmp(&b.0)));
  let mut zad:Vec<(String,u64)>=zadetki.iter().map(|(k,v)|(k.clone(),*v)).collect();
  zad.sort_by(|a,b|b.1.cmp(&a.1).then_with(||a.0.cmp(&b.0)));
  let vseh_zad=zad.len() as u64;
  let vseh_top=top.len() as u64;
  let lim=limit.unwrap_or(0);
  if lim>0{
    top.truncate(lim as usize);
    zad.truncate(lim as usize);
    vrstice.truncate(lim as usize);
  }
  let presekano=lim>0&&(zad.len() as u64)<vseh_zad||lim>0&&(top.len() as u64)<vseh_top||lim>0&&(vrstice.len() as u64)<vseh_vrstic;
  Ok(json!({
    "skupajBesed":skupaj,"unikatnih":counts.len(),
    "top":top,"zadetki":zad,"vrstice":vrstice,
    "vsehZadetkov":vseh_zad,"prikazanihZadetkov":zad.len() as u64,
    "vsehVrstic":vseh_vrstic,"prikazanihVrstic":vrstice.len() as u64,
    "presekano":presekano,
    "datotekPrebranih":prebranih,"datotekPresekanih":presekanih_datotek
  }))
}

/// Iskanje čez vse projektne vire hkrati (manifest, register, igra, canon). Brez omrežja.
#[command]
fn poisci_vse(project_root:String,query:String)->Result<Value,String>{
  let root=Path::new(&project_root);
  let q=query.trim().to_lowercase();
  let mut zadetki:Vec<Value>=Vec::new();
  if q.is_empty(){return Ok(json!({"zadetki":[],"stevilo":0}))}
  let mut push=|vir:&str,pot:&str,line:&str,zadetki:&mut Vec<Value>|{
    let l=line.trim();
    if l.is_empty(){return}
    if l.to_lowercase().contains(&q){
      let idx=l.to_lowercase().find(&q).unwrap_or(0);
      let start=idx.saturating_sub(40);
      let end=(start+120).min(l.len());
      let predogled=format!("…{}…",&l[start..end]);
      zadetki.push(json!({"vir":vir,"pot":pot,"predogled":predogled}));
    }
  };
  if let Ok(m)=fs::read_to_string(root.join("book.workbench.json")){push("manifest","book.workbench.json",&m,&mut zadetki);}
  if let Ok(t)=fs::read_to_string(root.join("REGISTER-PREVERJANJ.jsonl")){for line in t.lines(){push("register","REGISTER-PREVERJANJ.jsonl",line,&mut zadetki);if zadetki.len()>=200{break}}}
  if let Ok(t)=fs::read_to_string(root.join("igra.jsonl")){for line in t.lines(){push("igra","igra.jsonl",line,&mut zadetki);if zadetki.len()>=200{break}}}
  if let Ok(_canon)=find_canon(root){
    let r=project_root.clone();
    for f in list_canon(r)?{
      if zadetki.len()>=200{break}
      if let Ok(c)=read_canon_file(project_root.clone(),f.clone()){
        if c.len()<=200_000{let pot=format!("canon/{f}");push("canon",&pot,&c,&mut zadetki);}
      }
    }
  }
  Ok(json!({"zadetki":zadetki,"stevilo":zadetki.len()}))
}

/// Simulacija "kaj če": validira potezo in vrne predviden hash, NE zapiše v verigo.
#[command]
fn igra_simuliraj(project_root:String,celice:Vec<String>,pravilo:String,dokaz:Option<Vec<String>>)->Result<Value,String>{
  let root=Path::new(&project_root);
  let dokaz_vec=dokaz.clone().unwrap_or_default();
  let (poteze,veriga_ok,prev)=igra_preberi_verigo(root)?;
  let znani:Vec<String>=poteze.iter().filter_map(|p|p["hash"].as_str().map(String::from)).collect();
  match validiraj_potezo(root,&celice,&pravilo,&dokaz_vec,&znani){
    Ok(())=>{
      let mut entry=json!({"seq":poteze.len() as u64+1,"celice":celice,"pravilo":pravilo,"occurredAt":Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis,true),"previousHash":prev});
      if !dokaz_vec.is_empty(){entry.as_object_mut().unwrap().insert("dokaz".into(),json!(dokaz_vec));}
      let hash=format!("{:x}",Sha256::digest(format!("{}{}",prev,serde_json::to_string(&canonical(&entry)).unwrap()).as_bytes()));
      Ok(json!({"veljavna":true,"napaka":null,"predvidenHash":hash,"steviloPotez":poteze.len(),"verigaTrenutna":if veriga_ok{"PASS"}else{"FAIL"}}))
    }
    Err(e)=>Ok(json!({"veljavna":false,"napaka":e,"predvidenHash":null,"steviloPotez":poteze.len(),"verigaTrenutna":if veriga_ok{"PASS"}else{"FAIL"}})),
  }
}

#[command]
fn igra_preveri(project_root:String)->Result<Value,String>{
  let root=Path::new(&project_root);
  let mut napake:Vec<String>=Vec::new();
  let (poteze,veriga_ok,zadnji)=igra_preberi_verigo(root)?;
  if !veriga_ok{napake.push("veriga igra.jsonl je pretrgana (hash se ne ujema)".into())}
  let osnova_hash=fs::read(root.join("LICENSE-OSNOVA.md")).ok().map(|b|format!("{:x}",Sha256::digest(b)));
  let manifest_text=fs::read_to_string(root.join("LICENSE-MANIFEST")).unwrap_or_default();
  let slot=serde_json::from_str::<Value>(&manifest_text).ok()
    .and_then(|m|m["items"].as_array().cloned())
    .and_then(|a|a.into_iter().find(|e|e["path"]=="LICENSE-OSNOVA.md"))
    .and_then(|e|e["sha256"].as_str().map(String::from));
  let pecat=match (&osnova_hash,&slot){
    (Some(h),Some(s)) if h==s=>"PASS".to_string(),
    (Some(_),Some(_))=>{napake.push("LICENSE-OSNOVA.md hash se ne ujema s pecatom v LICENSE-MANIFEST".into());"FAIL".to_string()},
    (Some(_),None)=>{napake.push("LICENSE-OSNOVA.md ni navedena v LICENSE-MANIFEST".into());"NI_V_MANIFESTU".to_string()},
    (None,_)=>{napake.push("LICENSE-OSNOVA.md manjka".into());"MANJKA".to_string()},
  };
  let status=if napake.is_empty(){"PASS"}else{"FAIL"};
  Ok(json!({"status":status,"veriga":if veriga_ok{"PASS"}else{"FAIL"},"osnovaPecat":pecat,"steviloPotez":poteze.len(),"zadnjiHash":zadnji,"napake":napake}))
}

/// Odpre svoje okno "Igra" (ward: ai stem cells).
#[command]
fn open_igra_window(app: tauri::AppHandle) -> Result<(), String> {
  use tauri::{WebviewWindowBuilder, WebviewUrl};
  if let Some(w) = app.get_webview_window("igra") {
    w.set_focus().map_err(|e| e.to_string())?;
    return Ok(());
  }
  WebviewWindowBuilder::new(&app, "igra", WebviewUrl::App("index.html#/igra".into()))
    .title("Atmavictu · igra (gojišče: ward, ai stem cells)")
    .inner_size(1000.0, 780.0)
    .build()
    .map_err(|e| e.to_string())?;
  Ok(())
}

#[cfg(test)]mod igra_tests{
  use super::*;
  fn osnova_md()->String{"```json\n{\"osnova\":\"ward\",\"celice\":[\"pogoj\",\"posledica\",\"trditev\",\"dokaz\"],\"pravila\":{\"poteza_rabiti_celice\":[\"pogoj\",\"posledica\"],\"poteza_najvec_celic\":4,\"pravilo_najvec_znakov\":100,\"dokaz_mora_biti_v_verigi\":true}}\n```\n".to_string()}
  #[test]
  fn igra_poteza_veriga_in_preveri(){
    let root=std::env::temp_dir().join(format!("igra-test-{}",uuid::Uuid::new_v4()));
    fs::create_dir_all(&root).unwrap();
    fs::write(root.join("LICENSE-OSNOVA.md"), osnova_md()).unwrap();
    let bytes=fs::read(root.join("LICENSE-OSNOVA.md")).unwrap();
    let manifest=json!({"items":[{"path":"LICENSE-OSNOVA.md","size_bytes":bytes.len(),"sha256":format!("{:x}",Sha256::digest(&bytes))}]});
    fs::write(root.join("LICENSE-MANIFEST"),serde_json::to_string(&manifest).unwrap()).unwrap();
    let r=root.to_string_lossy().to_string();
    assert!(igra_poteza(r.clone(),vec!["trditev".into()],"x".into(),None).is_err());
    assert!(igra_poteza(r.clone(),vec!["pogoj".into(),"posledica".into()],"".into(),None).is_err());
    assert!(igra_poteza(r.clone(),vec!["pogoj".into(),"neznana".into()],"x".into(),None).is_err());
    let p1=igra_poteza(r.clone(),vec!["pogoj".into(),"posledica".into()],"ce A potem B".into(),None).unwrap();
    assert_eq!(p1["veriga"],"PASS");
    let p2=igra_poteza(r.clone(),vec!["pogoj".into(),"posledica".into(),"trditev".into()],"A velja".into(),None).unwrap();
    assert_eq!(p2["veriga"],"PASS");
    // meta-celica: poteza "nova celica: X" razširi igro od znotraj
    let pm=igra_poteza(r.clone(),vec!["pogoj".into(),"posledica".into()],"nova celica: energijaMoc".into(),None).unwrap();
    assert_eq!(pm["veriga"],"PASS");
    let p3=igra_poteza(r.clone(),vec!["pogoj".into(),"posledica".into(),"energijaMoc".into()],"ce energijaMoc, potem vecja moc".into(),None).unwrap();
    assert_eq!(p3["veriga"],"PASS");
    assert!(igra_poteza(r.clone(),vec!["pogoj".into(),"posledica".into(),"neznanaX".into()],"x".into(),None).is_err());
    let pv=igra_preveri(r.clone()).unwrap();
    assert_eq!(pv["status"],"PASS");
    assert_eq!(pv["osnovaPecat"],"PASS");
    assert_eq!(pv["steviloPotez"],4);
    let st=igra_stanje(r.clone()).unwrap();
    assert_eq!(st["steviloPotez"],4);
    assert_eq!(st["celice"].as_array().unwrap().len(),4);
    let path=root.join("igra.jsonl");
    let text=fs::read_to_string(&path).unwrap().replace("ce A potem B","ce A potem C");
    fs::write(&path,text).unwrap();
    let pv2=igra_preveri(r.clone()).unwrap();
    assert_eq!(pv2["veriga"],"FAIL");
    assert_eq!(pv2["status"],"FAIL");
    let _=fs::remove_file(root.join("igra.jsonl"));
    igra_poteza(r.clone(),vec!["pogoj".into(),"posledica".into()],"ok".into(),None).unwrap();
    fs::write(root.join("LICENSE-OSNOVA.md"), osnova_md()+"x").unwrap();
    let pv3=igra_preveri(r.clone()).unwrap();
    assert_eq!(pv3["osnovaPecat"],"FAIL");
    assert_eq!(pv3["status"],"FAIL");
    let _=fs::remove_dir_all(&root);
  }
  #[test]
  fn igra_dokaz_mora_biti_v_verigi(){
    let root=std::env::temp_dir().join(format!("igra-dokaz-{}",uuid::Uuid::new_v4()));
    fs::create_dir_all(&root).unwrap();
    fs::write(root.join("LICENSE-OSNOVA.md"), osnova_md()).unwrap();
    let r=root.to_string_lossy().to_string();
    let p1=igra_poteza(r.clone(),vec!["pogoj".into(),"posledica".into()],"ce A potem B".into(),None).unwrap();
    let h1=p1["poteza"]["hash"].as_str().unwrap().to_string();
    // celica dokaz brez dokaza -> napaka
    assert!(igra_poteza(r.clone(),vec!["pogoj".into(),"posledica".into(),"dokaz".into()],"sledi iz 1".into(),None).is_err());
    // neznan hash -> napaka
    assert!(igra_poteza(r.clone(),vec!["pogoj".into(),"posledica".into(),"dokaz".into()],"sledi".into(),Some(vec!["0".repeat(64)])).is_err());
    // veljaven hash -> ok, dokaz ostane v verigi
    let p2=igra_poteza(r.clone(),vec!["pogoj".into(),"posledica".into(),"dokaz".into()],"sledi iz #1".into(),Some(vec![h1.clone()])).unwrap();
    assert_eq!(p2["poteza"]["dokaz"][0],h1);
    assert_eq!(p2["veriga"],"PASS");
    let _=fs::remove_dir_all(&root);
  }
  #[test]
  fn igra_simuliraj_ne_zapisuje_v_verigo(){
    let root=std::env::temp_dir().join(format!("igra-sim-{}",uuid::Uuid::new_v4()));
    fs::create_dir_all(&root).unwrap();
    fs::write(root.join("LICENSE-OSNOVA.md"), osnova_md()).unwrap();
    let r=root.to_string_lossy().to_string();
    // simulacija veljavne poteze: veljavna=true, predviden hash, veriga ostane prazna
    let s1=igra_simuliraj(r.clone(),vec!["pogoj".into(),"posledica".into()],"ce A potem B".into(),None).unwrap();
    assert_eq!(s1["veljavna"],true);
    assert!(s1["predvidenHash"].as_str().unwrap().len()==64);
    assert_eq!(s1["steviloPotez"],0);
    assert!(!root.join("igra.jsonl").exists());
    // simulacija neveljavne poteze: veljavna=false z razlogom, brez zapisa
    let s2=igra_simuliraj(r.clone(),vec!["trditev".into()],"x".into(),None).unwrap();
    assert_eq!(s2["veljavna"],false);
    assert!(s2["napaka"].as_str().unwrap().contains("pogoj"));
    assert!(!root.join("igra.jsonl").exists());
    // po pravi potezi simulacija napoveduje verižno hash
    igra_poteza(r.clone(),vec!["pogoj".into(),"posledica".into()],"ce A potem B".into(),None).unwrap();
    let s3=igra_simuliraj(r.clone(),vec!["pogoj".into(),"posledica".into(),"dokaz".into()],"sledi".into(),Some(vec!["0".repeat(64)])).unwrap();
    assert_eq!(s3["veljavna"],false);
    let p1=preberi_poteze_test(&root);
    let s4=igra_simuliraj(r.clone(),vec!["pogoj".into(),"posledica".into(),"dokaz".into()],"sledi".into(),Some(vec![p1[0]["hash"].as_str().unwrap().to_string()])).unwrap();
    assert_eq!(s4["veljavna"],true);
    assert_eq!(s4["steviloPotez"],1);
    assert_eq!(igra_preberi_verigo(&root).unwrap().0.len(),1);
    let _=fs::remove_dir_all(&root);
  }
  fn preberi_poteze_test(root:&Path)->Vec<Value>{igra_preberi_verigo(root).unwrap().0}
  #[test]
  fn besede_pregled_zbere_in_lusci_besede(){
    let root=std::env::temp_dir().join(format!("besede-{}",uuid::Uuid::new_v4()));
    fs::create_dir_all(root.join("canon")).unwrap();
    fs::write(root.join("canon/a.md"),"Energija energija ENERGIJA in gibanje. Gibanje je energija.\n").unwrap();
    fs::write(root.join("canon/b.md"),"Entropija raste, energija pa ostaja.\n").unwrap();
    let unikatnih60=(0..60).map(|i|{let a=(b'a'+(i%26) as u8) as char;let b=(b'a'+(i/26) as u8) as char;format!("w{a}{b}")}).collect::<Vec<_>>().join(" ");
    fs::write(root.join("canon/c.md"),format!("{unikatnih60}\n")).unwrap();
    let r=root.to_string_lossy().to_string();
    let res=besede_pregled(r.clone(),None,None).unwrap();
    assert!(res["skupajBesed"].as_u64().unwrap()>=7);
    assert!(res["unikatnih"].as_u64().unwrap()>=4);
    let top=res["top"].as_array().unwrap();
    assert_eq!(top[0][0],"energija");
    assert_eq!(top[0][1],5);
    assert_eq!(top.len() as u64,res["unikatnih"].as_u64().unwrap());
    assert_eq!(res["presekano"],false);
    assert_eq!(res["datotekPresekanih"],0);
    let res2=besede_pregled(r.clone(),Some("energ".into()),None).unwrap();
    let zad=res2["zadetki"].as_array().unwrap();
    assert!(zad.iter().any(|z|z[0]=="energija"));
    assert!(res2["vrstice"].as_array().unwrap().iter().any(|v|v["datoteka"]=="canon/a.md"));
    assert_eq!(res2["prikazanihVrstic"],res2["vsehVrstic"]);
    assert_eq!(res2["prikazanihZadetkov"],res2["vsehZadetkov"]);
    let res3=besede_pregled(r.clone(),None,Some(10)).unwrap();
    assert_eq!(res3["top"].as_array().unwrap().len(),10);
    assert_eq!(res3["presekano"],true);
    let _=fs::remove_dir_all(&root);
  }
  #[test]
  fn vsi_ukazi_gumbov_se_odzovejo_brez_panike(){
    let root=std::env::temp_dir().join(format!("vsi-ukazi-{}",uuid::Uuid::new_v4()));
    fs::create_dir_all(root.join("canon")).unwrap();
    fs::write(root.join("canon/a.md"),"# Energija\n\nEnergija je sposobnost opravljanja dela.\n").unwrap();
    fs::write(root.join("LICENSE-OSNOVA.md"),osnova_md()).unwrap();
    let r=root.to_string_lossy().to_string();
    assert!(read_manifest(r.clone()).is_ok());
    assert!(verify_manifest(r.clone()).unwrap()["isValid"]==true);
    assert!(read_seal(r.clone()).is_ok());
    assert!(verify_wreath(r.clone()).is_ok());
    assert!(detect_drift(r.clone()).is_ok());
    assert!(register_summary(r.clone()).is_ok());
    assert!(list_cases(r.clone()).unwrap().is_empty());
    let c=create_case(r.clone(),"Test".into(),"trditev".into(),"avtor".into()).unwrap();
    let cid=c["id"].as_str().unwrap().to_string();
    let c2=add_case_evidence(r.clone(),cid.clone(),"e1".into(),"vir".into(),"vsebina".into(),"avtor".into()).unwrap();
    assert_eq!(c2["evidence"].as_array().unwrap().len(),1);
    let c3=add_case_action(r.clone(),cid.clone(),"akcija".into(),"lastnik".into(),"avtor".into()).unwrap();
    let aid=c3["actions"].as_array().unwrap()[0]["id"].as_str().unwrap().to_string();
    let c4=update_case_action(r.clone(),cid.clone(),aid,"DONE".into(),"avtor".into()).unwrap();
    assert_eq!(c4["actions"].as_array().unwrap()[0]["status"],"DONE");
    let c5=record_case_review(r.clone(),cid.clone(),"pregledovalec".into(),"izvajalec".into(),"SUPPORTED".into(),"celoten".into(),vec!["najdeno".into()]).unwrap();
    assert_eq!(c5["status"],"SUPPORTED");
    assert!(igra_stanje(r.clone()).is_ok());
    let p=igra_poteza(r.clone(),vec!["pogoj".into(),"posledica".into()],"ce pogoj, potem posledica".into(),None).unwrap();
    assert_eq!(p["veriga"],"PASS");
    let s=igra_simuliraj(r.clone(),vec!["pogoj".into(),"posledica".into()],"simulacija".into(),None).unwrap();
    assert_eq!(s["veljavna"],true);
    assert!(igra_preveri(r.clone()).is_ok());
    assert!(besede_pregled(r.clone(),None,None).is_ok());
    assert!(besede_pregled(r.clone(),Some("energ".into()),Some(5)).is_ok());
    assert!(celice_pregled(r.clone()).unwrap()["stevilo"]==1);
    assert_eq!(list_canon(r.clone()).unwrap().len(),1);
    assert!(read_canon_file(r.clone(),"a.md".into()).is_ok());
    assert!(read_canon_file(r.clone(),"../escape.md".into()).is_err());
    assert!(poisci_vse(r.clone(),"energija".into()).unwrap()["stevilo"].as_u64().unwrap()>0);
    let dest=root.join("backup.atma.json");
    let dest_s=dest.to_string_lossy().to_string();
    assert!(export_project_backup(r.clone(),dest_s.clone()).is_ok());
    assert!(preview_backup(dest_s.clone()).is_ok());
    let dest2=root.join("obnovljen");
    assert!(restore_backup(dest_s.clone(),dest2.to_string_lossy().to_string(),false).is_ok());
    assert!(export_case_bundle(r.clone(),cid.clone(),dest_s.clone()).is_ok());
    assert!(preview_case_import(dest_s.clone()).is_ok());
    let target2=root.join("uvoz");
    fs::create_dir_all(&target2).unwrap();
    assert!(import_case_bundle(target2.to_string_lossy().to_string(),dest_s.clone()).is_ok());
    assert!(import_case_bundle(target2.to_string_lossy().to_string(),dest_s.clone()).is_err());
    let sr=run_snippet(r.clone(),"txt".into(),"samo tekst".into()).unwrap();
    assert!(sr.ok&&!sr.ran);
    assert!(run_snippet(r.clone(),"python".into(),"print('x')".into()).unwrap().ok);
    assert!(run_cli(vec![]).is_err());
    assert!(run_cli(vec!["verify".into(),"x".into()]).is_err());
    assert!(default_project_root().is_ok());
    assert!(cli_script_path().is_ok());
    assert!(drevo_projekta(r.clone(),None).is_ok());
    assert!(beri_datoteko(r.clone(),"canon/a.md".into()).is_ok());
    let _=fs::remove_dir_all(&root);
  }
  #[test]
  fn drevo_in_branje_datotek(){
    let root=std::env::temp_dir().join(format!("drevo-{}",uuid::Uuid::new_v4()));
    fs::create_dir_all(root.join("src")).unwrap();
    fs::create_dir_all(root.join(".git")).unwrap();
    fs::create_dir_all(root.join("node_modules")).unwrap();
    fs::create_dir_all(root.join("canon")).unwrap();
    fs::write(root.join("src/main.ts"),"kod").unwrap();
    fs::write(root.join(".git/config"),"skrivaj").unwrap();
    fs::write(root.join("node_modules/x.js"),"odvisnik").unwrap();
    fs::write(root.join("canon/a.md"),"# A\nvsebina").unwrap();
    fs::write(root.join("slika.bin"),vec![0u8,1,2,0,3]).unwrap();
    let r=root.to_string_lossy().to_string();
    let d=drevo_projekta(r.clone(),Some(5)).unwrap();
    assert_eq!(d["presekano"],false);
    let vsebina=serde_json::to_string(&d["drevo"]).unwrap();
    assert!(vsebina.contains("src"));
    assert!(vsebina.contains("canon"));
    assert!(!vsebina.contains(".git"));
    assert!(!vsebina.contains("node_modules"));
    assert!(!vsebina.contains("skrivaj"));
    let a=beri_datoteko(r.clone(),"canon/a.md".into()).unwrap();
    assert_eq!(a["vsebina"],"# A\nvsebina");
    assert_eq!(a["binarna"],false);
    let bin=beri_datoteko(r.clone(),"slika.bin".into()).unwrap();
    assert_eq!(bin["binarna"],true);
    assert_eq!(bin["vsebina"],"");
    assert!(beri_datoteko(r.clone(),"../ven.txt".into()).is_err());
    assert!(beri_datoteko(r.clone(),"canon".into()).is_err());
    let _=fs::remove_dir_all(&root);
  }
  #[test]
  fn celice_pregled_izlusci_naslov_opis_formulo(){
    let root=std::env::temp_dir().join(format!("celice-{}",uuid::Uuid::new_v4()));
    fs::create_dir_all(root.join("canon")).unwrap();
    fs::write(root.join("canon/a.md"),"# Energija\n\nEnergija je sposobnost opravljanja dela.\n\n```math\nE = m c^2\n```\n").unwrap();
    fs::write(root.join("canon/b.md"),"# Entropija\n\nBrez formule tukaj.\n").unwrap();
    let r=root.to_string_lossy().to_string();
    let res=celice_pregled(r).unwrap();
    assert_eq!(res["stevilo"],2);
    let a=&res["celice"].as_array().unwrap()[0];
    assert_eq!(a["naslov"],"Energija");
    assert!(a["opis"].as_str().unwrap().contains("sposobnost"));
    assert!(a["formula"].as_str().unwrap().contains("E = m c^2"));
    assert!(a["kljucneBesede"].as_array().unwrap().iter().any(|k|k[0]=="energija"));
    let b=&res["celice"].as_array().unwrap()[1];
    assert_eq!(b["naslov"],"Entropija");
    assert_eq!(b["formula"],"");
    let _=fs::remove_dir_all(&root);
  }
  #[test]
  fn poisci_vse_najde_v_vseh_virih(){
    let root=std::env::temp_dir().join(format!("poisci-{}",uuid::Uuid::new_v4()));
    fs::create_dir_all(root.join("canon")).unwrap();
    fs::write(root.join("book.workbench.json"),serde_json::to_string(&json!({"manifestVersion":"2","incomingTexts":[{"id":"incoming-0001","title":"iskalni-pojem v naslovu"}],"fragments":[],"insertions":[],"concepts":[]})).unwrap()).unwrap();
    fs::write(root.join("REGISTER-PREVERJANJ.jsonl"),r#"{"case_event":{"caseId":"C-1","type":"case.created","payload":{"claim":"iskalni-pojem v registru"}}}"#).unwrap();
    fs::write(root.join("LICENSE-OSNOVA.md"), osnova_md()).unwrap();
    igra_poteza(root.to_string_lossy().to_string(),vec!["pogoj".into(),"posledica".into()],"iskalni-pojem v potezi".into(),None).unwrap();
    fs::write(root.join("canon/iskalnik.md"),"vsebina z iskalni-pojem noter").unwrap();
    let r=root.to_string_lossy().to_string();
    let res=poisci_vse(r.clone(),"ISKALNI-POJEM".into()).unwrap();
    let viri:Vec<&str>=res["zadetki"].as_array().unwrap().iter().filter_map(|z|z["vir"].as_str()).collect();
    assert!(viri.contains(&"manifest"));
    assert!(viri.contains(&"register"));
    assert!(viri.contains(&"igra"));
    assert!(viri.contains(&"canon"));
    let prazno=poisci_vse(r.clone(),"   ".into()).unwrap();
    assert_eq!(prazno["stevilo"],0);
    let _=fs::remove_dir_all(&root);
  }
  #[test]
  fn backup_vkljucuje_igro_in_osnovo(){
    let root=std::env::temp_dir().join(format!("igra-bkp-{}",uuid::Uuid::new_v4()));
    let target=std::env::temp_dir().join(format!("igra-bkp-t-{}",uuid::Uuid::new_v4()));
    fs::create_dir_all(&root).unwrap();fs::create_dir_all(&target).unwrap();
    fs::write(root.join("book.workbench.json"),serde_json::to_string(&json!({"manifestVersion":"2","incomingTexts":[],"fragments":[],"insertions":[],"concepts":[]})).unwrap()).unwrap();
    fs::write(root.join("LICENSE-OSNOVA.md"), osnova_md()).unwrap();
    fs::write(root.join("LICENSE-MANIFEST"),"{\"items\":[]}").unwrap();
    igra_poteza(root.to_string_lossy().to_string(),vec!["pogoj".into(),"posledica".into()],"ce A potem B".into(),None).unwrap();
    let b=local_bundles::export_project(&root).unwrap();
    assert!(b.contains("igra.jsonl"));
    assert!(b.contains("LICENSE-OSNOVA.md"));
    assert!(b.contains("LICENSE-MANIFEST"));
    let p=local_bundles::restore_project(&target,&b,true).unwrap();
    assert!(p.valid);
    assert!(target.join("igra.jsonl").is_file());
    assert!(target.join("LICENSE-OSNOVA.md").is_file());
    let chain=igra_preberi_verigo(&target).unwrap();
    assert_eq!(chain.0.len(),1);
    assert!(chain.1);
    let _=fs::remove_dir_all(&root);
    let _=fs::remove_dir_all(&target);
  }
}

#[cfg(test)]mod canon_tests{
  use super::*;
  #[test]
  fn canon_guard_blocks_escape_and_reads_file(){
    let root=std::env::temp_dir().join(format!("canon-test-{}",uuid::Uuid::new_v4()));
    fs::create_dir_all(root.join("canon")).unwrap();
    fs::write(root.join("canon/a.md"),"vsebina").unwrap();
    let r=root.to_string_lossy().to_string();
    assert!(read_canon_file(r.clone(),"../sealed.txt".into()).is_err());
    assert!(read_canon_file(r.clone(), r"C:bs.txt".into()).is_err());
    assert_eq!(read_canon_file(r.clone(),"a.md".into()).unwrap(),"vsebina");
    assert_eq!(list_canon(r.clone()).unwrap(),vec!["a.md".to_string()]);
    let _=fs::remove_dir_all(&root);
  }
}
#[cfg(test)]mod tests{use super::*;#[test]fn run_cli_dovoli_samo_svc_in_brez_zastavic(){assert!(run_cli(vec!["verify".to_string(),"x".to_string()]).is_err());assert!(run_cli(vec!["svc".to_string(),"x".to_string(),"--meno".to_string()]).is_err());assert!(run_cli(vec![]).is_err());}
#[test]fn run_snippet_zavoli_neveljavne_vhode_in_tece_txt_brez_interpreterja(){let root=std::env::temp_dir().join(format!("snip-{}",uuid::Uuid::new_v4()));fs::create_dir_all(&root).unwrap();assert!(run_snippet(root.to_string_lossy().into_owned(),"cobol".into(),"x".into()).is_err());assert!(run_snippet(root.to_string_lossy().into_owned(),"python".into(),"x".repeat(1_000_001)).is_err());let t=run_snippet(root.to_string_lossy().into_owned(),"txt".into(),"samo besedilo".into()).unwrap();assert!(!t.ran&&t.ok);let _=fs::remove_dir_all(root);}
#[test]fn run_snippet_zažene_python_in_zaje_stdout(){let root=std::env::temp_dir().join(format!("snip-{}",uuid::Uuid::new_v4()));fs::create_dir_all(&root).unwrap();let r=run_snippet(root.to_string_lossy().into_owned(),"python".into(),"print('atma-ok')".into());let _=fs::remove_dir_all(root);match r{Ok(s)=>{assert!(s.ran);assert!(s.exit_code==Some(0));assert!(s.stdout.contains("atma-ok"));},Err(e)=>{eprintln!("python ni na voljo, preskočeno: {e}");}}}
#[test]fn register_summary_steje_dogodke_in_zadnji_hash(){let root=std::env::temp_dir().join(format!("reg-sum-{}",uuid::Uuid::new_v4()));fs::create_dir_all(&root).unwrap();let ev=|seq:u64,prev:Option<String>|json!({"case_event":{"eventId":uuid(),"caseId":"C-1","sequence":seq,"type":if seq==1{"case.created"}else{"review.recorded"},"occurredAt":"2026-12-18T00:00:00Z","actor":"test","previousHash":prev,"payload":{},"hash":format!("h{seq}")}});let mut prev=None;let mut lines=Vec::new();for seq in 1..=3u64{let e=ev(seq,prev.clone());prev=Some(format!("h{seq}"));lines.push(e.to_string());}fs::write(root.join("REGISTER-PREVERJANJ.jsonl"),lines.join("\n")).unwrap();let s=register_summary(root.to_string_lossy().into_owned()).unwrap();assert_eq!(s.vrstic,3);assert_eq!(s.zadnji_hash.as_deref(),Some("h3"));assert_eq!(s.po_vrsti.iter().map(|(k,v)|(k.as_str(),*v)).collect::<Vec<_>>(),vec![("case.created",1),("review.recorded",2)]);let _=fs::remove_dir_all(root);}
#[test]fn bundle_case_roundtrip_and_integrity(){let root=std::env::temp_dir().join(format!("bundle-test-{}",uuid::Uuid::new_v4()));let target=std::env::temp_dir().join(format!("bundle-target-{}",uuid::Uuid::new_v4()));fs::create_dir_all(&root).unwrap();fs::create_dir_all(&target).unwrap();let result=(||->Result<(),String>{let r=root.to_string_lossy().to_string();let c=create_case(r.clone(),"Case".into(),"Claim".into(),"Reporter".into())?;let id=c["id"].as_str().unwrap();add_case_evidence(r.clone(),id.into(),"Evidence".into(),"Local".into(),"Text".into(),"Reporter".into())?;let b=local_bundles::export_case(&root,id)?;assert!(local_bundles::preview_text(&b)?.valid);let p=local_bundles::import_case(&target,&b)?;assert_eq!(p.case_count,1);let backup=local_bundles::export_project(&root)?;assert!(local_bundles::preview_text(&backup)?.valid);local_bundles::restore_project(&target,&backup,true)?;assert!(local_bundles::import_case(&target,&b).is_err());assert!(local_bundles::restore_project(&target,&backup,false).is_err());let tampered=backup.replace("book.workbench.json","changed.json");assert!(!local_bundles::preview_text(&tampered)?.valid);Ok(())})();let _=fs::remove_dir_all(root);let _=fs::remove_dir_all(target);result.unwrap();}}
fn find_canon(project_root:&Path)->Result<PathBuf,String>{
  let mut cands=vec![project_root.join("canon")];
  if let Ok(exe)=std::env::current_exe(){
    let mut d=exe.parent().map(|p|p.to_path_buf());
    while let Some(dir)=d{
      cands.push(dir.join("canon"));
      d=dir.parent().map(|p|p.to_path_buf());
    }
  }
  cands.into_iter().find(|c|c.is_dir()).ok_or_else(||"canon directory not found".to_string())
}

#[command]
fn list_canon(project_root:String)->Result<Vec<String>,String>{
  let root=find_canon(Path::new(&project_root))?;
  let mut out=Vec::new();
  let mut stack=vec![root.clone()];
  while let Some(dir)=stack.pop(){
    for e in fs::read_dir(&dir).map_err(|e|e.to_string())?{
      let e=e.map_err(|e|e.to_string())?;
      let p=e.path();
      if p.is_dir(){stack.push(p)}else if let Ok(rel)=p.strip_prefix(&root){
        let rel=rel.to_string_lossy().replace('\\',"/");
        if rel.ends_with(".md")||rel.ends_with(".json")||rel.ends_with(".txt"){out.push(rel)}
      }
    }
  }
  out.sort();Ok(out)
}

/// Drevo projekta (kot na GitHubu): rekurzivno, ignorira .git/node_modules/target/__pycache__/.wt-*,
/// max vozlišč in max globina sta varnostni meji (če presežena, je presekano=true v odgovoru).
const MAX_DREVO_VOZLISCEV:usize=5000;
fn drevo_vozlisce(root:&Path,rel:&Path,globina:u32,max_globina:u32,stevilo:&mut usize,presekano:&mut bool)->Value{
  let abs=root.join(rel);
  let ime=rel.file_name().map(|s|s.to_string_lossy().to_string()).unwrap_or_else(||rel.to_string_lossy().to_string());
  if abs.is_dir(){
    if globina>=max_globina{*presekano=true;return json!({"ime":ime,"pot":rel.to_string_lossy(),"vrsta":"mapa","otroci":[],"globinaPresecena":true})}
    let mut otroci:Vec<Value>=Vec::new();
    if let Ok(rd)=fs::read_dir(&abs){
      let mut v:Vec<std::path::PathBuf>=rd.flatten().map(|e|e.path()).collect();
      v.sort();
      for p in v{
        let fi=p.file_name().map(|s|s.to_string_lossy().to_string()).unwrap_or_default();
        if p.is_dir()&&(fi==".git"||fi=="node_modules"||fi=="target"||fi=="__pycache__"||fi.starts_with(".wt")){continue}
        if *stevilo>=MAX_DREVO_VOZLISCEV{*presekano=true;break}
        *stevilo+=1;
        otroci.push(drevo_vozlisce(root,&rel.join(&fi),globina+1,max_globina,stevilo,presekano));
      }
    }
    json!({"ime":ime,"pot":rel.to_string_lossy(),"vrsta":"mapa","otroci":otroci})
  }else{
    let velikost=fs::metadata(&abs).map(|m|m.len()).unwrap_or(0);
    json!({"ime":ime,"pot":rel.to_string_lossy(),"vrsta":"datoteka","velikost":velikost})
  }
}

/// Drevo celotnega projekta za okno Drevo: struktura map in datotek z velikostmi.
#[command]
fn drevo_projekta(project_root:String,max_globina:Option<u32>)->Result<Value,String>{
  let root=Path::new(&project_root);
  if !root.is_dir(){return Err("projektna mapa ne obstaja".into())}
  let mg=std::cmp::min(max_globina.unwrap_or(12),20);
  let mut stevilo=0usize;
  let mut presekano=false;
  let drevo=drevo_vozlisce(root,Path::new(""),0,mg,&mut stevilo,&mut presekano);
  Ok(json!({"drevo":drevo,"presekano":presekano,"steviloVozlisc":stevilo}))
}

/// Varno branje katerekoli datoteke v projektu (za okna za branje dokumentov).
/// Zavrnemo absolutne poti in izhod iz projekta; binarne in >1 MB datoteke samo označimo.
#[command]
fn beri_datoteko(project_root:String,rel:String)->Result<Value,String>{
  let root=Path::new(&project_root);
  let rel_p=Path::new(&rel);
  if rel_p.is_absolute()||rel_p.components().any(|c|!matches!(c,std::path::Component::Normal(_))){return Err("pot izven projekta ni dovoljena".into())}
  let abs=root.join(rel_p);
  if !abs.starts_with(root){return Err("pot izven projekta ni dovoljena".into())}
  let meta=fs::metadata(&abs).map_err(|e|e.to_string())?;
  if meta.is_dir(){return Err("podana pot je mapa, ne datoteka".into())}
  let velikost=meta.len();
  let bytes=fs::read(&abs).map_err(|e|e.to_string())?;
  let binarna=bytes.iter().take(8192).any(|b|*b==0);
  if velikost>1_000_000{
    return Ok(json!({"pot":rel,"velikost":velikost,"vsebina":"","binarna":false,"presekano":true,"sporocilo":"datoteka vecja od 1 MB - vsebina ni prebrana"}))
  }
  let vsebina=if binarna{String::new()}else{String::from_utf8_lossy(&bytes).into_owned()};
  Ok(json!({"pot":rel,"velikost":velikost,"vsebina":vsebina,"binarna":binarna,"presekano":false,"sporocilo":null}))
}

/// Odpre svoje okno "Drevo" (projekt kot drevo, kot na GitHubu) z branjem datotek.
#[command]
fn open_drevo_window(app: tauri::AppHandle) -> Result<(), String> {
  use tauri::{WebviewWindowBuilder, WebviewUrl};
  if let Some(w) = app.get_webview_window("drevo") {
    w.set_focus().map_err(|e| e.to_string())?;
    return Ok(());
  }
  WebviewWindowBuilder::new(&app, "drevo", WebviewUrl::App("index.html#/drevo".into()))
    .title("Atmavictu · drevo projekta (branje dokumentov)")
    .inner_size(1100.0, 800.0)
    .build()
    .map_err(|e| e.to_string())?;
  Ok(())
}

/// Odpre svoje okno "Oblak" (oblak ključnih besed celic znanja, klik filtrira celice).
#[command]
fn open_oblak_window(app: tauri::AppHandle) -> Result<(), String> {
  use tauri::{WebviewWindowBuilder, WebviewUrl};
  if let Some(w) = app.get_webview_window("oblak") {
    w.set_focus().map_err(|e| e.to_string())?;
    return Ok(());
  }
  WebviewWindowBuilder::new(&app, "oblak", WebviewUrl::App("index.html#/oblak".into()))
    .title("Atmavictu · oblak besed (celice znanja)")
    .inner_size(1000.0, 780.0)
    .build()
    .map_err(|e| e.to_string())?;
  Ok(())
}

/// Odpre svoje okno za eno celico znanja (branje celotne datoteke celice).
#[command]
fn open_celica_window(app: tauri::AppHandle, datoteka: Option<String>) -> Result<(), String> {
  use tauri::{WebviewWindowBuilder, WebviewUrl};
  let hash = match &datoteka {
    Some(d) if !d.is_empty() => format!("#/celica?datoteka={}", urlencoding_escape(d)),
    _ => "#/celica".to_string(),
  };
  if let Some(w) = app.get_webview_window("celica") {
    let _ = w.eval(format!("window.location.hash = {:?};", hash));
    w.set_focus().map_err(|e| e.to_string())?;
    return Ok(());
  }
  WebviewWindowBuilder::new(&app, "celica", WebviewUrl::App(format!("index.html{hash}").into()))
    .title("Atmavictu · celica znanja")
    .inner_size(900.0, 760.0)
    .build()
    .map_err(|e| e.to_string())?;
  Ok(())
}

#[command]
fn read_canon_file(project_root:String,rel:String)->Result<String,String>{
  let root=find_canon(Path::new(&project_root))?;
  let rel_path=Path::new(&rel);
  if rel_path.is_absolute()||rel_path.components().any(|c|!matches!(c,std::path::Component::Normal(_))){return Err("Invalid path".into())}
  let full=root.join(rel_path);
  let canon_root=root.canonicalize().map_err(|e|e.to_string())?;
  let canon=full.canonicalize().map_err(|e|e.to_string())?;
  if !canon.starts_with(&canon_root){return Err("Path escapes canon root".into())}
  fs::read_to_string(canon).map_err(|e|e.to_string())
}

fn main(){tauri::Builder::default().plugin(tauri_plugin_log::Builder::default().build()).plugin(tauri_plugin_dialog::init()).plugin(tauri_plugin_fs::init()).setup(|app|{let args:Vec<String>=std::env::args().collect();if args.iter().any(|a| a=="--struktura"){open_structure_window(app.handle().clone())?; }if args.iter().any(|a| a=="--vnos"){open_vnos_window(app.handle().clone(), None)?; }if args.iter().any(|a| a=="--mapa"){open_mapa_window(app.handle().clone())?; }if args.iter().any(|a| a=="--igra"){open_igra_window(app.handle().clone())?; }if args.iter().any(|a| a=="--drevo"){open_drevo_window(app.handle().clone())?; }if args.iter().any(|a| a=="--oblak"){open_oblak_window(app.handle().clone())?; }if args.iter().any(|a| a=="--celica"){open_celica_window(app.handle().clone(),None)?; }Ok(())}).invoke_handler(tauri::generate_handler![read_manifest,verify_manifest,read_seal,verify_wreath,detect_drift,cli_script_path,default_project_root,register_summary,open_structure_window,open_vnos_window,open_mapa_window,open_igra_window,open_drevo_window,open_oblak_window,open_celica_window,igra_stanje,igra_poteza,igra_simuliraj,igra_preveri,poisci_vse,celice_pregled,besede_pregled,drevo_projekta,beri_datoteko,focus_main_window,run_snippet,run_cli,list_cases,create_case,add_case_evidence,record_case_review,add_case_action,update_case_action,export_project_backup,preview_backup,restore_backup,export_case_bundle,preview_case_import,import_case_bundle,list_canon,read_canon_file]).run(tauri::generate_context!()).expect("error building desktop app")}
