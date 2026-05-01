# Évaluation : extension à 3 matières (Technologie, Mathématiques, SVT)

## Opportunité

**Faisabilité technique : élevée.** L’application actuelle est déjà structurée de façon générique :

- Génération d’énoncés via Mistral → **indépendante de la matière** (il suffit d’adapter les prompts et les thèmes).
- Zone de réponse + bouton « Corriger » + correction et évaluation → **réutilisables tels quels** pour les trois matières.
- Rendu Markdown/LaTeX, figures (géométrie, graphiques) → **réutilisables** ; les figures « schéma » (cercles, droites, points) peuvent aussi servir en SVT et en Technologie pour des diagrammes simples.

**Intérêt pédagogique :** un même outil pour réviser Maths, SVT et Techno en 3ème (niveau brevet) garde une expérience cohérente (saisie de réponse, correction, évaluation) tout en changeant uniquement la matière et les thèmes.

---

## Ce qui reste inchangé

| Élément | Commentaire |
|--------|-------------|
| Flux global | Générer → Saisir réponse → Corriger → Voir correction + évaluation |
| Appel API Mistral | Un seul type d’appel (génération, puis correction/évaluation) |
| Frontend | Zone réponse, bouton Corriger, blocs correction / évaluation, rendu Markdown + LaTeX |
| Format figure (JSON) | Cercle, ligne, polygone, point : utilisable en Maths (déjà), SVT (schémas, cycles), Techno (schémas, flux) |

---

## Ce qu’il faut adapter

### 1. Choix de la matière (frontend + backend)

- **Frontend :** un premier sélecteur « Matière » : Technologie | Mathématiques | SVT.
- **Backend :** une structure du type `MATIERES = { "Mathématiques": [thèmes...], "SVT": [thèmes...], "Technologie": [thèmes...] }`.
- La route `/generer` reçoit `matiere` + `theme` (le thème est alors pris dans la liste de la matière choisie).

### 2. Thèmes par matière (programme 3ème)

- **Mathématiques :** déjà en place (Thalès, Pythagore, fonctions affines, etc.).
- **SVT :** à définir selon le programme officiel (ex. : corps humain et santé, génétique, écosystèmes, planète Terre, etc.).
- **Technologie :** à définir (ex. : programmation, réseaux, objet technique, matériaux, énergies, etc.).

Il faudra une liste de thèmes par matière, cohérente avec le programme de 3ème / brevet.

### 3. Prompts paramétrés par matière

- **Génération :** remplacer « professeur de mathématiques » par « professeur de [matière] » et conserver le niveau (3ème, brevet). Le reste des consignes (énoncé seul, numérotation, pas d’intro longue) reste valable.
- **Correction / évaluation :** même idée : « Tu es un professeur de [matière] pour une classe de 3ème... ». Les consignes (correction détaillée, évaluation bienveillante en deux sections) restent les mêmes.

Côté code : prompts en template avec `matiere` en variable, ou dictionnaire de prompts par matière si vous voulez des formulations un peu différentes par discipline.

### 4. Figures selon la matière

- **Mathématiques :** conserver la logique actuelle (géométrie + graphiques de fonctions) et la liste `THEMES_AVEC_FIGURE` pour les thèmes concernés.
- **SVT / Technologie :** 
  - Option A (simple) : ne pas demander de bloc `figure` dans un premier temps (pas de liste « thèmes avec figure » pour ces matières).
  - Option B : réutiliser le même format (éléments : cercle, ligne, polygone, point) pour des schémas simples (cycle, schéma de principe, etc.) en adaptant les instructions dans le prompt (ex. « Si un schéma est utile, décris-le au format figure avec elements... »).

Recommandation : commencer par l’option A pour SVT et Techno, puis ajouter l’option B si besoin.

---

## Synthèse des modifications à prévoir

| Composant | Modification |
|-----------|--------------|
| `app/web.py` | `MATIERES` (ou équivalent) avec 3 listes de thèmes ; paramètre `matiere` dans `/generer` ; prompts (génération + correction) qui utilisent `matiere` ; figures conditionnées par matière (au moins garder figures pour Maths). |
| `app/templates/index.html` | Sélecteur « Matière » ; liste des thèmes du `<select>` remplie en fonction de la matière (JS ou deux selects : un pour matière, un pour thème). |
| Données | Définir les listes de thèmes SVT et Technologie (référence programme 3ème). |

---

## Risques et points d’attention

1. **Qualité des thèmes :** la pertinence des exercices dépendra de la précision des intitulés de thèmes (alignés avec le programme).
2. **Figures en Techno / SVT :** si vous demandez des figures plus tard, Mistral devra produire un JSON cohérent ; des consignes très claires dans le prompt et éventuellement quelques exemples aideront.
3. **LaTeX :** surtout utile en Maths ; en SVT et Techno, formules possibles mais moins centrales. Le rendu actuel (Markdown + LaTeX) reste utilisable pour les trois matières.

---

## Conclusion

L’extension à trois matières (Technologie, Mathématiques, SVT) est **opportun et réalisable** avec l’architecture actuelle. L’essentiel du travail consiste à :

- Introduire le choix de matière et les listes de thèmes par matière.
- Paramétrer les prompts par matière.
- Garder la logique des figures pour les maths et, au besoin, l’étendre plus tard aux deux autres matières.

Si vous souhaitez, la prochaine étape peut être d’implémenter concrètement le sélecteur de matière, les thèmes SVT/Techno et les prompts paramétrés dans le code.
