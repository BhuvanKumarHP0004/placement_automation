"""
Demo data and presets for quick hackathon demonstrations.
Allows the judges and testers to run an end-to-end demo with 1 click without needing a real PDF upload.
"""

DEMO_CANDIDATE = {
    "candidate_name": "Alex Rivera",
    "target_role": "AI Engineer Intern",
    "resume_summary": "CS student with experience in Python, PyTorch, FAISS, and building conversational AI applications including a college helpdesk chatbot.",
    "extracted_projects": [
        {
            "name": "Python-based College Helpdesk Chatbot",
            "description": "RAG-based helpdesk chatbot for campus queries using FAISS, sentence-transformers, and FastAPI backend.",
            "technologies": ["Python", "FastAPI", "FAISS", "Sentence-Transformers", "Docker"]
        },
        {
            "name": "Multimodal Emotion Detector",
            "description": "Real-time emotion classifier combining ResNet-50 vision and audio spectrogram CNNs.",
            "technologies": ["PyTorch", "OpenCV", "CNN", "Python"]
        }
    ],
    "extracted_skills": [
        "Python", "PyTorch", "FastAPI", "FAISS", "LangChain", 
        "Hugging Face", "Docker", "Git", "REST APIs", "SQL"
    ],
    "role_requirements": [
        "Strong foundations in Python and Machine Learning pipelines",
        "Experience building or deploying conversational agents and vector search",
        "Understanding of model evaluation, latency optimization, and trade-offs",
        "Problem-solving, critical thinking, and collaborative communication"
    ]
}

SAMPLE_DEMO_INTERACTION = [
    {
        "interviewer": "Can you walk me through the architecture of your Python-based college helpdesk chatbot, specifically how you handled document retrieval?",
        "student": "I built it using sentence-transformers to convert campus FAQs into embeddings, stored them in FAISS, and queried it through a FastAPI backend."
    },
    {
        "interviewer": "How did you evaluate your helpdesk chatbot?",
        "student": "I tested it.",
        "is_vague": True,
        "follow_up": "What specific test cases or metrics did you use to evaluate it?",
        "student_followup_answer": "I created a benchmark of 20 sample queries covering admissions and hostel rules, and measured precision and recall of the top-3 retrieved chunks against manual ground truth, achieving 89% accuracy."
    },
    {
        "interviewer": "When choosing between dense semantic embeddings and traditional BM25 keyword search for student queries, what trade-offs did you consider?",
        "student": "Dense embeddings catch semantic synonyms like 'dorm' vs 'hostel', but BM25 is better at exact keyword matches like course code CS101. Ideally a hybrid approach works best, but for our pilot dense embeddings solved the majority of student intent mismatches."
    },
    {
        "interviewer": "In an AI Engineer Intern role, you may encounter production queries with high latency spikes. How would you profile and optimize inference time?",
        "student": "I would benchmark the retrieval phase separately from generation. For retrieval, I'd use IVFPQ index quantization in FAISS to speed up vector lookup, and add a Redis cache layer for the 20% most common queries."
    },
    {
        "interviewer": "Tell me about a time during the helpdesk project when something did not work as expected and how you handled it.",
        "student": "Initially FAISS returned irrelevant answers for acronyms like 'HOD' or 'CGPA'. I sat down with student club peers, collected actual student slang, and added query normalization rules before vector lookup, which cut retrieval failures in half."
    }
]
