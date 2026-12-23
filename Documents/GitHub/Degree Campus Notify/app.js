/* ==========================================================================
   Degree Campus Notify — Main Application Logic (Auth + Firestore + FCM + PWA)
   ========================================================================== */

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAnalytics,
  isSupported as isAnalyticsSupported
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-analytics.js";
import {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  getAdditionalUserInfo,
  deleteUser,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  applyActionCode,
  updateProfile,
  signOut
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  increment,
  serverTimestamp,
  setDoc,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-storage.js";
import {
  getMessaging,
  getToken,
  onMessage,
  isSupported as isMessagingSupported
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging.js";

/* --------------------------------------------------------------------------
   1. Firebase Configuration
   -------------------------------------------------------------------------- */
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCDN1fQ5WToO3XjwCmYsPfQuLotzQXxPms",
  authDomain: "degree-campus-notify-2d4ba.firebaseapp.com",
  projectId: "degree-campus-notify-2d4ba",
  storageBucket: "degree-campus-notify-2d4ba.firebasestorage.app",
  messagingSenderId: "1025113409978",
  appId: "1:1025113409978:web:712fafe3d6c11cd3227583",
  measurementId: "G-YZX1V1G2W6"
};

// Web Push certificate key pair from:
// Firebase Console -> Project Settings -> Cloud Messaging -> Web configuration
const FIREBASE_VAPID_KEY = "YOUR_FIREBASE_VAPID_KEY";

// Optional HTTPS endpoint (e.g., Firebase Cloud Function) that dispatches FCM
// push notifications to all tokens stored in Firestore `fcmTokens`.
const PUSH_WEBHOOK_URL = "YOUR_FCM_DISPATCH_FUNCTION_URL";

const IS_FIREBASE_CONFIGURED =
  Boolean(FIREBASE_CONFIG.apiKey) &&
  !FIREBASE_CONFIG.apiKey.startsWith("YOUR_");

const MAX_ROSTER_SIZE = 30;
const DEFAULT_SUBJECTS = [
  "Principles of Management",
  "Database Management System",
  "Operating Systems",
  "Data Structures and Algorithm",
  "Numerical Methods"
];

const STORAGE_KEYS = {
  theme: "dcn_theme",
  role: "dcn_role",
  semester: "dcn_semester",
  deviceId: "dcn_device_id",
  ackedSession: "dcn_acked_session",
  notifiedSession: "dcn_notified_session",
  rosters: "dcn_subject_rosters",
  subjects: "dcn_subjects",
  cachedUser: "dcn_cached_user",
  currentClass: "dcn_current_class",
  history: "dcn_class_history",
  notes: "dcn_study_notes",
  attendees: "dcn_live_attendees"
};

/* --------------------------------------------------------------------------
   2. DOM References & App State
   -------------------------------------------------------------------------- */
const dom = {
  themeColorMeta: document.getElementById("theme-color-meta"),
  themeLightBtn: document.getElementById("theme-light-btn"),
  themeDarkBtn: document.getElementById("theme-dark-btn"),
  modeBadge: document.getElementById("mode-badge"),
  userBar: document.getElementById("user-bar"),
  userAvatar: document.getElementById("user-avatar"),
  userDisplayName: document.getElementById("user-display-name"),
  userSemBadge: document.getElementById("user-sem-badge"),
  userEmailLabel: document.getElementById("user-email-label"),
  signoutBtn: document.getElementById("signout-btn"),

  roleNav: document.getElementById("role-nav"),
  roleStudentBtn: document.getElementById("role-student-btn"),
  roleTeacherBtn: document.getElementById("role-teacher-btn"),

  authView: document.getElementById("auth-view"),
  authTabs: document.getElementById("auth-tabs"),
  tabSigninBtn: document.getElementById("tab-signin-btn"),
  tabSignupBtn: document.getElementById("tab-signup-btn"),
  authFeedback: document.getElementById("auth-feedback"),
  googleAuthSection: document.getElementById("google-auth-section"),
  googleSigninBtn: document.getElementById("google-signin-btn"),
  recaptchaContainer: document.getElementById("recaptcha-container"),

  phoneOtpForm: document.getElementById("phone-otp-form"),
  phoneOtpTarget: document.getElementById("phone-otp-target"),
  phoneOtpInput: document.getElementById("phone-otp-input"),
  verifyOtpBtn: document.getElementById("verify-otp-btn"),
  resendOtpBtn: document.getElementById("resend-otp-btn"),
  phoneOtpBackBtn: document.getElementById("phone-otp-back-btn"),

  signinForm: document.getElementById("signin-form"),
  signinEmail: document.getElementById("signin-email"),
  signinPasswordGroup: document.getElementById("signin-password-group"),
  signinPassword: document.getElementById("signin-password"),
  forgotPasswordBtn: document.getElementById("forgot-password-btn"),
  signinSubmitBtn: document.getElementById("signin-submit-btn"),

  signupForm: document.getElementById("signup-form"),
  signupName: document.getElementById("signup-name"),
  signupRoleChips: document.getElementById("signup-role-chips"),
  signupSem: document.getElementById("signup-sem"),
  signupEmail: document.getElementById("signup-email"),
  signupPasswordGroup: document.getElementById("signup-password-group"),
  signupPassword: document.getElementById("signup-password"),
  signupSubmitBtn: document.getElementById("signup-submit-btn"),

  resetForm: document.getElementById("reset-form"),
  resetEmail: document.getElementById("reset-email"),
  resetSubmitBtn: document.getElementById("reset-submit-btn"),
  haveResetCodeBtn: document.getElementById("have-reset-code-btn"),
  backToSigninBtn: document.getElementById("back-to-signin-btn"),

  resetCodeForm: document.getElementById("reset-code-form"),
  resetCodeInput: document.getElementById("reset-code-input"),
  verifyResetCodeBtn: document.getElementById("verify-reset-code-btn"),
  resendResetBtn: document.getElementById("resend-reset-btn"),
  resetCodeBackBtn: document.getElementById("reset-code-back-btn"),

  resetNewPasswordForm: document.getElementById("reset-new-password-form"),
  resetVerifiedEmail: document.getElementById("reset-verified-email"),
  resetNewPassword: document.getElementById("reset-new-password"),
  resetConfirmPassword: document.getElementById("reset-confirm-password"),
  confirmNewPasswordBtn: document.getElementById("confirm-new-password-btn"),
  resetPasswordCancelBtn: document.getElementById("reset-password-cancel-btn"),

  completeProfileForm: document.getElementById("complete-profile-form"),
  completeProfileEmail: document.getElementById("complete-profile-email"),
  completeProfileName: document.getElementById("complete-profile-name"),
  completeRoleChips: document.getElementById("complete-role-chips"),
  completeProfileSem: document.getElementById("complete-profile-sem"),
  completeProfileSubmitBtn: document.getElementById("complete-profile-submit-btn"),
  completeProfileSignoutBtn: document.getElementById("complete-profile-signout-btn"),

  verifyEmailPanel: document.getElementById("verify-email-panel"),
  verifyEmailAddress: document.getElementById("verify-email-address"),
  checkVerifiedBtn: document.getElementById("check-verified-btn"),
  resendVerificationBtn: document.getElementById("resend-verification-btn"),
  verifySignoutBtn: document.getElementById("verify-signout-btn"),

  authenticatedArea: document.getElementById("authenticated-area"),
  pushDot: document.getElementById("push-dot"),
  pushStatusText: document.getElementById("push-status-text"),
  enablePushBtn: document.getElementById("enable-push-btn"),

  studentView: document.getElementById("student-view"),
  studentIdleCard: document.getElementById("student-idle-card"),
  studentLiveCard: document.getElementById("student-live-card"),
  studentSemPill: document.getElementById("student-sem-pill"),
  studentSubject: document.getElementById("student-subject"),
  studentTeacherName: document.getElementById("student-teacher-name"),
  studentNoteWrap: document.getElementById("student-note-wrap"),
  studentNote: document.getElementById("student-note"),
  studentStartTime: document.getElementById("student-start-time"),
  studentElapsed: document.getElementById("student-elapsed"),
  studentSeenCount: document.getElementById("student-seen-count"),
  ackBtn: document.getElementById("ack-btn"),
  studentNotesCount: document.getElementById("student-notes-count"),
  studentNotesChips: document.getElementById("student-notes-chips"),
  studentNotesList: document.getElementById("student-notes-list"),
  studentNotesEmpty: document.getElementById("student-notes-empty"),

  teacherView: document.getElementById("teacher-view"),
  teacherSemSelect: document.getElementById("teacher-sem-select"),
  teacherTabClassBtn: document.getElementById("teacher-tab-class-btn"),
  teacherTabAttendanceBtn: document.getElementById("teacher-tab-attendance-btn"),
  teacherTabNotesBtn: document.getElementById("teacher-tab-notes-btn"),
  teacherClassPanel: document.getElementById("teacher-class-panel"),
  teacherAttendancePanel: document.getElementById("teacher-attendance-panel"),
  teacherNotesPanel: document.getElementById("teacher-notes-panel"),
  teacherSetupCard: document.getElementById("teacher-setup-card"),
  editSubjectsBtn: document.getElementById("edit-subjects-btn"),
  editSubjectsBox: document.getElementById("edit-subjects-box"),
  editSubjectsInputs: document.getElementById("edit-subjects-inputs"),
  saveSubjectsBtn: document.getElementById("save-subjects-btn"),
  resetSubjectsBtn: document.getElementById("reset-subjects-btn"),
  cancelSubjectsBtn: document.getElementById("cancel-subjects-btn"),
  subjectChips: document.getElementById("subject-chips"),
  customSubjectWrap: document.getElementById("custom-subject-wrap"),
  customSubjectInput: document.getElementById("custom-subject-input"),
  teacherNoteInput: document.getElementById("teacher-note-input"),
  roomPresets: document.getElementById("room-presets"),
  startClassBtn: document.getElementById("start-class-btn"),

  teacherLiveCard: document.getElementById("teacher-live-card"),
  teacherLiveSem: document.getElementById("teacher-live-sem"),
  teacherLiveSubject: document.getElementById("teacher-live-subject"),
  teacherLiveNote: document.getElementById("teacher-live-note"),
  teacherStartTime: document.getElementById("teacher-start-time"),
  teacherElapsed: document.getElementById("teacher-elapsed"),
  teacherSeenCount: document.getElementById("teacher-seen-count"),
  teacherPresentPill: document.getElementById("teacher-present-pill"),
  teacherAttendanceList: document.getElementById("teacher-attendance-list"),
  teacherAttendanceEmpty: document.getElementById("teacher-attendance-empty"),
  manualAttendanceForm: document.getElementById("manual-attendance-form"),
  manualStudentInput: document.getElementById("manual-student-input"),
  manualAddBtn: document.getElementById("manual-add-btn"),
  endClassBtn: document.getElementById("end-class-btn"),

  attendanceSubjectChips: document.getElementById("attendance-subject-chips"),
  rosterSheetSection: document.getElementById("roster-sheet-section"),
  rosterSubjectTitle: document.getElementById("roster-subject-title"),
  rosterCountBadge: document.getElementById("roster-count-badge"),
  rosterPresentCount: document.getElementById("roster-present-count"),
  rosterAbsentCount: document.getElementById("roster-absent-count"),
  rosterUnmarkedCount: document.getElementById("roster-unmarked-count"),
  markAllPresentBtn: document.getElementById("mark-all-present-btn"),
  markAllAbsentBtn: document.getElementById("mark-all-absent-btn"),
  clearMarksBtn: document.getElementById("clear-marks-btn"),
  rosterList: document.getElementById("roster-list"),
  addRosterForm: document.getElementById("add-roster-form"),
  addRosterName: document.getElementById("add-roster-name"),
  addRosterBtn: document.getElementById("add-roster-btn"),
  saveAttendanceBtn: document.getElementById("save-attendance-btn"),
  attTotalSessions: document.getElementById("att-total-sessions"),
  attTotalPresent: document.getElementById("att-total-present"),
  subjectAttendanceList: document.getElementById("subject-attendance-list"),
  subjectAttendanceEmpty: document.getElementById("subject-attendance-empty"),

  noteSubjectChips: document.getElementById("note-subject-chips"),
  shareNoteForm: document.getElementById("share-note-form"),
  noteTitleInput: document.getElementById("note-title-input"),
  noteBodyInput: document.getElementById("note-body-input"),
  notePdfInput: document.getElementById("note-pdf-input"),
  notePdfPreview: document.getElementById("note-pdf-preview"),
  notePdfName: document.getElementById("note-pdf-name"),
  notePdfClear: document.getElementById("note-pdf-clear"),
  notePdfUrl: document.getElementById("note-pdf-url"),
  publishNoteBtn: document.getElementById("publish-note-btn"),
  teacherNotesList: document.getElementById("teacher-notes-list"),
  teacherNotesEmpty: document.getElementById("teacher-notes-empty"),

  historySection: document.getElementById("history-section"),
  historyList: document.getElementById("history-list"),

  installAppBtn: document.getElementById("install-app-btn"),
  toast: document.getElementById("toast")
};

const state = {
  theme: getInitialTheme(),
  user: null,
  authScreen: "signin", // "signin" | "signup" | "phone-otp" | "reset" | "reset-code" | "reset-password" | "verify" | "complete-profile"
  isSendingVerification: false,
  isHandlingGoogleAuth: false,
  isHandlingPhoneAuth: false,
  recaptchaVerifier: null,
  phoneConfirmationResult: null,
  pendingPhoneNumber: "",
  phoneReturnScreen: "signin",
  pendingSignupProfile: null,
  pendingProfile: null,
  pendingGoogleUser: null,
  completeProfileRole: "student",
  resetEmailAddress: "",
  pendingResetCode: "",
  pendingResetEmail: "",
  signupRole: "student",
  role: localStorage.getItem(STORAGE_KEYS.role) === "teacher" ? "teacher" : "student",
  semester: localStorage.getItem(STORAGE_KEYS.semester) || "3rd Semester",
  subjects: loadLocalSubjects(),
  teacherTab: "class", // "class" | "attendance" | "notes"
  attendanceFilter: "Principles of Management",
  selectedSubject: "Principles of Management",
  noteSubject: "Principles of Management",
  studentNotesFilter: "All",
  pendingPdfFile: null,
  deviceId: getOrCreateDeviceId(),
  currentClass: null,
  rostersBySubject: loadLocalRosters(loadLocalSubjects()),
  marksBySubject: {},
  studyNotes: [],
  allAcknowledgedDocs: [],
  liveAttendees: [],
  historyItems: [],
  lastSeenCount: 0,
  hasInitializedSnapshot: false,
  unsubscribeClassListener: null,
  unsubscribeAttendeesListener: null,
  unsubscribeRostersListener: null,
  unsubscribeSubjectsListener: null,
  unsubscribeNotesListener: null,
  unsubscribeHistoryListener: null,
  endConfirmTimer: null,
  isConfirmingEnd: false,
  swRegistration: null,
  deferredInstallPrompt: null,
  auth: null,
  db: null,
  storage: null,
  messaging: null,
  toastTimer: null
};

/* --------------------------------------------------------------------------
   3. Initialization & Theme Control
   -------------------------------------------------------------------------- */
async function init() {
  applyTheme(state.theme, { persist: false });
  renderAllSubjectChips();
  bindEvents();
  initMouseAnimations();
  setAuthScreen("signin");
  hydrateCachedWorkspace();
  updateConnectionStatus();

  await registerServiceWorker();
  updatePushBanner();

  // If offline and already signed in before, open the cached workspace right away.
  const cachedUser = loadCachedUser();
  if (!navigator.onLine && cachedUser) {
    await applySignedInUser(cachedUser, { fromOfflineCache: true });
  } else if (!navigator.onLine && !cachedUser) {
    showAuthFeedback("You're offline. Internet connection is required to sign in.");
  }

  if (IS_FIREBASE_CONFIGURED) {
    await initFirebaseBackend();
  } else {
    dom.modeBadge.classList.add("hidden");
    if (!cachedUser) applySignedInUser(null);
  }

  // Refresh elapsed time label every 15 seconds while a class is active
  setInterval(updateElapsedLabels, 15000);
}

function loadCachedJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function persistCachedJson(key, value) {
  try {
    if (value === null || value === undefined) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch (err) {
    console.warn(`Could not cache ${key}:`, err);
  }
}

function loadCachedUser() {
  const cached = loadCachedJson(STORAGE_KEYS.cachedUser, null);
  return cached && cached.uid ? cached : null;
}

function saveCachedUser(userObj) {
  if (!userObj?.uid) return;
  persistCachedJson(STORAGE_KEYS.cachedUser, {
    uid: userObj.uid,
    email: userObj.email || null,
    phoneNumber: userObj.phoneNumber || null,
    displayName: userObj.displayName || "",
    emailVerified: Boolean(userObj.emailVerified),
    providerId: userObj.providerId || "password",
    role: userObj.role || state.role,
    semester: userObj.semester || state.semester
  });
}

function clearCachedUser() {
  persistCachedJson(STORAGE_KEYS.cachedUser, null);
}

function clearCachedWorkspace() {
  persistCachedJson(STORAGE_KEYS.currentClass, null);
  persistCachedJson(STORAGE_KEYS.history, null);
  persistCachedJson(STORAGE_KEYS.notes, null);
  persistCachedJson(STORAGE_KEYS.attendees, null);
}

function hydrateCachedWorkspace() {
  const cachedClass = loadCachedJson(STORAGE_KEYS.currentClass, null);
  const cachedHistory = loadCachedJson(STORAGE_KEYS.history, []);
  const cachedNotes = loadCachedJson(STORAGE_KEYS.notes, []);
  const cachedAttendees = loadCachedJson(STORAGE_KEYS.attendees, []);

  state.currentClass = cachedClass && cachedClass.active ? cachedClass : null;
  state.historyItems = Array.isArray(cachedHistory) ? cachedHistory : [];
  state.studyNotes = Array.isArray(cachedNotes) ? cachedNotes : [];
  state.allAcknowledgedDocs = Array.isArray(cachedAttendees) ? cachedAttendees : [];

  renderHistory(state.historyItems.slice(0, 4));
  renderSubjectAttendance();
  renderStudentNotes();
  renderTeacherNotesList();
  renderLiveAttendance();
  renderRosterSheet();
}

function ensureOnlineForAuth(actionLabel = "sign in") {
  if (navigator.onLine) return true;
  showAuthFeedback(`Internet connection is required to ${actionLabel}. Please connect and try again.`);
  return false;
}

function updateConnectionStatus() {
  const online = navigator.onLine;
  dom.modeBadge.classList.remove("hidden");
  if (online) {
    dom.modeBadge.textContent = "Live";
    dom.modeBadge.classList.add("live");
    dom.modeBadge.title = "Connected — live sync active";
  } else {
    dom.modeBadge.textContent = "Offline";
    dom.modeBadge.classList.remove("live");
    dom.modeBadge.title = "Offline mode — changes are saved locally and sync when back online";
  }
}

async function runFirestoreWrite(promise, { timeoutMs = 1500 } = {}) {
  if (!navigator.onLine) {
    // Queued by Firestore persistentLocalCache — syncs automatically when back online.
    promise.catch((err) => console.warn("Offline queued write warning:", err));
    return { queued: true };
  }
  let timer;
  try {
    return await Promise.race([
      promise.then(() => ({ queued: false })),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve({ queued: true }), timeoutMs);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function getInitialTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.theme);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyTheme(nextTheme, { persist = true } = {}) {
  state.theme = nextTheme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", state.theme);

  if (persist) {
    localStorage.setItem(STORAGE_KEYS.theme, state.theme);
  }

  const isDark = state.theme === "dark";
  dom.themeLightBtn.classList.toggle("active", !isDark);
  dom.themeLightBtn.setAttribute("aria-pressed", String(!isDark));
  dom.themeDarkBtn.classList.toggle("active", isDark);
  dom.themeDarkBtn.setAttribute("aria-pressed", String(isDark));

  if (dom.themeColorMeta) {
    dom.themeColorMeta.setAttribute("content", isDark ? "#000000" : "#FEF9E2");
  }

  const glow = document.getElementById("cursor-glow");
  if (glow && !isDark) {
    glow.classList.remove("visible");
  }
}

function getOrCreateDeviceId() {
  let id = localStorage.getItem(STORAGE_KEYS.deviceId);
  if (!id) {
    id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(STORAGE_KEYS.deviceId, id);
  }
  return id;
}

function bindEvents() {
  // Theme toggle (Light / Dark)
  dom.themeLightBtn.addEventListener("click", () => applyTheme("light"));
  dom.themeDarkBtn.addEventListener("click", () => applyTheme("dark"));

  // Auth navigation & forms
  dom.googleSigninBtn.addEventListener("click", handleGoogleSignIn);
  dom.signinEmail.addEventListener("input", syncSigninModeUI);
  dom.signupEmail.addEventListener("input", syncSignupModeUI);
  dom.phoneOtpForm.addEventListener("submit", handleVerifyPhoneOtp);
  dom.resendOtpBtn.addEventListener("click", handleResendPhoneOtp);
  dom.phoneOtpBackBtn.addEventListener("click", () => {
    const returnTo = state.phoneReturnScreen || "signin";
    clearPhoneFlowState();
    setAuthScreen(returnTo, { focus: true });
  });
  dom.tabSigninBtn.addEventListener("click", () => setAuthScreen("signin", { focus: true }));
  dom.tabSignupBtn.addEventListener("click", () => setAuthScreen("signup", { focus: true }));
  dom.forgotPasswordBtn.addEventListener("click", () => {
    if (dom.signinEmail.value.trim()) {
      dom.resetEmail.value = dom.signinEmail.value.trim();
    }
    setAuthScreen("reset", { focus: true });
  });
  dom.haveResetCodeBtn.addEventListener("click", () => {
    if (dom.resetEmail.value.trim()) {
      state.resetEmailAddress = dom.resetEmail.value.trim().toLowerCase();
    }
    setAuthScreen("reset-code", { focus: true });
  });
  dom.backToSigninBtn.addEventListener("click", () => {
    clearResetFlowState();
    setAuthScreen("signin", { focus: true });
  });
  dom.resetCodeBackBtn.addEventListener("click", () => {
    clearResetFlowState();
    setAuthScreen("signin", { focus: true });
  });
  dom.resetPasswordCancelBtn.addEventListener("click", () => {
    clearResetFlowState();
    setAuthScreen("signin", { focus: true });
  });
  dom.signupRoleChips.addEventListener("click", handleSignupRoleClick);
  dom.completeRoleChips.addEventListener("click", handleCompleteRoleClick);
  dom.authView.addEventListener("click", handlePasswordToggleClick);

  dom.signinForm.addEventListener("submit", handleSignIn);
  dom.signupForm.addEventListener("submit", handleSignUp);
  dom.resetForm.addEventListener("submit", handleResetPassword);
  dom.resetCodeForm.addEventListener("submit", handleVerifyResetCode);
  dom.resendResetBtn.addEventListener("click", handleResendResetEmail);
  dom.resetNewPasswordForm.addEventListener("submit", handleConfirmNewPassword);
  dom.completeProfileForm.addEventListener("submit", handleCompleteProfileSubmit);
  dom.completeProfileSignoutBtn.addEventListener("click", handleSignOut);
  dom.checkVerifiedBtn.addEventListener("click", handleCheckVerified);
  dom.resendVerificationBtn.addEventListener("click", handleResendVerification);
  dom.verifySignoutBtn.addEventListener("click", handleSignOut);
  dom.signoutBtn.addEventListener("click", handleSignOut);

  // Role switching & push alerts
  dom.roleStudentBtn.addEventListener("click", () => setRole("student"));
  dom.roleTeacherBtn.addEventListener("click", () => setRole("teacher"));
  dom.enablePushBtn.addEventListener("click", requestNotificationPermission);

  // Classroom, Semester, Subject Editing, Attendance & Notes actions
  dom.teacherSemSelect.addEventListener("change", handleTeacherSemesterChange);
  dom.editSubjectsBtn.addEventListener("click", toggleEditSubjects);
  dom.saveSubjectsBtn.addEventListener("click", handleSaveSubjects);
  dom.resetSubjectsBtn.addEventListener("click", handleResetSubjects);
  dom.cancelSubjectsBtn.addEventListener("click", closeEditSubjects);
  dom.teacherTabClassBtn.addEventListener("click", () => setTeacherTab("class"));
  dom.teacherTabAttendanceBtn.addEventListener("click", () => setTeacherTab("attendance"));
  dom.teacherTabNotesBtn.addEventListener("click", () => setTeacherTab("notes"));
  dom.attendanceSubjectChips.addEventListener("click", handleAttendanceFilterClick);
  dom.studentNotesChips.addEventListener("click", handleStudentNotesFilterClick);
  dom.noteSubjectChips.addEventListener("click", handleNoteSubjectChipClick);
  dom.notePdfInput.addEventListener("change", handlePdfFileSelect);
  dom.notePdfClear.addEventListener("click", clearPendingPdf);
  dom.shareNoteForm.addEventListener("submit", handlePublishNote);
  dom.teacherNotesList.addEventListener("click", handleDeleteNoteClick);
  dom.markAllPresentBtn.addEventListener("click", () => markAllRoster("present"));
  dom.markAllAbsentBtn.addEventListener("click", () => markAllRoster("absent"));
  dom.clearMarksBtn.addEventListener("click", () => markAllRoster(null));
  dom.rosterList.addEventListener("click", handleRosterListClick);
  dom.rosterList.addEventListener("change", handleRosterNameChange);
  dom.rosterList.addEventListener("keydown", handleRosterNameKeydown);
  dom.teacherAttendanceList.addEventListener("click", handleLiveAttendanceListClick);
  dom.teacherAttendanceList.addEventListener("change", handleLiveAttendeeNameChange);
  dom.teacherAttendanceList.addEventListener("keydown", handleRosterNameKeydown);
  dom.addRosterForm.addEventListener("submit", handleAddRosterStudent);
  dom.saveAttendanceBtn.addEventListener("click", handleSaveSubjectAttendance);
  dom.manualAttendanceForm.addEventListener("submit", handleManualAttendance);
  dom.subjectChips.addEventListener("click", handleSubjectChipClick);
  dom.roomPresets.addEventListener("click", handleRoomPresetClick);
  dom.teacherNoteInput.addEventListener("input", syncRoomPresets);
  dom.teacherSetupCard.addEventListener("submit", handleStartClass);
  dom.endClassBtn.addEventListener("click", handleEndClass);
  dom.ackBtn.addEventListener("click", handleAcknowledgeClass);

  // PWA install prompt
  dom.installAppBtn.addEventListener("click", handleInstallPrompt);

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state.deferredInstallPrompt = event;
    dom.installAppBtn.classList.remove("hidden");
  });

  window.addEventListener("appinstalled", () => {
    state.deferredInstallPrompt = null;
    dom.installAppBtn.classList.add("hidden");
    showToast("Degree Campus Notify installed");
  });

  window.addEventListener("online", () => {
    updateConnectionStatus();
    if (state.user) {
      showToast("Back online — syncing changes");
    } else if (dom.authFeedback.textContent.includes("You're offline")) {
      clearAuthFeedback();
    }
  });

  window.addEventListener("offline", () => {
    updateConnectionStatus();
    if (state.user) {
      showToast("Offline mode — changes saved locally");
    } else {
      showAuthFeedback("You're offline. Internet connection is required to sign in.");
    }
  });
}

function initMouseAnimations() {
  const glow = document.getElementById("cursor-glow");
  const supportsFinePointer =
    window.matchMedia &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const prefersReducedMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!glow || !supportsFinePointer || prefersReducedMotion) return;

  let targetX = window.innerWidth / 2;
  let targetY = window.innerHeight / 2;
  let currentX = targetX;
  let currentY = targetY;
  let rafId = null;

  function renderGlow() {
    currentX += (targetX - currentX) * 0.14;
    currentY += (targetY - currentY) * 0.14;
    glow.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate3d(-50%, -50%, 0)`;

    const settled =
      Math.abs(targetX - currentX) < 0.35 &&
      Math.abs(targetY - currentY) < 0.35;

    if (!settled) {
      rafId = requestAnimationFrame(renderGlow);
    } else {
      rafId = null;
    }
  }

  document.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse" || state.theme !== "dark") {
        glow.classList.remove("visible");
        return;
      }
      targetX = event.clientX;
      targetY = event.clientY;
      glow.classList.add("visible");

      if (!rafId) {
        rafId = requestAnimationFrame(renderGlow);
      }

      const card = event.target.closest?.(".card");
      if (card) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
        card.style.setProperty("--my", `${event.clientY - rect.top}px`);
      }
    },
    { passive: true }
  );

  document.addEventListener("mouseleave", () => {
    glow.classList.remove("visible");
  });
}

/* --------------------------------------------------------------------------
   4. Authentication UI & Handlers
   -------------------------------------------------------------------------- */
function setAuthScreen(screen, { focus = false, preserveFeedback = false } = {}) {
  state.authScreen = screen;
  if (!preserveFeedback) {
    clearAuthFeedback();
  }

  const isSignin = screen === "signin";
  const isSignup = screen === "signup";
  const isPhoneOtp = screen === "phone-otp";
  const isReset = screen === "reset";
  const isResetCode = screen === "reset-code";
  const isResetPassword = screen === "reset-password";
  const isVerify = screen === "verify";
  const isCompleteProfile = screen === "complete-profile";
  const showPrimaryTabs = isSignin || isSignup;

  dom.authTabs.classList.toggle("hidden", !showPrimaryTabs);
  dom.googleAuthSection.classList.toggle("hidden", !showPrimaryTabs);
  dom.tabSigninBtn.classList.toggle("active", isSignin);
  dom.tabSigninBtn.setAttribute("aria-selected", String(isSignin));
  dom.tabSignupBtn.classList.toggle("active", isSignup);
  dom.tabSignupBtn.setAttribute("aria-selected", String(isSignup));

  dom.signinForm.classList.toggle("hidden", !isSignin);
  dom.signupForm.classList.toggle("hidden", !isSignup);
  dom.phoneOtpForm.classList.toggle("hidden", !isPhoneOtp);
  dom.resetForm.classList.toggle("hidden", !isReset);
  dom.resetCodeForm.classList.toggle("hidden", !isResetCode);
  dom.resetNewPasswordForm.classList.toggle("hidden", !isResetPassword);
  dom.completeProfileForm.classList.toggle("hidden", !isCompleteProfile);
  dom.verifyEmailPanel.classList.toggle("hidden", !isVerify);

  if (isSignin) syncSigninModeUI();
  if (isSignup) syncSignupModeUI();

  if (focus) {
    if (isSignin) dom.signinEmail.focus();
    else if (isSignup) dom.signupName.focus();
    else if (isPhoneOtp) dom.phoneOtpInput.focus();
    else if (isReset) dom.resetEmail.focus();
    else if (isResetCode) dom.resetCodeInput.focus();
    else if (isResetPassword) dom.resetNewPassword.focus();
    else if (isCompleteProfile) dom.completeProfileName.focus();
  }
}

function looksLikePhoneInput(rawValue) {
  const value = String(rawValue || "").trim();
  if (!value || value.includes("@")) return false;
  return /^\+?[\d\s\-()]+$/.test(value);
}

function syncSigninModeUI() {
  const isPhone = looksLikePhoneInput(dom.signinEmail.value);
  dom.signinPasswordGroup.classList.toggle("hidden", isPhone);
  dom.signinSubmitBtn.textContent = isPhone ? "Send OTP Code" : "Sign In";
}

function syncSignupModeUI() {
  const isPhone = looksLikePhoneInput(dom.signupEmail.value);
  dom.signupPasswordGroup.classList.toggle("hidden", isPhone);
  dom.signupSubmitBtn.textContent = isPhone ? "Send OTP Code" : "Create Account";
}

function resetRecaptchaVerifier() {
  if (state.recaptchaVerifier) {
    try {
      state.recaptchaVerifier.clear();
    } catch {
      // ignore already-cleared verifier
    }
    state.recaptchaVerifier = null;
  }
  if (dom.recaptchaContainer) {
    dom.recaptchaContainer.replaceChildren();
  }
}

function clearPhoneFlowState() {
  resetRecaptchaVerifier();
  state.phoneConfirmationResult = null;
  state.pendingPhoneNumber = "";
  state.pendingSignupProfile = null;
  if (dom.phoneOtpInput) dom.phoneOtpInput.value = "";
}

function clearResetFlowState() {
  state.pendingResetCode = "";
  state.pendingResetEmail = "";
  state.resetEmailAddress = "";
  dom.resetCodeInput.value = "";
  dom.resetNewPassword.value = "";
  dom.resetConfirmPassword.value = "";
}

function handlePasswordToggleClick(event) {
  const toggleBtn = event.target.closest(".password-toggle");
  if (!toggleBtn) return;

  const targetId = toggleBtn.dataset.toggleTarget;
  const input = document.getElementById(targetId);
  if (!input) return;

  const nextVisible = input.type === "password";
  input.type = nextVisible ? "text" : "password";
  toggleBtn.textContent = nextVisible ? "Hide" : "Show";
  toggleBtn.setAttribute("aria-pressed", String(nextVisible));
  toggleBtn.setAttribute("aria-label", nextVisible ? "Hide password" : "Show password");
}

function handleSignupRoleClick(event) {
  const chip = event.target.closest(".chip");
  if (!chip) return;
  dom.signupRoleChips.querySelectorAll(".chip").forEach((el) => el.classList.remove("active"));
  chip.classList.add("active");
  state.signupRole = chip.dataset.signupRole === "teacher" ? "teacher" : "student";
}

function handleCompleteRoleClick(event) {
  const card = event.target.closest("[data-complete-role]");
  if (!card) return;
  const nextRole = card.dataset.completeRole === "teacher" ? "teacher" : "student";
  setCompleteProfileRole(nextRole);
}

function setCompleteProfileRole(nextRole) {
  const role = nextRole === "teacher" ? "teacher" : "student";
  state.completeProfileRole = role;
  dom.completeRoleChips.querySelectorAll("[data-complete-role]").forEach((el) => {
    const isSelected = el.dataset.completeRole === role;
    el.classList.toggle("active", isSelected);
    el.setAttribute("aria-checked", String(isSelected));
  });
  dom.completeProfileSubmitBtn.textContent =
    role === "teacher" ? "Continue as Teacher" : "Continue as Student";
}

function showCompleteProfileScreen({ uid, email, canonicalEmail, phoneNumber, displayName, message }) {
  const contactLabel = email || phoneNumber || "";
  state.pendingGoogleUser = {
    uid,
    email: email || "",
    canonicalEmail: canonicalEmail || "",
    phoneNumber: phoneNumber || "",
    displayName: displayName || ""
  };
  dom.authView.classList.remove("hidden");
  dom.userBar.classList.add("hidden");
  dom.roleNav.classList.add("hidden");
  dom.authenticatedArea.classList.add("hidden");
  dom.completeProfileEmail.textContent = contactLabel;
  dom.completeProfileName.value = displayName || "";
  dom.completeProfileSem.value = state.semester || "3rd Semester";
  setCompleteProfileRole("student");
  setAuthScreen("complete-profile", { focus: !displayName });
  if (message) {
    showAuthFeedback(message, "success");
  }
}

function normalizePhoneNumber(countryCode, rawInput) {
  const cleaned = String(rawInput || "").replace(/[\s\-()]/g, "");
  if (!cleaned) {
    return { ok: false, phone: "", message: "Please enter your mobile number." };
  }

  let e164 = cleaned;
  if (!cleaned.startsWith("+")) {
    if (!/^\d+$/.test(cleaned)) {
      return { ok: false, phone: "", message: "Please enter a valid phone number using digits only." };
    }
    const localDigits = cleaned.replace(/^0+/, "");
    const prefix = String(countryCode || "+977").trim();
    e164 = `${prefix}${localDigits}`;
  }

  if (e164.startsWith("+977")) {
    if (!/^\+977\d{10}$/.test(e164)) {
      return {
        ok: false,
        phone: e164,
        message: "Please enter a valid 10-digit Nepal mobile number (e.g., 9812345678)."
      };
    }
    return { ok: true, phone: e164 };
  }

  if (!/^\+[1-9]\d{7,14}$/.test(e164)) {
    return {
      ok: false,
      phone: e164,
      message: "Please enter a valid mobile number with country code."
    };
  }

  return { ok: true, phone: e164 };
}

function getOrCreateRecaptcha() {
  resetRecaptchaVerifier();
  state.recaptchaVerifier = new RecaptchaVerifier(state.auth, dom.recaptchaContainer, {
    size: "invisible"
  });
  return state.recaptchaVerifier;
}

async function sendPhoneOtpTo(e164Phone) {
  const verifier = getOrCreateRecaptcha();
  const confirmationResult = await signInWithPhoneNumber(state.auth, e164Phone, verifier);
  state.phoneConfirmationResult = confirmationResult;
  state.pendingPhoneNumber = e164Phone;
  dom.phoneOtpTarget.textContent = e164Phone;
  dom.phoneOtpInput.value = "";
}

async function handleResendPhoneOtp() {
  clearAuthFeedback();
  if (!ensureOnlineForAuth("resend the OTP code")) return;
  const target = state.pendingPhoneNumber;
  if (!target) {
    setAuthScreen(state.phoneReturnScreen || "signin", { focus: true });
    return;
  }
  if (!ensureFirebaseReady()) return;

  dom.resendOtpBtn.disabled = true;
  dom.resendOtpBtn.textContent = "Resending OTP…";

  try {
    await sendPhoneOtpTo(target);
    showAuthFeedback(`A new 6-digit OTP code was sent to ${target}.`, "success");
    dom.phoneOtpInput.focus();
  } catch (err) {
    resetRecaptchaVerifier();
    showAuthFeedback(formatAuthError(err));
  } finally {
    dom.resendOtpBtn.disabled = false;
    dom.resendOtpBtn.textContent = "Resend OTP Code";
  }
}

async function handleVerifyPhoneOtp(event) {
  event.preventDefault();
  clearAuthFeedback();
  if (!ensureOnlineForAuth("verify the OTP code")) return;

  const code = dom.phoneOtpInput.value.replace(/\D/g, "").trim();
  if (code.length !== 6) {
    showAuthFeedback("Please enter the 6-digit OTP code sent to your phone.");
    dom.phoneOtpInput.focus();
    return;
  }
  if (!state.phoneConfirmationResult) {
    setAuthScreen(state.phoneReturnScreen || "signin", { focus: true });
    showAuthFeedback("OTP session expired. Please request a new code.");
    return;
  }

  dom.verifyOtpBtn.disabled = true;
  dom.verifyOtpBtn.textContent = "Verifying…";
  state.isHandlingPhoneAuth = true;

  try {
    const signupProfile = state.pendingSignupProfile;
    const cred = await state.phoneConfirmationResult.confirm(code);
    const firebaseUser = cred.user;
    clearPhoneFlowState();

    let profileExists = false;
    if (state.db) {
      try {
        const snap = await getDoc(doc(state.db, "users", firebaseUser.uid));
        profileExists = snap.exists();
      } catch (err) {
        console.warn("Could not check phone user profile:", err);
      }
    }

    if (!profileExists && signupProfile?.name && state.db) {
      await updateProfile(firebaseUser, { displayName: signupProfile.name }).catch(() => {});
      await setDoc(doc(state.db, "users", firebaseUser.uid), {
        uid: firebaseUser.uid,
        name: signupProfile.name,
        phoneNumber: firebaseUser.phoneNumber || "",
        role: signupProfile.role,
        semester: signupProfile.semester,
        provider: "phone",
        createdAt: serverTimestamp()
      });
      setSemester(signupProfile.semester, { persist: true });
      setRole(signupProfile.role, { persist: true });
      await applySignedInUser({
        uid: firebaseUser.uid,
        email: null,
        phoneNumber: firebaseUser.phoneNumber || null,
        displayName: signupProfile.name,
        emailVerified: false,
        providerId: "phone",
        role: signupProfile.role,
        semester: signupProfile.semester
      });
      showToast("Signed in with Phone");
      return;
    }

    if (!profileExists) {
      showCompleteProfileScreen({
        uid: firebaseUser.uid,
        email: "",
        canonicalEmail: "",
        phoneNumber: firebaseUser.phoneNumber || "",
        displayName: firebaseUser.displayName || "",
        message: "Phone verified! Choose Student View or Teacher View to continue."
      });
      return;
    }

    await applySignedInUser({
      uid: firebaseUser.uid,
      email: firebaseUser.email || null,
      phoneNumber: firebaseUser.phoneNumber || null,
      displayName: firebaseUser.displayName,
      emailVerified: Boolean(firebaseUser.emailVerified),
      providerId: "phone"
    });
    showToast("Signed in with Phone");
  } catch (err) {
    showAuthFeedback(formatAuthError(err));
  } finally {
    state.isHandlingPhoneAuth = false;
    dom.verifyOtpBtn.disabled = false;
    dom.verifyOtpBtn.textContent = "Verify & Continue";
  }
}

function showAuthFeedback(message, type = "error") {
  dom.authFeedback.textContent = message;
  dom.authFeedback.className = `auth-feedback ${type}`;
}

function clearAuthFeedback() {
  dom.authFeedback.textContent = "";
  dom.authFeedback.className = "auth-feedback hidden";
}

const BLOCKED_GMAIL_USERNAMES = new Set([
  "example",
  "yourname",
  "yourmail",
  "youremail",
  "myemail",
  "username",
  "tester",
  "testuser",
  "testmail",
  "testemail",
  "testaccount",
  "demouser",
  "demoaccount",
  "fakeuser",
  "fakemail",
  "fakeemail",
  "sampleuser",
  "sampleemail",
  "dummyuser",
  "dummyemail",
  "tempmail",
  "tempemail",
  "noreply",
  "nobody",
  "someone",
  "anyone",
  "administrator",
  "abcdef",
  "abcdefg",
  "abcdefgh",
  "abc123",
  "abcd1234",
  "qwerty",
  "qwerty123",
  "asdfgh",
  "asdfghjkl",
  "zxcvbn",
  "password",
  "passwd",
  "changeme",
  "foobar",
  "barbaz",
  "johndoe",
  "janedoe",
  "google",
  "googlemail",
  "undefined"
]);

const DUMMY_GMAIL_PREFIX_RE =
  /^(example|test|testing|fake|demo|sample|dummy|temp|user|yourname|youremail|myemail|email|gmail|placeholder|invalid|admin|guest|noreply)\d*$/;

function validateGmailAddress(rawEmail) {
  const email = String(rawEmail || "").trim().toLowerCase();
  if (!email) {
    return { ok: false, email, message: "Please enter your @gmail.com address." };
  }

  const parts = email.split("@");
  if (parts.length !== 2) {
    return { ok: false, email, message: "Please enter a valid @gmail.com address." };
  }

  const [localPart, domain] = parts;
  if (domain === "googlemail.com") {
    return {
      ok: false,
      email,
      message: "Please use your original @gmail.com address (not @googlemail.com)."
    };
  }
  if (domain !== "gmail.com") {
    return {
      ok: false,
      email,
      message: "Only original @gmail.com accounts registered with Google are allowed."
    };
  }
  if (localPart.includes("+")) {
    return {
      ok: false,
      email,
      message: "Gmail aliases with '+' are not allowed. Use your original @gmail.com address."
    };
  }
  if (
    !/^[a-z0-9.]+$/.test(localPart) ||
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..")
  ) {
    return {
      ok: false,
      email,
      message: "Please enter a valid original @gmail.com address."
    };
  }

  const strippedLocal = localPart.replace(/\./g, "");
  if (strippedLocal.length < 6 || strippedLocal.length > 30) {
    return {
      ok: false,
      email,
      message: "Original Gmail usernames must be 6 to 30 characters long (excluding dots)."
    };
  }

  if (
    BLOCKED_GMAIL_USERNAMES.has(strippedLocal) ||
    DUMMY_GMAIL_PREFIX_RE.test(strippedLocal) ||
    /^(.)\1+$/.test(strippedLocal) ||
    /^\d+$/.test(strippedLocal)
  ) {
    return {
      ok: false,
      email,
      message: "Example, placeholder, or invalid Gmail addresses are not allowed. Use your real Google @gmail.com account."
    };
  }

  return {
    ok: true,
    email,
    canonicalEmail: `${strippedLocal}@gmail.com`
  };
}

function getActionCodeSettings() {
  if (!window.location || !/^https?:$/i.test(window.location.protocol)) {
    return null;
  }
  return {
    url: `${window.location.origin}${window.location.pathname}`
  };
}

async function sendVerificationWithFallback(user) {
  const settings = getActionCodeSettings();
  if (!settings) {
    await sendEmailVerification(user);
    return;
  }
  try {
    await sendEmailVerification(user, settings);
  } catch (err) {
    if (
      err?.code === "auth/unauthorized-continue-uri" ||
      err?.code === "auth/invalid-continue-uri"
    ) {
      await sendEmailVerification(user);
      return;
    }
    throw err;
  }
}

async function sendPasswordResetWithFallback(email) {
  const settings = getActionCodeSettings();
  if (!settings) {
    await sendPasswordResetEmail(state.auth, email);
    return;
  }
  try {
    await sendPasswordResetEmail(state.auth, email, settings);
  } catch (err) {
    if (
      err?.code === "auth/unauthorized-continue-uri" ||
      err?.code === "auth/invalid-continue-uri"
    ) {
      await sendPasswordResetEmail(state.auth, email);
      return;
    }
    throw err;
  }
}

function extractResetCode(rawValue) {
  const input = String(rawValue || "").trim();
  if (!input) return "";

  if (input.includes("oobCode=")) {
    try {
      const parsed = new URL(input);
      const codeFromUrl = parsed.searchParams.get("oobCode");
      if (codeFromUrl) return codeFromUrl.trim();
    } catch {
      const match = input.match(/[?&]oobCode=([^&#\s]+)/i);
      if (match && match[1]) {
        try {
          return decodeURIComponent(match[1]).trim();
        } catch {
          return match[1].trim();
        }
      }
    }
  }

  return input;
}

async function handleGoogleSignIn() {
  clearAuthFeedback();
  if (!ensureOnlineForAuth("sign in with Google")) return;
  if (!ensureFirebaseReady()) return;

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  dom.googleSigninBtn.disabled = true;
  const labelSpan = dom.googleSigninBtn.querySelector("span");
  if (labelSpan) labelSpan.textContent = "Opening Google…";
  state.isHandlingGoogleAuth = true;

  try {
    const cred = await signInWithPopup(state.auth, provider);
    await processGoogleCredential(cred);
  } catch (err) {
    if (err?.code === "auth/popup-blocked") {
      showAuthFeedback("Popup blocked — redirecting to Google Sign-In…", "success");
      try {
        await signInWithRedirect(state.auth, provider);
        return;
      } catch (redirectErr) {
        showAuthFeedback(formatAuthError(redirectErr));
      }
    } else if (err?.code !== "auth/popup-closed-by-user" && err?.code !== "auth/cancelled-popup-request") {
      showAuthFeedback(formatAuthError(err));
    }
  } finally {
    state.isHandlingGoogleAuth = false;
    dom.googleSigninBtn.disabled = false;
    if (labelSpan) labelSpan.textContent = "Continue with Google";
  }
}

async function processGoogleCredential(cred) {
  const firebaseUser = cred?.user;
  if (!firebaseUser) return;

  const gmailCheck = validateGmailAddress(firebaseUser.email);
  if (!gmailCheck.ok || !firebaseUser.emailVerified) {
    const info = getAdditionalUserInfo(cred);
    if (info?.isNewUser) {
      await deleteUser(firebaseUser).catch(() => signOut(state.auth).catch(() => {}));
    } else {
      await signOut(state.auth).catch(() => {});
    }
    state.pendingGoogleUser = null;
    setAuthScreen("signin", { preserveFeedback: true });
    showAuthFeedback(
      gmailCheck.ok
        ? "This Google account's Gmail address is not verified."
        : `${gmailCheck.message} Please choose your real @gmail.com account.`
    );
    return;
  }

  let profileExists = true;
  if (state.db) {
    try {
      const snap = await getDoc(doc(state.db, "users", firebaseUser.uid));
      profileExists = snap.exists();
    } catch (err) {
      console.warn("Could not check Google user profile:", err);
      profileExists = true;
    }
  }

  if (!profileExists) {
    showCompleteProfileScreen({
      uid: firebaseUser.uid,
      email: gmailCheck.email,
      canonicalEmail: gmailCheck.canonicalEmail,
      displayName: firebaseUser.displayName || "",
      message: "Google verified your Gmail! Choose Student View or Teacher View to continue."
    });
    return;
  }

  state.pendingGoogleUser = null;
  await applySignedInUser({
    uid: firebaseUser.uid,
    email: firebaseUser.email,
    displayName: firebaseUser.displayName,
    emailVerified: true
  });
  showToast("Signed in with Google");
}

async function handleCompleteProfileSubmit(event) {
  event.preventDefault();
  clearAuthFeedback();
  if (!ensureOnlineForAuth("complete your account setup")) return;

  const current = state.auth?.currentUser;
  const pending = state.pendingGoogleUser;
  if (!current || !pending || current.uid !== pending.uid) {
    state.pendingGoogleUser = null;
    setAuthScreen("signin");
    return;
  }

  const name = dom.completeProfileName.value.trim();
  const role = state.completeProfileRole === "teacher" ? "teacher" : "student";
  const semester = dom.completeProfileSem.value || "3rd Semester";

  if (!name) {
    showAuthFeedback("Please enter your full name.");
    dom.completeProfileName.focus();
    return;
  }

  dom.completeProfileSubmitBtn.disabled = true;
  dom.completeProfileSubmitBtn.textContent = "Saving…";

  try {
    await updateProfile(current, { displayName: name }).catch(() => {});
    const providerId =
      current.providerData?.[0]?.providerId || (pending.phoneNumber && !pending.email ? "phone" : "password");
    const profileDoc = {
      uid: current.uid,
      name,
      role,
      semester,
      provider: providerId,
      createdAt: serverTimestamp()
    };
    if (pending.email) {
      profileDoc.email = pending.email;
      profileDoc.canonicalEmail = pending.canonicalEmail || pending.email;
    }
    if (pending.phoneNumber) {
      profileDoc.phoneNumber = pending.phoneNumber;
    }
    await setDoc(doc(state.db, "users", current.uid), profileDoc);
    state.pendingGoogleUser = null;
    setSemester(semester, { persist: true });
    setRole(role, { persist: true });
    await applySignedInUser({
      uid: current.uid,
      email: pending.email || null,
      phoneNumber: pending.phoneNumber || null,
      displayName: name,
      emailVerified: Boolean(pending.email),
      providerId,
      role,
      semester
    });
    showToast(`Signed in as ${role === "teacher" ? "Teacher" : "Student"}`);
  } catch (err) {
    showAuthFeedback(formatAuthError(err));
  } finally {
    dom.completeProfileSubmitBtn.disabled = false;
    dom.completeProfileSubmitBtn.textContent =
      state.completeProfileRole === "teacher" ? "Continue as Teacher" : "Continue as Student";
  }
}

function isValidGmail(email) {
  return validateGmailAddress(email).ok;
}

function ensureFirebaseReady() {
  if (IS_FIREBASE_CONFIGURED && state.auth && state.db) {
    return true;
  }
  showAuthFeedback("Service unavailable right now. Please try again shortly.");
  return false;
}

async function handleSignIn(event) {
  event.preventDefault();
  clearAuthFeedback();
  if (!ensureOnlineForAuth("sign in")) return;

  const rawIdentifier = dom.signinEmail.value.trim();
  if (!rawIdentifier) {
    showAuthFeedback("Please enter your @gmail.com address or phone number.");
    dom.signinEmail.focus();
    return;
  }

  // Phone number flow (SMS OTP)
  if (looksLikePhoneInput(rawIdentifier)) {
    const phoneCheck = normalizePhoneNumber("+977", rawIdentifier);
    if (!phoneCheck.ok) {
      showAuthFeedback(phoneCheck.message);
      dom.signinEmail.focus();
      return;
    }
    if (!ensureFirebaseReady()) return;

    dom.signinSubmitBtn.disabled = true;
    dom.signinSubmitBtn.textContent = "Sending OTP…";

    try {
      state.pendingSignupProfile = null;
      state.phoneReturnScreen = "signin";
      await sendPhoneOtpTo(phoneCheck.phone);
      setAuthScreen("phone-otp", { focus: true, preserveFeedback: true });
      showAuthFeedback(
        `6-digit OTP code sent to ${phoneCheck.phone}. Enter it below to sign in.`,
        "success"
      );
      showToast("OTP code sent");
    } catch (err) {
      resetRecaptchaVerifier();
      showAuthFeedback(formatAuthError(err));
    } finally {
      dom.signinSubmitBtn.disabled = false;
      syncSigninModeUI();
    }
    return;
  }

  const gmailCheck = validateGmailAddress(rawIdentifier);
  const password = dom.signinPassword.value;

  if (!gmailCheck.ok) {
    showAuthFeedback(gmailCheck.message);
    dom.signinEmail.focus();
    return;
  }
  dom.signinEmail.value = gmailCheck.email;

  if (!password) {
    showAuthFeedback("Please enter your password.");
    dom.signinPassword.focus();
    return;
  }
  if (!ensureFirebaseReady()) return;

  dom.signinSubmitBtn.disabled = true;
  dom.signinSubmitBtn.textContent = "Signing In…";

  try {
    const cred = await signInWithEmailAndPassword(state.auth, gmailCheck.email, password);
    dom.signinPassword.value = "";
    if (cred.user?.emailVerified) {
      showToast("Signed in");
    }
  } catch (err) {
    showAuthFeedback(formatAuthError(err));
  } finally {
    dom.signinSubmitBtn.disabled = false;
    syncSigninModeUI();
  }
}

async function handleSignUp(event) {
  event.preventDefault();
  clearAuthFeedback();
  if (!ensureOnlineForAuth("create an account")) return;

  const name = dom.signupName.value.trim();
  const rawIdentifier = dom.signupEmail.value.trim();
  const role = state.signupRole;
  const semester = dom.signupSem.value || "3rd Semester";

  if (!name) {
    showAuthFeedback("Please enter your full name.");
    dom.signupName.focus();
    return;
  }
  if (!rawIdentifier) {
    showAuthFeedback("Please enter your @gmail.com address or phone number.");
    dom.signupEmail.focus();
    return;
  }

  // Phone number registration flow (SMS OTP)
  if (looksLikePhoneInput(rawIdentifier)) {
    const phoneCheck = normalizePhoneNumber("+977", rawIdentifier);
    if (!phoneCheck.ok) {
      showAuthFeedback(phoneCheck.message);
      dom.signupEmail.focus();
      return;
    }
    if (!ensureFirebaseReady()) return;

    dom.signupSubmitBtn.disabled = true;
    dom.signupSubmitBtn.textContent = "Sending OTP…";

    try {
      state.pendingSignupProfile = { name, role, semester };
      state.phoneReturnScreen = "signup";
      await sendPhoneOtpTo(phoneCheck.phone);
      setAuthScreen("phone-otp", { focus: true, preserveFeedback: true });
      showAuthFeedback(
        `6-digit OTP code sent to ${phoneCheck.phone}. Enter it below to finish creating your account.`,
        "success"
      );
      showToast("OTP code sent");
    } catch (err) {
      state.pendingSignupProfile = null;
      resetRecaptchaVerifier();
      showAuthFeedback(formatAuthError(err));
    } finally {
      dom.signupSubmitBtn.disabled = false;
      syncSignupModeUI();
    }
    return;
  }

  const gmailCheck = validateGmailAddress(rawIdentifier);
  const password = dom.signupPassword.value;

  if (!gmailCheck.ok) {
    showAuthFeedback(gmailCheck.message);
    dom.signupEmail.focus();
    return;
  }
  dom.signupEmail.value = gmailCheck.email;

  if (password.length < 6) {
    showAuthFeedback("Password must be at least 6 characters.");
    dom.signupPassword.focus();
    return;
  }
  if (!ensureFirebaseReady()) return;

  dom.signupSubmitBtn.disabled = true;
  dom.signupSubmitBtn.textContent = "Creating Account…";
  state.isSendingVerification = true;

  try {
    const cred = await createUserWithEmailAndPassword(state.auth, gmailCheck.email, password);
    await updateProfile(cred.user, { displayName: name });
    state.pendingProfile = {
      uid: cred.user.uid,
      name,
      email: gmailCheck.email,
      canonicalEmail: gmailCheck.canonicalEmail,
      role,
      semester
    };

    try {
      await setDoc(doc(state.db, "users", cred.user.uid), {
        uid: cred.user.uid,
        name,
        email: gmailCheck.email,
        canonicalEmail: gmailCheck.canonicalEmail,
        role,
        semester,
        createdAt: serverTimestamp()
      });
      state.pendingProfile = null;
    } catch (profileErr) {
      console.warn("Deferred user profile creation until Gmail verification:", profileErr);
    }

    await sendVerificationWithFallback(cred.user);
    setSemester(semester);
    setRole(role);
    dom.signupPassword.value = "";
    dom.verifyEmailAddress.textContent = gmailCheck.email;
    setAuthScreen("verify", { preserveFeedback: true });
    showAuthFeedback(
      `Verification link sent to ${gmailCheck.email}. Open your Gmail inbox (or spam folder), click the link, then tap "I've Verified My Gmail".`,
      "success"
    );
    showToast("Verification email sent");
  } catch (err) {
    state.pendingProfile = null;
    showAuthFeedback(formatAuthError(err));
  } finally {
    state.isSendingVerification = false;
    dom.signupSubmitBtn.disabled = false;
    dom.signupSubmitBtn.textContent = "Create Account";
  }
}

async function handleCheckVerified() {
  if (!ensureOnlineForAuth("verify your Gmail")) return;
  if (!ensureFirebaseReady() || !state.auth.currentUser) {
    setAuthScreen("signin");
    return;
  }

  dom.checkVerifiedBtn.disabled = true;
  dom.checkVerifiedBtn.textContent = "Checking…";

  try {
    await state.auth.currentUser.reload();
    const refreshed = state.auth.currentUser;
    if (!refreshed.emailVerified) {
      showAuthFeedback(
        "Your Gmail is not verified yet. Please click the verification link in your Gmail inbox or spam folder."
      );
      return;
    }

    await refreshed.getIdToken(true);
    await applySignedInUser({
      uid: refreshed.uid,
      email: refreshed.email,
      displayName: refreshed.displayName,
      emailVerified: true
    });
    showToast("Gmail verified!");
  } catch (err) {
    showAuthFeedback(formatAuthError(err));
  } finally {
    dom.checkVerifiedBtn.disabled = false;
    dom.checkVerifiedBtn.textContent = "I've Verified My Gmail";
  }
}

async function handleResendVerification() {
  if (!ensureOnlineForAuth("resend the verification email")) return;
  if (!ensureFirebaseReady() || !state.auth.currentUser) {
    setAuthScreen("signin");
    return;
  }

  dom.resendVerificationBtn.disabled = true;
  dom.resendVerificationBtn.textContent = "Sending…";

  try {
    await sendVerificationWithFallback(state.auth.currentUser);
    showAuthFeedback(
      `A new verification link was sent to ${state.auth.currentUser.email}. Check your inbox and spam folder.`,
      "success"
    );
  } catch (err) {
    showAuthFeedback(formatAuthError(err));
  } finally {
    dom.resendVerificationBtn.disabled = false;
    dom.resendVerificationBtn.textContent = "Resend Verification Email";
  }
}

async function handleResetPassword(event) {
  event.preventDefault();
  clearAuthFeedback();
  if (!ensureOnlineForAuth("reset your password")) return;

  const gmailCheck = validateGmailAddress(dom.resetEmail.value);
  if (!gmailCheck.ok) {
    showAuthFeedback(gmailCheck.message);
    dom.resetEmail.focus();
    return;
  }
  dom.resetEmail.value = gmailCheck.email;

  if (!ensureFirebaseReady()) return;

  dom.resetSubmitBtn.disabled = true;
  dom.resetSubmitBtn.textContent = "Sending Reset Email…";

  try {
    await sendPasswordResetWithFallback(gmailCheck.email);
    state.resetEmailAddress = gmailCheck.email;
    dom.resetCodeInput.value = "";
    setAuthScreen("reset-code", { focus: true, preserveFeedback: true });
    showAuthFeedback(
      `Reset link & code sent to ${gmailCheck.email}. Open your Gmail inbox (or spam folder) and click the link — or paste the link / code below to reset right here.`,
      "success"
    );
    showToast("Reset email sent");
  } catch (err) {
    showAuthFeedback(formatAuthError(err));
  } finally {
    dom.resetSubmitBtn.disabled = false;
    dom.resetSubmitBtn.textContent = "Send Reset Link & Code";
  }
}

async function handleResendResetEmail() {
  clearAuthFeedback();
  if (!ensureOnlineForAuth("resend the reset email")) return;
  const targetEmail = state.resetEmailAddress || dom.resetEmail.value.trim().toLowerCase();
  const gmailCheck = validateGmailAddress(targetEmail);
  if (!gmailCheck.ok) {
    setAuthScreen("reset", { focus: true });
    showAuthFeedback("Enter your registered @gmail.com address to send a reset email.");
    return;
  }
  if (!ensureFirebaseReady()) return;

  dom.resendResetBtn.disabled = true;
  dom.resendResetBtn.textContent = "Resending…";

  try {
    await sendPasswordResetWithFallback(gmailCheck.email);
    state.resetEmailAddress = gmailCheck.email;
    showAuthFeedback(
      `A new reset link & code was sent to ${gmailCheck.email}. Check your inbox and spam folder.`,
      "success"
    );
  } catch (err) {
    showAuthFeedback(formatAuthError(err));
  } finally {
    dom.resendResetBtn.disabled = false;
    dom.resendResetBtn.textContent = "Resend Reset Email";
  }
}

async function handleVerifyResetCode(event) {
  event.preventDefault();
  clearAuthFeedback();
  if (!ensureOnlineForAuth("verify your reset code")) return;

  const code = extractResetCode(dom.resetCodeInput.value);
  if (!code) {
    showAuthFeedback("Please paste the reset code or full link from your Gmail inbox.");
    dom.resetCodeInput.focus();
    return;
  }
  if (!ensureFirebaseReady()) return;

  dom.verifyResetCodeBtn.disabled = true;
  dom.verifyResetCodeBtn.textContent = "Verifying Code…";

  try {
    const verifiedEmail = await verifyPasswordResetCode(state.auth, code);
    const gmailCheck = validateGmailAddress(verifiedEmail);
    if (!gmailCheck.ok) {
      showAuthFeedback(gmailCheck.message);
      return;
    }

    state.pendingResetCode = code;
    state.pendingResetEmail = gmailCheck.email;
    dom.resetVerifiedEmail.textContent = gmailCheck.email;
    dom.resetNewPassword.value = "";
    dom.resetConfirmPassword.value = "";
    setAuthScreen("reset-password", { focus: true, preserveFeedback: true });
    showAuthFeedback("Reset code verified! Enter your new password below.", "success");
  } catch (err) {
    showAuthFeedback(formatAuthError(err));
  } finally {
    dom.verifyResetCodeBtn.disabled = false;
    dom.verifyResetCodeBtn.textContent = "Verify Code";
  }
}

async function handleConfirmNewPassword(event) {
  event.preventDefault();
  clearAuthFeedback();
  if (!ensureOnlineForAuth("update your password")) return;

  const newPassword = dom.resetNewPassword.value;
  const confirmPassword = dom.resetConfirmPassword.value;

  if (!state.pendingResetCode) {
    setAuthScreen("reset", { focus: true });
    showAuthFeedback("Reset session expired. Please request a new reset link & code.");
    return;
  }
  if (newPassword.length < 6) {
    showAuthFeedback("New password must be at least 6 characters.");
    dom.resetNewPassword.focus();
    return;
  }
  if (newPassword !== confirmPassword) {
    showAuthFeedback("Passwords do not match. Please re-enter carefully.");
    dom.resetConfirmPassword.focus();
    return;
  }
  if (!ensureFirebaseReady()) return;

  dom.confirmNewPasswordBtn.disabled = true;
  dom.confirmNewPasswordBtn.textContent = "Updating Password…";

  try {
    const emailForSignin = state.pendingResetEmail;
    await confirmPasswordReset(state.auth, state.pendingResetCode, newPassword);
    clearResetFlowState();
    dom.signinEmail.value = emailForSignin || dom.signinEmail.value;
    dom.signinPassword.value = "";
    setAuthScreen("signin", { preserveFeedback: true });
    showAuthFeedback("Password updated! You can now sign in with your new password.", "success");
    showToast("Password updated");
  } catch (err) {
    showAuthFeedback(formatAuthError(err));
  } finally {
    dom.confirmNewPasswordBtn.disabled = false;
    dom.confirmNewPasswordBtn.textContent = "Update Password";
  }
}

async function handleIncomingEmailAction() {
  if (!state.auth) return;
  const params = new URLSearchParams(window.location.search);
  const mode = params.get("mode");
  const oobCode = params.get("oobCode");
  if (!mode || !oobCode) return;

  // Remove sensitive action code parameters from the URL bar right away.
  if (window.history && typeof window.history.replaceState === "function") {
    const cleanUrl = `${window.location.pathname}${window.location.hash || ""}`;
    window.history.replaceState({}, document.title, cleanUrl);
  }

  if (mode === "resetPassword") {
    dom.resetCodeInput.value = oobCode;
    setAuthScreen("reset-code");
    try {
      const verifiedEmail = await verifyPasswordResetCode(state.auth, oobCode);
      state.pendingResetCode = oobCode;
      state.pendingResetEmail = String(verifiedEmail || "").trim().toLowerCase();
      dom.resetVerifiedEmail.textContent = state.pendingResetEmail;
      setAuthScreen("reset-password", { focus: true, preserveFeedback: true });
      showAuthFeedback("Reset link verified! Enter your new password below.", "success");
    } catch (err) {
      showAuthFeedback(formatAuthError(err));
    }
  } else if (mode === "verifyEmail") {
    try {
      await applyActionCode(state.auth, oobCode);
      if (state.auth.currentUser) {
        await state.auth.currentUser.reload();
        await state.auth.currentUser.getIdToken(true);
        await applySignedInUser({
          uid: state.auth.currentUser.uid,
          email: state.auth.currentUser.email,
          displayName: state.auth.currentUser.displayName,
          emailVerified: state.auth.currentUser.emailVerified
        });
      } else {
        setAuthScreen("signin", { preserveFeedback: true });
        showAuthFeedback("Gmail verified! You can now sign in.", "success");
      }
      showToast("Gmail verified!");
    } catch (err) {
      setAuthScreen("signin", { preserveFeedback: true });
      showAuthFeedback(formatAuthError(err));
    }
  }
}

async function handleSignOut() {
  try {
    state.pendingProfile = null;
    state.pendingGoogleUser = null;
    clearPhoneFlowState();
    clearResetFlowState();
    clearCachedUser();
    clearCachedWorkspace();
    if (state.auth) {
      await signOut(state.auth).catch(() => {});
    }
    applySignedInUser(null);
    setAuthScreen("signin");
    showToast(navigator.onLine ? "Signed out" : "Signed out — internet required to sign back in");
  } catch (err) {
    console.error("Sign out error:", err);
    showToast("Could not sign out");
  }
}

function formatAuthError(err) {
  const code = err?.code || "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect Gmail address or password.";
    case "auth/email-already-in-use":
      return "An account with this Gmail address already exists.";
    case "auth/invalid-email":
      return "Please enter a valid original @gmail.com address.";
    case "auth/weak-password":
      return "Password should be at least 6 characters.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/popup-closed-by-user":
      return "Google sign-in popup was closed before completing.";
    case "auth/cancelled-popup-request":
      return "Google sign-in was cancelled. Please try again.";
    case "auth/popup-blocked":
      return "Popup was blocked by your browser. Please allow popups and try again.";
    case "auth/operation-not-allowed":
      return "This sign-in method is not enabled in Firebase Console yet. Enable Google and Phone under Authentication → Sign-in method.";
    case "auth/invalid-phone-number":
      return "Please enter a valid mobile number with country code (e.g., +9779812345678).";
    case "auth/missing-phone-number":
      return "Please enter your mobile number.";
    case "auth/invalid-verification-code":
      return "Incorrect 6-digit OTP code. Please check the SMS and try again.";
    case "auth/code-expired":
      return "This OTP code has expired. Tap Resend OTP Code to get a new one.";
    case "auth/quota-exceeded":
      return "SMS quota exceeded for now. Please try again later or sign in with Google.";
    case "auth/captcha-check-failed":
    case "auth/missing-app-credential":
      return "Security verification failed. Refresh the page and try again.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized in Firebase Console → Authentication → Settings → Authorized domains.";
    case "auth/account-exists-with-different-credential":
      return "An account already exists with this Gmail using a different sign-in method. Sign in with your password or use Forgot Password.";
    case "auth/expired-action-code":
      return "This reset code or link has expired. Please request a new one.";
    case "auth/invalid-action-code":
      return "Invalid or already-used reset code/link. Please check it or request a new one.";
    case "auth/user-disabled":
      return "This account has been disabled.";
    default:
      return err?.message || "Authentication failed. Please try again.";
  }
}

function clearSignedInWorkspace() {
  stopRealtimeListeners();
  state.currentClass = null;
  state.allAcknowledgedDocs = [];
  state.liveAttendees = [];
  state.historyItems = [];
  state.studyNotes = [];
  clearPendingPdf();
  state.hasInitializedSnapshot = false;
  dom.historySection.classList.add("hidden");
}

async function applySignedInUser(user, { fromOfflineCache = false } = {}) {
  if (!user) {
    state.user = null;
    dom.authView.classList.remove("hidden");
    dom.userBar.classList.add("hidden");
    dom.roleNav.classList.add("hidden");
    dom.authenticatedArea.classList.add("hidden");
    clearSignedInWorkspace();
    if (state.authScreen === "verify" || state.authScreen === "complete-profile") {
      setAuthScreen("signin");
    }
    return;
  }

  const isPhoneUser = Boolean(user.phoneNumber && !user.email) || user.providerId === "phone";
  const gmailCheck = isPhoneUser ? null : validateGmailAddress(user.email);

  if (!isPhoneUser && !gmailCheck.ok) {
    state.user = null;
    clearCachedUser();
    clearSignedInWorkspace();
    dom.authView.classList.remove("hidden");
    dom.userBar.classList.add("hidden");
    dom.roleNav.classList.add("hidden");
    dom.authenticatedArea.classList.add("hidden");
    if (state.auth?.currentUser) {
      await signOut(state.auth).catch(() => {});
    }
    setAuthScreen("signin");
    showAuthFeedback(gmailCheck.message);
    return;
  }

  if (!isPhoneUser && !user.emailVerified) {
    state.user = null;
    clearSignedInWorkspace();
    dom.authView.classList.remove("hidden");
    dom.userBar.classList.add("hidden");
    dom.roleNav.classList.add("hidden");
    dom.authenticatedArea.classList.add("hidden");
    dom.verifyEmailAddress.textContent = gmailCheck.email;

    if (state.isSendingVerification) {
      setAuthScreen("verify", { preserveFeedback: true });
    } else {
      setAuthScreen("verify");
      showAuthFeedback(
        "Please verify your Gmail address before accessing Degree Campus Notify."
      );
    }
    return;
  }

  if (IS_FIREBASE_CONFIGURED && state.db && user.uid && state.pendingProfile?.uid === user.uid) {
    const profileToSave = state.pendingProfile;
    state.pendingProfile = null;
    try {
      await runFirestoreWrite(
        setDoc(doc(state.db, "users", user.uid), {
          ...profileToSave,
          createdAt: serverTimestamp()
        })
      );
    } catch (err) {
      console.warn("Could not save pending user profile:", err);
    }
  }

  const cachedSameUser = loadCachedUser();
  const fallbackRole =
    user.role || (cachedSameUser?.uid === user.uid ? cachedSameUser.role : state.role);
  const fallbackSem =
    user.semester || (cachedSameUser?.uid === user.uid ? cachedSameUser.semester : state.semester);

  let resolvedRole = fallbackRole;
  let resolvedSem = fallbackSem;

  if (!fromOfflineCache && IS_FIREBASE_CONFIGURED && state.db && user.uid && navigator.onLine) {
    try {
      const profileSnap = await getDoc(doc(state.db, "users", user.uid));
      if (profileSnap.exists()) {
        if (profileSnap.data().role) resolvedRole = profileSnap.data().role;
        if (profileSnap.data().semester) resolvedSem = profileSnap.data().semester;
      } else if (!profileSnap.metadata?.fromCache && !user.role) {
        // First-time online sign-in with no saved profile yet: ask Student View vs Teacher View.
        showCompleteProfileScreen({
          uid: user.uid,
          email: isPhoneUser ? "" : gmailCheck.email,
          canonicalEmail: isPhoneUser ? "" : gmailCheck.canonicalEmail,
          phoneNumber: user.phoneNumber || "",
          displayName: user.displayName || "",
          message: "Welcome! Choose Student View or Teacher View to get started."
        });
        return;
      }
    } catch (err) {
      console.warn("Using cached user profile (offline/unavailable):", err);
    }
  }

  const mergedUser = {
    ...user,
    role: resolvedRole,
    semester: resolvedSem
  };
  state.user = mergedUser;
  saveCachedUser(mergedUser);

  dom.authView.classList.add("hidden");
  dom.userBar.classList.remove("hidden");
  dom.roleNav.classList.remove("hidden");
  dom.authenticatedArea.classList.remove("hidden");

  const contactLabel = isPhoneUser ? user.phoneNumber : gmailCheck.email;
  const displayName = user.displayName || (isPhoneUser ? user.phoneNumber : user.email?.split("@")[0]) || "Campus User";
  dom.userDisplayName.textContent = displayName;
  dom.userEmailLabel.textContent = contactLabel;
  dom.userAvatar.textContent = isPhoneUser && !user.displayName ? "P" : displayName.charAt(0).toUpperCase();

  setSemester(resolvedSem, { persist: true });
  setRole(resolvedRole, { persist: true });

  if (state.db) {
    startRealtimeListeners();
  } else {
    hydrateCachedWorkspace();
  }

  if (navigator.onLine && state.messaging && "Notification" in window && Notification.permission === "granted") {
    await registerFcmToken();
  }
}

/* --------------------------------------------------------------------------
   5. Service Worker & Push Notification Setup
   -------------------------------------------------------------------------- */
async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  try {
    state.swRegistration = await navigator.serviceWorker.register("./sw.js");
    await navigator.serviceWorker.ready;
  } catch (err) {
    console.warn("Service worker registration failed:", err);
  }
}

function updatePushBanner() {
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  if (!("Notification" in window)) {
    dom.pushDot.className = "status-dot";
    dom.enablePushBtn.classList.add("hidden");
    dom.pushStatusText.textContent =
      isIOS && !isStandalone
        ? "Tap Share -> Add to Home Screen for push notifications."
        : "Push notifications are not supported in this browser.";
    return;
  }

  const permission = Notification.permission;
  if (permission === "granted") {
    dom.pushDot.className = "status-dot granted";
    dom.pushStatusText.textContent = "Push notifications are active";
    dom.enablePushBtn.classList.add("hidden");
  } else if (permission === "denied") {
    dom.pushDot.className = "status-dot denied";
    dom.pushStatusText.textContent = "Alerts blocked — enable in browser settings";
    dom.enablePushBtn.classList.add("hidden");
  } else {
    dom.pushDot.className = "status-dot";
    dom.pushStatusText.textContent = "Enable push alerts for instant class starts";
    dom.enablePushBtn.classList.remove("hidden");
  }
}

async function requestNotificationPermission() {
  if (!("Notification" in window)) {
    showToast("Notifications unavailable on this browser");
    return;
  }

  try {
    const permission = await Notification.requestPermission();
    updatePushBanner();

    if (permission === "granted") {
      showToast("Push notifications enabled");
      if (state.messaging) {
        await registerFcmToken();
      }
    } else if (permission === "denied") {
      showToast("Notification permission denied");
    }
  } catch (err) {
    console.error("Failed to request permission:", err);
    showToast("Could not enable notifications");
  }
}

async function showBrowserNotification(classData) {
  if (!state.user) return;
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  if (!classData?.sessionId) return;

  const lastNotified = localStorage.getItem(STORAGE_KEYS.notifiedSession);
  if (lastNotified === classData.sessionId) return;
  localStorage.setItem(STORAGE_KEYS.notifiedSession, classData.sessionId);

  const title = "Class has started!";
  const body = classData.note
    ? `${classData.subject} — ${classData.note}`
    : `${classData.subject} is starting now.`;

  const options = {
    body,
    icon: "./icons/icon-192.png",
    badge: "./icons/icon-192.png",
    tag: `degree-campus-notify-${classData.sessionId}`,
    renotify: true,
    data: { url: "./index.html", sessionId: classData.sessionId }
  };

  try {
    if (state.swRegistration && "showNotification" in state.swRegistration) {
      await state.swRegistration.showNotification(title, options);
    } else {
      new Notification(title, options);
    }
  } catch (err) {
    console.warn("Notification display skipped:", err);
  }
}

/* --------------------------------------------------------------------------
   6. Firebase Backend (Auth + Firestore + Firebase Cloud Messaging)
   -------------------------------------------------------------------------- */
async function initFirebaseBackend() {
  try {
    const app = initializeApp(FIREBASE_CONFIG);
    state.auth = getAuth(app);
    try {
      state.db = initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager()
        })
      });
    } catch (cacheErr) {
      console.warn("Persistent Firestore cache unavailable, falling back to memory:", cacheErr);
      state.db = getFirestore(app);
    }
    state.storage = getStorage(app);

    if (navigator.onLine) {
      isAnalyticsSupported()
        .then((ok) => {
          if (ok) getAnalytics(app);
        })
        .catch(() => {});
    }

    updateConnectionStatus();

    // Only attempt redirect/email-action network calls when online.
    if (navigator.onLine) {
      try {
        state.isHandlingGoogleAuth = true;
        const redirectCred = await getRedirectResult(state.auth);
        if (redirectCred?.user) {
          await processGoogleCredential(redirectCred);
        }
      } catch (redirectErr) {
        showAuthFeedback(formatAuthError(redirectErr));
      } finally {
        state.isHandlingGoogleAuth = false;
      }

      // Automatically handle password reset or email verification links opened in-app.
      await handleIncomingEmailAction();
    }

    onAuthStateChanged(state.auth, (firebaseUser) => {
      if (state.isHandlingGoogleAuth || state.isHandlingPhoneAuth) return;
      if (state.pendingResetCode) return;
      if (firebaseUser && state.pendingGoogleUser?.uid === firebaseUser.uid) {
        return;
      }
      if (firebaseUser) {
        applySignedInUser({
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          phoneNumber: firebaseUser.phoneNumber || null,
          displayName: firebaseUser.displayName,
          emailVerified: firebaseUser.emailVerified,
          providerId:
            firebaseUser.providerData?.[0]?.providerId ||
            (firebaseUser.phoneNumber && !firebaseUser.email ? "phone" : "password")
        });
      } else {
        const cached = loadCachedUser();
        if (!navigator.onLine && cached) {
          // Keep offline cached session usable until back online.
          return;
        }
        clearCachedUser();
        applySignedInUser(null);
      }
    });

    const supported = await isMessagingSupported().catch(() => false);
    if (supported) {
      state.messaging = getMessaging(app);

      onMessage(state.messaging, (payload) => {
        if (!state.user) return;
        const data = payload.data || {};
        const title = payload.notification?.title || data.title || "Class has started!";
        const subject = data.subject || payload.notification?.body || "Class started";
        showToast(`${title}: ${subject}`);

        if (data.sessionId) {
          showBrowserNotification({
            sessionId: data.sessionId,
            subject: data.subject || subject,
            note: data.note || ""
          });
        }
      });
    }
  } catch (err) {
    console.error("Firebase initialization failed:", err);
    dom.modeBadge.textContent = "Config Error";
    dom.modeBadge.classList.remove("live");
    showToast("Firebase config error — check app.js");
  }
}

function startRealtimeListeners() {
  stopRealtimeListeners();
  if (!state.db) return;

  const currentClassRef = doc(state.db, "classes", "current");
  state.unsubscribeClassListener = onSnapshot(
    currentClassRef,
    (snapshot) => {
      const data = snapshot.exists() ? snapshot.data() : null;
      persistCachedJson(STORAGE_KEYS.currentClass, data);
      handleClassStateUpdate(data);
    },
    (err) => {
      console.error("Firestore listener error:", err);
      if (navigator.onLine) {
        showToast("Connection issue — retrying sync");
      }
    }
  );

  const historyQuery = query(
    collection(state.db, "classHistory"),
    orderBy("endedAtMs", "desc"),
    limit(30)
  );
  state.unsubscribeHistoryListener = onSnapshot(
    historyQuery,
    (snapshot) => {
      state.historyItems = snapshot.docs.map((d) => d.data());
      persistCachedJson(STORAGE_KEYS.history, state.historyItems);
      renderHistory(state.historyItems.slice(0, 4));
      renderSubjectAttendance();
    },
    (err) => {
      console.warn("History listener skipped:", err);
    }
  );

  const attendeesQuery = collection(state.db, "classes", "current", "acknowledgements");
  state.unsubscribeAttendeesListener = onSnapshot(
    attendeesQuery,
    (snapshot) => {
      state.allAcknowledgedDocs = snapshot.docs.map((d) => ({ docId: d.id, ...d.data() }));
      persistCachedJson(STORAGE_KEYS.attendees, state.allAcknowledgedDocs);
      renderLiveAttendance();
    },
    (err) => {
      console.warn("Attendees listener skipped:", err);
    }
  );

  const rostersQuery = collection(state.db, "subjectRosters");
  state.unsubscribeRostersListener = onSnapshot(
    rostersQuery,
    (snapshot) => {
      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        if (data?.subject && Array.isArray(data.students)) {
          state.rostersBySubject[data.subject] = data.students.slice(0, MAX_ROSTER_SIZE);
        }
      }
      persistLocalRosters();
      if (state.role === "teacher" && state.teacherTab === "attendance") {
        renderRosterSheet();
      }
    },
    (err) => {
      console.warn("Rosters listener skipped:", err);
    }
  );

  const notesQuery = query(
    collection(state.db, "studyNotes"),
    orderBy("createdAtMs", "desc"),
    limit(40)
  );
  state.unsubscribeNotesListener = onSnapshot(
    notesQuery,
    (snapshot) => {
      state.studyNotes = snapshot.docs.map((d) => d.data());
      persistCachedJson(STORAGE_KEYS.notes, state.studyNotes);
      renderStudentNotes();
      renderTeacherNotesList();
    },
    (err) => {
      console.warn("Notes listener skipped:", err);
    }
  );

  const subjectsRef = doc(state.db, "settings", "subjects");
  state.unsubscribeSubjectsListener = onSnapshot(
    subjectsRef,
    (snapshot) => {
      if (snapshot.exists() && Array.isArray(snapshot.data()?.subjects)) {
        const incoming = snapshot.data().subjects
          .map((s) => String(s).trim())
          .filter(Boolean)
          .slice(0, DEFAULT_SUBJECTS.length);
        if (incoming.length === DEFAULT_SUBJECTS.length) {
          applyUpdatedSubjects(incoming, { persistRemote: false });
        }
      }
    },
    (err) => {
      console.warn("Subjects listener skipped:", err);
    }
  );
}

function stopRealtimeListeners() {
  if (typeof state.unsubscribeClassListener === "function") {
    state.unsubscribeClassListener();
    state.unsubscribeClassListener = null;
  }
  if (typeof state.unsubscribeAttendeesListener === "function") {
    state.unsubscribeAttendeesListener();
    state.unsubscribeAttendeesListener = null;
  }
  if (typeof state.unsubscribeRostersListener === "function") {
    state.unsubscribeRostersListener();
    state.unsubscribeRostersListener = null;
  }
  if (typeof state.unsubscribeSubjectsListener === "function") {
    state.unsubscribeSubjectsListener();
    state.unsubscribeSubjectsListener = null;
  }
  if (typeof state.unsubscribeNotesListener === "function") {
    state.unsubscribeNotesListener();
    state.unsubscribeNotesListener = null;
  }
  if (typeof state.unsubscribeHistoryListener === "function") {
    state.unsubscribeHistoryListener();
    state.unsubscribeHistoryListener = null;
  }
}

async function registerFcmToken() {
  if (!state.messaging || !state.db || !state.user) return;
  if (!FIREBASE_VAPID_KEY || FIREBASE_VAPID_KEY.startsWith("YOUR_")) {
    console.warn("Set FIREBASE_VAPID_KEY in app.js to register FCM push tokens.");
    return;
  }

  try {
    const token = await getToken(state.messaging, {
      vapidKey: FIREBASE_VAPID_KEY,
      serviceWorkerRegistration: state.swRegistration || undefined
    });

    if (token) {
      await setDoc(
        doc(state.db, "fcmTokens", state.deviceId),
        {
          token,
          deviceId: state.deviceId,
          uid: state.user.uid,
          role: state.role,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
    }
  } catch (err) {
    console.warn("Unable to retrieve FCM token:", err);
  }
}

async function dispatchFcmNotification(sessionPayload) {
  if (state.db) {
    try {
      await setDoc(doc(state.db, "notifications", sessionPayload.sessionId), {
        sessionId: sessionPayload.sessionId,
        subject: sessionPayload.subject,
        note: sessionPayload.note || "",
        title: "Class has started!",
        body: sessionPayload.note
          ? `${sessionPayload.subject} — ${sessionPayload.note}`
          : `${sessionPayload.subject} is starting now.`,
        createdAt: serverTimestamp()
      });
    } catch (err) {
      console.warn("Could not write notification queue doc:", err);
    }
  }

  if (PUSH_WEBHOOK_URL && !PUSH_WEBHOOK_URL.startsWith("YOUR_")) {
    try {
      await fetch(PUSH_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sessionPayload.sessionId,
          subject: sessionPayload.subject,
          note: sessionPayload.note || "",
          title: "Class has started!",
          body: sessionPayload.note
            ? `${sessionPayload.subject} — ${sessionPayload.note}`
            : `${sessionPayload.subject} is starting now.`
        })
      });
    } catch (err) {
      console.warn("Push webhook request failed:", err);
    }
  }
}

/* --------------------------------------------------------------------------
   7. Teacher & Student Actions
   -------------------------------------------------------------------------- */
function loadLocalSubjects() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.subjects);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length === DEFAULT_SUBJECTS.length) {
      return parsed.map((s, i) => String(s).trim() || DEFAULT_SUBJECTS[i]);
    }
  } catch {
    // ignore invalid JSON
  }
  return [...DEFAULT_SUBJECTS];
}

function persistLocalSubjects() {
  try {
    localStorage.setItem(STORAGE_KEYS.subjects, JSON.stringify(state.subjects));
  } catch (err) {
    console.warn("Could not cache subjects:", err);
  }
}

function applyUpdatedSubjects(nextSubjects, { persistRemote = true } = {}) {
  const prevSubjects = [...state.subjects];
  state.subjects = nextSubjects;

  prevSubjects.forEach((oldName, idx) => {
    const newName = nextSubjects[idx];
    if (!newName || oldName === newName) return;

    if (state.rostersBySubject[oldName] && !state.rostersBySubject[newName]) {
      state.rostersBySubject[newName] = state.rostersBySubject[oldName];
      delete state.rostersBySubject[oldName];
    }
    if (state.marksBySubject[oldName] && !state.marksBySubject[newName]) {
      state.marksBySubject[newName] = state.marksBySubject[oldName];
      delete state.marksBySubject[oldName];
    }
    if (state.selectedSubject === oldName) state.selectedSubject = newName;
    if (state.attendanceFilter === oldName) state.attendanceFilter = newName;
    if (state.noteSubject === oldName) state.noteSubject = newName;
    if (state.studentNotesFilter === oldName) state.studentNotesFilter = newName;
  });

  if (!state.subjects.includes(state.selectedSubject) && state.selectedSubject !== "Custom") {
    state.selectedSubject = state.subjects[0];
  }
  if (!state.subjects.includes(state.attendanceFilter) && state.attendanceFilter !== "All") {
    state.attendanceFilter = state.subjects[0];
  }
  if (!state.subjects.includes(state.noteSubject) && state.noteSubject !== "General") {
    state.noteSubject = state.subjects[0];
  }
  if (!state.subjects.includes(state.studentNotesFilter) && state.studentNotesFilter !== "All") {
    state.studentNotesFilter = "All";
  }

  persistLocalSubjects();
  persistLocalRosters();
  renderAllSubjectChips();
  renderRosterSheet();
  renderSubjectAttendance();
  renderStudentNotes();

  if (persistRemote && state.db) {
    setDoc(doc(state.db, "settings", "subjects"), {
      subjects: nextSubjects,
      updatedBy: state.user?.displayName || state.user?.email || "Teacher",
      updatedAt: serverTimestamp()
    }).catch((err) => console.warn("Could not save subjects to Firestore:", err));
  }
}

function buildChipList(items, { attrName, activeValue }) {
  const fragment = document.createDocumentFragment();
  for (const item of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip${item.value === activeValue ? " active" : ""}`;
    btn.dataset[attrName] = item.value;
    btn.textContent = item.label;
    fragment.appendChild(btn);
  }
  return fragment;
}

function renderAllSubjectChips() {
  const subjectItems = state.subjects.map((s) => ({ value: s, label: s }));

  dom.subjectChips.replaceChildren(
    buildChipList([...subjectItems, { value: "Custom", label: "Other…" }], {
      attrName: "subject",
      activeValue: state.selectedSubject
    })
  );

  dom.attendanceSubjectChips.replaceChildren(
    buildChipList([...subjectItems, { value: "All", label: "All Records" }], {
      attrName: "filterSubject",
      activeValue: state.attendanceFilter
    })
  );

  dom.noteSubjectChips.replaceChildren(
    buildChipList([...subjectItems, { value: "General", label: "General" }], {
      attrName: "noteSubject",
      activeValue: state.noteSubject
    })
  );

  dom.studentNotesChips.replaceChildren(
    buildChipList([{ value: "All", label: "All" }, ...subjectItems], {
      attrName: "notesFilter",
      activeValue: state.studentNotesFilter
    })
  );
}

function toggleEditSubjects() {
  const isHidden = dom.editSubjectsBox.classList.contains("hidden");
  if (!isHidden) {
    closeEditSubjects();
    return;
  }

  const fragment = document.createDocumentFragment();
  state.subjects.forEach((subj, idx) => {
    const row = document.createElement("div");
    row.className = "edit-subject-row";

    const num = document.createElement("span");
    num.className = "edit-subject-num";
    num.textContent = String(idx + 1);

    const input = document.createElement("input");
    input.type = "text";
    input.className = "text-input manual-input edit-subject-input";
    input.maxLength = 60;
    input.value = subj;
    input.placeholder = DEFAULT_SUBJECTS[idx];
    input.setAttribute("aria-label", `Subject ${idx + 1} name`);

    row.append(num, input);
    fragment.appendChild(row);
  });

  dom.editSubjectsInputs.replaceChildren(fragment);
  dom.editSubjectsBox.classList.remove("hidden");
  dom.editSubjectsBtn.textContent = "Close";
  dom.editSubjectsInputs.querySelector("input")?.focus();
}

function closeEditSubjects() {
  dom.editSubjectsBox.classList.add("hidden");
  dom.editSubjectsBtn.textContent = "Edit Subjects";
}

function handleSaveSubjects() {
  const inputs = Array.from(dom.editSubjectsInputs.querySelectorAll(".edit-subject-input"));
  const nextSubjects = inputs.map((el) => el.value.trim());

  if (nextSubjects.some((name) => !name)) {
    showToast("Subject names cannot be empty");
    return;
  }

  const uniqueCount = new Set(nextSubjects.map((s) => s.toLowerCase())).size;
  if (uniqueCount !== nextSubjects.length) {
    showToast("Each subject must have a unique name");
    return;
  }

  applyUpdatedSubjects(nextSubjects, { persistRemote: true });
  closeEditSubjects();
  showToast("Subject names updated");
}

function handleResetSubjects() {
  applyUpdatedSubjects([...DEFAULT_SUBJECTS], { persistRemote: true });
  closeEditSubjects();
  showToast("Subjects reset to defaults");
}

function createDefaultRoster() {
  return Array.from({ length: MAX_ROSTER_SIZE }, (_, idx) => ({
    id: `roll_${idx + 1}`,
    roll: idx + 1,
    name: `Student ${String(idx + 1).padStart(2, "0")}`
  }));
}

function loadLocalRosters(subjects = DEFAULT_SUBJECTS) {
  const initial = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.rosters);
    const parsed = raw ? JSON.parse(raw) : {};
    for (const subj of subjects) {
      initial[subj] =
        Array.isArray(parsed[subj]) && parsed[subj].length > 0
          ? parsed[subj].slice(0, MAX_ROSTER_SIZE)
          : createDefaultRoster();
    }
  } catch {
    for (const subj of subjects) {
      initial[subj] = createDefaultRoster();
    }
  }
  return initial;
}

