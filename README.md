# Tchatche

Apprendre l'anglais en parlant : par message ou au téléphone, avec des personnages inventés joués par une IA open source.

**Ouvrir l'appli : https://darkarrowww.github.io/tchatche/**

## Ce qu'elle fait

- L'anglais que les jeunes parlent vraiment, avec un lexique d'argot UK et US.
- Une séance par jour : réviser, écrire, appeler.
- 24 missions en 6 chapitres, avec 3 objectifs à réussir dans chacune.
- Discussion libre avec Maya, Dex, June, Arthur et Kemi.
- Tes fautes sont surlignées dans tes messages, avec la bonne version et une explication en français.
- Un carnet d'expressions à répétition espacée.

## Les IA utilisées

| Rôle | Avec Groq (clé gratuite) | Dans le navigateur (en test) |
| --- | --- | --- |
| Conversation | GPT-OSS 120B ou 20B | Qwen3.5 2B via WebLLM |
| Écoute | Whisper large v3 turbo | Whisper base |
| Voix | Voix de l'appareil ou Kokoro | Voix de l'appareil ou Kokoro |

La clé Groq est saisie par chaque utilisateur et reste dans son navigateur. Elle n'est jamais dans ce dépôt.

## Lancer en local

Aucune compilation : `python3 -m http.server`, puis http://localhost:8000.

## Licences

Code sous licence MIT. Polices Bricolage Grotesque et Atkinson Hyperlegible : licences dans `fonts/`.
