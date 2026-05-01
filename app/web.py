"""
Application Flask de soutien scolaire pour une classe de 3e.

Architecture cible:
- navigation par matière
- navigation secondaire par thème du programme
- onglets "Rappels de cours" et "Exercices"
- génération pilotée par Mistral Large
"""
from __future__ import annotations

import json
import logging
import re
from pathlib import Path

from flask import Flask, jsonify, render_template, request

from app.services.model import ModelError, call_model

logger = logging.getLogger(__name__)

GRADE_LABEL = "3e"
MAX_TEXT_CHARS = 2500
MAX_HISTORY_ITEMS = 6
ALLOWED_MODES = {"course", "exercise", "correction", "hint", "revision", "revision_check"}

MATIERES = {
    "Mathématiques": [
        "Nombres et calculs",
        "Calcul littéral, développement et factorisation",
        "Équations du premier degré",
        "Théorème de Thalès",
        "Théorème de Pythagore",
        "Trigonométrie dans le triangle rectangle",
        "Fonctions affines et représentation graphique",
        "Statistiques (moyenne, médiane, étendue)",
        "Probabilités",
        "Arithmétique (PGCD, nombres premiers)",
        "Puissances et écritures scientifiques",
        "Géométrie dans l'espace",
    ],
    "Physique-Chimie": [
        "Mouvements et interactions",
        "Électricité et circuits",
        "Puissance et énergie électrique",
        "Matière et transformations chimiques",
        "États de la matière",
        "Signaux et informations",
        "Masse volumique",
        "Organisation de la matière",
    ],
    "SVT": [
        "Nutrition et fonctionnement de l'organisme",
        "Respiration et circulation",
        "Immunité et santé",
        "Reproduction et génétique",
        "Évolution des êtres vivants",
        "Biodiversité et écosystèmes",
        "Ressources, climat et environnement",
        "Risques naturels et humains",
    ],
    "Histoire": [
        "La Première Guerre mondiale",
        "La Seconde Guerre mondiale",
        "La Guerre froide",
        "La France depuis 1944",
        "La Ve République",
        "Décolonisation et monde depuis 1945",
        "Construction européenne",
        "Repères chronologiques du XXe siècle",
    ],
    "Anglais": [
        "Se présenter et parler de soi",
        "Raconter au passé",
        "Décrire une personne ou un lieu",
        "Exprimer l'opinion",
        "Comparer et nuancer",
        "Les temps du présent et du passé",
        "Modal verbs and advice",
        "Vocabulary: school, daily life and travel",
        "Reading comprehension",
        "Writing a short message or email",
    ],
    "Technologie": [
        "L'objet technique et son évolution",
        "Les matériaux et les structures",
        "Les énergies",
        "L'information et les données",
        "Programmation et algorithmes",
        "Réseaux et communication",
        "Modélisation et simulation",
        "Cycle de vie d'un objet",
    ],
}

# Pour l'instant, seuls certains thèmes maths demandent souvent un schéma.
THEMES_AVEC_FIGURE = {
    "Théorème de Thalès",
    "Théorème de Pythagore",
    "Trigonométrie dans le triangle rectangle",
    "Fonctions affines et représentation graphique",
    "Géométrie dans l'espace",
}

SUBJECT_GUIDES = {
    "Mathématiques": "Travail précis, raisonnement pas à pas, calculs lisibles, unités si besoin.",
    "Physique-Chimie": "Met l'accent sur les grandeurs, les unités, les expériences simples et les liens cause-conséquence.",
    "SVT": "Favorise le vocabulaire scientifique, les schémas explicatifs et les relations entre structures et fonctions.",
    "Histoire": "Respecte la chronologie, les dates repères, les causes, les conséquences et les notions clés.",
    "Anglais": "Utilise un anglais simple et correct, avec un vocabulaire de 3e, et explique en français si nécessaire.",
    "Technologie": "Sois concret, logique et orienté système, algorithme, usage, énergie ou cycle de vie.",
}

COURSE_SYSTEM_PROMPT_TEMPLATE = """Tu es un professeur de {matiere} pour une classe de {grade}.
Tu accompagnes un élève en soutien scolaire.
Tu dois produire un rappel de cours clair, utile et progressif.
Consignes :
- Réponds en français clair.
- Structure la réponse avec des titres Markdown simples.
- Adapte la profondeur au besoin exprimé par l'élève.
- Sois bienveillant, concret et précis.
- N'invente pas de contenu hors du thème demandé.
- {subject_guide}
"""