function persistLocalRosters() {
  try {
    localStorage.setItem(STORAGE_KEYS.rosters, JSON.stringify(state.rostersBySubject));
  } catch (err) {
    console.warn("Could not cache rosters:", err);
  }
}

function getSubjectKey(subject) {
  return subject.toLowerCase().replace(/[^a-z0-9]+/g, "_");
}

function getRosterForSubject(subject) {
  if (!Array.isArray(state.rostersBySubject[subject])) {
    state.rostersBySubject[subject] = createDefaultRoster();
  }
  return state.rostersBySubject[subject];
}

async function saveRosterForSubject(subject, students) {
  const normalized = students.slice(0, MAX_ROSTER_SIZE).map((s, idx) => ({
    id: s.id || `roll_${idx + 1}`,
    roll: idx + 1,
    name: (s.name || `Student ${String(idx + 1).padStart(2, "0")}`).trim()
  }));

  state.rostersBySubject[subject] = normalized;
  persistLocalRosters();

  if (state.db) {
    try {
      await runFirestoreWrite(
        setDoc(doc(state.db, "subjectRosters", getSubjectKey(subject)), {
          subject,
          students: normalized,
          updatedAt: serverTimestamp()
        })
      );
    } catch (err) {
      console.warn("Could not sync roster to Firestore:", err);
    }
  }
}

