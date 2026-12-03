// PlaceMe — Core Application Logic
// Handles Voice I/O (Web Speech API + TTS), State, and Webhooks

(function () {
  'use strict';

  // Config reference
  const cfg = window.PLACEME_CONFIG || {};

  // Global Session State
  const state = {
    sessionId: null,
    candidateName: '',
    targetRole: '',
    turnCount: 0,
    currentQuestionIndex: 0,
    totalQuestions: 5,
    lastQuestion: '',
    transcript: [],
    selectedPdfFile: null,
    isListening: false,
    isSpeaking: false,
    isThinking: false,
    recognition: null,
    synth: window.speechSynthesis || null,
    currentUtterance: null
  };

  // DOM Elements
  const DOM = {
    // Stepper
    navInput: document.getElementById('step-nav-input'),
    navInterview: document.getElementById('step-nav-interview'),
    navReport: document.getElementById('step-nav-report'),

    // Views
    viewInput: document.getElementById('view-input'),
    viewInterview: document.getElementById('view-interview'),
    viewReport: document.getElementById('view-report'),

    // Settings
    btnConfigToggle: document.getElementById('btn-config-toggle'),
    settingsPanel: document.getElementById('settings-panel'),
    btnPresetLocal: document.getElementById('btn-preset-local'),
    btnPresetPublic: document.getElementById('btn-preset-public'),
    cfgPrepare: document.getElementById('cfg-prepare'),
    cfgTurn: document.getElementById('cfg-turn'),
    cfgEvaluate: document.getElementById('cfg-evaluate'),
    btnSaveCfg: document.getElementById('btn-save-cfg'),
    btnResetCfg: document.getElementById('btn-reset-cfg'),

    // Stage 0 Input
    formSetup: document.getElementById('form-setup'),
    btnDemoMode: document.getElementById('btn-demo-mode'),
    inputName: document.getElementById('input-name'),
    inputRole: document.getElementById('input-role'),
    inputResumeText: document.getElementById('input-resume-text'),
    inputResumeFile: document.getElementById('input-resume-file'),
    tabBtnFile: document.getElementById('tab-btn-file'),
    tabBtnText: document.getElementById('tab-btn-text'),
    panelFileUpload: document.getElementById('panel-file-upload'),
    panelTextPaste: document.getElementById('panel-text-paste'),
    dropzoneClickArea: document.getElementById('dropzone-click-area'),
    fileSelectedName: document.getElementById('file-selected-name'),
    setupError: document.getElementById('setup-error'),
    btnStartInterview: document.getElementById('btn-start-interview'),

    // Stage 2 Interview Room
    dispCandidateName: document.getElementById('disp-candidate-name'),
    dispCandidateRole: document.getElementById('disp-candidate-role'),
    dispSessionId: document.getElementById('disp-session-id'),
    dispTurnCounter: document.getElementById('disp-turn-counter'),
    progressBar: document.getElementById('progress-bar'),
    btnFinishEarly: document.getElementById('btn-finish-early'),
    avatarVisualizer: document.getElementById('avatar-visualizer'),
    interviewerStatus: document.getElementById('interviewer-status'),
    statusText: document.getElementById('status-text'),
    currentQuestionText: document.getElementById('current-question-text'),
    btnReplayTts: document.getElementById('btn-replay-tts'),
    btnMicToggle: document.getElementById('btn-mic-toggle'),
    micLabel: document.getElementById('mic-label'),
    formTurnText: document.getElementById('form-turn-text'),
    inputTurnText: document.getElementById('input-turn-text'),
    btnSendAnswer: document.getElementById('btn-send-answer'),
    transcriptFeed: document.getElementById('transcript-feed'),
    transcriptCount: document.getElementById('transcript-count'),

    // Stage 4 Report
    repCandidateName: document.getElementById('rep-candidate-name'),
    repCandidateRole: document.getElementById('rep-candidate-role'),
    repDate: document.getElementById('rep-date'),
    repOverallScore: document.getElementById('rep-overall-score'),
    repGradeBadge: document.getElementById('rep-grade-badge'),
    rubricTableBody: document.getElementById('rubric-table-body'),
    repTableTotal: document.getElementById('rep-table-total'),
    supportingEvidenceGrid: document.getElementById('supporting-evidence-grid'),
    improvementsList: document.getElementById('improvements-list'),
    btnDownloadPdf: document.getElementById('btn-download-pdf'),
    btnNewInterview: document.getElementById('btn-new-interview')
  };

  // --- Initialize Speech Recognition ---
  function initSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn('Web Speech API is not supported in this browser. Falling back to keyboard input.');
      DOM.micLabel.textContent = 'Mic Unsupported (Use Typing)';
      DOM.btnMicToggle.disabled = true;
      return;
    }

    try {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = 'en-US';

      rec.onstart = () => {
        state.isListening = true;
        setInterviewerStatus('listening', 'Listening to you...');
        DOM.btnMicToggle.classList.add('mic-on');
        DOM.micLabel.textContent = 'Listening... Click to Send';
      };

      rec.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        if (transcript && transcript.trim()) {
          DOM.inputTurnText.value = transcript.trim();
          handleStudentSubmitAnswer(transcript.trim());
        }
      };

      rec.onerror = (err) => {
        console.warn('Speech recognition error:', err);
        stopListening();
        setInterviewerStatus('idle', 'Ready');
      };

      rec.onend = () => {
        stopListening();
      };

      state.recognition = rec;
    } catch (e) {
      console.error('Error initializing speech recognition:', e);
    }
  }

  function startListening() {
    if (!state.recognition || state.isThinking || state.isSpeaking) return;
    try {
      // Cancel any ongoing TTS before listening
      if (state.synth && state.synth.speaking) {
        state.synth.cancel();
      }
      state.recognition.start();
    } catch (e) {
      console.warn('Speech recognition already started or unavailable:', e);
    }
  }

  function stopListening() {
    state.isListening = false;
    DOM.btnMicToggle.classList.remove('mic-on');
    DOM.micLabel.textContent = 'Click to Speak';
    if (state.recognition) {
      try { state.recognition.stop(); } catch (e) {}
    }
  }

  // --- Text-to-Speech (TTS) with ElevenLabs + Native Fallback ---
  async function speakMessage(text, onComplete) {
    if (!text) {
      if (onComplete) onComplete();
      return;
    }

    // Stop existing speech or audio
    if (state.synth) state.synth.cancel();
    if (state.currentAudio) {
      try { state.currentAudio.pause(); } catch(e) {}
      state.currentAudio = null;
    }

    // Attempt to synthesize speech via ElevenLabs in n8n
    const ttsUrl = (DOM.cfgPrepare ? DOM.cfgPrepare.value.replace(/\/placeme\/prepare$/, '/placeme/tts') : '') || cfg.ttsUrl;

    try {
      setInterviewerStatus('thinking', 'Synthesizing ElevenLabs Voice...');
      const response = await fetch(ttsUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': '1'
        },
        body: JSON.stringify({ text: text })
      });

      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        if (data.has_audio && data.audio_base64) {
          playAudioBase64(data.audio_base64, onComplete);
          return;
        }
      }
    } catch (err) {
      console.warn('ElevenLabs TTS unavailable, falling back to browser speech synthesis:', err);
    }

    // Fallback: Browser Web SpeechSynthesis
    fallbackBrowserSpeak(text, onComplete);
  }

  function playAudioBase64(base64Uri, onComplete) {
    const audio = new Audio(base64Uri);
    state.currentAudio = audio;

    audio.onplay = () => {
      state.isSpeaking = true;
      setInterviewerStatus('speaking', 'PlaceMe Speaking (ElevenLabs AI)...');
    };

    audio.onended = () => {
      state.isSpeaking = false;
      state.currentAudio = null;
      setInterviewerStatus('idle', 'Your Turn to Answer');
      if (onComplete) onComplete();
    };

    audio.onerror = (e) => {
      console.warn('ElevenLabs audio error, falling back:', e);
      state.isSpeaking = false;
      state.currentAudio = null;
      setInterviewerStatus('idle', 'Your Turn to Answer');
      if (onComplete) onComplete();
    };

    audio.play().catch(e => {
      console.warn('Audio play error / autoplay restriction:', e);
      state.isSpeaking = false;
      state.currentAudio = null;
      setInterviewerStatus('idle', 'Your Turn to Answer');
      if (onComplete) onComplete();
    });
  }

  function fallbackBrowserSpeak(text, onComplete) {
    if (!state.synth) {
      if (onComplete) onComplete();
      return;
    }

    state.synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.lang = 'en-US';

    const voices = state.synth.getVoices();
    const naturalVoice = voices.find(v => (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha')) && v.lang.startsWith('en')) || voices[0];
    if (naturalVoice) utterance.voice = naturalVoice;

    utterance.onstart = () => {
      state.isSpeaking = true;
      setInterviewerStatus('speaking', 'PlaceMe Speaking (Browser Voice)...');
    };

    utterance.onend = () => {
      state.isSpeaking = false;
      setInterviewerStatus('idle', 'Your Turn to Answer');
      if (onComplete) onComplete();
    };

    utterance.onerror = (e) => {
      console.warn('TTS error:', e);
      state.isSpeaking = false;
      setInterviewerStatus('idle', 'Your Turn to Answer');
      if (onComplete) onComplete();
    };

    state.currentUtterance = utterance;
    state.synth.speak(utterance);
  }

  // --- Status Pill & Avatar Animation Updates ---
  function setInterviewerStatus(mode, text) {
    DOM.avatarVisualizer.className = 'avatar-ring ' + mode;
    DOM.interviewerStatus.className = 'status-pill status-' + mode;
    DOM.statusText.textContent = text;
  }

  // --- Navigation & View Switching ---
  function navigateTo(step) {
    DOM.viewInput.classList.remove('active');
    DOM.viewInterview.classList.remove('active');
    DOM.viewReport.classList.remove('active');

    DOM.navInput.classList.remove('active', 'completed');
    DOM.navInterview.classList.remove('active', 'completed');
    DOM.navReport.classList.remove('active', 'completed');

    if (step === 'input') {
      DOM.viewInput.classList.add('active');
      DOM.navInput.classList.add('active');
    } else if (step === 'interview') {
      DOM.viewInterview.classList.add('active');
      DOM.navInput.classList.add('completed');
      DOM.navInterview.classList.add('active');
    } else if (step === 'report') {
      DOM.viewReport.classList.add('active');
      DOM.navInput.classList.add('completed');
      DOM.navInterview.classList.add('completed');
      DOM.navReport.classList.add('active');
    }
  }

  // --- Transcript Rendering ---
  function appendChatBubble(speaker, text) {
    const bubble = document.createElement('div');
    const isInterviewer = (speaker === 'INTERVIEWER');
    bubble.className = `chat-bubble ${isInterviewer ? 'interviewer' : 'student'}`;

    const meta = document.createElement('div');
    meta.className = 'bubble-meta';
    meta.textContent = isInterviewer ? 'PlaceMe Interviewer' : state.candidateName || 'Candidate';

    const body = document.createElement('div');
    body.className = 'bubble-text';
    body.textContent = text;

    bubble.appendChild(meta);
    bubble.appendChild(body);
    DOM.transcriptFeed.appendChild(bubble);

    // Auto scroll to bottom
    DOM.transcriptFeed.scrollTop = DOM.transcriptFeed.scrollHeight;
    DOM.transcriptCount.textContent = `${DOM.transcriptFeed.children.length} messages`;
  }

  // --- Stage 1: Call Prepare Webhook ---
  async function handleStartInterview(e) {
    e.preventDefault();
    hideError();

    const name = DOM.inputName.value.trim();
    const role = DOM.inputRole.value.trim();
    const resumeText = DOM.inputResumeText.value.trim();
    const file = state.selectedPdfFile;

    if (!name || !role) {
      showError('Please provide both your name and target job role.');
      return;
    }

    if (!file && (!resumeText || resumeText.length < 20)) {
      showError('Please upload a resume PDF or paste at least 20 characters of resume details.');
      return;
    }

    state.candidateName = name;
    state.targetRole = role;

    // UI Loading state
    DOM.btnStartInterview.disabled = true;
    DOM.btnStartInterview.querySelector('.spinner').classList.remove('hidden');
    DOM.btnStartInterview.querySelector('.btn-text').textContent = 'Analyzing Resume & Preparing Plan...';

    const prepareUrl = DOM.cfgPrepare.value.trim() || cfg.prepareUrl;

    try {
      let response;
      if (file) {
        const formData = new FormData();
        formData.append('candidate', name);
        formData.append('role', role);
        formData.append('data', file);
        formData.append('file', file);
        response = await fetch(prepareUrl, {
          method: 'POST',
          headers: {
            'ngrok-skip-browser-warning': '1'
          },
          body: formData
        });
      } else {
        response = await fetch(prepareUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'ngrok-skip-browser-warning': '1'
          },
          body: JSON.stringify({
            candidate: name,
            role: role,
            resume_text: resumeText
          })
        });
      }

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || `HTTP ${response.status}: Failed to prepare interview.`);
      }

      const result = await response.json();
      if (result.status !== 'success' && !result.session_id) {
        throw new Error(result.error || 'Server did not return a valid session ID.');
      }

      // Initialize Interview Room State
      state.sessionId = result.session_id;
      state.totalQuestions = result.total_questions || 5;
      state.turnCount = 1;
      state.currentQuestionIndex = 0;
      state.lastQuestion = result.first_question || result.next_message;

      // Populate UI
      DOM.dispCandidateName.textContent = state.candidateName;
      DOM.dispCandidateRole.textContent = state.targetRole;
      DOM.dispSessionId.textContent = state.sessionId;
      DOM.dispTurnCounter.textContent = `Turn 1 of ${state.totalQuestions}`;
      DOM.progressBar.style.width = '15%';

      DOM.currentQuestionText.textContent = state.lastQuestion;
      DOM.transcriptFeed.innerHTML = '';
      appendChatBubble('INTERVIEWER', state.lastQuestion);

      navigateTo('interview');

      // Speak opening question
      speakMessage(state.lastQuestion, () => {
        // Automatically activate microphone if candidate desires hands-free
        startListening();
      });

    } catch (err) {
      console.error('Error starting interview:', err);
      let errMsg = err.message || '';
      if (errMsg.includes('fetch') || err.name === 'TypeError') {
        errMsg = "Failed to connect to n8n (" + prepareUrl + "). If running locally, click 'Endpoints' in the top right and select '⚡ Local (localhost:5678)'. In Brave browser, make sure Shields allows local requests.";
      }
      showError(errMsg);
    } finally {
      DOM.btnStartInterview.disabled = false;
      DOM.btnStartInterview.querySelector('.spinner').classList.add('hidden');
      DOM.btnStartInterview.querySelector('.btn-text').textContent = 'Generate Plan & Start Interview';
    }
  }

  // --- Stage 2: Call Interview Turn Webhook ---
  async function handleStudentSubmitAnswer(answerText) {
    const answer = (answerText || DOM.inputTurnText.value || '').trim();
    if (!answer || state.isThinking) return;

    stopListening();
    state.isThinking = true;
    setInterviewerStatus('thinking', 'PlaceMe Evaluating Answer...');

    // Append to live transcript & clear input
    appendChatBubble('STUDENT', answer);
    DOM.inputTurnText.value = '';
    DOM.btnSendAnswer.disabled = true;
    DOM.btnSendAnswer.querySelector('.spinner').classList.remove('hidden');

    const turnUrl = DOM.cfgTurn.value.trim() || cfg.turnUrl;

    try {
      const response = await fetch(turnUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': '1'
        },
        body: JSON.stringify({
          session_id: state.sessionId,
          student_answer: answer
        })
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || `HTTP ${response.status}: Failed to submit turn.`);
      }

      const result = await response.json();
      const nextMessage = result.next_message || 'Thank you for your response.';
      const turnType = result.type || 'next_question';
      const isDone = Boolean(result.is_done);

      state.lastQuestion = nextMessage;
      state.turnCount = result.turn_count || (state.turnCount + 1);
      state.currentQuestionIndex = result.current_question_index || state.currentQuestionIndex;

      // Update progress bar
      const progressPct = Math.min(100, Math.round(((state.currentQuestionIndex + 1) / state.totalQuestions) * 100));
      DOM.progressBar.style.width = `${progressPct}%`;
      DOM.dispTurnCounter.textContent = `Turn ${state.turnCount} (${turnType === 'follow_up' ? 'Follow-up' : 'Main'})`;

      // Update Question Dialogue Box & Transcript
      DOM.currentQuestionText.textContent = nextMessage;
      appendChatBubble('INTERVIEWER', nextMessage);

      // Speak Next Message
      speakMessage(nextMessage, () => {
        if (isDone) {
          // Conclude interview and navigate to report
          setTimeout(() => handleTriggerEvaluation(), 1500);
        } else {
          // Open mic for next answer
          startListening();
        }
      });

    } catch (err) {
      console.error('Error in interview turn:', err);
      alert(`Error submitting answer: ${err.message}`);
      setInterviewerStatus('idle', 'Error occurred. Please retry.');
    } finally {
      state.isThinking = false;
      DOM.btnSendAnswer.disabled = false;
      DOM.btnSendAnswer.querySelector('.spinner').classList.add('hidden');
    }
  }

  // --- Stage 3: Call Evaluate Webhook ---
  async function handleTriggerEvaluation() {
    if (!state.sessionId) return;

    if (state.synth && state.synth.speaking) {
      state.synth.cancel();
    }
    stopListening();

    setInterviewerStatus('thinking', 'Synthesizing 100-Point Assessment Report...');

    const evaluateUrl = DOM.cfgEvaluate.value.trim() || cfg.evaluateUrl;

    try {
      const response = await fetch(evaluateUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': '1'
        },
        body: JSON.stringify({
          session_id: state.sessionId
        })
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || `HTTP ${response.status}: Failed to generate evaluation.`);
      }

      const report = await response.json();
      renderExecutiveReport(report);
      navigateTo('report');

    } catch (err) {
      console.error('Error generating evaluation:', err);
      alert(`Failed to generate evaluation report: ${err.message}`);
      setInterviewerStatus('idle', 'Evaluation error. Try again.');
    }
  }

  // --- Stage 4: Render Mock Interview Report ---
  function renderExecutiveReport(report) {
    DOM.repCandidateName.textContent = report.candidate || state.candidateName;
    DOM.repCandidateRole.textContent = report.role || state.targetRole;
    DOM.repDate.textContent = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

    const total = Number(report.overall_score || report.total_score || 0);
    DOM.repOverallScore.textContent = total;
    DOM.repTableTotal.textContent = `${total} / 100`;

    // Grade badge label
    let badgeText = 'Needs Improvement';
    if (total >= 85) badgeText = 'Executive / Exceptional';
    else if (total >= 75) badgeText = 'Strong Potential';
    else if (total >= 60) badgeText = 'Placement Ready';
    DOM.repGradeBadge.textContent = badgeText;

    // Render 100-Point Rubric Table Body
    DOM.rubricTableBody.innerHTML = '';
    const scores = report.scores || {};
    const areas = [
      { key: 'technical_accuracy', name: 'Technical Accuracy', max: 25 },
      { key: 'problem_solving_depth', name: 'Problem-Solving Depth', max: 25 },
      { key: 'relevance_to_role', name: 'Relevance to Role', max: 20 },
      { key: 'communication_clarity', name: 'Communication Clarity', max: 15 },
      { key: 'behavioral_responses', name: 'Behavioral Responses', max: 15 }
    ];

    areas.forEach(item => {
      const row = document.createElement('tr');
      const scoreObj = scores[item.key] || {};
      const scoreVal = scoreObj.score !== undefined ? scoreObj.score : (report.assessment_areas?.find(a => a.area.toLowerCase().includes(item.key.slice(0, 5)))?.score || 0);
      const justification = scoreObj.justification || 'Evaluated against role standards.';

      row.innerHTML = `
        <td><strong>${item.name}</strong></td>
        <td style="text-align: center;"><span class="badge" style="background: rgba(99, 102, 241, 0.1); color: #818cf8;">${scoreVal} / ${item.max}</span></td>
        <td>${justification}</td>
      `;
      DOM.rubricTableBody.appendChild(row);
    });

    // Render Supporting Evidence (Direct Quotes)
    DOM.supportingEvidenceGrid.innerHTML = '';
    const evidenceQuotes = report.supporting_evidence || [];

    if (evidenceQuotes.length > 0) {
      evidenceQuotes.forEach((quote, idx) => {
        const areaName = areas[idx % areas.length].name;
        const card = document.createElement('div');
        card.className = 'evidence-card';
        card.innerHTML = `
          <span class="evidence-area-tag">${areaName}</span>
          <p class="quote-text">${quote}</p>
        `;
        DOM.supportingEvidenceGrid.appendChild(card);
      });
    } else {
      DOM.supportingEvidenceGrid.innerHTML = '<p class="text-muted">No substantive quotes recorded.</p>';
    }

    // Render Areas for Improvement
    DOM.improvementsList.innerHTML = '';
    const improvements = report.areas_for_improvement || [];
    improvements.forEach(point => {
      const li = document.createElement('li');
      li.className = 'improvement-item';
      li.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="9 11 12 14 22 4"></polyline>
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
        </svg>
        <span>${point}</span>
      `;
      DOM.improvementsList.appendChild(li);
    });
  }

  // --- Helpers & Error Handlers ---
  function showError(msg) {
    if (typeof msg === 'string' && (msg.includes('Failed to connect') || msg.includes('Failed to reach') || msg.includes('fetch'))) {
      DOM.setupError.innerHTML = `
        <div><strong>Connection Issue:</strong> ${msg}</div>
        <div style="margin-top: 8px;">
          <button type="button" id="btn-err-quick-local" class="btn-sm" style="background: rgba(255,255,255,0.2); border: 1px solid rgba(255,255,255,0.4); color: #fff; padding: 5px 12px; border-radius: 6px; cursor: pointer; font-weight: 500;">
            ⚡ Switch to Localhost (http://localhost:5678)
          </button>
        </div>
      `;
      const btn = document.getElementById('btn-err-quick-local');
      if (btn) {
        btn.addEventListener('click', () => {
          if (DOM.btnPresetLocal) DOM.btnPresetLocal.click();
          hideError();
        });
      }
    } else {
      DOM.setupError.textContent = msg;
    }
    DOM.setupError.classList.remove('hidden');
  }

  function hideError() {
    DOM.setupError.classList.add('hidden');
    DOM.setupError.textContent = '';
  }

  function prefillDemoMode() {
    const demo = cfg.demoProfile || {};
    DOM.inputName.value = demo.candidate || 'Alex Rivera';
    DOM.inputRole.value = demo.role || 'AI Engineer Intern';
    DOM.inputResumeText.value = demo.resume_text || '';

    // Switch to text tab
    DOM.tabBtnText.click();
    hideError();
  }

  // --- Event Listeners Setup ---
  function setupEventListeners() {
    // Form Setup Submission
    DOM.formSetup.addEventListener('submit', handleStartInterview);

    // Demo Mode Button
    DOM.btnDemoMode.addEventListener('click', prefillDemoMode);

    // Tab switcher between PDF upload and Text paste
    DOM.tabBtnFile.addEventListener('click', () => {
      DOM.tabBtnFile.classList.add('active');
      DOM.tabBtnText.classList.remove('active');
      DOM.panelFileUpload.classList.remove('hidden');
      DOM.panelTextPaste.classList.add('hidden');
    });

    DOM.tabBtnText.addEventListener('click', () => {
      DOM.tabBtnText.classList.add('active');
      DOM.tabBtnFile.classList.remove('active');
      DOM.panelTextPaste.classList.remove('hidden');
      DOM.panelFileUpload.classList.add('hidden');
    });

    // File Dropzone Handlers
    DOM.dropzoneClickArea.addEventListener('click', () => DOM.inputResumeFile.click());

    DOM.inputResumeFile.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        state.selectedPdfFile = file;
        DOM.fileSelectedName.textContent = `Attached: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
        DOM.fileSelectedName.classList.remove('hidden');
      }
    });

    DOM.panelFileUpload.addEventListener('dragover', (e) => {
      e.preventDefault();
      DOM.panelFileUpload.style.borderColor = 'var(--primary)';
    });

    DOM.panelFileUpload.addEventListener('dragleave', () => {
      DOM.panelFileUpload.style.borderColor = '';
    });

    DOM.panelFileUpload.addEventListener('drop', (e) => {
      e.preventDefault();
      DOM.panelFileUpload.style.borderColor = '';
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        const file = e.dataTransfer.files[0];
        if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
          state.selectedPdfFile = file;
          DOM.fileSelectedName.textContent = `Attached: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
          DOM.fileSelectedName.classList.remove('hidden');
        } else {
          alert('Please upload a valid PDF document.');
        }
      }
    });

    // Mic Toggle Button
    DOM.btnMicToggle.addEventListener('click', () => {
      if (state.isListening) {
        stopListening();
        setInterviewerStatus('idle', 'Ready');
      } else {
        startListening();
      }
    });

    // Replay TTS Audio Button
    DOM.btnReplayTts.addEventListener('click', () => {
      if (state.lastQuestion) {
        speakMessage(state.lastQuestion);
      }
    });

    // Text Fallback Form Submission
    DOM.formTurnText.addEventListener('submit', (e) => {
      e.preventDefault();
      handleStudentSubmitAnswer();
    });

    // Early Finish Evaluation
    DOM.btnFinishEarly.addEventListener('click', () => {
      if (confirm('Conclude the interview now and generate your evaluation report?')) {
        handleTriggerEvaluation();
      }
    });

    // Download PDF / Print Report
    DOM.btnDownloadPdf.addEventListener('click', () => {
      window.print();
    });

    // Start New Interview
    DOM.btnNewInterview.addEventListener('click', () => {
      state.sessionId = null;
      state.transcript = [];
      DOM.transcriptFeed.innerHTML = '';
      navigateTo('input');
    });

    // Config Drawer Toggle & Actions
    DOM.btnConfigToggle.addEventListener('click', () => {
      DOM.settingsPanel.classList.toggle('hidden');
    });

    if (DOM.btnPresetLocal) {
      DOM.btnPresetLocal.addEventListener('click', () => {
        DOM.cfgPrepare.value = cfg.localBase + '/webhook/placeme/prepare';
        DOM.cfgTurn.value = cfg.localBase + '/webhook/placeme/turn';
        DOM.cfgEvaluate.value = cfg.localBase + '/webhook/placeme/evaluate';
        localStorage.setItem('placeme_prepare_url', DOM.cfgPrepare.value);
        localStorage.setItem('placeme_turn_url', DOM.cfgTurn.value);
        localStorage.setItem('placeme_evaluate_url', DOM.cfgEvaluate.value);
        alert('Switched to Local n8n (http://localhost:5678).');
        DOM.settingsPanel.classList.add('hidden');
      });
    }

    if (DOM.btnPresetPublic) {
      DOM.btnPresetPublic.addEventListener('click', () => {
        DOM.cfgPrepare.value = cfg.publicBase + '/webhook/placeme/prepare';
        DOM.cfgTurn.value = cfg.publicBase + '/webhook/placeme/turn';
        DOM.cfgEvaluate.value = cfg.publicBase + '/webhook/placeme/evaluate';
        localStorage.setItem('placeme_prepare_url', DOM.cfgPrepare.value);
        localStorage.setItem('placeme_turn_url', DOM.cfgTurn.value);
        localStorage.setItem('placeme_evaluate_url', DOM.cfgEvaluate.value);
        alert('Switched to Public Ngrok Tunnel.');
        DOM.settingsPanel.classList.add('hidden');
      });
    }

    DOM.btnSaveCfg.addEventListener('click', () => {
      localStorage.setItem('placeme_prepare_url', DOM.cfgPrepare.value.trim());
      localStorage.setItem('placeme_turn_url', DOM.cfgTurn.value.trim());
      localStorage.setItem('placeme_evaluate_url', DOM.cfgEvaluate.value.trim());
      alert('Webhook URLs saved successfully.');
      DOM.settingsPanel.classList.add('hidden');
    });

    DOM.btnResetCfg.addEventListener('click', () => {
      DOM.cfgPrepare.value = cfg.prepareUrl;
      DOM.cfgTurn.value = cfg.turnUrl;
      DOM.cfgEvaluate.value = cfg.evaluateUrl;
      localStorage.removeItem('placeme_prepare_url');
      localStorage.removeItem('placeme_turn_url');
      localStorage.removeItem('placeme_evaluate_url');
      alert('Reset to default endpoints.');
    });

    // Load saved or default URLs into settings drawer
    DOM.cfgPrepare.value = localStorage.getItem('placeme_prepare_url') || cfg.prepareUrl;
    DOM.cfgTurn.value = localStorage.getItem('placeme_turn_url') || cfg.turnUrl;
    DOM.cfgEvaluate.value = localStorage.getItem('placeme_evaluate_url') || cfg.evaluateUrl;
  }

  // Bootstrap
  window.addEventListener('DOMContentLoaded', () => {
    initSpeechRecognition();
    setupEventListeners();
  });

})();
