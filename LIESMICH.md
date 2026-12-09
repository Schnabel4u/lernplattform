---
titel: Lernplattform Schwerpunkt – Anleitung
zweck: Was die App kann, wie du sie startest und wie Handy und PC später abgeglichen werden
stand: 2026-12-09
---

# Lernplattform Schwerpunkt (erstes Grundgerüst)

Eine kleine Web-App nur für den Schwerpunkt (IPR und Arbeitsrecht). Sie liest deine vorhandenen Skripte, Karteikarten und Fallsammlungen aus der Ablage ein und führt dich durch die Lernkette:

1. **Skript** lesen (Hintergrund) und das Kapitel als „gelesen“ markieren
2. **Mindmap** am nächsten Tag: Die Gliederung des Kapitels ist verdeckt, du überlegst erst selbst und deckst dann auf. Wackelige Punkte markierst du mit ⚑.
3. **Falltraining**: Ein zufälliger Fall aus Gebieten, die du schon gelesen hast. Erst selbst dem Gebiet zuordnen, dann Skizze, dann Lösung vergleichen.
4. **Karteikarten** als gezielte Ergänzung, mit Wiederholungsabständen wie bei einem Karteikasten (Kasten 1–5).

Dazu: **Themenbaum** (Fach ⇒ Gebiet ⇒ Skript ⇒ Kapitel), **Inbox** für abgetippte Mitschriften und **Statistik** je Rechtsgebiet.

## Sofort ausprobieren (nur auf dem PC, ohne Konto)

1. Im Explorer den Ordner `Dokumente\Ablage\10_Studium\Lernplattform` öffnen.
2. Rechtsklick auf `index.html` ⇒ **Öffnen mit** ⇒ **Microsoft Edge** (oder Chrome).
3. In der App links auf **Daten** klicken ⇒ **Ordner wählen** ⇒ `Schwerpunkt-IPR` auswählen ⇒ **Hochladen** bestätigen.
   Keine Sorge: Das Wort „Hochladen“ ist nur die Standardfrage des Browsers. Die Dateien werden nur in den Browser auf deinem PC gelesen, nichts verlässt den Rechner.
4. Die Liste prüfen (Art, Fach, Gebiet sind vorausgefüllt; Lernplan, Markierungssystem usw. sind abgewählt) ⇒ **einlesen**.
5. Dasselbe mit `Schwerpunkt-Arbeitsrecht`.

Wichtig: So gespeichert, liegt der Lernstand nur in diesem Browser auf diesem PC. Für das Handy braucht es den Schritt unten.

## Was mit deinen Dateien passiert

- Deine Originale werden **nur gelesen, nie verändert**.
- Liest du später eine neuere Fassung derselben Datei ein (gleicher Name, anderes Datum vorne), ersetzt sie die alte. Dein Lernstand bleibt erhalten, solange die Überschrift bzw. die Kartenfrage gleich bleibt.
- Karten werden im RemNote-Format gelesen (`Frage→Antwort` und `Frage>>>` mit eingerückten Antworten). Karten mit leerer Rückseite zeigt die App unter „Daten“ als Warnung an.

## Handy und PC abgleichen

- **Adresse der App:** https://schnabel4u.github.io/lernplattform/ (GitHub Pages, Repository `Schnabel4u/lernplattform`, öffentlich, enthält nur den Programmcode).
- **Abgleich:** über deine Dropbox, Dropbox-App „Lernplattform-Schwerpunkt“ (nur eigener App-Ordner `Apps/Lernplattform-Schwerpunkt`).
- **Einmal pro Gerät:** App über die Adresse öffnen ⇒ **Daten** ⇒ **Mit Dropbox verbinden** ⇒ bei Dropbox „Zulassen“.
- **Handy:** Browser-Menü ⇒ **Zum Startbildschirm hinzufügen**.
- **Code ändern:** geänderte Dateien in diesem Ordner auf GitHub hochladen; die App lädt die neue Fassung beim nächsten Öffnen.

## An einem fremden Rechner (Uni-PC, Bibliothek)

Skripte, Karten und Lernstand liegen in deiner Dropbox, nicht im Browser. Ein neuer Browser ist deshalb erst leer.

1. **https://schnabel4u.github.io/lernplattform/#/verbinden** öffnen (Lesezeichen lohnt sich).
2. Bei Dropbox anmelden, falls gefragt. Die App lädt danach alles von selbst.
3. Am Ende an fremden Rechnern **Daten ⇒ Trennen** (meldet nur diesen Browser ab, deine Daten bleiben in Dropbox) und bei dropbox.com abmelden.

Am eigenen Rechner bleibt die Verbindung dauerhaft bestehen. Uni-Rechner, die beim Abmelden alles löschen, fragen beim nächsten Mal wieder nach Schritt 1.

## Mindmaps (nur deine eigenen)

Die App erzeugt keine eigenen Mindmaps mehr. Deine Mindmaps baust du in der Mindmap-Werkstatt (https://claude.ai/artifact/MpzUnURWj3ZofakcXq1tTN, gespeichert in deinem Claude-Konto).

- Du legst selbst fest, welche Themen eine Mindmap abdeckt: ganzes Gebiet, ganzes Skript oder beliebige einzelne Kapitel (Themenbaum ⇒ „+ Neue Mindmap“ beim Gebiet oder „+“ beim Kapitel). Später änderbar über „Themen ändern“.
- Im Themenbaum steht bei jedem Kapitel gefüllt der Name der Mindmap(s), die es abdecken; gestrichelt „+“ heißt: noch keine.
- Beim Anlegen öffnet sich die Werkstatt mit einer leeren Mindmap unter diesem Namen. Eine schon vorhandene Werkstatt-Mindmap kannst du über ihre Adresse (`…#m-…`) verknüpfen.
- Nach dem Abfragen in der Werkstatt bewertest du dich in der App (Kaum/Lückenhaft/Gut/Sicher); daraus plant sie die nächste Wiederholung und die Prozent-Statistik. Eine Gebiets-Mindmap zählt für alle Kapitel des Gebiets.
- „Für Mindmap“-Markierungen aus dem Skript stehen auf der Mindmap-Seite als Liste zum Übertragen und Abhaken.

Ohne Verbindung geht der Abgleich von Hand: **Daten ⇒ Sicherung herunterladen** auf dem einen Gerät, **Sicherung einspielen** auf dem anderen.

## Technik in einem Satz

Reines HTML/JavaScript ohne Installation; Speicher im Browser (IndexedDB); Wiederholungsabstände nach dem SM-2-Prinzip (Nochmal/Schwer/Gut/Leicht).

## Noch offen

- Offline-Start auf dem Handy erst nach dem Online-Stellen testbar.
- Karten sind ihrem Deck und Gebiet zugeordnet, noch nicht einzelnen Skriptkapiteln.
- Gebiete pro Datei lassen sich unter „Daten“ ändern, falls die automatische Zuordnung danebenliegt (z. B. Kurzskript Übungsklausur IPR).
