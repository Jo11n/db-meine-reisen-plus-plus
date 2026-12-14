[English](README.md)

# DB Meine Reisen++

Ein Userscript, das die Deutsche-Bahn-Seite „Meine Reisen" mit einer besseren Übersicht, Änderungsverfolgung und Datenexport erweitert.

![Screenshot](screenshot.png)

## Funktionen

**Vollständige Reiseübersicht**
- Zeigt alle Reisen (bevorstehende und vergangene) in einer Liste ohne Seitenumbrüche
- Zeigt Abfahrtsgleis, Ticketkategorie und Sitzplatzreservierungen direkt in der Liste — ohne jede Fahrt einzeln öffnen zu müssen
- Optionale Links zu externen Zuginfo- und Routingseiten (zugfinder.net, bahn.expert, chuchuu.com, transitous.org)

**Änderungsverfolgung**
- Vergleicht Reisen zwischen Besuchen und hebt Änderungen hervor: Verspätungen, Ausfälle, Fahrplanänderungen, Gleisänderungen, Zugbindung

**Details vergangener Reisen**
- Reichert vergangene Reisen optional mit Informationen aus früheren Besuchen an (Aufgehobene Zugbindugng, Verspätungen, Sitzplatzinfos u. a.)
- Diese Daten werden nur im Browser gespeichert und bauen sich mit der Zeit auf

**Datenexport**
- Export als Kalenderformat (ICS)
- Export aller Reisen als CSV-Tabelle
- PDF-Tickets direkt herunterladen
- Ticket-PDFs über den Ticket-Button oder automatisch auf WebDAV speichern
- Routen als GPX oder GeoJSON exportieren
- Rohdaten einzelner Reisen als JSON herunterladen
- Einstellungen und Änderungsverlauf als Bundle exportieren/importieren

**Automatische Ticketablage**

Aktiviere unter **Reisen-Exporte** die Option **Ticket-PDFs auf WebDAV speichern**. Drei weitere Optionen sind standardmäßig ausgeschaltet.

- Bereits gespeicherte PDFs ersetzen, wenn die DB die Zugbindung aufhebt. Die DB vermerkt das oft auf dem aktualisierten Ticket.
- Fehlende PDFs bei geöffneter Reiseübersicht archivieren, beginnend mit der nächsten Abfahrt.
- Vergangene Reisen einbeziehen, älteste zuerst.

Mehr als 400 Kalendertage nach der Abfahrt ruft das Skript keine Tickets mehr bei der DB ab. Diese Grenze ist geschätzt. Bei älteren Tickets mit gespeicherter Kopie lädt der Ticket-Button das PDF von WebDAV herunter. Antwortet die DB beim automatischen Abruf mit HTTP 500, endet der Durchlauf. Das Skript überspringt dieses Ticket sieben Tage lang und kann beim nächsten Durchlauf mit den übrigen Tickets fortfahren.

Aktualisierungen haben Vorrang. Pro Besuch speichert das Skript bis zu drei PDFs im Abstand von 30 Sekunden. Vorsorglich wartet es zwischen den Durchläufen mindestens 30 Minuten und stellt innerhalb von 24 Stunden höchstens 12 automatische Ticketanfragen. Das gilt für alle Tabs derselben Website in diesem Browser. Du kannst Tickets weiterhin von Hand speichern.

Unter **Änderungen** erscheint pro Durchlauf eine kurze lokale Zusammenfassung. Die rote Zahl zählt nur Reiseänderungen.

**Synchronisierung**
- Verlauf, Tags und Notizen per WebDAV (z. B. Nextcloud) zwischen Browsern synchronisieren
- Reisen als Kalendereinträge per CalDAV-Push in einen CalDAV-Kalender übertragen (z. B. Nextcloud, iCloud) — nur einseitig, Änderungen im Kalender werden nicht zurückgelesen

**Filtern**
- Nach Abfahrts- oder Zielbahnhof filtern
- Nach Zeitraum filtern (letzte 7 / 30 / 90 Tage oder alle)
- Nur Reisen mit Problemen anzeigen
- Nach Tags und Indikatoren filtern
- Getrennte Tabs für bevorstehende und vergangene Reisen

**Tags & Indikatoren**
- Erste Klasse
- Verbindung nicht möglich
- Verbindung wird umgeplant
- Zugbindung
- Abo-Fahrten
- Stornierte Sitzplatz- oder Fahrradreservierungen
- Störungen
- Stummgeschaltete Reisewarnungen
- Eigene Tags

**Deutsch & Englisch**
- Deutsch auf bahn.de, Englisch auf int.bahn.de

---

## Installation

1. **Userscript-Manager installieren**, z. B. [Tampermonkey](https://tampermonkey.net/), [Violentmonkey](https://violentmonkey.github.io/) oder [Greasemonkey](https://www.greasespot.net/)

2. **Script installieren:** [DB Meine Reisen++ installieren](https://raw.githubusercontent.com/Jo11n/db-meine-reisen-plus-plus/main/db-meine-reisen-plus-plus.user.js) — der Userscript-Manager fragt zur Bestätigung

3. **Öffnen:** [bahn.de/meine-reisen](https://www.bahn.de/meine-reisen) aufrufen und auf den schwebenden ++-Button unten rechts klicken

---

## Datenschutz & Sicherheit

**Inoffiziell — Nutzung auf eigene Verantwortung.**

- Läuft vollständig im Browser; standardmäßig verlassen keine Daten das Gerät
- Nutzt standardmäßig ausschließlich die APIs der Deutschen Bahn (dieselben, die die Website selbst verwendet)
- Kein Tracking, keine Drittanbieter-Server (nach extern wird nur verlinkt); bei aktiviertem WebDAV- oder CalDAV-Sync werden Daten an den selbst konfigurierten Server übertragen
- Alle Snapshots und Einstellungen werden lokal im Browser gespeichert

---

## Einschränkungen

- **CalDAV-Push ist einseitig** — in den Kalender übertragene Einträge werden nie zurückgelesen; Änderungen oder Löschungen im Kalender werden ignoriert
- **Nur lesend** — das Script nimmt keine Buchungen vor und ändert nichts am Konto
- **Änderungsverfolgung ohne Garantie** — es werden nur Änderungen erkannt, die die DB-API preisgibt; manche Änderungen können unbemerkt bleiben
- **Browserbezogen** — gespeicherte Daten bleiben im jeweiligen Browser; ein Browserwechsel beginnt von vorne. bahn.de und int.bahn.de teilen keine Daten automatisch (Export/Import-Bundle zur Übertragung nutzen)
- **Details vergangener Reisen bauen sich auf** — standardmäßig deaktiviert; zeigt nur Daten aus bereits gemachten Besuchen
- **Nicht alle Tickettypen oder Flags werden erkannt** — da die API undokumentiert ist, können ungewöhnliche Fälle übersehen werden
- **Externe Links haben Ausnahmen** — Zugnummer- und Routing-Links funktionieren nicht immer zuverlässig
- **Nicht für Mobilgeräte optimiert** — das Panel kann auf kleinen Bildschirmen unfertig wirken

---

## Feedback & Probleme

[Fehler melden oder Feature vorschlagen](https://github.com/Jo11n/db-meine-reisen-plus-plus/issues)

## Lizenz

[MIT-Lizenz](LICENSE)
