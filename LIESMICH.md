---
titel: Lernplattform Schwerpunkt – Anleitung
zweck: Was die App kann, wie du sie startest und wie Handy und PC später abgeglichen werden
stand: 2026-12-01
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

## Handy und PC abgleichen (noch nicht eingerichtet)

Vorschlag, beides kostenlos:

- **Die App selbst** liegt auf **GitHub Pages** (kostenlose Internetadresse, z. B. `https://schnabel4u.github.io/lernplattform/`). Dort liegt nur der Programmcode, **keine** Skripte, Karten oder Lernstände.
- **Deine Daten** gleicht die App über **deine eigene Dropbox** ab. Sie bekommt dort nur einen eigenen Ordner `Apps/Lernplattform` und sieht den Rest deiner Dropbox nicht. Es gibt keinen fremden Server dazwischen.

Dafür nötig (erst nach deinem OK):
1. Code in ein neues GitHub-Repository legen und GitHub Pages einschalten. Hinweis: Bei kostenlosen Konten ist das Repository öffentlich sichtbar – es enthält aber nur den Code.
2. Auf `dropbox.com/developers/apps` eine „App“ anlegen: *Scoped access* ⇒ *App folder*, Name z. B. „Lernplattform“, unter *Permissions* `files.content.read` und `files.content.write` anhaken, unter *Redirect URIs* die Pages-Adresse eintragen. Den **App key** kopieren.
3. Die App im Handy-Browser öffnen ⇒ **Daten** ⇒ App key einfügen ⇒ **Mit Dropbox verbinden**. Dasselbe am PC (über die Internetadresse, nicht über die lokale Datei).
4. Auf dem Handy: Browser-Menü ⇒ **Zum Startbildschirm hinzufügen**. Dann startet die App wie eine normale App, auch offline.

Bis dahin geht der Abgleich von Hand: **Daten ⇒ Sicherung herunterladen** auf dem einen Gerät, **Sicherung einspielen** auf dem anderen.

## Technik in einem Satz

Reines HTML/JavaScript ohne Installation; Speicher im Browser (IndexedDB); Wiederholungsabstände nach dem SM-2-Prinzip (Nochmal/Schwer/Gut/Leicht).

## Noch offen

- Abgleich über Dropbox ist eingebaut, aber erst testbar, wenn die App online ist.
- Offline-Start auf dem Handy erst nach dem Online-Stellen testbar.
- Karten sind ihrem Deck und Gebiet zugeordnet, noch nicht einzelnen Skriptkapiteln.
- Gebiete pro Datei lassen sich unter „Daten“ ändern, falls die automatische Zuordnung danebenliegt (z. B. Kurzskript Übungsklausur IPR).