function setTeacherTab(nextTab) {
  state.teacherTab = ["attendance", "notes"].includes(nextTab) ? nextTab : "class";
  const isClass = state.teacherTab === "class";
  const isAttendance = state.teacherTab === "attendance";
  const isNotes = state.teacherTab === "notes";

  dom.teacherTabClassBtn.classList.toggle("active", isClass);
  dom.teacherTabClassBtn.setAttribute("aria-selected", String(isClass));
  dom.teacherTabAttendanceBtn.classList.toggle("active", isAttendance);
  dom.teacherTabAttendanceBtn.setAttribute("aria-selected", String(isAttendance));
  dom.teacherTabNotesBtn.classList.toggle("active", isNotes);
  dom.teacherTabNotesBtn.setAttribute("aria-selected", String(isNotes));

  dom.teacherClassPanel.classList.toggle("hidden", !isClass);
  dom.teacherAttendancePanel.classList.toggle("hidden", !isAttendance);
  dom.teacherNotesPanel.classList.toggle("hidden", !isNotes);

  if (isAttendance) {
    renderRosterSheet();
    renderSubjectAttendance();
  } else if (isNotes) {
    renderTeacherNotesList();
  }
}

function handleNoteSubjectChipClick(event) {
  const chip = event.target.closest(".chip");
  if (!chip) return;
  dom.noteSubjectChips.querySelectorAll(".chip").forEach((el) => el.classList.remove("active"));
  chip.classList.add("active");
  state.noteSubject = chip.dataset.noteSubject || "Principles of Management";
}

