"""
Point d'entrée : charge le .env puis lance l'application Flask.
"""
import os
from pathlib import Path

from dotenv import load_dotenv

# Charger .env avant tout import qui lit os.environ (ex. app.services.model)
env_path = Path(__file__).resolve().parent / ".env"
load_dotenv(env_path)

from app.web import create_app

app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5050"))
    debug = os.environ.get("FLASK_DEBUG", "0") == "1"
    app.run(host="0.0.0.0", port=port, debug=debug)
