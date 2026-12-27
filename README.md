# Tchatche

Apprendre l'anglais en parlant : par message ou au téléphone, avec des personnages inventés joués par une IA open source.

**Ouvrir l'appli : https://darkarrowww.github.io/tchatche/**

## Ce qu'elle fait

- L'anglais que les jeunes parlent vraiment, avec un lexique d'argot UK et US.
- Une séance par jour : réviser, écrire, appeler.
- 24 missions en 6 chapitres, avec 3 objectifs à réussir dans chacune.
- Chaque personnage a une histoire, des goûts et un emploi du temps qui avance jour après jour.
- Discussion libre avec Maya, Dex, June, Arthur, Kemi et Kayla.
- Tes fautes sont surlignées dans tes messages, avec la bonne version et une explication en français.
- S'il te manque un mot, dis-le en français : une note te donne l'anglais, à l'écrit comme en appel.
- Photos : les personnages envoient de vraies photos libres de droits (Wikimedia Commons, Openverse), et tu peux leur envoyer les tiennes.
- En appel, les personnages te laissent chercher tes mots, reposent leur question plus simplement si tu bloques, et rebondissent sur ta réponse. Le bouton FR affiche la traduction de ce qu'ils disent.
- Un carnet d'expressions à répétition espacée.

## Les IA utilisées

| Rôle | Avec Groq (clé gratuite) | Dans le navigateur (en test) |
| --- | --- | --- |
| Conversation | GPT-OSS 120B ou 20B | Qwen3.5 2B via WebLLM |
| Écoute | Whisper large v3 turbo | Whisper base |
| Voix en direct | Piper, sur l'appareil | Piper, sur l'appareil |
| Fin de parole | Silero VAD, sur l'appareil | Silero VAD, sur l'appareil |

La clé Groq est saisie par chaque utilisateur et reste dans son navigateur. Elle n'est jamais dans ce dépôt.

## Lancer en local

Aucune compilation : `python3 -m http.server`, puis http://localhost:8000.

## Licences

Dossier `vendor/` : ONNX Runtime Web (MIT), phonemizer.js (Apache 2.0, contient eSpeak NG sous GPL v3), Silero VAD (MIT), voix Piper VCTK et LibriTTS-R (données CC BY 4.0). Phrases fixes enregistrées avec Kokoro (Apache 2.0).

Code sous licence MIT. Polices Bricolage Grotesque et Atkinson Hyperlegible : licences dans `fonts/`.
