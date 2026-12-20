const API_BASE = "https://thanos-api.molkitofficial.workers.dev".replace(/\/$/, "");
const dataSeed = {
  courses: [
    { id: "mbbs", name: "MBBS", description: "Bachelor of Medicine and Bachelor of Surgery", years: [] },
    { id: "bds", name: "BDS", description: "Bachelor of Dental Surgery", years: [] },
    { id: "other", name: "OTHER", description: "Other learning programmes", years: [] }
  ]
};

let data = structuredClone(dataSeed);

async function loadData() {
  try {
    const response = await fetch(`${API_BASE}/api/data`, { cache: "no-store" });
    if (!response.ok) throw new Error(`API returned ${response.status}`);
    const incoming = await response.json();
    if (incoming && Array.isArray(incoming.courses)) data = normalizeTeacherHierarchy(incoming);
  } catch (error) {
    console.error("Thanos API load failed:", error);
    data = structuredClone(dataSeed);
  }
}


function normalizeTeacherHierarchy(payload) {
  (payload.courses || []).forEach(c => (c.years || []).forEach(y => (y.subjects || []).forEach(s => {
    s.teachers ||= [];
    if ((s.chapters || []).length) {
      s.teachers.unshift({ id: "legacy-" + (s.id || Math.random().toString(36).slice(2)), name: "General Faculty", description: "Existing chapters", chapters: s.chapters });
      s.chapters = [];
    }
  })));
  return payload;
}

function byId(id) { return document.getElementById(id); }
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}


// Safe internal navigation history helper. It must exist before course cards are clicked.
function pushLibraryHistory() {
  try {
    history.pushState({ thanosLibrary: true }, "", location.href);
  } catch (error) {
    console.warn("Could not update browser history:", error);
  }
}

function renderCourses() {
  const grid = byId("course-grid");
  if (!grid) return;
  const heading = byId("page-title");
  const count = byId("course-count");
  const back = byId("back-btn");

  let visibleCourses = data.courses;
  try {
    const student = JSON.parse(sessionStorage.getItem("thanos_student") || "null");
    if (student?.course) visibleCourses = data.courses.filter(c => c.name === student.course);
  } catch (_) {}
  if (heading) heading.textContent = "Your course";
  if (count) count.textContent = `${visibleCourses.length} course${visibleCourses.length === 1 ? "" : "s"}`;

  grid.innerHTML = visibleCourses.map((course, i) => `
    <button class="course-card" type="button" data-course="${i}">
      <span class="course-card__icon">${course.name === "MBBS" ? "✚" : course.name === "BDS" ? "✦" : "▣"}</span>
      <span class="course-card__title">${esc(course.name)}</span>
      <span class="course-card__description">${esc(course.description || "")}</span>
      <span class="course-card__arrow">Explore →</span>
    </button>`).join("");

  grid.querySelectorAll("[data-course]").forEach(btn => {
    btn.addEventListener("click", () => { pushLibraryHistory(); renderYears(visibleCourses[Number(btn.dataset.course)]); });
  });
  if (back) {
    back.textContent = "← Back";
    back.classList.add("hidden");
    back.onclick = renderCourses;
  }
}

function showGrid(title, items, countText, onClick, backAction) {
  const grid = byId("course-grid");
  if (!grid) return;
  const heading = byId("page-title");
  const count = byId("course-count");
  const back = byId("back-btn");
  if (back) back.classList.remove("hidden");
  if (heading) heading.textContent = title;
  if (count) count.textContent = countText;

  grid.innerHTML = items.length ? items.map((item, i) => `
    <button class="course-card" type="button" data-item="${i}">
      <span class="course-card__icon">${esc(item.icon || "▤")}</span>
      <span class="course-card__title">${esc(item.title || item.name || `Item ${i + 1}`)}</span>
      <span class="course-card__description">${esc(item.description || "")}</span>
      <span class="course-card__arrow">Open →</span>
    </button>`).join("") : `<p class="empty-state">${esc(items.emptyMessage || "Nothing has been added here yet.")}</p>`;

  grid.querySelectorAll("[data-item]").forEach(btn => btn.addEventListener("click", () => { pushLibraryHistory(); onClick(items[Number(btn.dataset.item)]); }));
  if (back) back.onclick = backAction || renderCourses;
}