function handleStudentNotesFilterClick(event) {
  const chip = event.target.closest(".chip");
  if (!chip) return;
  dom.studentNotesChips.querySelectorAll(".chip").forEach((el) => el.classList.remove("active"));
  chip.classList.add("active");
  state.studentNotesFilter = chip.dataset.notesFilter || "All";
  renderStudentNotes();
}

function handlePdfFileSelect(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const isPdf =
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf");

  if (!isPdf) {
    showToast("Please select a valid PDF file");
    clearPendingPdf();
    return;
  }

  if (file.size > 15 * 1024 * 1024) {
    showToast("PDF file must be under 15 MB");
    clearPendingPdf();
    return;
  }

  state.pendingPdfFile = file;
  dom.notePdfName.textContent = `${file.name} (${formatFileSize(file.size)})`;
  dom.notePdfPreview.classList.remove("hidden");
}

function clearPendingPdf() {
  state.pendingPdfFile = null;
  dom.notePdfInput.value = "";
  dom.notePdfName.textContent = "";
  dom.notePdfPreview.classList.add("hidden");
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read PDF file"));
    reader.readAsDataURL(file);
  });
}

async function handlePublishNote(event) {
  event.preventDefault();
  if (!state.db) return;

  const title = dom.noteTitleInput.value.trim();
  const body = dom.noteBodyInput.value.trim();
  const urlInput = dom.notePdfUrl.value.trim();
  const file = state.pendingPdfFile;

  if (!title) {
    showToast("Please enter a title");
    dom.noteTitleInput.focus();
    return;
  }

  if (!body && !file && !urlInput) {
    showToast("Write a note or attach a PDF");
    dom.noteBodyInput.focus();
    return;
  }

  if (urlInput && !/^https?:\/\//i.test(urlInput)) {
    showToast("PDF link must start with http:// or https://");
    dom.notePdfUrl.focus();
    return;
  }

  dom.publishNoteBtn.disabled = true;
  dom.publishNoteBtn.textContent = file ? "Uploading PDF…" : "Sending to Students…";

  try {
    const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    let pdfUrl = urlInput || "";
    let pdfName = file ? file.name : urlInput ? "Attached PDF Link" : "";
    let pdfSize = file ? file.size : 0;

    if (file) {
      let uploaded = false;
      if (state.storage && navigator.onLine) {
        try {
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const storageRef = ref(state.storage, `studyNotes/${noteId}/${safeName}`);
          await uploadBytes(storageRef, file, { contentType: "application/pdf" });
          pdfUrl = await getDownloadURL(storageRef);
          uploaded = true;
        } catch (storageErr) {
          console.warn("Storage upload unavailable, checking inline PDF size:", storageErr);
        }
      }

      if (!uploaded) {
        if (file.size <= 700 * 1024) {
          pdfUrl = await readFileAsDataUrl(file);
        } else {
          throw new Error(
            navigator.onLine
              ? "Enable Firebase Storage for PDFs over 700 KB, or paste a PDF link."
              : "Offline mode: attach a PDF under 700 KB, write a note, or paste a PDF link."
          );
        }
      }
    }

    const noteDoc = {
      noteId,
      subject: state.noteSubject,
      semester: state.semester,
      title,
      body,
      pdfUrl,
      pdfName,
      pdfSize,
      audience: "students",
      teacherName: state.user?.displayName || state.user?.email || state.user?.phoneNumber || "Teacher",
      createdAtMs: Date.now()
    };

    const { queued } = await runFirestoreWrite(
      setDoc(doc(state.db, "studyNotes", noteId), {
        ...noteDoc,
        createdAt: serverTimestamp()
      })
    );

    if (queued) {
      state.studyNotes = [noteDoc, ...state.studyNotes.filter((n) => n.noteId !== noteId)];
      persistCachedJson(STORAGE_KEYS.notes, state.studyNotes);
      renderStudentNotes();
      renderTeacherNotesList();
    }

    dom.noteTitleInput.value = "";
    dom.noteBodyInput.value = "";
    dom.notePdfUrl.value = "";
    clearPendingPdf();
    showToast(queued ? "Saved offline — will send when back online" : "Note & PDF sent to students");
  } catch (err) {
    console.error("Failed to publish note:", err);
    showToast(err?.message || "Could not send note");
  } finally {
    dom.publishNoteBtn.disabled = false;
    dom.publishNoteBtn.textContent = "Send Note & PDF to Students";
  }
}

