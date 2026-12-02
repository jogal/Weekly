import { buildPayload, validatePayload, validateLegacyPayload } from "./private-sync-protocol.mjs";
import { createPrivateSyncClient, syncNeedsAttention, SOURCE_KEYS, SYNC_KEY, STOP_KEY } from "./private-sync-client.mjs";

const messages = {
  NOT_CONFIGURED: "同期サーバーは未設定です。この端末の保存と書き出しはそのまま使えます。",
  UNAUTHENTICATED: "接続を確認できません。Google で再度本人確認し、内容を確認してから同期を有効にしてください。",
  RECONNECT_REQUIRED: "Google での本人確認が必要です。端末の記録と送信待ちは残っています。",
  DEVICE_MISMATCH: "別の端末に結び付いた同期です。この端末から上書きできません。元の端末を使ってください。",
  CONFLICT: "Notion 側の記録や同期状態と競合しました。自動送信は停止しています。端末の書き出しを保存し、前回の送信待ちを確認して再試行してください。競合が続く場合は、Notion の変更と元の端末を確認し、同期サーバーの管理者に復旧を依頼してください。",
  REVIEW_REQUIRED: "確認後に送信内容が変わったか、同期が停止しています。最新の JSON を確認してから再度有効にしてください。",
  SCOPE_REVIEW_REQUIRED: "保存先を Notion に変更しました。以前の Drive 同期の許可では送信しません。Notion の保存先と共有設定、5 種類の進捗と今後追加する項目を確認し、改めて有効にしてください。",
  LEGACY_PENDING_REVIEW_REQUIRED: "以前の Drive 同期など、旧方式の未確認の送信が残っています。Notion には転送しません。内容を変更せず端末に保持し、自動送信も新しい同期の有効化も停止しています。下の前回の JSON を確認し、同期サーバーの管理者に復旧を依頼してください。",
  INVALID_LOCAL_DATA: "対象の記録が未作成・空・破損、または対応できない形式です。端末の記録を確認してください。確認できないデータは送信しません。",
  PAYLOAD_TOO_LARGE: "同期対象の履歴が安全に送信できる容量を超えています。端末の記録は変更していません。一部を切り捨てたり送信したりせず、同期を停止しています。端末の書き出しを保存し、同期サーバーの管理者に確認してください。",
  SNAPSHOT_LIMIT: "Notion スナップショットの件数または容量の上限に達したため、自動送信を停止しました。端末の記録と送信待ちは保持しています。保存先を確認し、同期サーバーの管理者に相談してから再試行してください。",
  RATE_LIMITED: "Notion の一時的な利用制限で送信できませんでした。送信待ちは保持しています。少し時間を置いて再試行してください。",
  LOCAL_STATE_INVALID: "同期の設定を読み込めませんでした。自動同期はオフです。端末の記録は変更していません。",
  STOP_NOT_SAVED: "この画面の送信は止めましたが、停止状態を端末に保存できませんでした。再起動すると同期が再開する可能性があります。空き容量・保存設定を確認し、再度停止してください。",
  LOCAL_QUEUE_FAILED: "送信待ちを端末に保存できないため、送信していません。端末の空き容量を確認してください。",
  OWNER_FORBIDDEN: "この Google アカウントは同期の所有者ではありません。設定された所有者のアカウントで接続してください。",
  ORIGIN_FORBIDDEN: "この URL では同期を利用できません。設定済みの正式なアプリ URL を開いてください。",
  PENDING_REVIEW_REQUIRED: "前回の送信結果が未確認です。「前回の送信待ちを確認」を開き、同じ内容を再試行してから最新の内容を有効にしてください。",
  SYNC_DISABLED: "同期の許可が停止しています。前回の送信待ちを確認してから再開してください。",
  PENDING_DISABLED: "前回の送信結果が未確認のまま停止しています。前回の JSON を確認してから再試行してください。",
  OFFLINE: "オフラインです。送信待ちは端末に残し、オンラインで画面を開いたときに再試行します。",
  PAUSED: "画面を閉じたため送信を一時停止しました。送信待ちは残っています。",
  NETWORK_ERROR: "通信できませんでした。送信待ちは残っています。オンラインで画面を開いたときに再試行します。",
  NOTION_TOKEN_REJECTED: "Notion が同期用の認証を受け付けませんでした。送信待ちは残っています。管理者に Notion 接続とサーバー設定の確認を依頼してください。キーをチャットやこの画面に貼らないでください。（NOTION_TOKEN_REJECTED）",
  NOTION_PERMISSION_DENIED: "Notion がこの操作を許可しませんでした。送信待ちは残っています。管理者に専用ページへの接続権限と読み取り・追加・更新の権限を確認してもらってください。（NOTION_PERMISSION_DENIED）",
  NOTION_RESOURCE_UNAVAILABLE: "Notion の保存先または作成中のページにアクセスできませんでした。送信待ちは残っています。管理者に保存先と、そのページへの接続の許可を確認してもらってください。（NOTION_RESOURCE_UNAVAILABLE）",
  NOTION_REQUEST_REJECTED: "Notion が同期リクエストを受け付けませんでした。送信待ちは残っています。この表示を管理者に伝えてください。端末の記録や接続設定を消す必要はありません。（NOTION_REQUEST_REJECTED）",
  STORE_ERROR: "同期サーバーの保存処理を確認できませんでした。端末の送信待ちは残っています。この表示を管理者に伝えてください。（STORE_ERROR）",
  SERVER_ERROR: "同期サーバーまたは外部サービスで処理を確認できませんでした。送信待ちは残っています。この表示を管理者に伝えてください。（SERVER_ERROR）",
  INVALID_RESPONSE: "同期サーバーから正しい応答を確認できませんでした。送信待ちは残っています。",
  BUSY: "現在の処理が終わってから操作してください。",
  UPDATE_REQUIRED: "安全な同期にはアプリの更新が必要です。更新通知から再読み込みするか、一度閉じて開き直してください。更新を確認できるまで接続も送信もしません。",
  LOCK_UNAVAILABLE: "このブラウザーでは安全な端末内の同期制御を利用できません。ブラウザーを更新してください。同期は送信せず停止しています。",
  STATE_CHANGED: "同期設定が別の操作やタブで更新されました。現在の設定を確認してください。",
};
const messageFor = e => messages[e?.code || e] || "送信する記録を確認できません。端末の記録を見直してください。";
const stamp = value => value ? new Date(value).toLocaleString("ja-JP") : "まだありません";
const overlay = document.createElement("div");
overlay.className = "overlay ps-overlay"; overlay.id = "private-sync-modal"; overlay.hidden = true;
overlay.innerHTML = `<section class="modal-box ps-box" role="dialog" aria-modal="true" aria-labelledby="ps-title" tabindex="-1">
  <h3 class="modal-title" id="ps-title">Notion に進捗を自動同期</h3>
  <p class="ps-intro">初期設定はオフです。有効にすると、現在使っているタスク・習慣・日課・本の進捗と、ジム・宅トレの筋トレ記録をまとめて同期します。正本はこの端末に残ります。</p>
  <div class="ps-notice">
    <p>保存先は設定済みの自分の Notion ページです。タスク・習慣・日課・本の進捗と筋トレ記録を、見出しと項目ごとの記録で読めるスナップショットとして追加します。対象データは同期サーバー（Vercel）と Notion で処理されます。未確認の送信データは暗号化してサーバーの保存先（Upstash）にも一時保持されます。</p>
    <p>Notion には直近 30 日分の日付別の記録と、それ以前の履歴も含む集計・件数を表示します。確認用 JSON は同期サーバーへ送る、対象項目だけに絞った元データです。Notion の表示内容そのものではなく、サーバーで読みやすい要約に変換します。</p>
    <p>送信前に、所有者自身が Notion の保存先ページと親ページの共有設定を確認し、公開や他の人への共有がないことを確かめてください。Notion API だけでは非公開を確認できません。Google ログインは所有者の本人確認だけに使い、Drive へのアクセスは要求しません。</p>
    <p>スナップショットはまず「STAGING（未完了）」として作成し、内容の書き込みが終わると「COMPLETE（完了）」と表示します。複数回の書き込みで作るため、途中の状態が見える場合があります。版番号が最も大きい「COMPLETE（完了）」のスナップショットを参照してください。ページ全体を一度に置き換える方式ではありません。自動作成した完了版は原則として直近 3 件を残し、それ以前の未編集の版を自動でアーカイブします。</p>
    <p>送るのは名前・期限・実績・進捗・統計です。筋トレは直近 180 日分のジム Main Quest（種目・入力順・重量・回数・準備セット・記録時刻・クリア段階・「痛みあり」の印）と宅トレ（種目・回数／秒・ダンベル重量・記録時刻）を送ります。メモ・説明・感想、体重・タンパク質、AI コーチの設定や応答、過去のアーカイブ、認証情報は送りません。</p>
    <p>名前や書名、タスク名に個人情報や健康に関する内容を書いている場合、その文字も送信対象になります。名前の機微な情報は自動で取り除かれません。送信してよい名前になっているか確認してください。</p>
    <p>これは進捗を読むための限定的な同期です。完全なバックアップや複数端末の統合ではありません。「データを書き出す」も引き続き使ってください。</p>
  </div>
  <dl class="ps-status" aria-live="polite">
    <div><dt>この端末の保存</dt><dd id="ps-local">既存の端末記録を使用</dd></div>
    <div><dt>自動同期</dt><dd id="ps-enabled">オフ</dd></div>
    <div><dt>送信待ち</dt><dd id="ps-pending">なし</dd></div>
    <div><dt>最終同期</dt><dd id="ps-last">まだありません</dd></div>
    <div><dt>Google 本人確認</dt><dd id="ps-connection">未確認</dd></div>
  </dl>
  <p class="ps-message" id="ps-message" role="status"></p>
  <p class="ps-hint">同期の試行は、アプリ起動時・画面に戻ったとき・オンラインに戻ったとき・記録の保存後です。短時間に続けて編集した場合は、最後の保存から約 1.5 秒後にまとめて送信します。iPhone で画面を閉じている間の同期は保証できません。</p>
  <h4 class="ps-scope-title">同期する 5 種類</h4>
  <dl id="ps-categories" aria-label="同期対象と件数"></dl>
  <p class="ps-hint">5 種類をまとめて有効にします。今後追加する項目や変更した名前も、自動で同期します。個別の項目選択はありません。日付が変わると統計の対象期間も更新されます。</p>
  <p class="ps-hint">統計は保存された実績から計算します。護符や報酬による補正は含みません。記録がない日は未記録で、失敗した証拠ではありません。「やめたいこと」はアプリと同じく、記録がない日を守れた日として集計します。</p>
  <button type="button" class="btn btn-secondary" id="ps-preview-button">送信内容を JSON で確認</button>
  <button type="button" class="btn btn-secondary" id="ps-pending-review-button" hidden>前回の送信待ちを確認</button>
  <section id="ps-preview-section" hidden>
    <h4 id="ps-preview-title">送信する JSON</h4>
    <p class="ps-hint" id="ps-pending-explanation" hidden>前回の未確認の送信を、同じ内容・同じ識別子で確認します。停止中の場合は、この 1 回の送信を再許可します。現在の端末記録と異なる場合もあるため、名前を含めて確認してください。以前に自動同期を有効にしていて「停止」していない場合は、続けて最新の内容も送り、自動同期を再開します。</p>
    <p class="ps-hint">接続・有効化の前に、実際に送る JSON を確認してください。有効化前に内容や集計日が変わった場合は、最新の JSON をもう一度確認します。</p>
    <pre id="ps-preview" tabindex="0" aria-label="送信する JSON"></pre>
    <label class="ps-consent"><input type="checkbox" id="ps-consent"><span id="ps-consent-label">この JSON と対象範囲を確認し、Notion の保存先と親ページが非公開で他の人に共有されていないことを自分で確認しました。5 種類すべての進捗（筋トレの重量・セット・痛みの印を含む）と、今後追加・名前変更する項目を同期サーバーと設定済みの自分の Notion ページに自動送信し、古い未編集の自動作成版をアーカイブすることに同意します。名前・書名に書いた内容もそのまま送信されることを理解しました。</span></label>
  </section>
  <div class="ps-actions">
    <button type="button" class="btn btn-secondary" id="ps-connect" disabled>Google で本人確認</button>
    <button type="button" class="btn btn-primary" id="ps-enable" disabled>この内容で同期を有効にする</button>
    <button type="button" class="btn btn-secondary" id="ps-retry" hidden>送信待ちを再試行</button>
    <button type="button" class="btn btn-secondary" id="ps-disable" hidden>自動同期を停止</button>
    <button type="button" class="btn btn-secondary" id="ps-disconnect" hidden>ログインと同期の接続を解除</button>
  </div>
  <p class="ps-hint">接続だけでは送信しません。Google から戻った後、再びこの画面を開いて内容を確認し「有効にする」を押してください。停止・解除しても端末の記録と Notion のスナップショットは削除されません。停止前に送信済みの処理は完了する場合がありますが、その後の自動送信は止まります。競合した未確認の送信は自動では上書きしません。</p>
  <div class="btn-row"><button type="button" class="btn btn-secondary" id="ps-close">閉じる</button></div>
</section>`;
document.body.appendChild(overlay);
const $ = id => document.getElementById(id);
let preview = null, reviewError = null, opener = null, viewEpoch = 0;
const scopeConsent = $("ps-consent-label").textContent;
// Header pill shown only while an opted-in sync has stopped, so it never sits
// silently for days. It lives in the header so the today list does not shift.
const alertPill = document.createElement("button");
alertPill.type = "button"; alertPill.className = "mini-btn ps-alert"; alertPill.id = "ps-alert"; alertPill.hidden = true;
alertPill.textContent = "☁ 同期停止";
document.getElementById("menu-open")?.before(alertPill);
function updateAlert(state) {
  const show = syncNeedsAttention(state);
  alertPill.hidden = !show;
  if (show) alertPill.setAttribute("aria-label", `Notion 同期が止まっています（最終同期 ${stamp(state.lastSyncedAt)}）。開いて確認する`);
}
const client = createPrivateSyncClient({ storage: localStorage, uiConsentVersion: 3, fetch: (...args) => fetch(...args), buildPayload, validatePayload, validateLegacyPayload,
  onChange: () => updateStatus() });

