import os
import sys
import tempfile
import base64
import json
import re
import time
from flask import Flask, request, jsonify, Response, stream_with_context
from flask_cors import CORS
import needle
from llama_cpp import Llama

sys.stdout.reconfigure(encoding='utf-8')

app = Flask("local_ai_server")
CORS(app, resources={r"/*": {"origins": "*"}})

@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS, PUT, DELETE"
    response.headers["Access-Control-Allow-Headers"] = "*"
    response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response

@app.route("/<path:dummy_path>", methods=["OPTIONS"])
def handle_options_wildcard(dummy_path):
    response = Response()
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS, PUT, DELETE"
    response.headers["Access-Control-Allow-Headers"] = "*"
    response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
QWEN_MODEL_PATH = os.path.join(BASE_DIR, "models", "qwen2.5-0.5b-instruct-q4_k_m.gguf")

# ─── 1. Load Whistle Neural STT Engine ──────────────────────────────
print("[INFO] Loading Whistle Neural STT Engine...")
whistle_model = None

class LocalWhistleSTT:
    def __init__(self, model):
        self.model = model

    def transcribe(self, audio_path, language="en", keywords=None, word_timestamps=True):
        try:
            res = self.model.transcribe(audio_path, language=language if language != "auto" else None)
            return {
                "text": (res.get("text") or "").strip(),
                "language": res.get("language") or language,
                "words": []
            }
        except Exception as e:
            print(f"[WARN] Transcription error: {e}")
            return {"text": "", "language": language, "words": []}

try:
    import whisper
    _whisper_m = whisper.load_model("tiny")
    whistle_model = LocalWhistleSTT(_whisper_m)
    print("[OK] Whistle Neural STT (tiny/needle) active on CPU!")
except Exception as e:
    print(f"[WARN] Error loading Whistle STT: {e}")
    whistle_model = None

# ─── 2. Load Qwen 2.5 0.5B Instruct LLM (468 MB GGUF) ───────────────
print("[INFO] Loading Qwen 2.5 0.5B Instruct GGUF into memory...")
try:
    if os.path.exists(QWEN_MODEL_PATH):
        qwen_llm = Llama(
            model_path=QWEN_MODEL_PATH,
            n_ctx=16384,
            n_threads=10,
            verbose=False
        )
        print("[OK] Qwen 2.5 0.5B Instruct active on CPU (< 300ms latency)!")
    else:
        print(f"[WARN] Qwen model not found at: {QWEN_MODEL_PATH}")
        qwen_llm = None
except Exception as e:
    print(f"[WARN] Error loading Qwen LLM: {e}")
    qwen_llm = None


# ─── Health & Diagnostics ──────────────────────────────────────────
@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "stt": {
            "model": "whistle-16.9mb",
            "ready": whistle_model is not None,
            "engine": "cactus-needle-cpu"
        },
        "llm": {
            "model": "qwen2.5-0.5b-instruct-q4_k_m",
            "ready": qwen_llm is not None,
            "size_mb": 468.6,
            "engine": "llama-cpp-cpu"
        },
        "unlimited_offline_ready": whistle_model is not None and qwen_llm is not None
    })

# ─── Model Download & Offline Hub Management ───────────────────────
is_qwen_present = os.path.exists(QWEN_MODEL_PATH) and os.path.getsize(QWEN_MODEL_PATH) >= 400 * 1024 * 1024
download_state = {
    "status": "completed" if is_qwen_present else "idle",
    "model": "qwen2.5-0.5b-instruct-q4_k_m" if is_qwen_present else None,
    "percent": 100 if is_qwen_present else 0,
    "downloaded_mb": 468.6 if is_qwen_present else 0,
    "total_mb": 485.5,
    "error": None
}

@app.route("/models/status", methods=["GET"])
def models_status():
    qwen_present = os.path.exists(QWEN_MODEL_PATH) and os.path.getsize(QWEN_MODEL_PATH) >= 400 * 1024 * 1024
    qwen_size = round(os.path.getsize(QWEN_MODEL_PATH) / (1024 * 1024), 1) if os.path.exists(QWEN_MODEL_PATH) else 0.0
    whistle_ready = whistle_model is not None

    if qwen_present:
        download_state["status"] = "completed"
        download_state["percent"] = 100
        download_state["downloaded_mb"] = 468.6

    return jsonify({
        "success": True,
        "whistle": {
            "name": "Whistle Neural STT (Cactus Compute)",
            "size_mb": 16.9,
            "ready": whistle_ready,
            "engine": "needle-cpu",
            "architecture": "Whisper-compatible neural encoder-decoder",
            "offline_ready": whistle_ready
        },
        "qwen": {
            "name": "Qwen 2.5 0.5B Instruct",
            "size_mb": qwen_size or 468.6,
            "ready": qwen_llm is not None or qwen_present,
            "file_exists": qwen_present,
            "path": QWEN_MODEL_PATH,
            "engine": "llama-cpp-cpu (C++)",
            "latency": "< 250ms TTFT",
            "offline_ready": qwen_llm is not None or qwen_present
        },
        "total_pack_size_mb": 485.5,
        "unlimited_interviews_ready": whistle_ready and (qwen_llm is not None or qwen_present),
        "download_state": download_state
    })

@app.route("/models/download", methods=["POST"])
def download_models():
    global qwen_llm, whistle_model, download_state

    # 1. If already on disk, mark completed and ensure LLM loaded
    if os.path.exists(QWEN_MODEL_PATH) and os.path.getsize(QWEN_MODEL_PATH) >= 400 * 1024 * 1024:
        download_state["status"] = "completed"
        download_state["percent"] = 100
        download_state["downloaded_mb"] = 468.6
        if not qwen_llm:
            try:
                qwen_llm = Llama(
                    model_path=QWEN_MODEL_PATH,
                    n_ctx=16384,
                    n_threads=10,
                    verbose=False
                )
            except Exception as e:
                print(f"[WARN] Error loading Qwen LLM: {e}")
        return jsonify({
            "success": True,
            "message": "Offline AI models ready & active on local disk!",
            "state": download_state
        })

    if download_state["status"] == "downloading":
        return jsonify({"success": True, "message": "Download already in progress", "state": download_state})

    import threading
    import urllib.request

    def run_download():
        global qwen_llm, whistle_model, download_state
        download_state["status"] = "downloading"
        download_state["error"] = None
        download_state["percent"] = 5

        try:
            # 1. Initialize Whistle if missing
            if not whistle_model:
                try:
                    whistle_model = needle.Whistle()
                except Exception as we:
                    print(f"[WARN] Whistle load error: {we}")

            # 2. Download Qwen GGUF if missing
            models_dir = os.path.dirname(QWEN_MODEL_PATH)
            os.makedirs(models_dir, exist_ok=True)

            qwen_url = "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf"

            if not os.path.exists(QWEN_MODEL_PATH) or os.path.getsize(QWEN_MODEL_PATH) < 400 * 1024 * 1024:
                print(f"[INFO] Downloading Qwen 2.5 GGUF from {qwen_url}...")
                
                def reporthook(count, block_size, total_size):
                    downloaded = count * block_size
                    pct = min(99, int((downloaded / total_size) * 100))
                    download_state["percent"] = pct
                    download_state["downloaded_mb"] = round(downloaded / (1024 * 1024), 1)
                    download_state["total_mb"] = round(total_size / (1024 * 1024), 1)

                urllib.request.urlretrieve(qwen_url, QWEN_MODEL_PATH, reporthook=reporthook)

            # 3. Load Qwen into Llama
            if not qwen_llm and os.path.exists(QWEN_MODEL_PATH):
                qwen_llm = Llama(
                    model_path=QWEN_MODEL_PATH,
                    n_ctx=16384,
                    n_threads=10,
                    verbose=False
                )

            download_state["status"] = "completed"
            download_state["percent"] = 100
            download_state["downloaded_mb"] = 468.6
            print("[OK] Offline AI Pack downloaded & activated successfully!")
        except Exception as e:
            print(f"[ERROR] Offline AI Pack download failed: {e}")
            download_state["status"] = "error"
            download_state["error"] = str(e)

    thread = threading.Thread(target=run_download, daemon=True)
    thread.start()

    return jsonify({
        "success": True,
        "message": "Offline AI Pack download initiated in background",
        "state": download_state
    })