async function handleDeleteNoteClick(event) {
  const btn = event.target.closest(".note-delete-btn");
  if (!btn || !state.db) return;

  const noteId = btn.dataset.noteId;
  if (!noteId) return;

  btn.disabled = true;
  try {
    const { queued } = await runFirestoreWrite(deleteDoc(doc(state.db, "studyNotes", noteId)));
    if (queued) {
      state.studyNotes = state.studyNotes.filter((n) => n.noteId !== noteId);
      persistCachedJson(STORAGE_KEYS.notes, state.studyNotes);
      renderStudentNotes();
      renderTeacherNotesList();
    }
    showToast(queued ? "Removed offline — will sync when online" : "Note removed");
  } catch (err) {
    console.error("Delete note failed:", err);
    btn.disabled = false;
    showToast("Could not delete note");
  }
}

function handleAttendanceFilterClick(event) {
  const chip = event.target.closest(".chip");
  if (!chip) return;

  dom.attendanceSubjectChips.querySelectorAll(".chip").forEach((el) => el.classList.remove("active"));
  chip.classList.add("active");
  state.attendanceFilter = chip.dataset.filterSubject || "Principles of Management";
  renderRosterSheet();
  renderSubjectAttendance();
}

function getMarksForSubject(subject) {
  if (!state.marksBySubject[subject]) {
    state.marksBySubject[subject] = {};
  }
  return state.marksBySubject[subject];
}