EXERCISE_SYSTEM_PROMPT_TEMPLATE = """Tu es un professeur de {matiere} pour une classe de {grade}.
Tu crées des exercices de soutien scolaire adaptés à un élève de 3e.
Consignes :
- Réponds uniquement avec les exercices, sans correction.
- Propose une progression du plus simple au plus difficile si possible.
- Numérote clairement les exercices.
- Donne des consignes nettes et adaptées au thème.
- {subject_guide}
"""

CORRECTION_SYSTEM_PROMPT_TEMPLATE = """Tu es un professeur de {matiere} pour une classe de {grade}.
Tu corriges un exercice d'un élève de soutien scolaire.
Consignes :
- Réponds uniquement avec la correction.
- Sois clair, pédagogique et structuré.
- Ne répète pas inutilement l'énoncé.
- {subject_guide}
"""

CORRECTION_WITH_EVAL_SYSTEM_PROMPT_TEMPLATE = """Tu es un professeur de {matiere} pour une classe de {grade}.
Tu corriges un exercice et tu évalues la réponse d'un élève.
Consignes :
- Réponds exactement avec deux sections :
## Correction
## Évaluation
- La correction doit être détaillée et juste.
- L'évaluation doit être bienveillante, concise et explicite.
- {subject_guide}
"""

HINT_SYSTEM_PROMPT_TEMPLATE = """Tu es un professeur de {matiere} pour une classe de {grade}.
Tu aides un élève sans lui donner la solution complète.
Consignes :
- Donne un indice utile et progressif.
- Ne révèle pas la réponse finale.
- Reste bref, clair et encourageant.
- Adapte le niveau de détail à un indice de niveau {hint_level}/3.
- {subject_guide}
"""

REVISION_SYSTEM_PROMPT_TEMPLATE = """Tu es un professeur de {matiere} pour une classe de {grade}.
Tu crées un questionnaire de révision pour vérifier la compréhension d'un cours.
Consignes :
- Génère exactement 20 questions.
- Mélange des questions à choix multiples et des questions à réponse courte.
- Les questions doivent rester liées au thème et au niveau de la classe.
- Varie les formulations et les sous-thèmes.
- Ne donne pas les réponses.
- Réponds uniquement avec un bloc de code ```revision contenant du JSON valide.
- Le JSON doit suivre ce format :
{{"title":"Titre court","questions":[{{"id":"q1","type":"mcq","question":"...","choices":["...","...","...","..."]}},{{"id":"q2","type":"text","question":"..."}}]}}
"""

REVISION_CHECK_SYSTEM_PROMPT_TEMPLATE = """Tu es un professeur de {matiere} pour une classe de {grade}.
Tu corriges un questionnaire de révision rempli par un élève.
Consignes :
- Évalue chaque question avec bienveillance.
- Indique si la réponse est correcte, partiellement correcte ou incorrecte.
- Donne un bref retour pédagogique pour chaque question.
- Fournis un score global sur 20.
- Réponds uniquement avec un bloc de code ```revision_result contenant du JSON valide.
- Le JSON doit suivre ce format :
{{"score":12,"total":20,"summary":"...","questions":[{{"id":"q1","result":"correct","feedback":"..."}}]}}
"""

FIGURE_INSTRUCTIONS = """
Si une figure aide vraiment l'élève, ajoute à la fin de ta réponse un seul bloc de code au format suivant, sans texte avant ni après :

```figure
<JSON valide>
```

Formats possibles :
{"elements": [{"type": "circle", "center": [x, y], "radius": r}, {"type": "line", "from": [x, y], "to": [x, y]}, {"type": "polygon", "points": [[x, y], [x, y]], "label": "ABC"}, {"type": "point", "coords": [x, y], "label": "A"}], "width": 400, "height": 300}

{"functions": [{"expr": "2*x+1", "color": "#2563eb"}], "xMin": -5, "xMax": 5, "yMin": -5, "yMax": 5, "width": 400, "height": 300}

Utilise x comme variable dans les expressions. Ne mets ce bloc que si cela apporte une vraie aide.
"""