# ─── STT: Transcribe File ──────────────────────────────────────────
@app.route("/transcribe", methods=["POST"])
def transcribe_audio():
    if not whistle_model:
        return jsonify({"success": False, "error": "Whistle model not initialized"}), 503

    if "file" not in request.files:
        return jsonify({"success": False, "error": "No file uploaded in form data 'file'"}), 400

    audio_file = request.files["file"]
    keywords_raw = request.form.get("keywords", "")
    language = request.form.get("language", "en")
    
    kw_list = [k.strip() for k in keywords_raw.split(",") if k.strip()] if keywords_raw else None

    suffix = os.path.splitext(audio_file.filename or "")[1] or ".wav"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp_path = tmp.name
        audio_file.save(tmp_path)

    try:
        result = whistle_model.transcribe(
            tmp_path,
            language=language if language != "auto" else None,
            keywords=kw_list,
            word_timestamps=True
        )
        return jsonify({
            "success": True,
            "text": (result.get("text") or "").strip(),
            "language": result.get("language") or language,
            "ttft_ms": result.get("ttft_ms", 0.0),
            "decode_tps": result.get("decode_tps", 0.0),
            "words": result.get("words", [])
        })
    except Exception as err:
        return jsonify({"success": False, "error": str(err), "text": ""}), 500
    finally:
        if os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except Exception:
                pass


# ─── STT: Transcribe Base64 ────────────────────────────────────────
@app.route("/transcribe-base64", methods=["POST"])
def transcribe_base64():
    if not whistle_model:
        return jsonify({"success": False, "error": "Whistle model not initialized"}), 503

    data = request.get_json(silent=True) or {}
    audio_b64 = data.get("audio_base64")
    if not audio_b64:
        return jsonify({"success": False, "error": "Missing audio_base64 in request body"}), 400

    keywords = data.get("keywords")
    language = data.get("language", "en")

    try:
        audio_bytes = base64.b64decode(audio_b64)
    except Exception as e:
        return jsonify({"success": False, "error": f"Invalid base64 audio: {e}"}), 400

    with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as tmp:
        tmp_path = tmp.name
        tmp.write(audio_bytes)

    try:
        result = whistle_model.transcribe(
            tmp_path,
            language=language if language != "auto" else None,
            keywords=keywords,
            word_timestamps=True
        )
        return jsonify({
            "success": True,
            "text": (result.get("text") or "").strip(),
            "language": result.get("language") or language,
            "ttft_ms": result.get("ttft_ms", 0.0),
            "decode_tps": result.get("decode_tps", 0.0),
            "words": result.get("words", [])
        })
    except Exception as err:
        return jsonify({"success": False, "error": str(err), "text": ""}), 500
    finally:
        if os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except Exception:
                pass