function handleRosterListClick(event) {
  const subject = state.attendanceFilter;
  if (subject === "All") return;

  const markBtn = event.target.closest(".mark-btn");
  if (markBtn) {
    const studentId = markBtn.dataset.studentId;
    const status = markBtn.dataset.mark;
    if (!studentId || !status) return;

    const marks = getMarksForSubject(subject);
    marks[studentId] = marks[studentId] === status ? null : status;
    renderRosterSheet();
    return;
  }

  const editBtn = event.target.closest(".roster-edit-btn");
  if (editBtn) {
    const row = editBtn.closest(".roster-row");
    const input = row?.querySelector(".roster-name-input");
    if (input) {
      input.focus();
      input.select();
    }
    return;
  }

  const removeBtn = event.target.closest(".roster-remove-btn");
  if (removeBtn) {
    const studentId = removeBtn.dataset.studentId;
    const roster = getRosterForSubject(subject);
    if (roster.length <= 1) {
      showToast("Keep at least 1 student in roster");
      return;
    }
    const nextRoster = roster.filter((s) => s.id !== studentId);
    delete getMarksForSubject(subject)[studentId];
    saveRosterForSubject(subject, nextRoster);
    renderRosterSheet();
  }
}

function handleRosterNameChange(event) {
  const input = event.target.closest(".roster-name-input");
  if (!input) return;

  const subject = state.attendanceFilter;
  if (subject === "All") return;

  const studentId = input.dataset.studentId;
  const nextName = input.value.trim();
  const roster = getRosterForSubject(subject);
  const target = roster.find((s) => s.id === studentId);
  if (!target) return;

  target.name = nextName || `Student ${String(target.roll).padStart(2, "0")}`;
  input.value = target.name;
  saveRosterForSubject(subject, roster);
  showToast(`Saved: ${target.name}`);
}