function updateStatus() {
  const state = client.getState();
  updateAlert(state);
  $("ps-local").textContent = state.localSavedAt ? `保存済み ${stamp(state.localSavedAt)}` : "既存の端末記録を使用";
  $("ps-enabled").textContent = state.enabled ? (state.blocked ? "確認待ちで停止中" : "オン") : "オフ";
  $("ps-pending").textContent = state.queue ? (state.busy ? "送信を確認中" : "1 件（端末に保持）") : "なし";
  $("ps-last").textContent = stamp(state.lastSyncedAt);
  $("ps-connection").textContent = state.connected ? "接続済み" : state.configured === null ? "未確認" : state.configured ? "未接続・再接続が必要" : "サーバー未設定";
  $("ps-message").textContent = reviewError || (state.error ? messageFor(state.error) : state.blocked ? messageFor(state.blocked) : !state.online ? messages.OFFLINE : "");
  const ready = !!preview && !preview.incompatible && !state.legacyPending && $("ps-consent").checked && !state.busy && (!state.enabled || preview.kind === "pending") && state.online;
  $("ps-connect").disabled = !ready || state.configured !== true || state.connected;
  $("ps-connect").textContent = state.lastSyncedAt || state.blocked ? "Google で再度本人確認" : "Google で本人確認";
  $("ps-enable").disabled = !ready || !state.connected || (state.serverDeviceId && state.serverDeviceId !== state.deviceId);
  $("ps-enable").textContent = preview?.kind === "pending" ? "この前回の送信を再開して確認" : state.blocked === "CONFLICT" ? "確認した内容で再度有効にする" : "この内容で同期を有効にする";
  $("ps-disable").hidden = !state.enabled && !state.busy;
  $("ps-retry").hidden = !state.enabled || !state.queue || !!state.blocked;
  $("ps-retry").disabled = state.busy || !state.online;
  $("ps-disconnect").hidden = !state.connected;
  $("ps-disconnect").disabled = state.busy;
  $("ps-disable").disabled = false;
  $("ps-preview-button").disabled = state.enabled || state.busy;
  $("ps-pending-review-button").hidden = !state.queue;
  $("ps-pending-review-button").disabled = state.busy;
  $("ps-consent").disabled = !!preview?.incompatible || state.busy;
}
function invalidatePreview() {
  $("ps-preview-title").textContent = "送信する JSON"; $("ps-pending-explanation").hidden = true;
  $("ps-consent-label").textContent = scopeConsent;
  preview = null; $("ps-preview-section").hidden = true; $("ps-preview").textContent = ""; $("ps-consent").checked = false;
}
function renderCategories(payload) {
  $("ps-categories").replaceChildren();
  if (!payload) {
    try { payload = client.review().payload; }
    catch (e) { reviewError = messageFor(e); }
  }
  [["tasks", "タスク"], ["habits", "習慣"], ["routines", "日課"], ["reading", "本"]].forEach(([key, title]) => {
    const row = document.createElement("div"), label = document.createElement("dt"), count = document.createElement("dd");
    label.textContent = title; count.textContent = payload ? `${payload[key].length} 件` : "確認できません";
    row.append(label, count); $("ps-categories").append(row);
  });
  const row = document.createElement("div"), label = document.createElement("dt"), count = document.createElement("dd");
  const training = payload?.training;
  label.textContent = "筋トレ（直近180日）";
  count.textContent = training ? `ジム ${training.gym.length} 日・宅トレ ${training.home.length} 日` : "確認できません";
  row.append(label, count); $("ps-categories").append(row);
}
async function run(action) {
  reviewError = null;
  try { await action(); } catch (e) { reviewError = messageFor(e); }
  updateStatus();
}
async function openSettings() {
  viewEpoch++; opener = document.activeElement; reviewError = null; invalidatePreview(); renderCategories(); overlay.hidden = false;
  updateStatus(); $("ps-close").focus();
  await run(() => client.refreshStatus());
}
function closeSettings() { viewEpoch++; client.pause(); invalidatePreview(); overlay.hidden = true; opener?.focus(); }
$("private-sync-open")?.addEventListener("click", openSettings);
alertPill.addEventListener("click", openSettings);
$("ps-close").addEventListener("click", closeSettings);
overlay.addEventListener("click", event => { if (event.target === overlay) closeSettings(); });
overlay.addEventListener("keydown", event => {
  if (event.key === "Escape") { event.preventDefault(); closeSettings(); }
  if (event.key === "Tab") {
    const items = [...overlay.querySelectorAll("button:not(:disabled), input:not(:disabled), [tabindex='0']")].filter(e => e.getClientRects().length);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
});
$("ps-consent").addEventListener("change", updateStatus);
$("ps-preview-button").addEventListener("click", () => {
  reviewError = null; invalidatePreview();
  try { preview = client.review(); renderCategories(preview.payload); $("ps-preview").textContent = preview.json; $("ps-preview-section").hidden = false; }
  catch (e) { reviewError = messageFor(e); }
  updateStatus();
});
$("ps-pending-review-button").addEventListener("click", () => {
  reviewError = null; invalidatePreview();
  try { preview = client.pendingReview(); $("ps-preview").textContent = preview.json; $("ps-preview-section").hidden = false;
    $("ps-preview-title").textContent = "前回の未確認の送信 JSON"; $("ps-pending-explanation").hidden = false;
    $("ps-pending-explanation").textContent = preview.incompatible ? messages.LEGACY_PENDING_REVIEW_REQUIRED :
      "前回の未確認の送信を、同じ内容・同じ識別子で確認します。停止中の場合は、この 1 回の送信を再許可します。現在の端末記録と異なる場合もあるため、名前を含めて確認してください。以前に自動同期を有効にしていて「停止」していない場合は、続けて最新の内容も送り、自動同期を再開します。";
    $("ps-consent-label").textContent = "この前回の JSON と Notion の保存先・親ページの非公開設定を自分で確認し、同期サーバーと設定済みの自分の Notion ページへの同じ内容の送信を 1 回だけ許可します。以前に有効にした自動同期を停止していない場合は、続けて最新の内容を送り、自動同期を再開することにも同意します。"; }
  catch (e) { reviewError = messageFor(e); }
  updateStatus();
});
$("ps-connect").addEventListener("click", () => run(async () => {
  const opened = viewEpoch;
  const url = await client.connect({ ...preview, confirmed: $("ps-consent").checked });
  if (!overlay.hidden && opened === viewEpoch) location.assign(url);
}));
$("ps-enable").addEventListener("click", () => run(async () => {
  const approved = { ...preview, confirmed: $("ps-consent").checked };
  if (preview?.kind === "pending") {
    const result = await client.retryPending(approved);
    const after = client.getState();
    reviewError = result?.resumed && after.enabled && !after.blocked ? "前回の分に続けて最新の内容も送り、自動同期を再開しました。"
      : result?.resumed ? null : "前回の送信結果を確認しました。自動同期はオフです。最新の内容を確認してから有効にしてください。";
  } else await client.enable(approved);
  invalidatePreview();
}));
$("ps-disable").addEventListener("click", () => run(() => { const stop = client.disable(); invalidatePreview(); return stop; }));
$("ps-disconnect").addEventListener("click", () => run(async () => { await client.disconnect(); invalidatePreview(); renderCategories(); }));
$("ps-retry").addEventListener("click", () => run(() => client.attempt()));
// Records are already durable in the local stores when these events arrive.
// Coalesce rapid foreground edits; a later resume reads the latest source data
// if the page hides before this timer fires. Never mutate a queued operation.
let saveTimer = null;
function cancelSavedSync() {
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = null;
}
function scheduleSavedSync(key) {
  cancelSavedSync();
  if (document.hidden) return;
  saveTimer = setTimeout(() => { saveTimer = null; client.localSaved(key); }, 1500);
}
function resumeSync() { cancelSavedSync(); return client.resume(); }
function pauseSync() { cancelSavedSync(); client.pause(); }
window.addEventListener("weekly:local-saved", event => {
  if (!SOURCE_KEYS.has(event.detail?.key)) return;
  if (!overlay.hidden) {
    if (preview && preview.kind !== "pending") { invalidatePreview(); reviewError = "端末の記録が更新されました。送信する JSON をもう一度確認してください。"; }
    renderCategories(); updateStatus();
  }
  scheduleSavedSync(event.detail.key);
});
window.addEventListener("storage", event => {
  if (event.key === SYNC_KEY || event.key === STOP_KEY || event.key === null) {
    client.syncExternal(); invalidatePreview(); if (!overlay.hidden) renderCategories(); updateStatus();
  }
  // Another tab's data changes are read fresh; never overwrite source records from a sync response.
  if (SOURCE_KEYS.has(event.key)) {
    if (!overlay.hidden) {
      if (preview && preview.kind !== "pending") invalidatePreview();
      renderCategories(); updateStatus();
    }
    scheduleSavedSync(event.key);
  }
});
window.addEventListener("online", resumeSync);
window.addEventListener("offline", updateStatus);
window.addEventListener("pageshow", resumeSync);
window.addEventListener("pagehide", pauseSync);
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseSync(); else resumeSync(); });
client.resume();
updateStatus();
