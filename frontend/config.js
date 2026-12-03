// PlaceMe Frontend Configuration
(function() {
  const isLocal = typeof window !== 'undefined' && 
    (window.location.hostname === 'localhost' || 
     window.location.hostname === '127.0.0.1' || 
     window.location.hostname === '0.0.0.0' ||
     window.location.protocol === 'file:');

  const localBase = 'http://localhost:5678';
  const publicBase = 'https://diabolic-douche-petite.ngrok-free.dev';

  // Automatically default to localhost:5678 when running locally to avoid ngrok/CORS/PNA restrictions
  const defaultBase = isLocal ? localBase : publicBase;

  window.PLACEME_CONFIG = {
    localBase: localBase,
    publicBase: publicBase,
    baseUrl: defaultBase,
    prepareUrl: defaultBase + '/webhook/placeme/prepare',
    turnUrl: defaultBase + '/webhook/placeme/turn',
    evaluateUrl: defaultBase + '/webhook/placeme/evaluate',
    ttsUrl: defaultBase + '/webhook/placeme/tts',

    // Demo profile prefill
    demoProfile: {
      candidate: 'Bhuvan Kumar H P',
      role: 'AI Engineer',
      resume_text: `BHUVAN KUMAR H P
Bengaluru, Karnataka, India | bhuvankumarhp039@gmail.com | linkedin.com/in/bhuvankumarhp | github.com/bhuvankumarhp

PROFESSIONAL SUMMARY
Results-driven AI Engineer with hands-on experience architecting scalable Multi-Agent RAG platforms, fine-tuning speech models, and deploying low-latency LLM inference pipelines with Docker and Kubernetes.

PROJECTS:
1. Enterprise Agentic RAG Platform (Python, FastAPI, LangChain, Qdrant, Docker)
- Designed and deployed a multi-agent retrieval system handling 50k queries/day with hybrid BM25 + dense semantic vector search.
- Implemented self-reflective query rewriting and reranking, reducing hallucination by 34% measured using Ragas and TruLens across 200 ground-truth QA pairs.

2. Voice-Based Multimodal Customer Support Assistant (PyTorch, Whisper, vLLM, WebSockets)
- Fine-tuned Whisper small for domain terminology and integrated streaming TTS/STT with sub-400ms latency.
- Benchmarked latency vs accuracy trade-offs across 4 quantization formats (AWQ, GPTQ, INT8, FP16).

TECHNICAL SKILLS:
- Languages & Frameworks: Python, PyTorch, FastAPI, LangChain, LlamaIndex, vLLM, Transformers
- Databases & Tools: Qdrant, FAISS, Docker, Kubernetes, Linux, Git, WebSockets, Ragas, TruLens`
    }
  };
})();
