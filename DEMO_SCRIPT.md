# PlaceMe — End-to-End Hackathon Demo Script

This demo demonstrates PlaceMe reproducing the exact benchmark behavior from the problem statement:
**Candidate provides a vague answer -> AI interviewer detects vagueness -> probes with a targeted follow-up -> candidate provides specific metrics -> AI proceeds -> final 100-point rubric report generated.**

---

## 🎬 Step-by-Step Demo Walkthrough

### 1. Launch & Setup (Stage 0)
1. Open the frontend in your browser:
   ```bash
   cd /home/bhuvankumarhp/workflows_n8n/placement/placement_ai/frontend
   python3 -m http.server 3000
   ```
   Open `http://localhost:3000` in Google Chrome or Edge.
2. Click the **"Auto-Fill Demo Mode"** button.
   - **Candidate Name:** `Alex Rivera`
   - **Target Role:** `AI Engineer Intern`
   - **Resume Text:** Automatically populated with Alex's experience:
     - Helpdesk chatbot using FastAPI, FAISS, LangChain (evaluated with 20 sample test queries)
     - PyTorch CIFAR-10 image classification pipeline (92% accuracy with data augmentation)
3. Click **"Generate Plan & Start Interview"**.
   - *Backend Action:* Calls `/placeme/prepare` on n8n.
   - Gemini parses candidate projects, skills, and target role.
   - Generates a 6-question personalized plan across Projects, Technical Knowledge, Role Requirements, and Behavioral Skills.
   - Session stored in Data Table `placeme_sessions`.

---

### 2. Opening Question (Stage 1)
- **PlaceMe Speaks & Displays:**
  > *"For your Python-based college helpdesk chatbot, you mentioned using FAISS for retrieval. Can you elaborate on how FAISS was integrated into your LangChain pipeline and what specific challenges you faced when setting up the retrieval mechanism for your 20 sample test queries?"*
- Observe:
  - Text-to-Speech speaks aloud automatically.
  - Avatar visualizer pulses with the speech status.
  - Question dialogue card displays the exact question.
  - Transcript pane adds the interviewer's entry.

---

### 3. Vague Answer Benchmark Test (Stage 2 — Turn 1)
- **Student Action:**
  - Click the **"Click to Speak"** mic button OR type into the text fallback box:
  > `"I tested it."`
  - Press Enter or send.
- **Backend Vague Detection Execution:**
  - Code node detects `words <= 4`, matching generic phrase pattern without metrics or reasoning (`is_vague: true`).
  - Follow-up counter is checked (`follow_up_count: 0 < max_followups: 1`).
  - LLM Interviewer chain generates targeted follow-up without spoiling or answering.
- **PlaceMe Responds:**
  > *"You mentioned testing it. Could you elaborate on what specific test cases or metrics you used to evaluate the retrieval mechanism for those 20 sample queries?"*

---

### 4. Substantive Answer Benchmark Test (Stage 2 — Turn 2)
- **Student Action:**
  - Click mic or type into the box:
  > `"I checked 20 sample queries against expected answers to calculate retrieval precision and relevance."`
  - Press Enter.
- **Backend Execution:**
  - Contains concrete numbers (`20`), metrics (`precision`, `relevance`), and methodology (`expected answers`).
  - Vague detection passes (`is_vague: false`).
  - Follow-up counter resets to 0.
  - Advances to Question 2 from the plan:
- **PlaceMe Responds:**
  > *"In your PyTorch image classification pipeline on CIFAR-10, you achieved 92% validation accuracy using data augmentation. Could you describe the specific data augmentation techniques you applied and explain why you chose those particular methods for the CIFAR-10 dataset?"*

---

### 5. Generate Evaluation Report (Stage 3 & 4)
- Click **"End & Evaluate"** (or complete the remaining turns).
- *Backend Action:* Calls `/placeme/evaluate` with `session_id`.
- The LLM evaluator evaluates the full transcript under the **100-point rubric**:
  1. Technical Accuracy: /25
  2. Problem-Solving Depth: /25
  3. Relevance to Role: /20
  4. Communication Clarity: /15
  5. Behavioral Responses: /15
- Direct quote verification confirms all evidence quotes appeared in the student's actual answers:
  > *“I checked 20 sample queries against expected answers to calculate retrieval precision and relevance.”*
- Actionable improvement areas generated.

---

### 6. View & Export Report
- The UI transitions to the **Mock Interview Report** screen:
  - Header: Candidate Name, Role, Date
  - Total Score Card: `55 / 100` (computed strictly from the rubric sum)
  - Full Assessment Area table with justifications
  - Grounded direct candidate quotes under Supporting Evidence
  - Actionable improvement suggestions
- Click **"Download as PDF"** to trigger formatted browser printing/PDF save.