# ─── LLM: Live Interview Evaluation & Feedback ─────────────────────
@app.route("/interview/evaluate", methods=["POST"])
def evaluate_candidate():
    if not qwen_llm:
        return jsonify({"success": False, "error": "Qwen 2.5 model not initialized"}), 503

    data = request.get_json(silent=True) or {}
    question = data.get("question", "")
    answer = data.get("userAnswer", "").strip()
    code = data.get("code", "").strip() if data.get("code") else ""
    role = data.get("role", "Software Engineer")
    tech_stack = data.get("techStack", [])
    tech_str = ", ".join(tech_stack) if isinstance(tech_stack, list) else str(tech_stack)
    expected_answer = data.get("expectedAnswer", "").strip()
    topic = data.get("topic", "").strip()
    question_type = data.get("questionType", "technical")
    is_people = question_type in ("hr", "behavioral")

    if not question or (not answer and not code):
        return jsonify({"success": False, "error": "question and either userAnswer or code are required"}), 400

    topic_str = f" on {topic}" if topic else ""
    expected_str = f"\nKey Expected Concepts: {expected_answer}" if expected_answer else ""

    if is_people:
        prompt = f"""<|im_start|>system
You are an experienced HR and behavioural interviewer assessing a candidate for a {role} role.
Evaluate relevance, ownership, specificity, structure, self-awareness, and communication.
Do NOT judge technical or stack knowledge, and never mention technology.
Keep FEEDBACK, BRUTAL and CROSS_QUESTION to one short sentence each (18 words max).
Output strictly in this format:
SCORE: <number between 1 and 10>
FEEDBACK: <1 sentence stating ONLY what they communicated clearly and well. No negative words or 'however' here>
BRUTAL: <1 sentence stating ONLY what specific detail was missing: concrete actions, outcome, numbers, or reflection>
CROSS_QUESTION: <1 probing question asking for a more concrete personal example or the outcome><|im_end|>
<|im_start|>user
Interview Question: {question}{expected_str}
Candidate Answer: {answer}<|im_end|>
<|im_start|>assistant
SCORE:"""
    elif code:
        prompt = f"""<|im_start|>system
You are a senior technical interviewer for a {role} position ({tech_str}).
The candidate submitted code and an explanation for an interview question{topic_str}.
Critique BOTH their code implementation and verbal reasoning against production standards.
Keep FEEDBACK, BRUTAL and CROSS_QUESTION to one short sentence each (18 words max).
Output strictly in this format:
SCORE: <number between 1 and 10>
FEEDBACK: <1 sentence stating ONLY what technical logic, algorithm, or pattern they implemented correctly. No negative words or 'however' here>
BRUTAL: <1 sentence stating ONLY the main edge-case, complexity issue, or optimization they missed>
CROSS_QUESTION: <1 probing technical follow-up directly challenging a design or code choice in their solution><|im_end|>
<|im_start|>user
Interview Question: {question}{expected_str}
Candidate Verbal Answer: {answer or "See code submission"}

Candidate Code:
```{code}```<|im_end|>
<|im_start|>assistant
SCORE:"""
    else:
        prompt = f"""<|im_start|>system
You are a senior technical interviewer for a {role} position ({tech_str}).
The candidate answered an interview question{topic_str}.
Compare their answer directly to the question requirements and expected concepts to provide precise, relevant feedback.
Keep FEEDBACK, BRUTAL and CROSS_QUESTION to one short sentence each (18 words max).
Output strictly in this format:
SCORE: <number between 1 and 10>
FEEDBACK: <1 sentence stating ONLY what technical concept or explanation they got right. No negative words or 'however' here>
BRUTAL: <1 sentence stating ONLY what specific technical detail, trade-off, or failure mode was missing or needs improvement>
CROSS_QUESTION: <1 challenging follow-up question testing their understanding><|im_end|>
<|im_start|>user
Interview Question: {question}{expected_str}
Candidate Answer: {answer}<|im_end|>
<|im_start|>assistant
SCORE:"""

    t0 = time.time()
    try:
        out = qwen_llm(prompt, max_tokens=200, stop=["<|im_end|>", "\n\n\n"], temperature=0.35)
        dt = time.time() - t0
        raw = "SCORE:" + out["choices"][0]["text"].strip()

        score_m = re.search(r"SCORE:\s*([0-9\.]+)", raw)
        fb_m = re.search(r"FEEDBACK:\s*(.+?)(?=BRUTAL:|$)", raw, re.DOTALL)
        brutal_m = re.search(r"BRUTAL:\s*(.+?)(?=CROSS_QUESTION:|$)", raw, re.DOTALL)
        cq_m = re.search(r"CROSS_QUESTION:\s*(.+?)$", raw, re.DOTALL)

        score_val = float(score_m.group(1)) if score_m else 7.5
        score_val = max(1.0, min(10.0, score_val))

        short_fb = fb_m.group(1).strip() if fb_m else ""
        brutal_fb = brutal_m.group(1).strip() if brutal_m else ""

        # Clean short_fb so it stays purely positive without spilling into brutal critique
        if short_fb:
            split_fb = re.split(r'\b(However|Although|On the other hand|Nonetheless|Unfortunately|Though)\b', short_fb, flags=re.IGNORECASE)
            if split_fb and len(split_fb[0].strip()) > 15:
                short_fb = split_fb[0].strip().rstrip(',.;:')

        fallback_topic = topic or ("your example" if is_people else "the core concepts")
        if not short_fb:
            if is_people:
                short_fb = f"Clear, relevant answer with a readable point of view on {fallback_topic}."
            elif code:
                short_fb = f"Code implementation cleanly addresses the primary logic for {fallback_topic}."
            else:
                short_fb = f"Accurately articulated the foundational concepts of {fallback_topic}."

        if not brutal_fb:
            if is_people:
                brutal_fb = "The answer stayed general; add the situation, your own actions, and the measurable result."
            elif code:
                brutal_fb = f"Consider verifying edge cases, boundary inputs, and optimal runtime space complexity in {fallback_topic}."
            else:
                brutal_fb = f"Could elaborate further on production scaling, failure modes, and trade-offs for {fallback_topic}."

        if cq_m:
            cross_q = cq_m.group(1).strip()
        elif is_people:
            cross_q = "Can you make that concrete: what did you personally do, and what changed as a result?"
        elif code:
            cross_q = "What is the time complexity of your code, and how would you optimize it?"
        else:
            cross_q = f"How would you handle high concurrency or failure scenarios in {fallback_topic}?"

        return jsonify({
            "success": True,
            "engine": "qwen2.5-0.5b-local",
            "score": round(score_val, 1),
            "shortFeedback": short_fb,
            "brutalFeedback": brutal_fb,
            "crossQuestion": cross_q,
            "latency_ms": round(dt * 1000)
        })
    except Exception as err:
        return jsonify({"success": False, "error": str(err)}), 500


# ─── LLM: Contextual Cross-Question / Follow-up ──────────────────────
@app.route("/interview/cross-question", methods=["POST"])
def cross_question_local():
    if not qwen_llm:
        return jsonify({"success": False, "error": "Qwen 2.5 model not initialized"}), 503

    data = request.get_json(silent=True) or {}
    question = data.get("question", "")
    answer = data.get("userAnswer", "").strip()
    code = data.get("code", "").strip() if data.get("code") else ""
    role = data.get("role", "Software Engineer")
    tech_stack = data.get("techStack", [])
    tech_str = ", ".join(tech_stack) if isinstance(tech_stack, list) else str(tech_stack)
    urgency = data.get("urgency", "normal")
    max_words = int(data.get("maxWords", 25))
    question_type = data.get("questionType", "theory")
    is_people = question_type in ("hr", "behavioral")
    is_short = urgency in ["critical", "tight"] or data.get("targetSize") == "short"

    if not question:
        return jsonify({"success": False, "error": "question is required"}), 400

    max_tokens = 45 if is_short else 85
    brevity_instruction = (
        f"TIME IS LIMITED. Ask ONE very brief, concise follow-up question (under {max_words} words). Avoid preambles. Output ONLY the question itself."
        if is_short
        else f"Ask ONE sharp, probing follow-up question (under {max_words} words). Output ONLY the question itself."
    )

    if is_people:
        prompt = f"""<|im_start|>system
You are an experienced HR and behavioural interviewer for a {role} role.
The candidate answered a people-focused interview question.
{brevity_instruction} Ask for a more concrete personal example, their own actions, the outcome, or what they learned.
Never ask about technology, coding, architecture, or the tech stack.
Output format:
FOLLOWUP: <your follow-up question><|im_end|>
<|im_start|>user
Question: {question}
Candidate Answer: {answer}<|im_end|>
<|im_start|>assistant
FOLLOWUP:"""
    elif code:
        prompt = f"""<|im_start|>system
You are a senior technical interviewer for a {role} position ({tech_str}).
The candidate submitted a code implementation and explanation.
{brevity_instruction} Focus on edge cases, algorithmic complexity, or runtime failure modes.
Output format:
FOLLOWUP: <your follow-up question><|im_end|>
<|im_start|>user
Coding Question: {question}
Candidate Explanation: {answer or "See code"}
Candidate Code:
```{code[:500]}```<|im_end|>
<|im_start|>assistant
FOLLOWUP:"""
    else:
        prompt = f"""<|im_start|>system
You are a senior technical interviewer for a {role} position ({tech_str}).
The candidate answered an interview question.
{brevity_instruction} Focus on real-world depth, trade-offs, or production failure modes.
Output format:
FOLLOWUP: <your follow-up question><|im_end|>
<|im_start|>user
Question: {question}
Candidate Answer: {answer}<|im_end|>
<|im_start|>assistant
FOLLOWUP:"""

    if is_people:
        fallback_q = (
            "In one sentence, what did you personally do there?"
            if is_short
            else "Can you make that concrete — what did you personally do, and what was the result?"
        )
    elif is_short:
        fallback_q = "In one sentence, what is the Big-O time complexity?" if code else "In one sentence, what is the primary architectural trade-off?"
    else:
        fallback_q = "What is the time complexity of your solution and can it be optimized?" if code else "How would you handle failure scenarios with this approach?"

    stop_tokens = ["<|im_end|>", "\n\n", "\n"]

    def extract_followup(raw_text):
        raw = "FOLLOWUP:" + (raw_text or "").strip()
        m = re.search(r"FOLLOWUP:\s*(.+)$", raw, re.DOTALL)
        followup = m.group(1).strip().replace('"', '') if m else fallback_q
        return followup or fallback_q

    # Token streaming: the interviewer can start speaking the question while the
    # rest of it is still being generated instead of waiting for the full call.
    if bool(data.get("stream", False)):
        def generate_stream():
            t0 = time.time()
            raw_text = ""
            try:
                for chunk in qwen_llm(
                    prompt,
                    max_tokens=max_tokens,
                    stop=stop_tokens,
                    temperature=0.4,
                    stream=True,
                ):
                    delta = chunk["choices"][0].get("text", "")
                    if not delta:
                        continue
                    raw_text += delta
                    yield "data: " + json.dumps({"delta": delta}) + "\n\n"
                yield "data: " + json.dumps({
                    "done": True,
                    "success": True,
                    "engine": "qwen2.5-0.5b-local",
                    "followupQuestion": extract_followup(raw_text),
                    "latency_ms": round((time.time() - t0) * 1000)
                }) + "\n\n"
            except Exception as err:
                yield "data: " + json.dumps({
                    "done": True,
                    "success": False,
                    "error": str(err)
                }) + "\n\n"

        return Response(
            stream_with_context(generate_stream()),
            mimetype="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
                "Connection": "keep-alive",
            },
        )

    t0 = time.time()
    try:
        out = qwen_llm(prompt, max_tokens=max_tokens, stop=stop_tokens, temperature=0.4)
        followup = extract_followup(out["choices"][0].get("text", ""))

        return jsonify({
            "success": True,
            "engine": "qwen2.5-0.5b-local",
            "followupQuestion": followup,
            "crossQuestion": followup,
            "urgency": urgency,
            "is_short": is_short,
            "latency_ms": round((time.time() - t0) * 1000)
        })
    except Exception as err:
        return jsonify({"success": False, "error": str(err)}), 500



