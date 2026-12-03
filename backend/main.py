"""
FastAPI Main Application for PlaceMe (placement_ai)
Provides REST endpoints connecting:
- Node 0: Input & Resume parsing
- Node 1: Prepare personalized interview plan across 4 areas
- Node 2: Interactive voice interview & dynamic follow-up logic
- Node 3: Fair evaluation against 100-point rubric
- Node 4: Mock interview report generation & export
"""

import os
import sys
import logging
from typing import List, Dict, Any, Optional
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse, FileResponse
from pydantic import BaseModel
from dotenv import load_dotenv

# Load local environment variables
load_dotenv()

from pdf_parser import extract_text_from_pdf_bytes, generate_sample_candidate_pdf
from interviewer_engine import (
    prepare_interview_plan,
    is_answer_heuristically_vague,
    generate_followup_question,
    InterviewPlan
)
from evaluator_engine import evaluate_interview_session, EvaluationReport
from demo_data import DEMO_CANDIDATE, SAMPLE_DEMO_INTERACTION

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("placeme_app")

app = FastAPI(
    title="PlaceMe - AI Voice Mock Interview System",
    description="Personalized mock interview system for college placement preparation.",
    version="1.0.0"
)

# Enable CORS for local dev servers
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# -------------------------------------------------------------
# Request & Response Models
# -------------------------------------------------------------
class AnswerCheckRequest(BaseModel):
    current_question: str
    student_answer: str
    topic: str = "General"
    followup_count: int = 0


class AnswerCheckResponse(BaseModel):
    is_vague: bool
    reason: Optional[str] = None
    follow_up: Optional[str] = None
    advance_to_next: bool


class EvaluationRequest(BaseModel):
    candidate_name: str
    target_role: str
    transcript: List[Dict[str, str]]


# -------------------------------------------------------------
# Endpoints
# -------------------------------------------------------------
@app.get("/api/health")
async def health_check():
    return {
        "status": "online",
        "service": "PlaceMe AI Voice Mock Interview System",
        "version": "1.0.0"
    }


@app.get("/api/demo")
async def get_demo_info():
    """Returns pre-loaded demo candidate details for 1-click hackathon evaluation."""
    return {
        "candidate": DEMO_CANDIDATE,
        "sample_interaction": SAMPLE_DEMO_INTERACTION
    }


@app.get("/api/demo/sample-pdf")
async def get_demo_pdf():
    """Generates and streams the sample candidate resume PDF."""
    pdf_bytes = generate_sample_candidate_pdf()
    from fastapi.responses import Response
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=Candidate_Resume.pdf"}
    )


@app.post("/api/prepare")
async def prepare_interview(
    candidate_name: str = Form(...),
    target_role: str = Form(...),
    resume_file: Optional[UploadFile] = File(None),
    is_demo_mode: bool = Form(False)
):
    """
    Node 0 & Node 1:
    Accepts candidate name, target role, and resume PDF.
    Extracts text and generates a personalized question plan grouped by:
    - Projects
    - Technical knowledge
    - Role requirements
    - Behavioral skills
    """
    logger.info(f"Preparing interview for {candidate_name} ({target_role}), demo_mode={is_demo_mode}")

    resume_text = ""
    if is_demo_mode or resume_file is None:
        # Generate text from sample candidate resume
        pdf_bytes = generate_sample_candidate_pdf()
        resume_text = extract_text_from_pdf_bytes(pdf_bytes)
    else:
        try:
            contents = await resume_file.read()
            if not contents:
                raise ValueError("Uploaded file is empty.")
            resume_text = extract_text_from_pdf_bytes(contents)
        except Exception as exc:
            logger.error(f"Error parsing uploaded resume: {exc}")
            raise HTTPException(
                status_code=400,
                detail=f"Could not parse resume PDF: {str(exc)}"
            )

    try:
        plan: InterviewPlan = prepare_interview_plan(
            candidate_name=candidate_name,
            target_role=target_role,
            resume_text=resume_text
        )
        return plan.model_dump()
    except Exception as exc:
        logger.error(f"Error preparing interview plan: {exc}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to generate interview plan: {str(exc)}"
        )


@app.post("/api/interview/check-answer", response_model=AnswerCheckResponse)
async def check_answer(req: AnswerCheckRequest):
    """
    Node 2:
    Vague-Answer Detection & Probing Follow-Up Generator.
    Detects if an answer is shallow, too brief, or lacks metrics/substance.
    Enforces maximum of 1 or 2 follow-ups per main question.
    """
    vague_result = is_answer_heuristically_vague(req.student_answer, req.current_question)

    if vague_result.get("is_vague") and req.followup_count < 2:
        followup = generate_followup_question(
            current_question=req.current_question,
            student_answer=req.student_answer,
            topic=req.topic,
            followup_count=req.followup_count
        )
        if followup:
            return AnswerCheckResponse(
                is_vague=True,
                reason=vague_result.get("reason"),
                follow_up=followup,
                advance_to_next=False
            )

    return AnswerCheckResponse(
        is_vague=False,
        reason=None,
        follow_up=None,
        advance_to_next=True
    )


@app.post("/api/evaluate", response_model=EvaluationReport)
async def evaluate_interview(req: EvaluationRequest):
    """
    Node 3 & Node 4:
    Evaluates the complete labeled interview transcript against the strict 100-point rubric.
    Enforces candidate fairness and verifies that each score is backed by quoted evidence.
    """
    logger.info(f"Running evaluation for {req.candidate_name} with {len(req.transcript)} transcript turns.")
    try:
        report: EvaluationReport = evaluate_interview_session(
            candidate_name=req.candidate_name,
            target_role=req.target_role,
            transcript=req.transcript
        )
        return report
    except Exception as exc:
        logger.error(f"Error evaluating interview: {exc}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to evaluate interview: {str(exc)}"
        )


# -------------------------------------------------------------
# Static files mounting (Frontend built distribution)
# -------------------------------------------------------------
frontend_dist = os.path.join(os.path.dirname(__file__), "../frontend/dist")
if os.path.exists(frontend_dist):
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")
else:
    @app.get("/")
    async def root_message():
        return {
            "message": "PlaceMe Backend API is active.",
            "endpoints": [
                "/api/health",
                "/api/demo",
                "/api/demo/sample-pdf",
                "/api/prepare",
                "/api/interview/check-answer",
                "/api/evaluate"
            ],
            "note": "Frontend build will be served here once generated."
        }


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    host = os.getenv("HOST", "0.0.0.0")
    logger.info(f"Starting PlaceMe server on http://{host}:{port}")
    uvicorn.run("main:app", host=host, port=port, reload=True)