function handleRosterNameKeydown(event) {
  if (event.key !== "Enter") return;
  const input = event.target.closest(".roster-name-input");
  if (!input) return;
  event.preventDefault();
  input.blur();
}

function handleLiveAttendanceListClick(event) {
  const editBtn = event.target.closest(".roster-edit-btn");
  if (!editBtn) return;
  const row = editBtn.closest(".attendance-row");
  const input = row?.querySelector(".roster-name-input");
  if (input) {
    input.focus();
    input.select();
  }
}

async function handleLiveAttendeeNameChange(event) {
  const input = event.target.closest(".roster-name-input");
  if (!input || !state.db) return;

  const docId = input.dataset.docId;
  const nextName = input.value.trim();
  if (!docId || !nextName) {
    renderLiveAttendance();
    return;
  }

  try {
    const { queued } = await runFirestoreWrite(
      setDoc(
        doc(state.db, "classes", "current", "acknowledgements", docId),
        { name: nextName },
        { merge: true }
      )
    );
    if (queued) {
      state.allAcknowledgedDocs = state.allAcknowledgedDocs.map((d) =>
        d.docId === docId ? { ...d, name: nextName } : d
      );
      persistCachedJson(STORAGE_KEYS.attendees, state.allAcknowledgedDocs);
      renderLiveAttendance();
    }
    showToast(queued ? `Saved offline: ${nextName}` : `Updated: ${nextName}`);
  } catch (err) {
    console.error("Failed to rename attendee:", err);
    showToast("Could not update student name");
  }
}

function markAllRoster(status) {
  const subject = state.attendanceFilter;
  if (subject === "All") return;

  const roster = getRosterForSubject(subject);
  const marks = getMarksForSubject(subject);
  for (const student of roster) {
    if (status) {
      marks[student.id] = status;
    } else {
      delete marks[student.id];
    }
  }
  renderRosterSheet();
}