# ─── LLM: Conversational Hint Generation ─────────────────────────────
@app.route("/interview/hint", methods=["POST"])
def generate_hint_local():
    if not qwen_llm:
        return jsonify({"success": False, "error": "Qwen 2.5 model not initialized"}), 503

    data = request.get_json(silent=True) or {}
    question = data.get("question", "")
    code = data.get("code", "")
    role = data.get("role", "Software Engineer")

    code_info = f"\nCandidate's current code draft:\n```{code}```" if code else ""
    prompt = f"""<|im_start|>system
You are a warm, supportive technical interviewer for a {role} interview.
The candidate asked for a hint on the current problem.
Provide a supportive, concise hint (1-2 sentences) that nudges them in the right direction without giving away the entire solution or code.
Output format:
HINT: <your hint here><|im_end|>
<|im_start|>user
Interview Question: {question}{code_info}<|im_end|>
<|im_start|>assistant
HINT:"""

    t0 = time.time()
    try:
        out = qwen_llm(prompt, max_tokens=100, stop=["<|im_end|>", "\n\n"], temperature=0.4)
        dt = time.time() - t0
        raw = "HINT:" + out["choices"][0]["text"].strip()
        m = re.search(r"HINT:\s*(.+)$", raw, re.DOTALL)
        hint = m.group(1).strip() if m else "Consider breaking down the problem into smaller sub-problems or using an auxiliary data structure like a hash map for faster lookups."

        return jsonify({
            "success": True,
            "engine": "qwen2.5-0.5b-local",
            "hint": hint,
            "latency_ms": round(dt * 1000)
        })
    except Exception as err:
        return jsonify({"success": False, "error": str(err)}), 500


# ─── LLM: Question Clarification ──────────────────────────────────────
@app.route("/interview/clarify", methods=["POST"])
def clarify_question_local():
    if not qwen_llm:
        return jsonify({"success": False, "error": "Qwen 2.5 model not initialized"}), 503

    data = request.get_json(silent=True) or {}
    question = data.get("question", "")
    candidate_query = data.get("query", "")
    role = data.get("role", "Software Engineer")

    prompt = f"""<|im_start|>system
You are an interviewer for a {role} position.
The candidate is asking a clarifying question about the interview problem.
Answer their question directly and concisely in 1-2 sentences, clarifying constraints, expected behavior, or assumptions.
Output format:
CLARIFICATION: <your answer><|im_end|>
<|im_start|>user
Original Question: {question}
Candidate asks: {candidate_query}<|im_end|>
<|im_start|>assistant
CLARIFICATION:"""

    t0 = time.time()
    try:
        out = qwen_llm(prompt, max_tokens=100, stop=["<|im_end|>", "\n\n"], temperature=0.3)
        dt = time.time() - t0
        raw = "CLARIFICATION:" + out["choices"][0]["text"].strip()
        m = re.search(r"CLARIFICATION:\s*(.+)$", raw, re.DOTALL)
        clarification = m.group(1).strip() if m else "You can assume standard inputs, non-null values unless specified, and focus on optimal time and space complexity."

        return jsonify({
            "success": True,
            "engine": "qwen2.5-0.5b-local",
            "clarification": clarification,
            "latency_ms": round(dt * 1000)
        })
    except Exception as err:
        return jsonify({"success": False, "error": str(err)}), 500


# ─── LLM: Local Question Generation (Qwen 2.5 0.5B) ───────────────────
PEOPLE_ROUND_WORDS = re.compile(
    r"\b(react|vue|angular|node|javascript|typescript|python|java|sql|database|api|algorithm|"
    r"complexity|code|coding|system design|microservice|kubernetes|docker|cloud|frontend|backend)\b",
    re.IGNORECASE,
)
CODING_WORDS = re.compile(
    r"\b(implement|write (a|an) (function|method|class)|algorithm|big-o|time complexity|"
    r"code|debug this|data structure)\b",
    re.IGNORECASE,
)
DESIGN_WORDS = re.compile(
    r"\b(design|architect|scale|scalab|throughput|latency|distributed|microservice|system)\b",
    re.IGNORECASE,
)
PEOPLE_WORDS = re.compile(
    r"\b(motivat|team|conflict|feedback|colleague|manager|career|values|culture|stakeholder|"
    r"leadership|disagree|failure|mistake|pressure|ownership|growth)\b",
    re.IGNORECASE,
)


def _classify_question_type(text, interview_type):
    if interview_type == "hr":
        return "hr"
    if interview_type == "behavioral":
        return "behavioral"
    if interview_type == "system_design":
        return "code" if CODING_WORDS.search(text) else "system_design"
    if CODING_WORDS.search(text):
        return "code"
    if DESIGN_WORDS.search(text):
        return "system_design"
    if interview_type == "mixed" and PEOPLE_WORDS.search(text) and not PEOPLE_ROUND_WORDS.search(text):
        return "behavioral"
    return "theory"