function renderYears(course) {
  const years = (course.years || []).map(y => ({ ...y, title: y.name || y.title || "Year", description: `${(y.subjects || []).length} subjects`, icon: "▤" }));
  showGrid(course.name, years, `${years.length} years`, year => renderSubjects(course, year), renderCourses);
}
function renderSubjects(course, year) {
  const subjects = (year.subjects || []).map(s => ({ ...s, title: s.name || s.title || "Subject", description: `${(s.teachers || []).length} teachers`, icon: "▧" }));
  showGrid(`${course.name} / ${year.name || year.title || "Year"}`, subjects, `${subjects.length} subjects`, subject => renderTeachers(course, year, subject), () => renderYears(course));
}
function renderTeachers(course, year, subject) {
  const teachers = subject.teachers || [];
  showGrid(`${subject.name || subject.title || "Subject"} / Teachers`,
    teachers.map(t => ({...t, title: t.name || t.title || "Teacher", description: t.description || "Teacher", icon: "♙"})),
    `${teachers.length} teachers`,
    teacher => renderChapters(course, year, subject, teacher),
    () => renderSubjects(course, year));
}
function renderChapters(course, year, subject, teacher) {
  // Legacy subjects may have chapters directly; display them under a default teacher label.
  const chapters = (teacher.chapters || []).map(c => ({ ...c, title: c.name || c.title || "Chapter", description: `${(c.lectures || []).length} lectures`, icon: "▤" }));
  showGrid(`${teacher.name || "Teacher"} / Chapters`, chapters, `${chapters.length} chapters`,
    chapter => renderLectures(course, year, subject, chapter, teacher),
    () => renderTeachers(course, year, subject));
}
function isLectureVisible(lecture) {
  const status = String(lecture.status || "published").trim().toLowerCase();
  if (status === "draft") return false;

  const now = new Date();
  if (status === "scheduled") {
    if (!lecture.scheduleAt) return false;
    const scheduledAt = new Date(lecture.scheduleAt);
    return !Number.isNaN(scheduledAt.getTime()) && scheduledAt <= now;
  }

  if (lecture.publishDate) {
    const dateValue = String(lecture.publishDate).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      if (dateValue > today) return false;
    } else {
      const publishAt = new Date(dateValue);
      if (!Number.isNaN(publishAt.getTime()) && publishAt > now) return false;
    }
  }
  return true;
}

function renderLectures(course, year, subject, chapter, teacher) {
  const grid = byId("course-grid");
  if (!grid) return;
  const heading = byId("page-title");
  const count = byId("course-count");
  const back = byId("back-btn");
  // Keep date-only publish dates in the student's local calendar. JavaScript parses
  // YYYY-MM-DD as UTC midnight, which can hide a lecture until 05:30 in India
  // even when its publish date is today.
  const lectures = (chapter.lectures || []).filter(isLectureVisible);

  if (heading) heading.textContent = `${chapter.name || chapter.title || "Chapter"} / Lectures`;
  if (count) count.textContent = `${lectures.length} lectures`;
  if (back) {
    back.classList.remove("hidden");
    back.textContent = "← Chapters";
    back.onclick = () => renderChapters(course, year, subject, teacher);
  }

  grid.innerHTML = lectures.length ? lectures.map((l, i) => `
    <article class="course-card lecture-card">
      ${l.thumbnail ? `<img class="lecture-thumbnail" src="${esc(l.thumbnail)}" alt="">` : ""}
      <span class="course-card__title">${esc(l.title || l.name || "Lecture")}</span>
      ${l.notes ? `<p class="course-card__description">${esc(l.notes)}</p>` : ""}
      <div class="lecture-actions">
        ${(l.videoUrl || l.video) ? `<button class="course-card__arrow watch-inline-btn" type="button" data-watch="${i}">▶ Watch lecture</button>` : ""}
        ${(l.pdfUrl || l.pdf) ? `<a class="course-card__arrow" href="${esc(l.pdfUrl || l.pdf)}" target="_blank" rel="noopener noreferrer">Open PDF ↗</a>` : ""}
      </div>
    </article>`).join("") : `<p class="empty-state">No published lectures are available yet.</p>`;

  grid.querySelectorAll("[data-watch]").forEach(btn => {
    btn.addEventListener("click", () => renderInlinePlayer(lectures[Number(btn.dataset.watch)], course, year, subject, chapter, teacher));
  });
}