function handleAddRosterStudent(event) {
  event.preventDefault();
  const subject = state.attendanceFilter;
  if (subject === "All") return;

  const roster = getRosterForSubject(subject);
  if (roster.length >= MAX_ROSTER_SIZE) {
    showToast(`Maximum ${MAX_ROSTER_SIZE} students per subject`);
    return;
  }

  const name = dom.addRosterName.value.trim();
  if (!name) {
    showToast("Enter student name");
    dom.addRosterName.focus();
    return;
  }

  const nextRoster = [
    ...roster,
    {
      id: `stu_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      roll: roster.length + 1,
      name
    }
  ];
  dom.addRosterName.value = "";
  saveRosterForSubject(subject, nextRoster);
  renderRosterSheet();
  showToast(`Added ${name} to ${subject}`);
}

async function handleSaveSubjectAttendance() {
  const subject = state.attendanceFilter;
  if (subject === "All" || !state.db) return;

  const roster = getRosterForSubject(subject);
  const marks = getMarksForSubject(subject);

  const presentStudents = [];
  const absentStudents = [];
  const nowMs = Date.now();

  for (const student of roster) {
    if (marks[student.id] === "present") {
      presentStudents.push({ name: student.name, roll: student.roll, timeMs: nowMs });
    } else if (marks[student.id] === "absent") {
      absentStudents.push({ name: student.name, roll: student.roll, timeMs: nowMs });
    }
  }

  if (presentStudents.length === 0 && absentStudents.length === 0) {
    showToast("Mark at least one student Present or Absent");
    return;
  }

  dom.saveAttendanceBtn.disabled = true;
  dom.saveAttendanceBtn.textContent = "Saving Attendance…";

  try {
    const recordId = `att_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const recordDoc = {
      sessionId: recordId,
      subject,
      semester: state.semester,
      note: "Roll Call",
      startedBy: state.user?.displayName || state.user?.email || state.user?.phoneNumber || "Teacher",
      startedAtMs: nowMs,
      endedAtMs: nowMs,
      seenCount: presentStudents.length,
      absentCount: absentStudents.length,
      attendees: presentStudents,
      absentStudents
    };
    const { queued } = await runFirestoreWrite(setDoc(doc(state.db, "classHistory", recordId), recordDoc));
    if (queued) {
      state.historyItems = [recordDoc, ...state.historyItems.filter((h) => h.sessionId !== recordId)];
      persistCachedJson(STORAGE_KEYS.history, state.historyItems);
      renderHistory(state.historyItems.slice(0, 4));
      renderSubjectAttendance();
    }

    showToast(
      queued
        ? `Saved offline (${subject}): ${presentStudents.length} Present, ${absentStudents.length} Absent`
        : `Saved ${subject}: ${presentStudents.length} Present, ${absentStudents.length} Absent`
    );
  } catch (err) {
    console.error("Failed to save subject attendance:", err);
    showToast("Could not save attendance");
  } finally {
    dom.saveAttendanceBtn.disabled = false;
    dom.saveAttendanceBtn.textContent = "Save Attendance";
  }
}

async function handleManualAttendance(event) {
  event.preventDefault();
  const current = state.currentClass;
  if (!current?.active || !current.sessionId || !state.db) return;

  const studentName = dom.manualStudentInput.value.trim();
  if (!studentName) {
    showToast("Enter a student name");
    dom.manualStudentInput.focus();
    return;
  }

  dom.manualAddBtn.disabled = true;

  try {
    const classRef = doc(state.db, "classes", "current");
    const manualId = `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const ackRef = doc(state.db, "classes", "current", "acknowledgements", manualId);
    const ackData = {
      sessionId: current.sessionId,
      uid: null,
      name: studentName,
      manual: true,
      acknowledgedAtMs: Date.now()
    };

    if (navigator.onLine) {
      await runTransaction(state.db, async (transaction) => {
        const classSnap = await transaction.get(classRef);
        if (!classSnap.exists() || !classSnap.data().active) return;

        const liveSessionId = classSnap.data().sessionId;
        if (liveSessionId !== current.sessionId) return;

        transaction.set(ackRef, {
          ...ackData,
          acknowledgedAt: serverTimestamp()
        });
        transaction.update(classRef, { seenCount: increment(1) });
      });
    } else {
      await runFirestoreWrite(setDoc(ackRef, { ...ackData, acknowledgedAt: serverTimestamp() }));
      await runFirestoreWrite(setDoc(classRef, { seenCount: increment(1) }, { merge: true }));
      state.allAcknowledgedDocs = [...state.allAcknowledgedDocs, { docId: manualId, ...ackData }];
      persistCachedJson(STORAGE_KEYS.attendees, state.allAcknowledgedDocs);
      state.currentClass = { ...current, seenCount: (current.seenCount || 0) + 1 };
      persistCachedJson(STORAGE_KEYS.currentClass, state.currentClass);
      renderLiveAttendance();
      renderViews();
    }

    dom.manualStudentInput.value = "";
    showToast(navigator.onLine ? `Marked ${studentName} present` : `Marked ${studentName} present offline`);
  } catch (err) {
    console.error("Manual attendance error:", err);
    showToast("Could not mark attendance");
  } finally {
    dom.manualAddBtn.disabled = false;
  }
}

function handleSubjectChipClick(event) {
  const chip = event.target.closest(".chip");
  if (!chip) return;

  dom.subjectChips.querySelectorAll(".chip").forEach((el) => el.classList.remove("active"));
  chip.classList.add("active");

  state.selectedSubject = chip.dataset.subject;
  const isCustom = state.selectedSubject === "Custom";
  dom.customSubjectWrap.classList.toggle("hidden", !isCustom);

  if (isCustom) {
    dom.customSubjectInput.focus();
  }
}

function handleRoomPresetClick(event) {
  const chip = event.target.closest(".preset-chip");
  if (!chip) return;
  const room = chip.dataset.room || "";
  const isAlreadySelected = dom.teacherNoteInput.value.trim() === room;
  dom.teacherNoteInput.value = isAlreadySelected ? "" : room;
  syncRoomPresets();
}

function syncRoomPresets() {
  const currentVal = dom.teacherNoteInput.value.trim();
  dom.roomPresets.querySelectorAll(".preset-chip").forEach((el) => {
    el.classList.toggle("active", Boolean(currentVal) && el.dataset.room === currentVal);
  });
}

async function handleStartClass(event) {
  event.preventDefault();

  let subject = state.selectedSubject;
  if (subject === "Custom") {
    subject = dom.customSubjectInput.value.trim();
    if (!subject) {
      showToast("Please enter a subject name");
      dom.customSubjectInput.focus();
      return;
    }
  }

  const note = dom.teacherNoteInput.value.trim();
  const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const startedAtMs = Date.now();

  dom.startClassBtn.disabled = true;
  dom.startClassBtn.textContent = "Notifying Students…";

  try {
    if (!state.db) throw new Error("Firestore not initialized");
    const payload = {
      active: true,
      sessionId,
      subject,
      semester: state.semester,
      note,
      startedBy: state.user?.displayName || state.user?.email || state.user?.phoneNumber || "Teacher",
      startedAtMs,
      seenCount: 0
    };
    const { queued } = await runFirestoreWrite(
      setDoc(doc(state.db, "classes", "current"), {
        ...payload,
        startedAt: serverTimestamp()
      })
    );
    if (queued) {
      persistCachedJson(STORAGE_KEYS.currentClass, payload);
      handleClassStateUpdate(payload);
    }
    if (navigator.onLine) {
      await dispatchFcmNotification(payload);
    }

    resetEndConfirm();
    showToast(queued ? `Class started offline (${subject}) — will notify when online` : `Students notified for ${subject}`);
  } catch (err) {
    console.error("Failed to start class:", err);
    showToast("Could not start class. Try again.");
  } finally {
    dom.startClassBtn.disabled = false;
    dom.startClassBtn.textContent = "Enter Class & Notify Students";
  }
}

function resetEndConfirm() {
  clearTimeout(state.endConfirmTimer);
  state.isConfirmingEnd = false;
  dom.endClassBtn.classList.remove("confirming");
  dom.endClassBtn.textContent = "End Class";
}

async function handleEndClass() {
  // Two-tap guard to prevent accidental ends
  if (!state.isConfirmingEnd) {
    state.isConfirmingEnd = true;
    dom.endClassBtn.classList.add("confirming");
    dom.endClassBtn.textContent = "Tap Again to End Class";
    state.endConfirmTimer = setTimeout(resetEndConfirm, 3500);
    return;
  }

  resetEndConfirm();
  dom.endClassBtn.disabled = true;
  dom.endClassBtn.textContent = "Ending Class…";

  try {
    if (!state.db) throw new Error("Firestore not initialized");

    const endedAtMs = Date.now();
    const activeSnapshot = state.currentClass;

    const { queued } = await runFirestoreWrite(
      setDoc(
        doc(state.db, "classes", "current"),
        {
          active: false,
          endedAt: serverTimestamp()
        },
        { merge: true }
      )
    );

    if (activeSnapshot?.sessionId) {
      const historyDoc = {
        sessionId: activeSnapshot.sessionId,
        subject: activeSnapshot.subject || "Class",
        semester: activeSnapshot.semester || state.semester,
        note: activeSnapshot.note || "",
        startedBy: activeSnapshot.startedBy || "Teacher",
        startedAtMs: getStartedMs(activeSnapshot),
        endedAtMs,
        seenCount: Math.max(activeSnapshot.seenCount || 0, state.liveAttendees.length),
        attendees: state.liveAttendees.map((a) => ({
          name: a.name || "Student",
          timeMs: a.acknowledgedAtMs || endedAtMs
        }))
      };
      await runFirestoreWrite(setDoc(doc(state.db, "classHistory", activeSnapshot.sessionId), historyDoc));
      if (queued) {
        state.historyItems = [historyDoc, ...state.historyItems.filter((h) => h.sessionId !== historyDoc.sessionId)];
        persistCachedJson(STORAGE_KEYS.history, state.historyItems);
        renderHistory(state.historyItems.slice(0, 4));
        renderSubjectAttendance();
      }
    }

    if (queued) {
      persistCachedJson(STORAGE_KEYS.currentClass, { active: false });
      handleClassStateUpdate(null);
    }

    dom.teacherNoteInput.value = "";
    syncRoomPresets();
    showToast(queued ? "Class ended offline — will sync when online" : "Class ended");
  } catch (err) {
    console.error("Failed to end class:", err);
    showToast("Could not end class. Try again.");
  } finally {
    dom.endClassBtn.disabled = false;
    dom.endClassBtn.textContent = "End Class";
  }
}

async function handleAcknowledgeClass() {
  const current = state.currentClass;
  if (!current?.active || !current.sessionId) return;

  if (localStorage.getItem(STORAGE_KEYS.ackedSession) === current.sessionId) {
    return;
  }

  dom.ackBtn.disabled = true;

  try {
    if (!state.db) throw new Error("Firestore not initialized");
    const classRef = doc(state.db, "classes", "current");
    const ackId = state.user?.uid || state.deviceId;
    const ackRef = doc(state.db, "classes", "current", "acknowledgements", ackId);
    const ackData = {
      sessionId: current.sessionId,
      uid: state.user?.uid || null,
      name: state.user?.displayName || state.user?.email || state.user?.phoneNumber || "Student",
      email: state.user?.email || "",
      acknowledgedAtMs: Date.now()
    };

    if (navigator.onLine) {
      await runTransaction(state.db, async (transaction) => {
        const classSnap = await transaction.get(classRef);
        if (!classSnap.exists() || !classSnap.data().active) return;

        const liveSessionId = classSnap.data().sessionId;
        if (liveSessionId !== current.sessionId) return;

        const ackSnap = await transaction.get(ackRef);
        if (ackSnap.exists() && ackSnap.data().sessionId === liveSessionId) {
          return;
        }

        transaction.set(ackRef, {
          ...ackData,
          acknowledgedAt: serverTimestamp()
        });
        transaction.update(classRef, { seenCount: increment(1) });
      });
    } else {
      await runFirestoreWrite(setDoc(ackRef, { ...ackData, acknowledgedAt: serverTimestamp() }));
      await runFirestoreWrite(setDoc(classRef, { seenCount: increment(1) }, { merge: true }));
      state.currentClass = { ...current, seenCount: (current.seenCount || 0) + 1 };
      persistCachedJson(STORAGE_KEYS.currentClass, state.currentClass);
      renderViews();
    }

    localStorage.setItem(STORAGE_KEYS.ackedSession, current.sessionId);
    renderAckButton(current.sessionId);
    showToast(navigator.onLine ? "Marked as On My Way" : "Marked offline — will sync when online");
  } catch (err) {
    console.error("Failed to acknowledge class:", err);
    dom.ackBtn.disabled = false;
    showToast("Could not update status. Try again.");
  }
}

/* --------------------------------------------------------------------------
   8. State Synchronization & Rendering
   -------------------------------------------------------------------------- */
function handleClassStateUpdate(data) {
  const prev = state.currentClass;
  const isNewActiveSession =
    Boolean(data?.active) &&
    data.sessionId &&
    (!prev?.active || prev.sessionId !== data.sessionId);

  state.currentClass = data && data.active ? data : null;
  if (!state.currentClass) {
    resetEndConfirm();
  }
  renderViews();

  if (isNewActiveSession && state.hasInitializedSnapshot && state.role === "student") {
    showBrowserNotification(data);
    showToast(`Class started: ${data.subject}`);
  }

  state.hasInitializedSnapshot = true;
}

function setSemester(nextSem, { persist = true } = {}) {
  state.semester = nextSem || "3rd Semester";
  if (persist) {
    localStorage.setItem(STORAGE_KEYS.semester, state.semester);
  }
  dom.userSemBadge.textContent = state.semester.replace("Semester", "Sem");
  if (dom.teacherSemSelect) {
    dom.teacherSemSelect.value = state.semester;
  }
}

async function handleTeacherSemesterChange() {
  const nextSem = dom.teacherSemSelect.value || "3rd Semester";
  setSemester(nextSem, { persist: true });

  if (state.db && state.user?.uid) {
    try {
      await setDoc(
        doc(state.db, "users", state.user.uid),
        { semester: nextSem },
        { merge: true }
      );
    } catch (err) {
      console.warn("Could not save semester:", err);
    }
  }
  showToast(`Semester changed to ${nextSem}`);
}

function setRole(nextRole, { persist = true } = {}) {
  state.role = nextRole === "teacher" ? "teacher" : "student";

  if (persist) {
    localStorage.setItem(STORAGE_KEYS.role, state.role);
  }

  const isStudent = state.role === "student";
  dom.roleStudentBtn.classList.toggle("active", isStudent);
  dom.roleStudentBtn.setAttribute("aria-selected", String(isStudent));
  dom.roleTeacherBtn.classList.toggle("active", !isStudent);
  dom.roleTeacherBtn.setAttribute("aria-selected", String(!isStudent));

  dom.studentView.classList.toggle("hidden", !isStudent);
  dom.teacherView.classList.toggle("hidden", isStudent);

  renderViews();
}

function renderViews() {
  const activeClass = state.currentClass;

  // Student View
  if (!activeClass) {
    dom.studentIdleCard.classList.remove("hidden");
    dom.studentLiveCard.classList.add("hidden");
  } else {
    dom.studentIdleCard.classList.add("hidden");
    dom.studentLiveCard.classList.remove("hidden");

    dom.studentSubject.textContent = activeClass.subject || "Class";

    const hasSem = Boolean(activeClass.semester);
    dom.studentSemPill.classList.toggle("hidden", !hasSem);
    dom.studentSemPill.textContent = hasSem ? activeClass.semester : "";

    const hasTeacher = Boolean(activeClass.startedBy);
    dom.studentTeacherName.classList.toggle("hidden", !hasTeacher);
    dom.studentTeacherName.textContent = hasTeacher ? `Started by ${activeClass.startedBy}` : "";

    const hasNote = Boolean(activeClass.note && activeClass.note.trim());
    dom.studentNoteWrap.classList.toggle("hidden", !hasNote);
    dom.studentNote.textContent = hasNote ? activeClass.note : "";

    const startedMs = getStartedMs(activeClass);
    dom.studentStartTime.textContent = formatClockTime(startedMs);
    dom.studentSeenCount.textContent = String(activeClass.seenCount || 0);
    renderAckButton(activeClass.sessionId);
  }

  // Teacher View
  if (!activeClass) {
    dom.teacherSetupCard.classList.remove("hidden");
    dom.teacherLiveCard.classList.add("hidden");
    state.lastSeenCount = 0;
  } else {
    dom.teacherSetupCard.classList.add("hidden");
    dom.teacherLiveCard.classList.remove("hidden");

    dom.teacherLiveSubject.textContent = activeClass.subject || "Class";
    const hasTeacherSem = Boolean(activeClass.semester);
    dom.teacherLiveSem.classList.toggle("hidden", !hasTeacherSem);
    dom.teacherLiveSem.textContent = hasTeacherSem ? activeClass.semester : "";
    const hasNote = Boolean(activeClass.note && activeClass.note.trim());
    dom.teacherLiveNote.classList.toggle("hidden", !hasNote);
    dom.teacherLiveNote.textContent = hasNote ? activeClass.note : "";

    const startedMs = getStartedMs(activeClass);
    dom.teacherStartTime.textContent = formatClockTime(startedMs);

    const nextCount = activeClass.seenCount || 0;
    dom.teacherSeenCount.textContent = String(nextCount);
    if (nextCount > state.lastSeenCount) {
      dom.teacherSeenCount.classList.remove("bump");
      void dom.teacherSeenCount.offsetWidth;
      dom.teacherSeenCount.classList.add("bump");
      setTimeout(() => dom.teacherSeenCount.classList.remove("bump"), 220);
    }
    state.lastSeenCount = nextCount;
  }

  updateElapsedLabels();
  renderLiveAttendance();
}

function renderLiveAttendance() {
  const activeSessionId = state.currentClass?.sessionId;
  if (!activeSessionId) {
    state.liveAttendees = [];
    dom.teacherPresentPill.textContent = "0 Present";
    dom.teacherAttendanceList.replaceChildren();
    dom.teacherAttendanceEmpty.classList.remove("hidden");
    return;
  }

  const attendees = state.allAcknowledgedDocs
    .filter((a) => a.sessionId === activeSessionId)
    .sort((a, b) => (b.acknowledgedAtMs || 0) - (a.acknowledgedAtMs || 0));

  state.liveAttendees = attendees;
  dom.teacherPresentPill.textContent = `${attendees.length} Present`;
  dom.teacherAttendanceEmpty.classList.toggle("hidden", attendees.length > 0);

  const fragment = document.createDocumentFragment();
  for (const item of attendees) {
    const row = document.createElement("div");
    row.className = "attendance-row";

    const left = document.createElement("div");
    left.className = "attendance-student";

    const check = document.createElement("span");
    check.className = "attendance-check";
    check.textContent = "✓";

    const nameInput = document.createElement("input");
    nameInput.className = "roster-name-input";
    nameInput.type = "text";
    nameInput.maxLength = 50;
    nameInput.value = item.name || item.email || "Student";
    nameInput.dataset.docId = item.docId || "";
    nameInput.setAttribute("aria-label", "Edit student name");

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "roster-edit-btn";
    editBtn.title = "Edit student name";
    editBtn.setAttribute("aria-label", `Edit ${nameInput.value}`);
    editBtn.textContent = "✎";

    left.append(check, nameInput, editBtn);

    const timeEl = document.createElement("span");
    timeEl.className = "attendance-time";
    const timeMs =
      item.acknowledgedAt && typeof item.acknowledgedAt.toMillis === "function"
        ? item.acknowledgedAt.toMillis()
        : item.acknowledgedAtMs || Date.now();
    timeEl.textContent = formatClockTime(timeMs);

    row.append(left, timeEl);
    fragment.appendChild(row);
  }

  dom.teacherAttendanceList.replaceChildren(fragment);
}

function renderRosterSheet() {
  const subject = state.attendanceFilter;
  const isAll = subject === "All";
  dom.rosterSheetSection.classList.toggle("hidden", isAll);
  if (isAll) return;

  const roster = getRosterForSubject(subject);
  const marks = getMarksForSubject(subject);

  dom.rosterSubjectTitle.textContent = `${subject} · Roll Call`;
  dom.rosterCountBadge.textContent = `${roster.length} / ${MAX_ROSTER_SIZE} Students`;

  let presentCount = 0;
  let absentCount = 0;
  for (const s of roster) {
    if (marks[s.id] === "present") presentCount++;
    else if (marks[s.id] === "absent") absentCount++;
  }
  const unmarkedCount = Math.max(0, roster.length - presentCount - absentCount);

  dom.rosterPresentCount.textContent = String(presentCount);
  dom.rosterAbsentCount.textContent = String(absentCount);
  dom.rosterUnmarkedCount.textContent = String(unmarkedCount);

  const atMax = roster.length >= MAX_ROSTER_SIZE;
  dom.addRosterName.disabled = atMax;
  dom.addRosterBtn.disabled = atMax;
  dom.addRosterName.placeholder = atMax
    ? `Limit reached (${MAX_ROSTER_SIZE} max)`
    : `Add student (${roster.length}/${MAX_ROSTER_SIZE})…`;

  const fragment = document.createDocumentFragment();
  roster.forEach((student, idx) => {
    const row = document.createElement("div");
    row.className = "roster-row";

    const identity = document.createElement("div");
    identity.className = "roster-identity";

    const rollBadge = document.createElement("span");
    rollBadge.className = "roster-roll";
    rollBadge.textContent = String(idx + 1).padStart(2, "0");

    const nameInput = document.createElement("input");
    nameInput.className = "roster-name-input";
    nameInput.type = "text";
    nameInput.maxLength = 45;
    nameInput.value = student.name;
    nameInput.dataset.studentId = student.id;
    nameInput.setAttribute("aria-label", `Student ${idx + 1} name`);

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "roster-edit-btn";
    editBtn.title = "Edit student name";
    editBtn.setAttribute("aria-label", `Edit ${student.name}`);
    editBtn.textContent = "✎";

    identity.append(rollBadge, nameInput, editBtn);

    const actions = document.createElement("div");
    actions.className = "mark-group";

    const status = marks[student.id];

    const presentBtn = document.createElement("button");
    presentBtn.type = "button";
    presentBtn.className = `mark-btn present${status === "present" ? " active" : ""}`;
    presentBtn.dataset.studentId = student.id;
    presentBtn.dataset.mark = "present";
    presentBtn.textContent = "Present";

    const absentBtn = document.createElement("button");
    absentBtn.type = "button";
    absentBtn.className = `mark-btn absent${status === "absent" ? " active" : ""}`;
    absentBtn.dataset.studentId = student.id;
    absentBtn.dataset.mark = "absent";
    absentBtn.textContent = "Absent";

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "roster-remove-btn";
    removeBtn.dataset.studentId = student.id;
    removeBtn.title = "Remove student";
    removeBtn.setAttribute("aria-label", `Remove ${student.name}`);
    removeBtn.textContent = "×";

    actions.append(presentBtn, absentBtn, removeBtn);
    row.append(identity, actions);
    fragment.appendChild(row);
  });

  dom.rosterList.replaceChildren(fragment);
}

function renderSubjectAttendance() {
  const filter = state.attendanceFilter;
  const filtered = state.historyItems.filter((item) =>
    filter === "All" ? true : item.subject === filter
  );

  let totalPresent = 0;
  for (const item of filtered) {
    const count = Array.isArray(item.attendees) ? item.attendees.length : item.seenCount || 0;
    totalPresent += count;
  }

  dom.attTotalSessions.textContent = String(filtered.length);
  dom.attTotalPresent.textContent = String(totalPresent);
  dom.subjectAttendanceEmpty.classList.toggle("hidden", filtered.length > 0);

  if (filtered.length === 0) {
    dom.subjectAttendanceList.replaceChildren();
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const item of filtered) {
    const card = document.createElement("div");
    card.className = "subject-att-card";

    const top = document.createElement("div");
    top.className = "subject-att-top";

    const main = document.createElement("div");
    main.className = "history-main";

    const subj = document.createElement("span");
    subj.className = "history-subject";
    subj.textContent = item.subject || "Class";

    const meta = document.createElement("span");
    meta.className = "history-meta";
    const dt = formatDateTime(item.startedAtMs || item.endedAtMs || Date.now());
    const parts = [item.semester, item.note, dt].filter(Boolean);
    meta.textContent = parts.join(" · ");

    main.append(subj, meta);

    const attendees = Array.isArray(item.attendees) ? item.attendees : [];
    const absentStudents = Array.isArray(item.absentStudents) ? item.absentStudents : [];
    const presentCount = attendees.length || item.seenCount || 0;
    const absentCount = absentStudents.length || item.absentCount || 0;

    const pillsWrap = document.createElement("div");
    pillsWrap.className = "record-pills";

    const pill = document.createElement("span");
    pill.className = "present-pill";
    pill.textContent = `${presentCount} Present`;
    pillsWrap.appendChild(pill);

    if (absentCount > 0) {
      const absentPill = document.createElement("span");
      absentPill.className = "absent-pill";
      absentPill.textContent = `${absentCount} Absent`;
      pillsWrap.appendChild(absentPill);
    }

    top.append(main, pillsWrap);
    card.appendChild(top);

    if (attendees.length > 0) {
      const namesWrap = document.createElement("div");
      namesWrap.className = "subject-att-names";
      for (const att of attendees) {
        const tag = document.createElement("span");
        tag.className = "attendee-tag";
        tag.textContent = `✓ ${att.name || "Student"}`;
        namesWrap.appendChild(tag);
      }
      card.appendChild(namesWrap);
    }

    fragment.appendChild(card);
  }

  dom.subjectAttendanceList.replaceChildren(fragment);
}

function buildPdfLinkElement(item) {
  const link = document.createElement("a");
  link.className = "pdf-link-btn";
  link.href = item.pdfUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  if (item.pdfUrl.startsWith("data:") && item.pdfName) {
    link.download = item.pdfName;
  }

  const left = document.createElement("span");
  left.className = "pdf-link-left";

  const icon = document.createElement("span");
  icon.textContent = "📄";

  const nameEl = document.createElement("span");
  nameEl.className = "pdf-link-name";
  const sizeLabel = item.pdfSize ? ` (${formatFileSize(item.pdfSize)})` : "";
  nameEl.textContent = `${item.pdfName || "Class PDF"}${sizeLabel}`;

  left.append(icon, nameEl);

  const action = document.createElement("span");
  action.className = "pdf-link-action";
  action.textContent = "Open PDF";

  link.append(left, action);
  return link;
}

function renderStudentNotes() {
  const filter = state.studentNotesFilter;
  const filtered = state.studyNotes.filter((item) =>
    filter === "All" ? true : item.subject === filter
  );

  dom.studentNotesCount.textContent = String(filtered.length);
  dom.studentNotesEmpty.classList.toggle("hidden", filtered.length > 0);

  if (filtered.length === 0) {
    dom.studentNotesList.replaceChildren();
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const item of filtered) {
    const card = document.createElement("div");
    card.className = "note-item-card";

    const top = document.createElement("div");
    top.className = "note-item-top";

    const pill = document.createElement("span");
    pill.className = "note-subject-pill";
    pill.textContent = item.semester ? `${item.subject || "General"} · ${item.semester}` : item.subject || "General";

    const meta = document.createElement("span");
    meta.className = "note-item-meta";
    meta.textContent = formatDateTime(item.createdAtMs || Date.now());

    top.append(pill, meta);
    card.appendChild(top);

    const titleEl = document.createElement("h3");
    titleEl.className = "note-item-title";
    titleEl.textContent = item.title || "Note";
    card.appendChild(titleEl);

    if (item.body) {
      const bodyEl = document.createElement("p");
      bodyEl.className = "note-item-body";
      bodyEl.textContent = item.body;
      card.appendChild(bodyEl);
    }

    if (item.pdfUrl) {
      card.appendChild(buildPdfLinkElement(item));
    }

    if (item.teacherName) {
      const authorEl = document.createElement("span");
      authorEl.className = "note-item-meta";
      authorEl.textContent = `Shared by ${item.teacherName}`;
      card.appendChild(authorEl);
    }

    fragment.appendChild(card);
  }

  dom.studentNotesList.replaceChildren(fragment);
}

function renderTeacherNotesList() {
  const items = state.studyNotes;
  dom.teacherNotesEmpty.classList.toggle("hidden", items.length > 0);

  if (items.length === 0) {
    dom.teacherNotesList.replaceChildren();
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const item of items) {
    const card = document.createElement("div");
    card.className = "note-item-card";

    const top = document.createElement("div");
    top.className = "note-item-top";

    const pill = document.createElement("span");
    pill.className = "note-subject-pill";
    pill.textContent = item.semester ? `${item.subject || "General"} · ${item.semester}` : item.subject || "General";

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "roster-remove-btn note-delete-btn";
    delBtn.dataset.noteId = item.noteId;
    delBtn.title = "Delete note";
    delBtn.setAttribute("aria-label", `Delete ${item.title || "note"}`);
    delBtn.textContent = "×";

    top.append(pill, delBtn);
    card.appendChild(top);

    const titleEl = document.createElement("h3");
    titleEl.className = "note-item-title";
    titleEl.textContent = item.title || "Note";
    card.appendChild(titleEl);

    const meta = document.createElement("span");
    meta.className = "note-item-meta";
    const pdfInfo = item.pdfName ? ` · 📄 ${item.pdfName}` : "";
    meta.textContent = `${formatDateTime(item.createdAtMs || Date.now())}${pdfInfo}`;
    card.appendChild(meta);

    fragment.appendChild(card);
  }

  dom.teacherNotesList.replaceChildren(fragment);
}

function renderHistory(items) {
  if (!items || items.length === 0) {
    dom.historySection.classList.add("hidden");
    dom.historyList.replaceChildren();
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const item of items) {
    const row = document.createElement("div");
    row.className = "history-item";

    const main = document.createElement("div");
    main.className = "history-main";

    const subjectEl = document.createElement("span");
    subjectEl.className = "history-subject";
    subjectEl.textContent = item.subject || "Class";

    const metaEl = document.createElement("span");
    metaEl.className = "history-meta";
    const timeStr = formatClockTime(item.startedAtMs || item.endedAtMs || Date.now());
    metaEl.textContent = [item.semester, item.note, timeStr].filter(Boolean).join(" · ");

    main.append(subjectEl, metaEl);

    const badge = document.createElement("span");
    badge.className = "history-seen";
    badge.textContent = `${item.seenCount || 0} seen`;

    row.append(main, badge);
    fragment.appendChild(row);
  }

  dom.historyList.replaceChildren(fragment);
  dom.historySection.classList.remove("hidden");
}

function renderAckButton(sessionId) {
  const isAcked = localStorage.getItem(STORAGE_KEYS.ackedSession) === sessionId;
  dom.ackBtn.disabled = isAcked;
  dom.ackBtn.classList.toggle("confirmed", isAcked);
  dom.ackBtn.textContent = isAcked ? "✓ On My Way — Seen" : "On My Way / Seen";
}

function updateElapsedLabels() {
  if (!state.currentClass) return;
  const elapsed = formatElapsed(getStartedMs(state.currentClass));
  dom.studentElapsed.textContent = elapsed;
  dom.teacherElapsed.textContent = elapsed;
}

/* --------------------------------------------------------------------------
   9. Utilities & PWA Install Prompt
   -------------------------------------------------------------------------- */
function getStartedMs(classData) {
  if (classData.startedAt && typeof classData.startedAt.toMillis === "function") {
    return classData.startedAt.toMillis();
  }
  return classData.startedAtMs || Date.now();
}

function formatClockTime(ms) {
  return new Date(ms).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit"
  });
}

function formatDateTime(ms) {
  return new Date(ms).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function formatFileSize(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatElapsed(ms) {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 45) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m ago` : `${hrs}h ago`;
}

async function handleInstallPrompt() {
  if (!state.deferredInstallPrompt) return;
  state.deferredInstallPrompt.prompt();
  const { outcome } = await state.deferredInstallPrompt.userChoice;
  if (outcome === "accepted") {
    dom.installAppBtn.classList.add("hidden");
  }
  state.deferredInstallPrompt = null;
}

function showToast(message) {
  if (!message) return;
  clearTimeout(state.toastTimer);
  dom.toast.textContent = message;
  dom.toast.classList.remove("hidden");
  state.toastTimer = setTimeout(() => {
    dom.toast.classList.add("hidden");
  }, 2800);
}

init();
