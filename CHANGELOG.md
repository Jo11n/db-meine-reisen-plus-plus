# Changelog

All notable changes to this project will be documented in this file.  
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).  
This project uses [Semantic Versioning](https://semver.org/).

---
## [0.19.0]

### Changed
- **Bottom navigation** - switch between Upcoming, Past, Changes and Settings with four large buttons that stay visible while scrolling
- **Trip controls** - ICS and CSV sit beside the trip count, with larger reload and close buttons in the header
- **Order details** - manual and automatic requests share a background queue limited to six per minute across tabs
- **Automatic PDF saves and updates** - up to 10 tickets per batch and 60 requests per 24 hours, with at least 10 seconds between requests and five minutes between batches
- **Debug log** - includes DB rate-limit headers and responses after authentication retries

### Fixed
- **Rate limits** - order requests retry once after DB’s requested delay (HTTP 429) without pausing automatic PDF downloads
- **Ticket downloads** - try the format listed in the cached order first, then other formats if DB rejects it (HTTP 412)
- **Automatic archiving** - if no format works after HTTP 412, skip that ticket for seven days and continue the batch
- **Trips available only from cache** - show saved WebDAV archive status and skip unavailable detail requests during raw JSON export

---
## [0.18.0]

### Added
- **Optional ticket updates** - replace the PDF on WebDAV when the script detects that DB has lifted the train binding
- **Optional automatic archiving** - save up to three missing ticket PDFs to WebDAV per visit, optionally including past trips
- **Ticket activity in Changes** - show a short summary for each batch without increasing the trip change count

### Changed
- **Older tickets** - after an estimated 400-day window, the ticket button retrieves the WebDAV copy or disappears if none is available
- **Automatic retries** - if DB returns HTTP 500, the script stops the batch and skips that ticket for seven days

---
## [0.17.1]

### Fixed
- **trip detail page could reload endlessly** - when the script loaded late it crashed and broke the site's navigation; the reloads soon got the order requests rate-limited (HTTP 429)
- **print filename stayed empty for expired past trips** - now taken from the order when the trip itself is no longer available

---
## [0.17.0]

### Added
- **raw API archive on WebDAV** (developer option) - stores raw API responses as JSON files in `raw/` of the sync folder; a trip-card button shows the archive state and stores on demand; optional incidental collection of responses the script receives anyway
- **save ticket PDFs to WebDAV** - optional; the ticket button uploads to `tickets/` of the sync folder instead of downloading and turns green once stored (state synced across devices)

### Changed
- **WebDAV setting takes a folder URL** - the sync file is `dbmrpp-sync.json` inside it; existing file URLs are migrated automatically
- **missing WebDAV folder is created** - Nextcloud answered the first PUT with 404
- **settings explanations moved behind ⓘ icons** - shown on hover or click, keeping the settings menu compact

---
## [0.16.1] 

### Fixed

- **removed a less than beautiful frame** - it was visible on small screens
- **swichting to past view now always renders saved trips** - or shows a "loading" text 

---
## [0.16.0] - "zusätzlicher Halt zum Ein- und Ausstieg"

### Fixed
- **train-swap badge on trip cards never showed** - `bookedZuege` compared against data the bulk auftrag endpoint never provides; now derived from the train first seen in trip history instead

### Changed
- **plan-change badges now read old → new** - struck-through original time/train shown before the current value, and the train badge sits inline instead of on its own line
- **unified filenames for ticket/calendar/raw-JSON/geo downloads and the print title** - one fixed `date_from-to_order_content.ext` pattern everywhere, umlauts kept instead of stripped

---
## [0.15.3]

- **action button icons could still mismatch size across browsers** - the styling also depended on whether several routing providers were chosen

---
## [0.15.2]

- **action button icons could still mismatch size across browsers** - they were sized in `em` off the button's font-size rather than fixed px like the indicator column


---
## [0.15.1]

### Fixed
- **deleted trips no longer reappear as "entfernt" in the change log** - the WebDAV sync merged snapshots as a union, so a trip deleted on bahn.de was pulled back into the diff baseline from the remote bundle and re-detected as removed every baseline window; the newer snapshot now wins wholesale
- **raw JSON and Fahrgastrechte buttons mismatched size and baseline on mobile** - both still rendered as text glyphs (`{…}`/`§`) instead of SVG icons, so they followed font metrics instead of the fixed icon sizing everything else uses; now Lucide icons like the rest
- **leftover ℹ️ emoji in the trip card cache block** - now Lucide info icon


--- 
## [0.15.0] - "Hochwasser"

### Added
- **indicator column on trip cards** - icons on the left edge show the trip kind (ticket = booking, ticket-x = cancelled, bookmark = saved, repeat = recurring), a bell / crossed-out bell for the notification state (like bahn.de itself), the Zugbindung state (link = in force, green unlink = lifted) and a red broken link when the connection is no longer possible
- **bahn.de routing provider** - opens bahn.de's own Fahrplanauskunft prefilled with the trip's origin, destination and departure time, alongside the existing external providers

### Changed
- **routing providers are now a multi-select** - pick none, some or all; the routing button appears once at least one provider is selected, opens directly with exactly one and shows a chooser with several; chuuchuu is now listed as chuuchuu.com. **Breaking:** the old single-provider setting is not migrated - if you used the routing button, re-select your provider(s) in the settings once
- **seven tags turned into indicators** - "Gemerkt", "Wiederholend", "Storniert", "Keine Benachrichtigungen", "Zugbindung", "Zugbindung aufgehoben" and "Verbindung nicht möglich" no longer appear as tags but as left-column icons; all stay selectable in the tag filter ("Teilweise storniert" remains a tag)
- **tag and note buttons moved to an action column on the right card edge** - active state turns it blue
- **rearranged the title header** - somewhat leaner, and loading indicated integrated in refresh button
- **emojis replaced with clean SVG icons (Lucide)** - consistent monochrome look across platforms, icons inherit text color and size; loading is now a spinner; decorative emojis in labels, tooltips and descriptions were dropped entirely
- **settings section usability** - close button in the Einstellungen row; settings groups now act as an accordion (opening one closes the others)

### Fixed
- **ended trips no longer show up as "Fahrbar" again in the change log** - the disruption flag preserved from cache kept ended trips diffable forever, so the API's cleanup (status reset to FAHRBAR) was logged as a change; only disruptions the API still reports itself keep a trip diffable past its end

---
## [0.14.0] - "Gegenstände auf der Strecke"

### Added
- **the button is now shown on every bahn.de page while logged in, not just the trip overview** - opening the panel elsewhere shows the last cached trip data and pulls a fresh copy from the API in the background
- **print button on trip detail pages** - prints / saves the page as PDF with a helpful suggested filename (`YYYY-MM-DD_Origin_Destination_Auftragsnummer`); the filename also applies when printing via Ctrl+P or the browser menu

### Changed
- **"Open panel on page load" now only auto-opens the panel on the trip overview page** - the button itself already appears everywhere it's supported, so this setting no longer has any effect off `/buchung/reiseuebersicht`; its description was updated to say so

### Fixed
- **token recovery after a 401 was a coin flip** - relied on sniffing a fresh `Authorization` header off some unrelated request within a 500ms window; now reads the token straight from the site's own `sessionStorage` first, which is synchronous and doesn't depend on timing

---
## [0.13.1]

### Fixed
- **preserved realtime/train/seat data now reaches the "Bevorstehend" tab** - once a stop's time passes, the API blanks its rt/track/train/seat info even while the trip is still live; the cached last-known value is now merged back onto the live trip, not just the past-trip cache
- **"Vergangen" cache section going stale after a background webdav sync** - a mid-session sync could pull richer trip history from another device without refreshing the already-built past-trip list, so the tab kept showing pre-sync data until the next full reload

---
## [0.13.0] - "Warten auf ein verspätetes Schiff"
### Added
- **bleibzuhause.com routing provider** - additional option for the external routing link, alongside bahn.expert/chuuchuu/transitous.org

### Changed
- **taller view-tab row** - more vertical breathing room on "Bevorstehend"/"Änderungen"/"Vergangen"
- **fixed panel header/tabs/filter row** - only the trip list (or Änderungen log) scrolls now, instead of the whole panel

### Fixed
- **custom tag and trip notes deletion sync**
- **chuuchuu routing links with special characters in station names** - names were double-encoded, breaking any station with a space or other reserved character
- **train link timestamps ignored Berlin time**


---
## [0.12.0] - "Defektes Stellwerk"

### Added
- **tracked changes sync** - the Änderungen log joins the webdav bundle and the file export; Clear propagates across devices
- **optional credentials in the file export** - an unchecked-by-default checkbox includes the WebDAV/CalDAV credentials (plaintext) in the export; import asks before applying them; the synced webdav bundle never carries them

### Changed
- **disruptions are permanent in the trip record** - address that DB stops flagging a deviation some time after the trip. Now a trip that was disturbed stays disturbed
- **file import uses the sync merge** - per-domain timestamps decide conflicts (matching webdav) instead of lastVisit alone; ties keep local
- **clearer data & backup wording** - "snapshot" now only refers to the change-tracking baseline; export/import/reset labels, alerts and the export filename (dbmrpp-backup-…) renamed accordingly, with a short description in the settings
- **leaner empty Änderungen pane** - one empty-state line instead of two: "Keine Änderungen seit …" when a last visit exists, otherwise "Noch keine gesammelten Änderungen."; the sentence duplicating the scope line was dropped
- **consistent panel typography and settings layout** 
- **card look for trip entries** - grey ribbon = live API data, blue = cache-only; replaces the dotted separators
- **reset button now wipes all script data**

### Fixed
- **remote sync data is pulled before the trip history update** - so a browser with an older trip record no longer overwrites another browser's richer one
- **field-aware sync merge** - the newer trip record inherits rt, disruption and train/seat/platform data only the older one carried
- **ended trips keep trains, seats and platforms** - the API blanks them as trips age out; empty no longer overwrites the record
- **leaner webdav sync** - compact PUT payload; ETag-conditional GET/PUT skips unchanged uploads and detects concurrent writers; concurrent syncs no longer race each other
- **webdav 412 loop behind Apache mod_deflate** - Apache rewrites the ETag of compressed responses to `"…-gzip"`, so every If-Match PUT failed; ETags are now normalized (weak prefix and encoding suffix stripped)

---
## [0.11.0] - "Beschädigung einer Brücke"

### Added
- **tracked changes pane** - moved from ephemeral change info to preserving it in a separate pane
- **per-stop deviations in disruption details** - the ⚠ button now also reports realtime delays and cancelled stops at boarding, transfer and arrival stations (e.g. "TGV 9571: Karlsruhe Hbf an +15' (09:41)"), which the bulk response can't see; intermediate halts are skipped to keep the output readable, except the single worst intermediate delay per segment; the result is shown on the trip card, cached in the trip history, and kept across refreshes while DB still flags the deviation; delay figures are highlighted like realtime changes, and the verbose RIS/HIM messages are collapsed behind a toggle — both on current trip cards and in the past-trip cache block
- **CalDAV calendar discovery** - a "Find calendars" button resolves the calendar list from a bare server address via PROPFIND (current-user-principal → calendar-home-set → calendar collections), so iCloud (caldav.icloud.com + app-specific password) and other servers can be set up without knowing the collection URL
- **"Zugbindung" tag** - trips with an active train binding (`zugbindung: BESTEHT`) now get a yellow tag, complementing the existing "Zugbindung aufgehoben" tag
- **trip info in share text** - the ⤴️ share button now copies the connection summary (date, origin/destination with planned times, tracks and trains) alongside the link, matching bahn.de's own share format; falls back to the bare link for trips without connection data

### Changed
- **criteria for showing changes now seek to exclude past trips that merely get stale/are dropped from the api response** - to reduce noise in the change tracking

### Fixed
- **@noframes** - the script ran a second instance in bahn.de's same-origin iframes (e.g. the auth token frame), patching fetch/XHR there for no benefit; now top window only
- **no more phantom rt changes on travel day** - the API populates rtDateTime with plan-equal values once a trip enters the realtime horizon; rt times are now only stored (and diffed) when they actually differ from the schedule, matching the existing rtTrack handling
- **trip history no longer overwritten by stale sync data** - history entries get an updatedAt that bumps on content change and drives the webdav merge; previously the merge compared cachedAt (fixed at first cache), so a remote copy with the same timestamp could replace a freshly updated local entry

---
## [0.10.0] - "Erdrutsch"

### Added
- **Caldav sync** - push trips and tickets to a caldav calendar
- **Webdav sync** - synchronize script data (settings, trip history, tags, notes) to webdav

### Changed
- **grant GM_xmlhttpRequest instead of none** - necessary for caldav/webdav
- **instant panel on page load** - the render cache moved from sessionStorage (60s TTL) to localStorage (no TTL, guarded by kundenprofilId) and now renders at navigation time instead of after token capture, so the FAB and panel are usable seconds before bahn.de's own JS has booted; a ⏳ "refreshing…" hint in the panel header marks the data as cached (tooltip shows its timestamp) until the background refresh lands
- **indicate passenger rights claim, if filed** - we already allowed to check for it; once a claim is known, the claim (date + claim ids) is now rendered permanently as a highlighted notice below the trip info (same styling as the "no claim filed" answer) and the § query button disappears
- **unified loading indicator** - every button that triggers an API call now shows ⏳ while the request is running, including the header refresh button (whose reload previously gave no visual feedback)
- **consistent change block rendering** - new, changed and removed trips now share one compact row renderer (route, departure time, diff lines) with a slim action strip of routing, tag and note buttons instead of a mix of the full trip line and a minimal changed-trip layout
- **readable diff values** - the change block now shows user-facing labels instead of raw API enums (e.g. "Verbindung wird umgeplant" instead of VORLAEUFIG_NICHT_REKONSTRUIERBAR), with proper English labels on int.bahn.de; unmapped values still fall back to the raw string

### Fixed
- **reset filter when switching tabs** - now also works for the date filter
- **disruption button on orphaned trips** - the ⚠ handler only searched regular trips, so it silently did nothing on orphaned/past entries
- **dead buttons on removed trips** - removed trips in the change block rendered the full action strip, but their snapshot data can't be resolved by the click handlers, so most buttons silently did nothing; the route also linked to a no-longer-existing detail page and is now plain text



## [0.9.0] - "Schnee und Eis"

### Added
- **show travel plan changes** - show inline how travel plans have changed based on a comparison of the reiseketten (travel plan) and auftrag (booking) response
- **note taking** - add notes to trips, these will also be exported in the CSV
- **commit auftrag responses to cache and render them** - this means that past bookings can be reconstructed from cache after they disappear from the API response 14 months after the trip

### Changed
- **omit link to detail page for trips rendered from cache** - the detail info gets stale quickly, 

---
## [0.8.1]

### Fixed
- **cleaned up settings section**  
- **show ticket download option for partly cancelled tickets** - never seen `TEILWEISE_STORNIERT` in the wild but if it exists, the ticket should be shown
- **minor cleanup in matchedKeys**
- **improved intelligibility of trip json export** - by including the resolved endpoint urls
- **added some overlooked info to trip json export** - bulk auftrag/v2 call, custom tags, and live state
- **csv now includes the custom tags as intended**


---
## [0.8.0] - "Reparatur an einer Weiche"

### Added
- **Added tagGebrochen** (cls: 'bad') for reisekette.status === 'GEBROCHEN' (connection operationally broken due to current events), with labels "Connection broken" / "Verbindung gebrochen" and onlyProblems filter
- **Added tagReroutedByUser** (cls: 'info') for letzterReiseplanBearbeiter === 'NUTZER' (user manually chose an alternative connection), with labels "Alternative chosen" / "Alternative gewählt"
- **Added tagTeilweiseStorniert** (yellow) for partially cancelled trips, distinct from full cancellation (red tagStorniert)
- **Option to hide fully cancelled trips**
- **Added dev options group in settings** - and moved some settings there
- **Debug logging** — opt-in setting (Developer options) that records navigation, lifecycle, and API events to localStorage; survives page reloads; Copy and Clear buttons in the settings panel
- **Added button to download bulk `reiseketten`and `auftrag/v2` json response data** - in dev options


### Changed
- **CSV export extended** — five new columns: origin/destination station IDs (`From (ID)` / `To (ID)`), alert subscription name, recurring weekdays, and recurring-until date. Note: `To (ID)` may reflect the train's ultimate terminus rather than the booked destination due to an API bug.
- **Reservation-only trips** — trips where only a seat or bike reservation was booked without an accompanying ticket (e.g. BahnCard 100 holders) are now correctly identified. Tagged as "Reservation only" / "Nur Reservierung" and exported as a CSV column. Also fixes a gap where past and orphan trips always had blank seat/bike availability columns.
- **extended lookback window** - the api seems to expose 14 months
- **Show cancelled trips inline** - deleted the counterintuitive "orphans" section

### Fixed
- **Removed two unconfirmed storniertStatus values** from the label map — not part of the actual API enum
- **fixed bug that hid past cancelled trips** - visible again
- **Redundant API refetch on mobile** — bahn.de's auth token sync navigates the page away and back ~1.5 s after load, causing the script to re-initialise and refetch. The render result is now cached in sessionStorage (60 s TTL): on the second load the FAB and panel appear instantly from cache while a background fetch silently updates the data.

---
## [0.7.1]

### Fixed
- **onlyProblems Filter** - more suitable var name and added status 'VORLAEUFIG_NICHT_REKONSTRUIERBAR' to filter reason
- **query deviation info symbol** -  "⚠️" is more intuitive 
- **track changes** - now picking up track changes at the bulk reiseketten level as intended (first departure)
- **cleaned up the change view** - simplified by omitting redundant buttons
- **cleaned up track info rendering** - now integrated with train info
- **ris-info fetch in German if applicable** - RIS sends messages depending on browser locale, so we fix it to German if the user chose to use the German site for consistency
- **disambiguate RIS notices** - add a train prefix to see which RIS info belongs to which train in the journey
- **added button symbols to some settings** - to clarify what is what
- **touch event caused reloads on mobile** - another attempt. last fix didn't solve this completely

---

## [0.7.0] - 2026-06-15 "Betriebsstabilisierung"

### Added
- **custom tags** - you can now define, assign and filter by custom tags in the settings and assign them to individual trips

### Changed
- **restructered and enhanced settings** - introduced collapsible settings sections and introduced setting descriptions

### Fixed
- **refactored history entry shape** - deduplicated code
- **refactored renderUI code** - introduced 4 helper functions to decompose the overly large function
- **refactored external routing code** - decomposed routing code such that providers get named sync functions, simplified endpoint extraction a bit
- **Unified trip tag definitions** - into a single TRIP_TAG_DEFS table, eliminating the parallel condition lists in getTripTagIds and buildTripTags; also fixes tagSaved not matching history-cache trips in the filter path.

---
## [0.6.0] - 2026-06-10 "defekte Tür"

### Added
- **GPX/GeoJSON download** - added option to download the route of the connection as segmented GPX/geoJSON file

### Changed
- **dropdown options greyed out if feature not activated** - deactivates dropdown options in the settings if the respective feature is deactivated (train links, routing, geo data) 
- **resolve train detail for regional train numbers** - get `reiseketten`detail if user clicks train link for number only trains to improve train link creation for bahn.expert and zugfinder.net

---
## [0.5.0] - 2026-06-10 "Längere Haltezeit am Bahnhof"

### Added

- **Being replanned tag** - `VORLAEUFIG_NICHT_REKONSTRUIERBAR` new status tag added
- **Delete cache button for saved trips in past view** - allows to delete saved trips that have been reconstructed from cache in the past view mimicking the option of bahn.de to delete saved trips, only affects cache

### Fixed

- **indentation** - throughout

---

## [0.4.1] - 2026-06-05

### Fixed

- **Terminology: `tagMustReroute` instead of `tagMustRebook`** - rebooking/Umbuchung is not what is meant with this: a new connection has to be chosen, because it is not available anymore, also fixed tag label
- **Cached info time stamp in past view** - now shows the time when info was first committed into the cache (not when last refreshed in the past view)
- **Show saved trips in past view** - now, saved trips (not part of the auftrag-api) are reconstructed from cache as intended. 

---

## [0.4.0] - 2026-06-02 "Warten auf Anschlussreisende"

### Added

- **`LEISTUNG` order-item support** - Added handling for `auftraege[].katalogwunsch.positionTyp === 'LEISTUNG'` products such as bicycle day tickets, including current/past list display and product-name rendering when no route exists.
- **Settings area in panel** - Added a dedicated settings section between header actions and the filter bar.
- **Settings toggle button in header** - Replaced the previous header reset button with a `⚙️` button that opens/closes the settings area.
- **Remember filters option** - Added optional persistence for filter state (`from`, `to`, day range, tags, issues toggle) and active view across panel reloads.
- **Open panel on page load option** - Added optional persistence for automatically showing the panel when the page is opened.
- **Dedicated settings storage** - UI settings are now stored separately (`dbmrpp.settings.v1`), and filter persistence uses its own key (`dbmrpp.filterState.v1`) to keep snapshot diff data clean.
- **External train info links (experimental)** - Added optional linking of train names in the trip meta line, configurable in Settings with provider selection (`zugfinder.net` or `bahn.expert`).
- **External routing links for upcoming trips (experimental)** - Added optional `🧭` action for upcoming trips with selectable provider (`bahn.expert`,  `chuuchuu`, or `transitous.org`).
- **Snapshot import/export (experimental)** - Added snapshot+settings bundle export and replace-mode import in Settings.
- **Optional past-view cache enhancement** - Added a optional setting to enrich the past view from locally cached reiseketten data

### Changed
- **Reset snapshot relocated** - Moved the reset action from header actions into the settings area.
- **View switch behavior with remembered filters** - Switching between Upcoming and Past no longer clears filters when "Remember filters" is enabled; legacy reset behavior remains when disabled.
- **Upcoming reiseketten pagination** - The reiseketten fetch now loads multiple pages, so upcoming trips are no longer limited to the first 100 API entries.
- **Button type normalization** – All action buttons (e.g., routing, share, PDF, ICS, JSON, disruption, passenger rights) now explicitly use `type="button"` to prevent accidental form submissions or navigation issues, improving compatibility across browsers and mobile environments.

### Fixed
- **Android Edge/Tampermonkey panel tap causing page reload** - The floating `DB Meine Reisen++` launch button (`#dbmrpp-fab`) now uses `type="button"` and prevents default/propagation on click, avoiding accidental host-page submit/navigation behavior on mobile.
- **Abweichung detail text cleanup** - The `ℹ️` disruption detail view now renders normalized, deduplicated message text and no longer falls back to raw JSON object dumps, reducing malformed and redundant output.

---

## [0.3.0] - 2026-05-22 "Verspaetung eines vorausfahrenden Zuges"

### Added
- **Tag filter dropdown** – new dropdown in filter bar displaying all tags present in the currently filtered trip list. Users can select multiple tags; only trips containing *all* selected tags are shown (AND logic). Selected tags are displayed as removable chips in the filter bar.
- **Auth token refresh recovery** – script now detects 401 Unauthorized responses. When detected, it triggers an authenticated request to capture the website's current (refreshed) token, then automatically retries the failed request.
- **Recurring trip series info & name in UI** – recurring trips are shown with weekdays and end date. If a recurring reisekette includes `ueberwachung.name`, the name is now shown in the trip meta area (e.g. as "Serie" / "Series") so custom recurrence names become visible in the panel.
- **Version link in panel header** – the panel now shows the current script version and links it directly to the changelog in the GitHub repository.

### Changed
- **Summary line train icon** – the train list in trip meta is now prefixed with `🚅` for quicker scanning.
- **Seat display compacted** – reservation output is now rendered as `💺 <Train> W<Wagen>, Pl.<seats>` with grouped seat numbers per wagon to avoid repetitive long strings.
- **Tag label "Umgeleitet" → "Reiseplan geändert"** – more accurate semantic meaning for trips where `letzterReiseplanBearbeiter === 'SYSTEM'`. Applies to both EN ("Itinerary changed") and DE labels, including CSV export.
- **Long route text wrapping** – when the route (from → to) is very long, both the route link and action icons (share, ICS, PDF, etc.) can wrap to multiple lines for better readability on narrow panels.
- **Translation consistency cleanup** – localized remaining mixed-language UI labels (tag filter labels and loading text) and normalized DE class tag text (`1. Klasse`).
- **Past-trip fetch window** – order enrichment now starts at the first day of the same month one year back, matching DB's month-based history window instead of using a rolling 365-day cutoff.
- **Changed selection criteria for the "with problem" filter** - more focused on real problems. "relevanteAbweichung" can be unknown before the trip has live info though. Might demote that in the future.
- **Fahrgastrechte cache not invalidated on empty result** – when the `§` button was clicked and no claim was found, the order detail response stayed in cache. A subsequent click would then show the stale "no claim" result even if the user had filed a claim in the meantime. The cache entry is now evicted when `submittedAntragList` is empty, so re-clicking always fetches fresh data.

### Fixed
- **Abweichung info details from `verbindungsAbschnitte`** – the `ℹ️` disruption details button now also reads `himMeldungen`, `priorisierteMeldungen`, and `risNotizen` from `trip.verbindungsAbschnitte[]` in reiseketten detail responses, so alerts are shown for payloads where messages are section-scoped.

---

## [0.2.1] - 2026-05-18

### Fixed
- **Share button on Past tab** – clicking ⤴️ on past trips now resolves the trip object across all visible datasets (upcoming, past, orphaned) instead of only checking upcoming trips.
- **Share link robustness for future trips** – `ctxRecon` resolution now handles multiple detail response shapes and falls back to order detail (`auftrag`) when reiseketten detail does not provide it.
- **Raw JSON export completeness** – `reiseketteDetail` is now fetched for all `fromReiseketten` trips with a `uuid`, even when base `reisekette` data is already present.

---

## [0.2.0] – 2026-05-13 "Keine Verspätungsbegründung"

### Added
- **Fahrgastrechte indicator** – past trips with an `auftragsnummer` now show a `§` button. Clicking it fetches the order detail on demand (cached) and displays any filed passenger-rights claims with date and claim ID, or a "no claim" message.
- **Per-trip raw JSON download** – each trip gets a `{ }` action icon that downloads a JSON file containing the full API data (`reisekette`, `reisekette detail`, `auftrag` detail) along with a `dbmrppTripSummary` snapshot. For debugging and research. Makes API calls as if user clicks on detail page.

### Fixed
- **PDF button hidden for cancelled tickets** – the 🧾 button is no longer rendered when `storniertStatus` is anything other than `NICHT_STORNIERT`, 
- **Filter bar overflow** – the filter row now wraps (`flex-wrap: wrap`) and select min-widths were reduced so the "With problems" button is never pushed off-screen on narrow panels.
- **Share link for AUFTRAG-only trips** – the share (⤴️) button is now also shown for past and orphaned trips that have an `auftragsnummer`. 

### Changed
- **Departure time is bold** in both the main trip list and the change-diff view for faster scanning.
- **"With problems" filter hidden on Past tab** – the toggle button is not rendered for past trips because the filter criteria (disruptions, rebooking alerts) never apply there.
- **changed some variable names**, this will break the diff once

### Removed
- Dead translation keys `hasChanges` and `ttCollapse` (were referenced nowhere).
- Header status suffix that was previously appended when `hasChanges` was set.

---

## [0.1.0] – initial release

- Initial public release.