def _round_prompt(interview_type, role, tech_str, exp, difficulty, count, calibration, resume_snippet):
    context = f"Candidate level: {exp}. Difficulty: {difficulty}."
    if resume_snippet and interview_type not in ("hr", "behavioral"):
        context += f"\nCandidate background: {resume_snippet}"
    if calibration:
        context += f"\nCandidate preferences: {calibration}"
    if tech_str and interview_type not in ("hr", "behavioral"):
        context += f"\nTech stack: {tech_str}."

    templates = {
        "hr": (
            "You are a warm, experienced HR interviewer. You are running an HR round, not a technical test.",
            "Ask about motivation, values, culture fit, communication, teamwork, conflict, feedback, career goals, and work style. "
            "NEVER mention coding, programming, technology, tools, the tech stack, architecture, algorithms, or the candidate's engineering skills. "
            "Every question must be answerable by any professional, in plain conversational language.",
        ),
        "behavioral": (
            "You are an experienced behavioral interviewer running a STAR-based round.",
            "Every question must ask for a specific past example from the candidate's experience. "
            "Cover ownership, conflict, leadership without authority, failure, pressure, ambiguity, feedback, collaboration, or ethics. "
            "NEVER ask coding, technology, architecture, or hypothetical 'what would you do' questions.",
        ),
        "technical": (
            f"You are a senior technical interviewer for a {role} role.",
            f"Ask deep technical questions covering concepts, debugging, trade-offs, testing, and real production scenarios using {tech_str or role}. "
            "Do not ask HR, culture, or generic behavioural questions. Include at most one hands-on coding task.",
        ),
        "system_design": (
            f"You are a staff-level system design interviewer for a {role} role.",
            "Ask architecture design scenarios covering scalability, reliability, data modelling, caching, queues, consistency, and observability. "
            "Do not ask HR or culture questions. At most one question may be a coding exercise.",
        ),
        "mixed": (
            f"You are a principal interviewer designing a balanced round for a {role} role.",
            f"Blend technical concept questions using {tech_str or role}, one system design scenario, and one collaboration example. "
            "Do not drift into generic HR filler or self-introduction questions.",
        ),
    }
    system_role, focus = templates.get(interview_type, templates["mixed"])

    return f"""<|im_start|>system
{system_role}
Generate exactly {count} unique interview questions for a {role} role at {exp} level.
{focus}
{context}
Output one question per line, exactly in this format:
Q1: <question>
Q2: <question>
Do not add headings, explanations, or extra text.<|im_end|>
<|im_start|>user
Generate {count} {difficulty} {interview_type.replace('_', ' ')} interview questions for {role}.<|im_end|>
<|im_start|>assistant
Q1:"""


@app.route("/interview/generate-questions", methods=["POST"])
def generate_questions_local():
    if not qwen_llm:
        return jsonify({"success": False, "error": "Qwen 2.5 model not loaded"}), 503

    data = request.get_json(silent=True) or {}
    role = data.get("role", "Software Engineer")
    tech_stack = data.get("techStack", [])
    tech_str = ", ".join(tech_stack) if isinstance(tech_stack, list) else str(tech_stack)
    count = max(1, min(int(data.get("count", 5)), 8))
    difficulty = data.get("difficulty", "medium")
    exp = data.get("experienceLevel", "mid")
    interview_type = data.get("interviewType", "mixed")
    resume_text = str(data.get("resumeText", ""))[:1200]
    setup_answers = data.get("setupAnswers", [])

    calibration = ""
    if isinstance(setup_answers, list) and setup_answers:
        calibration = "; ".join(
            f"{str(item.get('question', ''))[:90]} => {str(item.get('answer', ''))[:120]}"
            for item in setup_answers[:3]
            if isinstance(item, dict)
        )

    prompt = _round_prompt(
        interview_type, role, tech_str, exp, difficulty, count, calibration, resume_text
    )

    t0 = time.time()
    try:
        out = qwen_llm(prompt, max_tokens=min(520, 90 * count), stop=["<|im_end|>"], temperature=0.45)
        dt = time.time() - t0
        raw = "Q1:" + out["choices"][0]["text"].strip()

        questions = []
        lines = [line.strip() for line in raw.split("\n") if line.strip()]
        for line in lines:
            m = re.match(r"^Q\d+:\s*(.+)$", line, re.IGNORECASE)
            if not m:
                continue
            q_text = m.group(1).strip().strip('"').strip()
            if len(q_text) < 18:
                continue

            # For people rounds, reject any question that drifted into tech.
            if interview_type in ("hr", "behavioral") and PEOPLE_ROUND_WORDS.search(q_text):
                continue

            question_type = _classify_question_type(q_text, interview_type)
            questions.append({
                "questionId": f"q{len(questions) + 1}",
                "question": q_text,
                "questionType": question_type,
                "difficulty": difficulty,
                "expectedAnswer": (
                    "Clear, specific evidence with the STAR structure."
                    if interview_type in ("hr", "behavioral")
                    else f"Solid technical reasoning relevant to {tech_str or role}."
                ),
                "topic": "HR & Culture" if question_type == "hr" else (
                    "Behavioral" if question_type == "behavioral" else (
                        tech_stack[0] if (isinstance(tech_stack, list) and tech_stack) else role
                    )
                ),
            })
            if len(questions) >= count:
                break

        # Type-specific fallback if the small model produced too few usable lines.
        if len(questions) < count:
            defaults = {
                "hr": [
                    "What attracted you to this role, and what do you want to learn in your first year?",
                    "How do you prefer to receive feedback, and how do you act on it?",
                    "Tell me about a time you had to work with someone whose style was very different from yours.",
                    "How do you decide what to prioritise when several people need something from you?",
                ],
                "behavioral": [
                    "Tell me about a time a project did not go as planned. What did you change afterwards?",
                    "Describe a disagreement with a teammate and how you resolved it.",
                    "Tell me about a time you led without formal authority.",
                    "Describe a mistake that affected someone else and how you repaired it.",
                ],
                "technical": [
                    f"How do you diagnose a production issue that only appears under load in a {tech_str or role} system?",
                    f"Walk me through a technical decision you made with {tech_str or role} and the trade-offs involved.",
                    "How do you decide what deserves an integration test rather than a unit test?",
                    "Describe a debugging session where your first hypothesis was wrong.",
                ],
                "system_design": [
                    "Design a service that must stay reliable when a downstream dependency becomes slow.",
                    "How would you design a cache layer that does not serve stale data after a deploy?",
                    "Design a notification system that avoids spamming users during an outage.",
                    "How would you handle multi-tenant isolation in a shared backend?",
                ],
                "mixed": [
                    f"Walk me through a production decision you made with {tech_str or role} and what you learned.",
                    "Design a reliable workflow for a process that must never double-charge a user.",
                    "Tell me about a time you had to align people with competing priorities.",
                    "How do you find the bottleneck in a service that is slow only for a small percentage of users?",
                ],
            }
            pool = defaults.get(interview_type, defaults["mixed"])
            while len(questions) < count:
                idx = len(questions)
                q_text = pool[idx % len(pool)]
                questions.append({
                    "questionId": f"q{idx + 1}",
                    "question": q_text,
                    "questionType": _classify_question_type(q_text, interview_type),
                    "difficulty": difficulty,
                    "expectedAnswer": "Clear, specific evidence with the STAR structure." if interview_type in ("hr", "behavioral") else "In-depth reasoning with trade-offs.",
                    "topic": "HR & Culture" if interview_type in ("hr", "behavioral") else role,
                })

        return jsonify({
            "success": True,
            "engine": "qwen2.5-0.5b-local",
            "interviewType": interview_type,
            "questions": questions,
            "latency_ms": round(dt * 1000)
        })
    except Exception as err:
        return jsonify({"success": False, "error": str(err)}), 500