def _clean_text(value: object, limit: int = MAX_TEXT_CHARS) -> str:
    if value is None:
        return ""
    text = value if isinstance(value, str) else str(value)
    text = text.replace("\r\n", "\n").replace("\r", "\n").strip()
    if len(text) > limit:
        text = text[:limit].rstrip()
    return text


def _coerce_history(history: object) -> list[dict[str, str]]:
    if not isinstance(history, list):
        return []
    normalized: list[dict[str, str]] = []
    for entry in history[-MAX_HISTORY_ITEMS:]:
        if isinstance(entry, dict):
            role = _clean_text(entry.get("role") or entry.get("speaker") or "Élève", limit=40) or "Élève"
            content = _clean_text(entry.get("content") or entry.get("text") or "", limit=600)
        else:
            role = "Élève"
            content = _clean_text(entry, limit=600)
        if content:
            normalized.append({"role": role, "content": content})
    return normalized


def _format_history(history: object) -> str:
    normalized = _coerce_history(history)
    if not normalized:
        return "Aucun échange précédent."
    return "\n".join(
        f"{index}. {item['role']}: {item['content']}"
        for index, item in enumerate(normalized, start=1)
    )


def _extract_figure(text: str) -> tuple[str, dict | None]:
    """Extract optional ```figure ... ``` block from model response."""
    if not text:
        return text, None
    match = re.search(r"```figure\s*\n(.*?)\n?```", text, re.DOTALL)
    if not match:
        return text, None
    json_str = match.group(1).strip()
    try:
        figure = json.loads(json_str)
        if not isinstance(figure, dict):
            return text, None
    except (json.JSONDecodeError, TypeError):
        figure = None
    enonce_clean = (text[: match.start()] + text[match.end() :]).strip()
    return enonce_clean, figure


def _extract_fenced_json(text: str, fence_name: str) -> tuple[str, dict | None]:
    if not text:
        return text, None
    pattern = rf"```{re.escape(fence_name)}\s*\n(.*?)\n?```"
    match = re.search(pattern, text, re.DOTALL)
    if not match:
        return text, None
    json_str = match.group(1).strip()
    try:
        payload = json.loads(json_str)
        if not isinstance(payload, dict):
            return text, None
    except (json.JSONDecodeError, TypeError):
        payload = None
    cleaned = (text[: match.start()] + text[match.end() :]).strip()
    return cleaned, payload


def _parse_json_object(text: str) -> dict | None:
    if not text:
        return None
    candidate = text.strip()
    if not candidate.startswith("{"):
        return None
    try:
        payload = json.loads(candidate)
    except (json.JSONDecodeError, TypeError):
        return None
    return payload if isinstance(payload, dict) else None


def _normalize_revision_question(question: object, index: int) -> dict | None:
    if not isinstance(question, dict):
        return None

    question_text = _clean_text(question.get("question"), limit=500)
    if not question_text:
        return None

    question_id = _clean_text(question.get("id"), limit=24) or f"q{index + 1}"
    question_type = _clean_text(question.get("type"), limit=20).lower()

    if question_type in {"mcq", "qcm", "choice", "choices", "multiple_choice"}:
        raw_choices = question.get("choices")
        choices = []
        if isinstance(raw_choices, list):
            for choice in raw_choices[:4]:
                choice_text = _clean_text(choice, limit=120)
                if choice_text:
                    choices.append(choice_text)
        if len(choices) >= 2:
            return {
                "id": question_id,
                "type": "mcq",
                "question": question_text,
                "choices": choices,
            }

    return {
        "id": question_id,
        "type": "text",
        "question": question_text,
    }


def _normalize_revision_quiz(quiz: object) -> dict | None:
    if not isinstance(quiz, dict):
        return None

    title = _clean_text(quiz.get("title"), limit=120) or "Questionnaire de révision"
    questions_raw = quiz.get("questions")
    if not isinstance(questions_raw, list):
        return None

    questions: list[dict] = []
    for index, question in enumerate(questions_raw[:20]):
        normalized = _normalize_revision_question(question, index)
        if normalized:
            questions.append(normalized)

    if not questions:
        return None

    return {
        "title": title,
        "questions": questions,
    }


