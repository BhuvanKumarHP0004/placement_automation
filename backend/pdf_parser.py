"""
PDF Parser module using PyMuPDF (pymupdf).
Extracts raw text from uploaded candidate resume PDFs and provides utilities
to generate a realistic demo candidate PDF.
"""

import io
from typing import Optional
import pymupdf


def extract_text_from_pdf_bytes(pdf_bytes: bytes) -> str:
    """
    Extract text content from raw PDF bytes.
    Handles multi-page documents and cleans up formatting.
    """
    if not pdf_bytes:
        raise ValueError("Empty PDF file provided.")

    try:
        doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    except Exception as exc:
        raise ValueError(f"Failed to open PDF document: {exc}") from exc

    if len(doc) == 0:
        raise ValueError("The provided PDF has 0 pages.")

    extracted_pages = []
    for page_idx, page in enumerate(doc):
        text = page.get_text("text") or ""
        cleaned = text.strip()
        if cleaned:
            extracted_pages.append(cleaned)

    doc.close()

    full_text = "\n\n".join(extracted_pages).strip()
    if not full_text:
        raise ValueError(
            "No extractable text found in PDF. The document may be scanned or empty."
        )

    return full_text


def generate_sample_candidate_pdf() -> bytes:
    """
    Generates an in-memory sample resume PDF for the demo mode:
    AI Engineer Intern candidate who built a 'Python-based college helpdesk chatbot'.
    """
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)  # A4

    content = """Alex Rivera
Email: alex.rivera@example.edu | Phone: +1 (555) 234-5678 | GitHub: github.com/alexrivera-ai
Target Role: AI Engineer Intern

OBJECTIVE
Passionate Computer Science undergraduate seeking an AI Engineer Intern position. Experienced in Python, NLP, PyTorch, and deploying conversational AI pipelines.

EDUCATION
B.S. in Computer Science | Apex Institute of Technology
Expected Graduation: May 2026 | GPA: 3.8/4.0

TECHNICAL SKILLS
- Languages: Python, C++, SQL, TypeScript, Bash
- AI / ML: PyTorch, Hugging Face Transformers, LangChain, FAISS, Scikit-Learn, Sentence-Transformers
- Backend & Tools: FastAPI, Docker, Git, REST APIs, PostgreSQL, Redis, Linux

PROJECTS
1. Python-based College Helpdesk Chatbot (Lead Developer)
   - Built an end-to-end retrieval-augmented chatbot answering 1,000+ campus student queries on admissions, course schedules, and hostel rules.
   - Leveraged sentence-transformers for semantic embeddings and FAISS vector index with FastAPI backend.
   - Evaluated conversational accuracy across 20 benchmark test queries comparing BM25 vs dense embeddings, achieving 89% response relevance.
   - Deployed containerized service on Docker with sub-250ms query response latency.

2. Multimodal Emotion Detector
   - Trained a fine-tuned ResNet-50 and audio spectrogram CNN on FER2013 and RAVDESS datasets.
   - Integrated real-time webcam inference pipeline achieving 84% accuracy across 7 facial emotions.

EXPERIENCE & LEADERSHIP
- Technical Lead, Campus Open Source Club (2025 - Present)
  Mentored 35 junior students in Python best practices, git workflow, and unit testing.
- Hackathon Finalist, State AI Sprint 2025
  Built real-time document summarizer in 24 hours using quantized Mistral-7B models.
"""

    # Insert text onto page
    rect = pymupdf.Rect(50, 50, 545, 792)
    page.insert_textbox(rect, content, fontsize=10.5, fontname="helv", color=(0.1, 0.1, 0.15))

    pdf_bytes = doc.write()
    doc.close()
    return pdf_bytes