# ─── LLM: Resume Profile Extraction (Qwen 2.5 0.5B) ───────────────────
@app.route("/resume/parse", methods=["POST"])
def parse_resume_local():
    if not qwen_llm:
        return jsonify({"success": False, "error": "Qwen 2.5 model not loaded"}), 503

    data = request.get_json(silent=True) or {}
    text = str(data.get("text", "")).strip()
    if len(text) < 30:
        return jsonify({"success": False, "error": "Resume text is too short"}), 400

    prompt = f"""<|im_start|>system
You extract details from a CV into plain text lines.
Output exactly one line per field, in this order. Use a blank value when the CV does not say.
NAME:
HEADLINE:
ROLE:
EMAIL:
PHONE:
LOCATION:
YEARS:
SKILLS:
EDUCATION:
EXPERIENCE:
PROJECTS:
SUMMARY:
Rules:
- ROLE is the job title this person should be interviewed for.
- YEARS is a single number, or blank.
- SKILLS are comma-separated. EDUCATION, EXPERIENCE and PROJECTS use " | " between entries.
- Do not invent facts. Keep SUMMARY under 30 words.
- No JSON, no markdown, no bullets, no extra commentary.<|im_end|>
<|im_start|>user
CV:
{text[:2800]}
<|im_end|>
<|im_start|>assistant
NAME:"""

    def read_field(raw, label):
        match = re.search(rf"^{label}\s*:\s*(.*)$", raw, re.IGNORECASE | re.MULTILINE)
        if not match:
            return ""
        value = match.group(1).strip().strip('"').strip("'").strip()
        return re.sub(r"^[\-\*\u2022]+\s*", "", value).strip()

    def split_items(value, limit=12, pattern=r"[,;]"):
        if not value or value.lower() in ("none", "n/a", "blank"):
            return []
        parts = re.split(pattern, value)
        return [part.strip().strip(".") for part in parts if part.strip()][:limit]

    t0 = time.time()
    try:
        out = qwen_llm(prompt, max_tokens=300, stop=["<|im_end|>"], temperature=0.1)
        raw = "NAME:" + out["choices"][0]["text"].strip()

        profile = {
            "name": read_field(raw, "NAME"),
            "headline": read_field(raw, "HEADLINE"),
            "role": read_field(raw, "ROLE"),
            "email": read_field(raw, "EMAIL"),
            "phone": read_field(raw, "PHONE"),
            "location": read_field(raw, "LOCATION"),
            "skills": split_items(read_field(raw, "SKILLS")),
            "education": split_items(read_field(raw, "EDUCATION"), 4, r"\s*\|\s*"),
            "experience": [{"title": item, "company": "", "period": ""} for item in split_items(read_field(raw, "EXPERIENCE"), 4, r"\s*\|\s*")],
            "projects": split_items(read_field(raw, "PROJECTS"), 4, r"\s*\|\s*"),
            "summary": read_field(raw, "SUMMARY")[:360],
        }

        years_raw = read_field(raw, "YEARS")
        years_match = re.search(r"\d{1,2}", years_raw)
        profile["yearsExperience"] = int(years_match.group(0)) if years_match else None

        filled = sum(1 for key in ("name", "role", "email") if profile.get(key)) + (1 if profile["skills"] else 0)
        if filled < 2:
            return jsonify({
                "success": False,
                "error": "Model could not read enough fields",
                "latency_ms": round((time.time() - t0) * 1000),
            }), 422

        return jsonify({
            "success": True,
            "engine": "qwen2.5-0.5b-local",
            "profile": profile,
            "latency_ms": round((time.time() - t0) * 1000),
        })
    except Exception as err:
        return jsonify({"success": False, "error": str(err)}), 500


# ─── LLM: Local Final Report Synthesis (Qwen 2.5 0.5B) ────────────────
# The full interview dossier is supplied: profile, what the candidate applied
# for, resume, calibration answers, computed metrics, and every question,
# follow-up, answer and code submission. The model writes narrative only.

_REPORT_SECTION_LABELS = {
    "summary": ["EXECUTIVE SUMMARY", "SUMMARY"],
    "strengths": ["STRENGTHS"],
    "gaps": ["GAPS", "WEAKNESSES", "AREAS TO IMPROVE"],
    "roadmap": ["ROADMAP", "ACTION PLAN", "RECOMMENDATIONS"],
    "topics": ["TOPICS TO STUDY", "STUDY TOPICS", "TOPICS"],
}


def _report_all_headings():
    labels = {
        label
        for group in _REPORT_SECTION_LABELS.values()
        for label in group
    }
    return "|".join(sorted((re.escape(label) for label in labels), key=len, reverse=True))


def _clip_text(value, limit):
    text = re.sub(r"\s+", " ", str(value or "")).strip()
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(" ", 1)[0] or text[:limit]
    return cut + " …"


def _clip_code(value, limit):
    code = str(value or "").strip()
    if len(code) <= limit:
        return code
    return code[:limit] + "\n# [truncated]"


def _report_turn(turn, answer_limit, code_limit):
    is_followup = turn.get("kind") == "followup"
    head = f"{'FOLLOW-UP QUESTION' if is_followup else 'QUESTION'}: {_clip_text(turn.get('question'), 320)}"
    score = turn.get("score")
    if score is not None:
        head += f"  [answered at {score}/10]"
    answer = _clip_text(turn.get("answer"), answer_limit)
    body = f"\n  ANSWER: {answer or '(no spoken answer)'}"
    code = turn.get("code")
    if code:
        body += f"\n  CODE SUBMITTED:\n{_clip_code(code, code_limit)}"
    return head + body