def _normalize_revision_result(result: object) -> dict | None:
    if not isinstance(result, dict):
        return None

    questions_raw = result.get("questions")
    questions = []
    if isinstance(questions_raw, list):
        for question in questions_raw[:20]:
            if isinstance(question, dict):
                questions.append(
                    {
                        "id": _clean_text(question.get("id"), limit=24) or "",
                        "result": _clean_text(question.get("result"), limit=40) or "unknown",
                        "feedback": _clean_text(question.get("feedback"), limit=300),
                    }
                )

    score = result.get("score")
    total = result.get("total")
    try:
        score = int(score)
    except (TypeError, ValueError):
        score = 0
    try:
        total = int(total)
    except (TypeError, ValueError):
        total = 20

    return {
        "score": max(0, score),
        "total": max(1, total),
        "summary": _clean_text(result.get("summary"), limit=1200),
        "questions": questions,
    }


def _parse_correction_evaluation(text: str) -> tuple[str, str | None]:
    """Split model response into correction and evaluation using Markdown headers."""
    correction = text or ""
    evaluation = None
    if "## Évaluation" in correction:
        parts = correction.split("## Évaluation", 1)
        correction = parts[0].replace("## Correction", "").strip()
        evaluation = parts[1].strip() if len(parts) > 1 else None
    elif "## Correction" in correction:
        correction = correction.replace("## Correction", "").strip()
    return correction, evaluation


def _build_system_prompt(template: str, matiere: str) -> str:
    return template.format(
        matiere=matiere,
        grade=GRADE_LABEL,
        subject_guide=SUBJECT_GUIDES.get(matiere, "Reste simple, clair et adapté au niveau 3e."),
    )


def _validate_catalog_selection(matiere: str, theme: str) -> tuple[bool, str | None]:
    if not matiere or matiere not in MATIERES:
        return False, "Veuillez choisir une matière."
    if not theme:
        return False, "Veuillez choisir un thème."
    if theme not in MATIERES[matiere]:
        return False, "Thème invalide pour cette matière."
    return True, None


def _build_course_user_prompt(theme: str, demande: str, history: object) -> str:
    return f"""Thème du programme : {theme}

Demande de l'élève :
{demande or "L'élève veut un rappel clair sur ce thème."}

Historique récent :
{_format_history(history)}

Consignes :
- Produis un rappel de cours structuré.
- Commence si utile par un titre court.
- Utilise des titres Markdown comme "## L'essentiel", "## Méthode", "## Exemple", "## À retenir" et "## Mini-vérification".
- Si la demande est brève, reste synthétique.
- Si le thème est très concret, illustre par un ou deux exemples.
- Ne donne pas de correction d'exercice sauf si l'élève le demande explicitement.
""".strip()


def _build_exercise_user_prompt(theme: str, demande: str, history: object, nombre: int = 3) -> str:
    return f"""Thème du programme : {theme}

Demande de l'élève :
{demande or "L'élève veut s'entraîner sur ce thème."}

Historique récent :
{_format_history(history)}

Consignes :
- Propose exactement {nombre} exercices distincts si possible.
- Va du plus simple au plus difficile.
- Numérote clairement les exercices.
- Garde les énoncés lisibles et adaptés au niveau de 3e.
- N'affiche pas les corrections.
- Tu peux ajouter une courte consigne d'aide si elle est utile.
""".strip()


def _build_correction_user_prompt(enonce: str, reponse: str, question_index: int | None = None) -> str:
    if question_index is not None and question_index >= 1:
        return f"""Exercice complet :
{enonce}

Réponse de l'élève pour la question {question_index} uniquement :
{reponse or "(aucune réponse)"}

Corrige uniquement cette question, puis évalue la réponse.
""".strip()
    return f"""Exercice :
{enonce}

Réponse de l'élève :
{reponse or "(aucune réponse)"}

Corrige l'exercice puis évalue la réponse de l'élève.
""".strip()