const DOWNLOADS_KEY = "thanos_downloaded_lectures_v1";
const COMMENTS_KEY = "thanos_lecture_comments_v1";
function readLocalList(key) { try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; } catch { return []; } }
function lectureIdentity(lecture, chapter, subject, teacher) {
  return [teacher?.name, subject?.name, chapter?.name, lecture?.title || lecture?.name, lecture?.videoUrl || lecture?.video].map(v => String(v || "").trim()).join("::");
}
function updateDownloadCount() {
  const count = byId("download-nav-count");
  if (count) count.textContent = String(readLocalList(DOWNLOADS_KEY).length);
}
function saveDownloadedLecture(item) {
  const list = readLocalList(DOWNLOADS_KEY);
  if (!list.some(x => x.id === item.id)) list.unshift({ ...item, downloadedAt: new Date().toISOString() });
  localStorage.setItem(DOWNLOADS_KEY, JSON.stringify(list));
  updateDownloadCount();
}
function renderDownloads() {
  const grid = byId("course-grid");
  if (!grid) return;
  const items = readLocalList(DOWNLOADS_KEY);
  if (byId("page-title")) byId("page-title").textContent = "My Downloads";
  if (byId("course-count")) byId("course-count").textContent = `${items.length} saved`;
  if (byId("back-btn")) {
    byId("back-btn").classList.remove("hidden");
    byId("back-btn").textContent = "← Back to library";
    byId("back-btn").onclick = renderCourses;
  }
  grid.innerHTML = items.length ? `<div class="downloads-toolbar"><div><span class="eyebrow">YOUR OFFLINE LIBRARY</span><h2>Downloaded lectures</h2><p>Files you download will be listed here on this device.</p></div><button class="btn btn-light" id="clear-downloads" type="button">Clear list</button></div>` + items.map((item, i) => `
    <article class="download-card"><div class="download-file-icon">↓</div><div class="download-card-copy"><strong>${esc(item.title)}</strong><small>${esc([item.course,item.subject,item.chapter].filter(Boolean).join(" · "))}</small><small>Added ${esc(new Date(item.downloadedAt).toLocaleDateString())}</small></div><a class="btn btn-primary" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">Download again</a><button class="download-remove" type="button" data-remove-download="${i}" aria-label="Remove ${esc(item.title)} from downloads">×</button></article>`).join("") : `<section class="downloads-empty"><div class="downloads-empty-icon">↓</div><h2>No downloads yet</h2><p>Open any lecture and tap Download. Your saved lectures will appear here.</p><button class="btn btn-primary" id="empty-download-back" type="button">Explore lectures</button></section>`;
  const clear = byId("clear-downloads");
  if (clear) clear.addEventListener("click", () => { if (confirm("Remove all downloaded lectures from this list?")) { localStorage.removeItem(DOWNLOADS_KEY); renderDownloads(); updateDownloadCount(); } });
  grid.querySelectorAll("[data-remove-download]").forEach(button => button.addEventListener("click", () => {
    const list = readLocalList(DOWNLOADS_KEY); list.splice(Number(button.dataset.removeDownload), 1); localStorage.setItem(DOWNLOADS_KEY, JSON.stringify(list)); renderDownloads(); updateDownloadCount();
  }));
  const explore = byId("empty-download-back");
  if (explore) explore.addEventListener("click", renderCourses);
}
function renderInlinePlayer(lecture, course, year, subject, chapter, teacher) {
  const grid = byId("course-grid");
  const heading = byId("page-title");
  const count = byId("course-count");
  const back = byId("back-btn");
  if (!grid) return;
  const url = lecture.videoUrl || lecture.video || "";
  const safeUrl = esc(url);
  const title = lecture.title || lecture.name || "Lecture";
  const id = lectureIdentity(lecture, chapter, subject, teacher);
  const isVideoFile = /\.(mp4|webm|ogg)(\?.*)?$/i.test(url);
  if (heading) heading.textContent = title;
  if (count) count.textContent = "Now playing";
  if (back) { back.classList.remove("hidden"); back.textContent = "← Lectures"; back.onclick = () => renderLectures(course, year, subject, chapter, teacher); }
  let comments = readLocalList(COMMENTS_KEY).filter(comment => comment.lectureId === id);
  const studentProfile = (() => { try { return JSON.parse(localStorage.getItem("thanos_student_profile") || "{}"); } catch { return {}; } })();
  grid.innerHTML = `
    <section class="inline-player-card">
      <div class="inline-player-top"><div><span class="eyebrow">THANOS • LECTURE PLAYER</span><h2>${esc(title)}</h2><p class="player-context">${esc([course.name, subject.name, chapter.name].filter(Boolean).join(" / "))}</p></div><span class="player-live">● Playing</span></div>
      <div class="inline-player-frame"><div class="player-loading" id="player-loading" role="status" aria-live="polite"><span class="player-spinner" aria-hidden="true"></span><strong>Video loading…</strong><small>Please wait while the lecture player connects.</small></div>
      ${isVideoFile ? `<video controls playsinline preload="metadata" src="${safeUrl}">Your browser does not support video playback.</video>` : `<iframe class="player-embed" src="${safeUrl}" title="${esc(title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`}</div>
      <div class="player-action-row"><button type="button" class="player-action" id="lecture-download"><span class="action-icon">↓</span><span><strong>Download</strong><small>Save lecture file</small></span></button><button type="button" class="player-action" id="focus-comments"><span class="action-icon">▤</span><span><strong>Comments</strong><small>${comments.length} comments</small></span></button></div>
      <section class="comments-panel" id="comments-panel"><div class="comments-heading"><div><span class="eyebrow">STUDENT DISCUSSION</span><h3>Comments</h3></div><span class="comment-count">${comments.length}</span></div>
        <form id="lecture-comment-form" class="comment-form"><div class="comment-avatar">${esc((studentProfile.name || "S").slice(0,1).toUpperCase())}</div><div class="comment-input-wrap"><textarea id="lecture-comment-text" maxlength="600" rows="2" placeholder="Share a question or learning thought…" required></textarea><div class="comment-form-bottom"><small>Be respectful and keep it study-focused.</small><button class="btn btn-primary" type="submit">Post comment</button></div></div></form>
        <div class="comment-list" id="comment-list">${comments.length ? comments.map(renderComment).join("") : `<div class="no-comments"><span>✎</span><strong>Start the discussion</strong><p>Be the first to comment on this lecture.</p></div>`}</div>
      </section>
    </section>`;
  byId("lecture-download").addEventListener("click", async () => {
    const button = byId("lecture-download");
    button.disabled = true; button.querySelector("strong").textContent = "Preparing…";
    const item = { id, title, url, course: course.name, subject: subject.name || "", chapter: chapter.name || "" };
    try {
      const response = await fetch(url, { mode: "cors" });
      if (!response.ok) throw new Error("Download unavailable");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a"); anchor.href = objectUrl; anchor.download = `${title.replace(/[^a-z0-9-_ ]/gi, "").trim() || "lecture"}.${(blob.type.split("/")[1] || "mp4").split(";")[0]}`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
      saveDownloadedLecture(item);
      button.querySelector("strong").textContent = "Downloaded";
      button.querySelector("small").textContent = "Added to My Downloads";
    } catch (_) {
      // Cross-origin providers may block fetch. Open the source URL as a fallback.
      const anchor = document.createElement("a"); anchor.href = url; anchor.target = "_blank"; anchor.rel = "noopener noreferrer"; anchor.click();
      saveDownloadedLecture(item);
      button.querySelector("strong").textContent = "Open to download";
      button.querySelector("small").textContent = "Added to My Downloads";
    } finally { button.disabled = false; }
  });
  byId("focus-comments").addEventListener("click", () => byId("comments-panel").scrollIntoView({ behavior: "smooth", block: "start" }));
  const commentList = byId("comment-list");
  const commentCount = byId("comments-panel").querySelector(".comment-count");
  const commentsButtonLabel = byId("focus-comments").querySelector("small");
  const paintComments = list => {
    comments = Array.isArray(list) ? list : [];
    if (commentList) commentList.innerHTML = comments.length ? comments.map(renderComment).join("") : `<div class="no-comments"><span>✎</span><strong>Start the discussion</strong><p>Be the first to comment on this lecture.</p></div>`;
    if (commentCount) commentCount.textContent = String(comments.length);
    if (commentsButtonLabel) commentsButtonLabel.textContent = `${comments.length} comments`;
  };
  const refreshComments = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/comments?lectureId=${encodeURIComponent(id)}`, {cache:"no-store"});
      if (!response.ok) throw new Error(`Comments API returned ${response.status}`);
      const result = await response.json();
      paintComments(result.comments || []);
      localStorage.setItem(COMMENTS_KEY, JSON.stringify([ ...readLocalList(COMMENTS_KEY).filter(c => c.lectureId !== id), ...comments ]));
    } catch (error) {
      console.error("Shared comments could not load:", error);
      if (commentList) commentList.innerHTML = `<div class="no-comments"><strong>Comments are temporarily unavailable</strong><p>Please try again in a moment.</p></div>`;
    }
  };
  refreshComments();
  byId("lecture-comment-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const input = byId("lecture-comment-text");
    const submit = form.querySelector('button[type="submit"]');
    const profile = (() => { try { return JSON.parse(localStorage.getItem("thanos_student_profile") || "{}"); } catch { return {}; } })();
    const commentText = input.value.trim(); if (!commentText) return;
    submit.disabled = true; submit.textContent = "Posting…";
    try {
      const response = await fetch(`${API_BASE}/api/comments`, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({lectureId:id,author:profile.name || "Student",text:commentText})});
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Could not post comment");
      input.value = "";
      await refreshComments();
    } catch (error) {
      alert(`${error.message}. Please try again.`);
    } finally { submit.disabled = false; submit.textContent = "Post comment"; }
  });
  const loading = byId("player-loading"); const frame = grid.querySelector(".player-embed"); const video = grid.querySelector("video");
  const hideLoading = () => { if (loading) loading.classList.add("is-hidden"); };
  if (frame) { frame.addEventListener("load", () => window.setTimeout(hideLoading, 900), { once: true }); window.setTimeout(hideLoading, 10000); }
  else if (video) { video.addEventListener("loadedmetadata", hideLoading, { once: true }); video.addEventListener("canplay", hideLoading, { once: true }); video.addEventListener("error", () => { if (loading) { loading.classList.add("has-error"); loading.querySelector("strong").textContent = "Video could not be loaded"; loading.querySelector("small").textContent = "Please check the video URL or try again."; } }, { once: true }); }
}
function renderComment(comment) {
  const date = new Date(comment.createdAt);
  return `<article class="comment-item"><div class="comment-avatar">${esc((comment.author || "S").slice(0,1).toUpperCase())}</div><div class="comment-body"><div class="comment-meta"><strong>${esc(comment.author || "Student")}</strong><time>${esc(date.toLocaleString())}</time></div><p>${esc(comment.text)}</p></div></article>`;
}