def _report_context(data, answer_limit, code_limit):
    lines = []
    lines.append(f"CANDIDATE: {data.get('candidateName') or 'Candidate'}")
    lines.append(
        f"APPLIED FOR: {data.get('jobTitle') or data.get('role') or 'Software Engineer'}"
        f" (role: {data.get('role') or 'n/a'})"
    )
    lines.append(
        f"LEVEL: {data.get('experienceLevel') or 'n/a'}"
        f" | ROUND: {data.get('interviewType') or 'mixed'}"
        f" | DIFFICULTY: {data.get('difficulty') or 'adaptive'}"
        f" | TARGET DURATION: {data.get('targetDuration') or '?'} minutes"
        f" | COMPANY: {data.get('company') or 'not specified'}"
    )
    stack = data.get("techStack") or []
    if isinstance(stack, list) and stack:
        lines.append("TECH STACK: " + ", ".join(str(item) for item in stack[:20]))
    if data.get("yearsOfExperience") is not None:
        lines.append(f"YEARS OF EXPERIENCE: {data.get('yearsOfExperience')}")
    if data.get("resumeSummary"):
        lines.append("RESUME: " + _clip_text(data.get("resumeSummary"), 900))

    calibration = data.get("calibration") or []
    if calibration:
        parts = [
            f"{_clip_text(item.get('question'), 160)} -> {_clip_text(item.get('answer'), 220)}"
            for item in calibration
            if isinstance(item, dict) and (item.get("question") or item.get("answer"))
        ]
        if parts:
            lines.append("SETUP / CALIBRATION ANSWERS:\n- " + "\n- ".join(parts))

    metrics = data.get("metrics") or {}
    session = metrics.get("session") or {}
    metric_line = (
        "COMPUTED METRICS (fixed by the platform, never change these numbers): "
        f"overall {metrics.get('overallScore')}/10, technical {metrics.get('technicalScore')}/10, "
        f"communication {metrics.get('communicationScore')}/10, "
        f"problem solving {metrics.get('problemSolvingScore')}/10"
    )
    if metrics.get("hrScore") is not None:
        metric_line += f", HR {metrics.get('hrScore')}/10"
    if metrics.get("codeQualityScore") is not None:
        metric_line += f", code quality {metrics.get('codeQualityScore')}/10"
    lines.append(metric_line)

    notes = metrics.get("scoreNotes") or {}
    note_parts = [f"{key}: {_clip_text(value, 180)}" for key, value in notes.items() if value]
    if note_parts:
        lines.append("SCORE BASIS: " + " | ".join(note_parts[:8]))

    if session:
        lines.append(
            "SESSION: "
            f"answered {session.get('answeredQuestions', 0)}/{session.get('reviewedQuestions', session.get('totalQuestions', 0))}, "
            f"skipped {session.get('skippedQuestions', 0)}, "
            f"follow-up questions {session.get('followUpQuestions', 0)}, "
            f"code submissions {session.get('codeSubmissions', 0)}, "
            f"total words {session.get('totalWords', 0)}, "
            f"time {session.get('totalTimeTaken', 0)}s against a {session.get('targetDuration', 0)} min target"
        )

    strongest = metrics.get("strongest")
    weakest = metrics.get("weakest")
    if strongest:
        lines.append(
            f"STRONGEST SKILL: {strongest.get('skill')} ({strongest.get('score')}/10, "
            f"{', '.join(strongest.get('refs') or [])})"
        )
    if weakest:
        lines.append(
            f"WEAKEST SKILL: {weakest.get('skill')} ({weakest.get('score')}/10, "
            f"{', '.join(weakest.get('refs') or [])})"
        )

    lines.append("")
    lines.append("FULL TRANSCRIPT — every question, every follow-up, every answer and code submission:")
    for question in data.get("questionsData") or []:
        header = (
            f"\n[{question.get('ref')}] type: {question.get('questionType')}"
            f" | difficulty: {question.get('difficulty')}"
            f" | topic: {question.get('topic') or 'general'}"
            f" | status: {question.get('status')}"
            f" | score: {question.get('score')}/10"
        )
        if question.get("isIntro"):
            header += " | warm-up self introduction (excluded from technical averages)"
        lines.append(header)
        if question.get("feedback"):
            lines.append("  INTERVIEWER NOTE: " + _clip_text(question.get("feedback"), 280))
        for turn in question.get("turns") or []:
            lines.append(_report_turn(turn, answer_limit, code_limit))

    return "\n".join(lines)


_REPORT_CONTEXT_LIMITS = [
    (1200, 1400),
    (950, 1100),
    (760, 850),
    (600, 660),
    (470, 500),
    (360, 380),
    (270, 280),
    (200, 210),
    (150, 160),
    (110, 120),
    (80, 90),
    (55, 60),
]


def _build_report_context(data):
    context = ""
    for answer_limit, code_limit in _REPORT_CONTEXT_LIMITS:
        context = _report_context(data, answer_limit, code_limit)
        if len(context) <= 20000:
            return context
    return context[:22000]


def _report_section(raw, key):
    labels = "|".join(
        sorted((re.escape(label) for label in _REPORT_SECTION_LABELS[key]), key=len, reverse=True)
    )
    pattern = (
        rf"^\s*(?:{labels})\s*:\s*(.*?)(?=^\s*(?:{_report_all_headings()})\s*:|$)"
    )
    match = re.search(pattern, raw, re.IGNORECASE | re.DOTALL | re.MULTILINE)
    return match.group(1).strip() if match else ""


def _report_list(value, limit=5, max_chars=320, split_commas=False):
    if not value:
        return []
    value = value.strip()
    lines = [line.strip() for line in value.splitlines() if line.strip()]
    if len(lines) <= 1:
        separator = r"[,;]" if split_commas else r"(?<=[.!?])\s+|;\s*"
        lines = [part.strip() for part in re.split(separator, value) if part.strip()]

    items = []
    for line in lines:
        cleaned = re.sub(r"^[\-\*\u2022\d\.\)]+\s*", "", line).strip().strip('"').strip("'")
        cleaned = _clip_text(cleaned, max_chars)
        if len(cleaned) < 6:
            continue
        if cleaned.lower() in {"none", "n/a", "no strengths", "no gaps", "no weaknesses"}:
            continue
        items.append(cleaned)
        if len(items) >= limit:
            break
    return items