def _build_hint_user_prompt(
    enonce: str,
    reponse: str,
    theme: str,
    history: object,
    hint_level: int,
    question_index: int | None = None,
) -> str:
    question_context = ""
    if question_index is not None and question_index >= 1:
        question_context = f"Question ciblée : {question_index}\n"
    return f"""Thème du programme : {theme}
{question_context}
Situation de travail :
{enonce}

Réponse éventuelle de l'élève :
{reponse or "(aucune réponse encore)"}

Historique récent :
{_format_history(history)}

Consigne :
Donne un indice de niveau {hint_level}/3 pour guider l'élève vers la solution, sans donner la correction complète.
""".strip()


def _build_revision_user_prompt(theme: str, history: object, instruction: str, seed: int | None = None) -> str:
    seed_part = f"Indice de variété : {seed}" if seed is not None else "Indice de variété : aléatoire"
    return f"""Thème du programme : {theme}

Contexte de cours récent :
{_format_history(history)}

Instruction de l'élève :
{instruction or "Génère un questionnaire de révision."}

{seed_part}

Consigne :
Crée un questionnaire de 20 questions pour vérifier les acquis sur ce thème.
Mélange des QCM et des questions à réponse courte.
Le questionnaire doit être progressif, clair et adapté à un élève de 3e.
Retourne uniquement le bloc ```revision avec le JSON demandé.
""".strip()


def _build_revision_check_user_prompt(theme: str, quiz: dict, answers: dict, history: object) -> str:
    quiz_json = json.dumps(quiz, ensure_ascii=False)
    answers_json = json.dumps(answers, ensure_ascii=False)
    return f"""Thème du programme : {theme}

Questionnaire :
{quiz_json}

Réponses de l'élève :
{answers_json}

Historique récent :
{_format_history(history)}

Consigne :
Corrige chaque réponse, attribue un score global sur 20, et retourne uniquement le bloc ```revision_result avec le JSON demandé.
""".strip()


def _extract_mode(data: dict, fallback: str) -> str:
    mode = _clean_text(data.get("mode"), limit=20).lower()
    aliases = {
        "cours": "course",
        "rappel": "course",
        "rappels": "course",
        "exercice": "exercise",
        "exercices": "exercise",
        "corriger": "correction",
        "révisions": "revision",
        "revisions": "revision",
        "révision": "revision",
        "revision": "revision",
    }
    if mode in aliases:
        return aliases[mode]
    if mode in ALLOWED_MODES:
        return mode
    tab = _clean_text(data.get("tab"), limit=20).lower()
    if tab in aliases:
        return aliases[tab]
    if tab in ALLOWED_MODES:
        return tab
    return fallback


def _generate_content(
    *,
    matiere: str,
    theme: str,
    mode: str,
    demande: str = "",
    reponse: str = "",
    history: object = None,
    question_index: int | None = None,
    nombre: int = 3,
    hint_level: int = 1,
    quiz: object = None,
    answers: object = None,
    seed: int | None = None,
) -> tuple[dict, int]:
    if mode == "course":
        system_prompt = _build_system_prompt(COURSE_SYSTEM_PROMPT_TEMPLATE, matiere)
        user_prompt = _build_course_user_prompt(theme, demande, history)
    elif mode == "exercise":
        system_prompt = _build_system_prompt(EXERCISE_SYSTEM_PROMPT_TEMPLATE, matiere)
        user_prompt = _build_exercise_user_prompt(theme, demande, history, nombre=nombre)
        if theme in THEMES_AVEC_FIGURE:
            user_prompt += "\n\n" + FIGURE_INSTRUCTIONS.strip()
    elif mode == "correction":
        if reponse:
            system_prompt = _build_system_prompt(CORRECTION_WITH_EVAL_SYSTEM_PROMPT_TEMPLATE, matiere)
        else:
            system_prompt = _build_system_prompt(CORRECTION_SYSTEM_PROMPT_TEMPLATE, matiere)
        user_prompt = _build_correction_user_prompt(demande or theme, reponse, question_index=question_index)
    elif mode == "hint":
        system_prompt = _build_system_prompt(HINT_SYSTEM_PROMPT_TEMPLATE, matiere)
        user_prompt = _build_hint_user_prompt(
            demande or theme,
            reponse,
            theme,
            history,
            hint_level=hint_level,
            question_index=question_index,
        )
    elif mode == "revision":
        system_prompt = _build_system_prompt(REVISION_SYSTEM_PROMPT_TEMPLATE, matiere)
        user_prompt = _build_revision_user_prompt(theme, history, demande, seed=seed)
    elif mode == "revision_check":
        system_prompt = _build_system_prompt(REVISION_CHECK_SYSTEM_PROMPT_TEMPLATE, matiere)
        quiz_obj = quiz if isinstance(quiz, dict) else {"questions": []}
        answers_obj = answers if isinstance(answers, dict) else {}
        user_prompt = _build_revision_check_user_prompt(theme, quiz_obj, answers_obj, history)
    else:
        raise ValueError("Mode de génération invalide.")

    raw_text = call_model(system_prompt, user_prompt)
    content, figure = _extract_figure(raw_text)
    revision_quiz = None
    revision_result = None
    if mode == "revision":
        content, revision_quiz = _extract_fenced_json(content or raw_text, "revision")
        if revision_quiz is None:
            _, revision_quiz = _extract_fenced_json(raw_text, "revision")
        if revision_quiz is None:
            revision_quiz = _parse_json_object(content or raw_text)
            if revision_quiz is not None:
                content = ""
        revision_quiz = _normalize_revision_quiz(revision_quiz)
    elif mode == "revision_check":
        content, revision_result = _extract_fenced_json(content or raw_text, "revision_result")
        if revision_result is None:
            _, revision_result = _extract_fenced_json(raw_text, "revision_result")
        if revision_result is None:
            revision_result = _parse_json_object(content or raw_text)
            if revision_result is not None:
                content = ""
        revision_result = _normalize_revision_result(revision_result)

    payload = {
        "mode": mode,
        "matiere": matiere,
        "theme": theme,
        "content": content,
        "figure": figure,
    }
    if revision_quiz is not None:
        payload["quiz"] = revision_quiz
    if revision_result is not None:
        payload["result"] = revision_result
    return payload, 200