window.addEventListener("popstate", () => {
  const back = byId("back-btn");
  if (back && !back.classList.contains("hidden") && typeof back.onclick === "function") {
    back.onclick();
  } else {
    renderCourses();
  }
});


const VISIT_API = API_BASE;
let activeVisitId = "";
let activeVisitStart = 0;
function makeVisitId() {
  return (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
}
async function visitRequest(path, payload, keepalive=false) {
  return fetch(`${VISIT_API}${path}`, {
    method: "POST", headers: {"Content-Type":"application/json"},
    body: JSON.stringify(payload), cache: "no-store", keepalive
  });
}
async function startStudentVisit(name, course) {
  activeVisitId = makeVisitId();
  activeVisitStart = Date.now();
  const payload = {sessionId:activeVisitId, name, course};
  try {
    const response = await visitRequest("/api/visit/start", payload);
    if (!response.ok) {
      const result = await response.json().catch(()=>({}));
      console.warn("Student tracking could not start:", result.error || response.status);
    }
  } catch (error) { console.warn("Student tracking unavailable:", error); }
  sessionStorage.setItem("thanos_student", JSON.stringify({name, course, sessionId:activeVisitId, startedAt:activeVisitStart}));
  const leave = () => {
    if (!activeVisitId) return;
    const payload = JSON.stringify({sessionId:activeVisitId});
    try {
      if (navigator.sendBeacon) {
        const blob = new Blob([payload], {type:"application/json"});
        navigator.sendBeacon(`${VISIT_API}/api/visit/end`, blob);
      } else {
        visitRequest("/api/visit/end", {sessionId:activeVisitId}, true);
      }
    } catch (_) {}
  };
  window.addEventListener("pagehide", leave);
  window.addEventListener("beforeunload", leave);
  setInterval(() => {
    if (activeVisitId && document.visibilityState === "visible") {
      visitRequest("/api/visit/ping", {sessionId:activeVisitId}).catch(()=>{});
    }
  }, 20000);
}
function setupStudentLogin() {
  const form = byId("student-login-form");
  const courseSelect = byId("student-course");
  if (!form || !courseSelect) return;
  courseSelect.innerHTML = `<option value="">Course select karein</option>` +
    data.courses.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
  const existing = (()=>{try{return JSON.parse(localStorage.getItem("thanos_student_profile")||"null")}catch{return null}})();
  if (existing?.name && existing?.course && data.courses.some(c=>c.id===existing.course)) {
    byId("student-name").value = existing.name;
    courseSelect.value = existing.course;
  }
  const changeCourseBtn = byId("change-course-btn");
  if (changeCourseBtn) {
    changeCourseBtn.addEventListener("click", () => {
      const profile = (() => { try { return JSON.parse(localStorage.getItem("thanos_student_profile") || "null"); } catch { return null; } })();
      if (profile?.name) byId("student-name").value = profile.name;
      if (profile?.course) courseSelect.value = profile.course;
      byId("student-library").classList.add("hidden");
      byId("student-login").classList.remove("hidden");
      changeCourseBtn.classList.add("hidden");
      const submitButton = form.querySelector('button[type="submit"]');
      if (submitButton) submitButton.textContent = "Update course & continue →";
      byId("student-login-msg").textContent = "Naya course select karke continue karein.";
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const name = byId("student-name").value.trim();
    const courseId = courseSelect.value;
    const selectedCourse = data.courses.find(c=>c.id===courseId);
    if (!name || !selectedCourse) {
      byId("student-login-msg").textContent = "Naam aur course dono select karein.";
      return;
    }
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = "Opening library…";
    const previousProfile = (() => { try { return JSON.parse(localStorage.getItem("thanos_student_profile") || "null"); } catch { return null; } })();
    if (activeVisitId && previousProfile?.courseName && previousProfile.courseName !== selectedCourse.name) {
      try { await visitRequest("/api/visit/end", {sessionId: activeVisitId}, true); } catch {}
      activeVisitId = null;
    }
    localStorage.setItem("thanos_student_profile", JSON.stringify({name, course: courseId, courseName: selectedCourse.name, savedAt: Date.now()}));
    await startStudentVisit(name, selectedCourse.name);
    byId("student-login").classList.add("hidden");
    byId("student-library").classList.remove("hidden");
    renderCourses();
    button.disabled = false;
    button.textContent = "Login & Continue →";
    byId("student-login-msg").textContent = "";
    if (changeCourseBtn) changeCourseBtn.classList.remove("hidden");
  });
  if (existing?.name && existing?.course && data.courses.some(c=>c.id===existing.course)) {
    byId("student-name").value = existing.name;
    courseSelect.value = existing.course;
    const savedCourse = data.courses.find(c => c.id === existing.course);
    // Reuse the saved profile and start a fresh tracked visit automatically.
    startStudentVisit(existing.name, savedCourse.name).then(() => {
      byId("student-login").classList.add("hidden");
      byId("student-library").classList.remove("hidden");
      renderCourses();
      if (changeCourseBtn) changeCourseBtn.classList.remove("hidden");
    });
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  await loadData();
  setupStudentLogin();
  const downloadsButton = byId("open-downloads");
  if (downloadsButton) downloadsButton.addEventListener("click", () => { pushLibraryHistory(); renderDownloads(); });
  updateDownloadCount();
});