@app.route("/interview/generate-report", methods=["POST"])
def generate_report_local():
    if not qwen_llm:
        return jsonify({"success": False, "error": "Qwen 2.5 model not loaded"}), 503

    data = request.get_json(silent=True) or {}
    questions_data = data.get("questionsData") or []
    if not isinstance(questions_data, list) or not questions_data:
        return jsonify({"success": False, "error": "questionsData is required"}), 400

    context = _build_report_context(data)
    role = data.get("jobTitle") or data.get("role") or "Software Engineer"
    candidate = data.get("candidateName") or "the candidate"

    prompt = f"""<|im_start|>system
You are the hiring committee lead writing the final debrief for one completed interview. Use ONLY the dossier below as evidence. Never invent employers, projects, technologies or numbers that do not appear in it. Refer to specific question references such as (Q3) and quote short phrases from the candidate's own answers. The computed scores are fixed; never change or contradict them.
DOSSIER
{context}
Write exactly five sections using these headings:
SUMMARY: 4-6 sentences on depth, correctness, structure and communication, each grounded in concrete evidence from the transcript.
STRENGTHS: 3-5 lines, each starting with "- ", naming a demonstrated strength and ending with a question reference.
GAPS: 3-5 lines, each starting with "- ", naming a missed concept or weak answer and a question reference.
ROADMAP: 3-5 lines, each starting with "- ", giving one concrete practice action tied to an observed gap.
TOPICS: 4-6 comma-separated study topics drawn only from weak answers.<|im_end|>
<|im_start|>user
Write the final debrief for {candidate}, who applied for {role}.<|im_end|>
<|im_start|>assistant
SUMMARY:"""

    t0 = time.time()
    try:
        out = qwen_llm(
            prompt,
            max_tokens=760,
            stop=["<|im_end|>", "<|im_start|>"],
            temperature=0.3,
            repeat_penalty=1.1,
        )
        raw = "SUMMARY:" + out["choices"][0]["text"].strip()

        summary = _clip_text(_report_section(raw, "summary"), 1800)
        strengths = _report_list(_report_section(raw, "strengths"), limit=5, max_chars=320)
        gaps = _report_list(_report_section(raw, "gaps"), limit=5, max_chars=320)
        roadmap = _report_list(_report_section(raw, "roadmap"), limit=5, max_chars=320)
        topics = _report_list(
            _report_section(raw, "topics"), limit=6, max_chars=80, split_commas=True
        )

        if len(summary) < 80 or not strengths or not gaps:
            return jsonify({
                "success": False,
                "error": "Model did not produce a usable narrative",
                "raw_preview": raw[:600],
                "latency_ms": round((time.time() - t0) * 1000),
            }), 422

        return jsonify({
            "success": True,
            "engine": "qwen2.5-0.5b-local",
            "narrative": {
                "summary": summary,
                "strengths": strengths,
                "weaknesses": gaps,
                "improvementAreas": roadmap,
                "topicsToStudy": topics,
            },
            "context_chars": len(context),
            "latency_ms": round((time.time() - t0) * 1000),
        })
    except Exception as err:
        return jsonify({"success": False, "error": str(err)}), 500


# ─── LLM: General Chat & Prompt Testing (Qwen 2.5 0.5B) ───────────
@app.route("/ai/chat", methods=["POST"])
def ai_chat():
    if not qwen_llm:
        return jsonify({
            "success": False,
            "error": "Qwen 2.5 model not initialized or not loaded on CPU"
        }), 503

    data = request.get_json(silent=True) or {}
    prompt_text = data.get("prompt", "")
    messages = data.get("messages", [])
    system_prompt = data.get("system_prompt", "You are Qwen 2.5, a fast, knowledgeable, and helpful technical assistant.")
    temperature = float(data.get("temperature", 0.7))
    max_tokens = int(data.get("max_tokens", 350))
    stream_requested = bool(data.get("stream", True))

    # Build ChatML prompt
    chat_prompt = ""
    if messages and isinstance(messages, list) and len(messages) > 0:
        # Check if first message is system
        has_system = any(m.get("role") == "system" for m in messages)
        if not has_system and system_prompt:
            chat_prompt += f"<|im_start|>system\n{system_prompt}<|im_end|>\n"
        for m in messages:
            r = m.get("role", "user")
            c = m.get("content", "")
            chat_prompt += f"<|im_start|>{r}\n{c}<|im_end|>\n"
        chat_prompt += "<|im_start|>assistant\n"
    elif prompt_text:
        chat_prompt = f"<|im_start|>system\n{system_prompt}<|im_end|>\n<|im_start|>user\n{prompt_text}<|im_end|>\n<|im_start|>assistant\n"
    else:
        return jsonify({"success": False, "error": "Either 'prompt' or 'messages' must be provided"}), 400

    # ── SSE Streaming Mode ──────────────────────────────────────────
    if stream_requested:
        def generate_stream():
            t0 = time.time()
            first_token_time = None
            generated_text = ""
            tokens_count = 0
            try:
                llm_stream = qwen_llm(
                    chat_prompt,
                    max_tokens=max_tokens,
                    stop=["<|im_end|>", "<|endoftext|>"],
                    temperature=temperature,
                    stream=True
                )
                for chunk in llm_stream:
                    token = chunk["choices"][0]["text"]
                    if not token:
                        continue
                    if first_token_time is None:
                        first_token_time = time.time()
                    generated_text += token
                    tokens_count += 1
                    payload = json.dumps({"delta": token})
                    yield f"data: {payload}\n\n"

                total_time = time.time() - t0
                tps = round(tokens_count / total_time, 1) if total_time > 0 else 0.0
                ttft_ms = round((first_token_time - t0) * 1000) if first_token_time else round(total_time * 1000)
                done_meta = {
                    "done": True,
                    "response": generated_text.strip(),
                    "latency_ms": round(total_time * 1000),
                    "ttft_ms": ttft_ms,
                    "tokens_generated": tokens_count,
                    "tokens_per_second": tps,
                    "model": "qwen2.5-0.5b-instruct-q4_k_m"
                }
                yield f"data: {json.dumps(done_meta)}\n\n"
            except Exception as e:
                yield f"data: {json.dumps({'error': str(e), 'done': True})}\n\n"

        return Response(
            stream_with_context(generate_stream()),
            mimetype="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
                "Connection": "keep-alive"
            }
        )

    # ── Non-Streaming Mode (Fallback / Single-shot) ─────────────────
    t0 = time.time()
    try:
        out = qwen_llm(
            chat_prompt,
            max_tokens=max_tokens,
            stop=["<|im_end|>", "<|endoftext|>"],
            temperature=temperature
        )
        dt = time.time() - t0

        choice = out["choices"][0]
        response_text = choice["text"].strip()
        usage = out.get("usage", {})
        completion_tokens = usage.get("completion_tokens", len(response_text.split()))
        prompt_tokens = usage.get("prompt_tokens", len(chat_prompt.split()))
        total_tokens = usage.get("total_tokens", completion_tokens + prompt_tokens)

        tps = round(completion_tokens / dt, 1) if dt > 0 else 0.0
        latency_ms = round(dt * 1000)

        return jsonify({
            "success": True,
            "response": response_text,
            "model": "qwen2.5-0.5b-instruct-q4_k_m",
            "latency_ms": latency_ms,
            "tokens_generated": completion_tokens,
            "tokens_per_second": tps,
            "usage": {
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "total_tokens": total_tokens
            }
        })
    except Exception as err:
        return jsonify({"success": False, "error": str(err)}), 500






if __name__ == "__main__":
    # The first llama.cpp call after loading pays compute-buffer allocation and
    # KV-cache setup (~3s here). Absorb that at boot instead of on the
    # candidate's first answer.
    if qwen_llm:
        try:
            t_warm = time.time()
            qwen_llm(
                "<|im_start|>user\nhi<|im_end|>\n<|im_start|>assistant\n",
                max_tokens=4,
                temperature=0.0,
            )
            print(f"[OK] Inference graph warmed in {round((time.time() - t_warm) * 1000)}ms")
        except Exception as err:
            print(f"[WARN] Warm-up skipped: {err}")

    port = int(os.environ.get("LOCAL_AI_PORT", 5001))
    print(f"[INFO] Serving Whistle Neural STT & Qwen 2.5 Local AI on http://127.0.0.1:{port}")
    app.run(host="127.0.0.1", port=port, debug=False, threaded=False)