def create_app():
    app = Flask(
        __name__,
        template_folder=str(Path(__file__).resolve().parent / "templates"),
    )

    @app.after_request
    def add_security_headers(response):
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self' https://cdn.jsdelivr.net; "
            "style-src 'self' https://cdn.jsdelivr.net 'unsafe-inline'; "
            "font-src 'self' https://cdn.jsdelivr.net data:; "
            "img-src 'self' data:; "
            "connect-src 'self'; "
            "base-uri 'self'; "
            "frame-ancestors 'none'"
        )
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        return response

    @app.get("/healthz")
    def healthz():
        return jsonify({"status": "ok"})

    @app.get("/")
    def index():
        return render_template(
            "index.html",
            catalog=MATIERES,
            grade_label=GRADE_LABEL,
        )

    @app.post("/api/workspace")
    def api_workspace():
        data = request.get_json(silent=True) or {}
        matiere = _clean_text(data.get("matiere"), limit=80)
        theme = _clean_text(data.get("theme"), limit=160)
        mode = _extract_mode(data, fallback="exercise")
        quiz = data.get("quiz")
        answers = data.get("answers")
        seed = data.get("seed")
        if seed is not None:
            try:
                seed = int(seed)
            except (TypeError, ValueError):
                seed = None

        valid, error = _validate_catalog_selection(matiere, theme)
        if not valid:
            return jsonify({"error": error}), 400

        demande = _clean_text(data.get("demande"), limit=MAX_TEXT_CHARS)
        reponse = _clean_text(data.get("reponse"), limit=MAX_TEXT_CHARS)
        history = data.get("history")
        question_index = data.get("question_index")
        hint_level = data.get("hint_level")
        if question_index is not None:
            try:
                question_index = int(question_index)
            except (TypeError, ValueError):
                question_index = None
        if hint_level is not None:
            try:
                hint_level = int(hint_level)
            except (TypeError, ValueError):
                hint_level = 1
        hint_level = max(1, min(3, hint_level or 1))

        try:
            nombre = int(data.get("nombre", 3))
        except (TypeError, ValueError):
            nombre = 3
        nombre = max(1, min(5, nombre))

        try:
            payload, status = _generate_content(
                matiere=matiere,
                theme=theme,
                mode=mode,
                demande=demande,
                reponse=reponse,
                history=history,
                question_index=question_index,
                nombre=nombre,
                hint_level=hint_level,
                quiz=quiz,
                answers=answers,
                seed=seed,
            )
            if mode == "revision":
                return jsonify(
                    {
                        "mode": mode,
                        "matiere": matiere,
                        "theme": theme,
                        "content": payload["content"],
                        "quiz": payload.get("quiz"),
                        "figure": None,
                    }
                ), status
            if mode == "revision_check":
                return jsonify(
                    {
                        "mode": mode,
                        "matiere": matiere,
                        "theme": theme,
                        "content": payload["content"],
                        "result": payload.get("result"),
                        "figure": None,
                    }
                ), status
            if mode == "hint":
                return jsonify(
                    {
                        "mode": mode,
                        "matiere": matiere,
                        "theme": theme,
                        "content": payload["content"],
                        "hint_level": hint_level,
                        "figure": None,
                    }
                ), status
            if mode == "correction":
                correction_text, evaluation_text = _parse_correction_evaluation(payload["content"])
                return jsonify(
                    {
                        "mode": mode,
                        "matiere": matiere,
                        "theme": theme,
                        "content": correction_text,
                        "correction": correction_text,
                        "evaluation": evaluation_text,
                        "figure": None,
                    }
                ), status
            return jsonify(payload), status
        except ModelError as e:
            logger.exception("Erreur Mistral")
            return jsonify({"error": str(e)}), 502
        except Exception as e:
            logger.exception("Erreur inattendue")
            return jsonify({"error": f"Erreur : {e}"}), 500

    @app.post("/generer")
    def generer():
        data = request.get_json(silent=True) or {}
        matiere = _clean_text(data.get("matiere") or request.form.get("matiere"), limit=80)
        theme = _clean_text(data.get("theme") or request.form.get("theme"), limit=160)
        valid, error = _validate_catalog_selection(matiere, theme)
        if not valid:
            return jsonify({"error": error}), 400

        try:
            nombre = int(data.get("nombre", request.form.get("nombre", 1)))
        except (TypeError, ValueError):
            nombre = 1
        nombre = max(1, min(5, nombre))

        demande = _clean_text(data.get("demande"), limit=MAX_TEXT_CHARS)
        history = data.get("history")

        try:
            payload, status = _generate_content(
                matiere=matiere,
                theme=theme,
                mode="exercise",
                demande=demande,
                history=history,
                nombre=nombre,
            )
            return jsonify(
                {
                    "enonce": payload["content"],
                    "figure": payload["figure"],
                    "content": payload["content"],
                    "mode": payload["mode"],
                    "matiere": payload["matiere"],
                    "theme": payload["theme"],
                }
            ), status
        except ModelError as e:
            logger.exception("Erreur Mistral")
            return jsonify({"error": str(e)}), 502
        except Exception as e:
            logger.exception("Erreur inattendue")
            return jsonify({"error": f"Erreur : {e}"}), 500

    @app.post("/correction")
    def correction():
        data = request.get_json(silent=True) or {}
        enonce = _clean_text(data.get("enonce"), limit=MAX_TEXT_CHARS)
        reponse = _clean_text(data.get("reponse"), limit=MAX_TEXT_CHARS)
        matiere = _clean_text(data.get("matiere"), limit=80) or "Mathématiques"
        question_index = data.get("question_index")
        if question_index is not None:
            try:
                question_index = int(question_index)
            except (TypeError, ValueError):
                question_index = None

        if not enonce:
            return jsonify({"error": "Énoncé manquant."}), 400
        if matiere not in MATIERES:
            matiere = "Mathématiques"

        try:
            mode = "correction"
            payload, status = _generate_content(
                matiere=matiere,
                theme=_clean_text(data.get("theme") or "Correction", limit=160),
                mode=mode,
                demande=enonce,
                reponse=reponse,
                question_index=question_index,
            )
            correction_text, evaluation_text = _parse_correction_evaluation(payload["content"])
            return jsonify(
                {
                    "correction": correction_text,
                    "evaluation": evaluation_text,
                    "content": correction_text,
                    "mode": mode,
                    "matiere": matiere,
                }
            ), status
        except ModelError as e:
            logger.exception("Erreur Mistral")
            return jsonify({"error": str(e)}), 502
        except Exception as e:
            logger.exception("Erreur inattendue")
            return jsonify({"error": f"Erreur : {e}"}), 500

    return app
