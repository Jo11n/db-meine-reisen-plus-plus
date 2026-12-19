// ==UserScript==
// @name         DB Meine Reisen++
// @name:de      DB Meine Reisen++
// @namespace    db-meine-reisen-plus-plus
// @version      0.18.0
// @description  A userscript that enhances the Deutsche Bahn (bahn.de) travel overview page ("My trips"/"Meine Reisen") with a full trip view, filter options, exports, change tracking, CalDAV sync, and more. Works on both the German and international versions of the site. 
// @description:de  Ein Userscript, dass die DB-Seite "Meine Reisen" mit Vollansicht aller Reisen, Filtern, CSV/ICS-Export, Änderungsinfos, CalDAV-Sync und weiteren Komfortfunktionen erweitert. Funktioniert sowohl auf der deutschen als auch auf der internationalen Version der Seite.
// @match        https://www.bahn.de/*
// @match        https://int.bahn.de/*
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA0MDAgNDAwIj4NCiAgPHJlY3Qgd2lkdGg9IjQwMCIgaGVpZ2h0PSI0MDAiIHJ4PSI3MiIgZmlsbD0iI0VDMDAxNiIvPg0KICA8ZyBmaWxsPSJ3aGl0ZSI+DQogICAgPHBhdGggZD0iTTI3NCAyNDhsLTMgMzBoNjBjMCAwIDU1IDEgNDktOWMtNS03LTI5LTIwLTM5LTIxeiIvPg0KICAgIDxyZWN0IHg9Ii04MCIgeT0iLTEyIiB3aWR0aD0iMTYwIiBoZWlnaHQ9IjMwIiB0cmFuc2Zvcm09Im1hdHJpeCgxLDAsLTAuMzY0LDEsMTEzLDI2MCkiLz4NCiAgICA8cmVjdCB4PSItMTIiIHk9Ii04MCIgd2lkdGg9IjMwIiBoZWlnaHQ9IjE2MCIgdHJhbnNmb3JtPSJtYXRyaXgoMSwwLC0wLjM2NCwxLDExNCwyNjMpIi8+DQogICAgPHJlY3QgeD0iLTU0IiB5PSItMTIiIHdpZHRoPSIxMDgiIGhlaWdodD0iMzAiIHRyYW5zZm9ybT0ibWF0cml4KDEsMCwtMC4zNjQsMSwyNjIsMjYwKSIvPg0KICAgIDxyZWN0IHg9Ii0xMiIgeT0iLTgwIiB3aWR0aD0iMzAiIGhlaWdodD0iMTYwIiB0cmFuc2Zvcm09Im1hdHJpeCgxLDAsLTAuMzY0LDEsMjg1LDI2MykiLz4NCiAgPC9nPg0KPC9zdmc+
// @homepageURL  https://github.com/Jo11n/db-meine-reisen-plus-plus
// @supportURL   https://github.com/Jo11n/db-meine-reisen-plus-plus/issues
// @downloadURL  https://raw.githubusercontent.com/Jo11n/db-meine-reisen-plus-plus/main/db-meine-reisen-plus-plus.user.js
// @updateURL    https://raw.githubusercontent.com/Jo11n/db-meine-reisen-plus-plus/main/db-meine-reisen-plus-plus.user.js
// @author       Jo11n
// @license      MIT
// @run-at       document-start
// @noframes
// @grant        GM_xmlhttpRequest
// @connect      *
// ==/UserScript==

(function () {
    'use strict';

    // =========================================================
    // 1) Configuration
    // =========================================================
    const SCRIPT_VERSION  = '0.18.0';
    const STORAGE_KEY      = 'dbmrpp.snapshot.v1';
    const SETTINGS_KEY     = 'dbmrpp.settings.v1';
    const FILTER_STATE_KEY = 'dbmrpp.filterState.v1';
    // Key kept as "reisekettenHistory" for backwards-compat; also stores auftrag history since 0.9.0.
    const REISEKETTEN_HISTORY_KEY = 'dbmrpp.reisekettenHistory.v1';
    const REISEKETTEN_HISTORY_SCHEMA_VERSION = 2;
    const LAST_VISIT_KEY   = 'dbmrpp.lastVisit';
    const KUNDENPROFIL_KEY = 'dbmrpp.kundenprofilId';
    const CUSTOM_TAG_DEFS_KEY        = 'dbmrpp.customTagDefs.v1';
    const CUSTOM_TAG_TOMBSTONES_KEY  = 'dbmrpp.customTagTombstones.v1';
    const CUSTOM_TAG_ASSIGNMENTS_KEY = 'dbmrpp.customTagAssignments.v1';
    // Deletions resurrect on any device that stays unsynced longer than this.
    const TAG_TOMBSTONE_TTL_MS       = 180 * 24 * 60 * 60 * 1000;
    const NOTES_KEY                  = 'dbmrpp.tripNotes.v1';
    const FGR_CLAIMS_KEY             = 'dbmrpp.fgrClaims.v1';
    const ENDPOINT_PATH    = '/web/api/reisebegleitung/reiseketten';
    const AUFTRAG_PATH     = '/web/api/buchung/auftrag/v2';
    const AUFTRAG_DETAIL_PATH = '/web/api/buchung/auftrag';
    const ORDER_BUDGET_KEY = 'dbmrpp.orderDetailBudget.v1';
    const ORDER_REQUEST_LIMIT = 6;
    const ORDER_WINDOW_MS = 60_000;
    const CHANGELOG_URL   = 'https://github.com/Jo11n/db-meine-reisen-plus-plus/blob/main/CHANGELOG.md';
    const PAGESIZE         = 100;
    const AUFTRAG_PAGESIZE = 100;
    const REISEKETTEN_HISTORY_MAX_ENTRIES = 2000;
    const CACHE_NOTIFICATIONS_MAX_ITEMS = 8;
    const CACHE_NOTIFICATION_TEXT_MAX_CHARS = 400;
    const RUN_DELAY_MS     = 800;
    const SNAPSHOT_COOLDOWN_MS = 30 * 60 * 1000; // freeze baseline for 30 min against quick reloads
    const DEBUG_LOG_KEY         = 'dbmrpp.debugLog.v1';
    const ROUTING_PROVIDERS = ['bahn.de', 'bahn.expert', 'bleibzuhause.com', 'chuuchuu.com', 'transitous.org'];
    const TRAIN_PROVIDERS = ['bahn.expert', 'zugfinder'];
    const DEBUG_LOG_MAX_ENTRIES = 500;
    const UNMAPPED_ENUM_KEY     = 'dbmrpp.unmappedEnums.v1';
    const RENDER_CACHE_KEY      = 'dbmrpp.renderCache.v3';
    const CHANGE_LOG_KEY         = 'dbmrpp.changeLog.v1';
    const CHANGE_LOG_CLEARED_AT_KEY = 'dbmrpp.changeLogClearedAt.v1';
    const CHANGE_LOG_MAX_ENTRIES = 500;
    const WEBDAV_CONFIG_KEY              = 'dbmrpp.webdavConfig.v1';
    const WEBDAV_SYNC_STATE_KEY          = 'dbmrpp.webdavSyncState.v1';
    const WEBDAV_SYNC_FILE               = 'dbmrpp-sync.json';
    const CALDAV_CONFIG_KEY              = 'dbmrpp.caldavConfig.v1';
    const CALDAV_SYNC_STATE_KEY          = 'dbmrpp.caldavSyncState.v1';
    const SETTINGS_UPDATED_AT_KEY        = 'dbmrpp.settingsUpdatedAt';
    const TAG_ASSIGNMENTS_UPDATED_AT_KEY = 'dbmrpp.tagAssignmentsUpdatedAt';
    const TAG_DEFS_UPDATED_AT_KEY        = 'dbmrpp.tagDefsUpdatedAt';
    const TRIP_NOTES_UPDATED_AT_KEY      = 'dbmrpp.tripNotesUpdatedAt';
    const FGR_CLAIMS_UPDATED_AT_KEY      = 'dbmrpp.fgrClaimsUpdatedAt';
    // archived detail files, `${kind}/${id}` → fetchedAt; drives the trip-card archive button
    const RAW_ARCHIVE_DETAILS_KEY            = 'dbmrpp.rawArchiveDetails.v1';
    const RAW_ARCHIVE_DETAILS_UPDATED_AT_KEY = 'dbmrpp.rawArchiveDetailsUpdatedAt';
    // uploaded ticket PDFs, leistungsbuendelId → { path, t }; hin/rück share one id and one file
    const TICKET_ARCHIVE_KEY            = 'dbmrpp.ticketArchive.v1';
    const TICKET_ARCHIVE_UPDATED_AT_KEY = 'dbmrpp.ticketArchiveUpdatedAt';
    const TICKET_BATCH_KEY = 'dbmrpp.ticketBatch.v1';
    const TICKET_PAUSE_KEY = 'dbmrpp.ticketPauseUntil';
    const TICKET_LIFTS_KEY = 'dbmrpp.pendingTicketLifts.v1';
    const TICKET_ACTIVITY_KEY = 'dbmrpp.ticketActivity.v1';
    const TICKET_AUTH_PAUSE_KEY = 'dbmrpp.ticketAuthPause';
    const TICKET_BATCH_SIZE = 10;
    const TICKET_BATCH_INTERVAL = 5 * 60 * 1000;
    const TICKET_SPACING = 10 * 1000;
    const TICKET_DAY = 24 * 60 * 60 * 1000;
    // Estimated from the download buttons on bahn.de. The order list reaches further back.
    const TICKET_WINDOW_DAYS = 400;
    const TICKET_UNAVAILABLE_RETRY = 7 * TICKET_DAY;
    const TICKET_BERLIN_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' });
    const TICKET_REQUEST_LIMIT = 60;
    // Plan/booking state only. Realtime-derived values (rt times/tracks,
    // relevanteAbweichung) are shown live on the trip cards and flip back when
    // a disruption resolves or ends — diffing them churns. alternativensuche
    // is special-cased in diffSnapshots (escalations only), not listed here.
    // Values must stay primitive: diffSnapshots compares them with !==.
    const DIFF_WATCHED     = ['zugbindung','status',
                              'departure','arrival','departureTrack','arrivalTrack','zuege','seats',
                              'leistungsname','storniertStatus','auftragStatus',
                              'sitzplatzStorniert','stellplatzStorniert'];
    
    // Language: English on int.bahn.de, German otherwise
    const IS_INT      = location.hostname.startsWith('int.');
    const DATE_LOCALE = IS_INT ? 'en-GB' : 'de-DE';

    // =========================================================
    // 2) Translations
    // =========================================================
    const T = (() => {
        const en = {
            title:             'DB My Trips++',
            ttReload:          'Reload',
            ttIcsBulk:         'Download all visible trips as ICS',
            ttCsv:             'Download all visible trips as CSV',
            ttReset:           'Deletes all locally stored script data',
            ttSettings:        'Settings',
            ttClose:           'Close',
            ttReleaseLog:      'Open changelog',
            ttDetailPrint:     'Print / save as PDF (sets a helpful file name)',
            ttStaleHint:       'Showing cached data — current data is being loaded',
            staleAsOf:         'as of',
            settingsTitle:     'Settings',
            settingsRememberFilter: 'Remember filters',
            settingsOpenOnLoad: 'Open panel on page load',
            settingsOpenOnLoadDesc: 'Only applies to the trip overview page (bahn.de/buchung/reiseuebersicht). The button itself is always shown elsewhere while logged in.',
            settingsShowJsonButton: 'Show JSON download button {…}',
            settingsShowJsonButtonDesc: 'Shows a button on each trip card to download the complete raw API responses as a combined JSON file.',
            settingsShowGeoButton:  'Show geo export button',
            settingsShowGeoButtonDesc: 'Shows a button on each trip card to export the route geometry as a GPX or GeoJSON file. The Bahn API only provides this for future trips.',
            settingsUploadTickets:     'Save ticket PDFs to WebDAV',
            settingsUploadTicketsDesc: 'Requires WebDAV sync. The ticket button uploads the PDF to a "tickets/" subfolder of the sync folder instead of downloading it. The icon turns green once the ticket is stored.',
            settingsRefreshTickets:     'Update saved PDFs when train binding is lifted',
            settingsRefreshTicketsDesc: 'DB may add a note to the ticket. When the script detects that train binding has been lifted, it automatically requests a fresh PDF from DB and replaces the copy already saved on WebDAV.',
            settingsAutoTickets: 'Automatically archive ticket PDFs',
            settingsAutoTicketsDesc: `While My trips is open, the script fetches up to ${TICKET_BATCH_SIZE} PDFs per batch, spacing requests at least ${TICKET_SPACING / 1000} seconds apart. Automatic saves and updates share a ${TICKET_BATCH_INTERVAL / 60000}-minute break between batches and a limit of ${TICKET_REQUEST_LIMIT} ticket requests per 24 hours in this browser.`,
            settingsPastTickets: 'Include past trips, oldest first',
            settingsPastTicketsDesc: `The script skips trips that departed ${TICKET_WINDOW_DAYS} or more days ago. The ticket button still downloads saved PDFs from WebDAV.`,
            ticketsSaved: n => n === 1 ? '1 PDF archived' : `${n} PDFs archived`,
            ticketsUpdated: n => n === 1 ? '1 PDF updated' : `${n} PDFs updated`,
            ticketsPaused: until => `PDF retrieval paused until ${until} as a precaution.`,
            ticketsPausedSession: 'Automatic PDF retrieval paused for this session.',
            ticketSaveFailed: 'Could not archive PDF.',
            ticketUnavailable: 'Ticket PDF currently unavailable.',
            settingsGeoFormat:      'Export format',
            settingsGeoFormatGpx:   'GPX',
            settingsGeoFormatGeojson: 'GeoJSON',
            settingsExportBackup: 'Export data',
            settingsImportBackup: 'Import data',
            settingsResetAll:  'Reset all data',
            settingsExportCreds:    'Include WebDAV/CalDAV credentials (plaintext!)',
            settingsSnapshotDataDesc: 'Exports all script data (trip cache, tracked changes, tags, notes, settings) as a JSON file — the same bundle the WebDAV sync uses. Import merges it with the local data, the newer side wins.',
            settingsTrainLinksEnabled: 'Link train numbers externally',
            settingsTrainLinksDesc: 'Makes train numbers in the trip view clickable links to an external service. Zugfinder.net has data on delays. Bahn.expert has more real-time data and shows the historical delay data for specific past trips.',
            settingsTrainLinkProvider: 'Train link provider',
            settingsTrainProviderZugfinder: 'zugfinder.net',
            settingsTrainProviderBahnExpert: 'bahn.expert',
            settingsRoutingProviders: 'Routing providers',
            settingsRoutingProvidersDesc: 'Shows a routing button on each trip card when at least one provider is selected. A single provider opens directly; with several selected, the button opens a chooser. The routing links are generated heuristically from the available trip data, some providers might not work for all trips or the generated connections might differ from the actual trip.',
            settingsRoutingProviderBahnDe: 'bahn.de',
            settingsRoutingProviderBahnExpert: 'bahn.expert',
            settingsRoutingProviderChuuchuu: 'chuuchuu.com',
            settingsRoutingProviderTransitous: 'transitous.org',
            settingsRoutingProviderBleibZuHause: 'bleibzuhause.com',
            settingsShowCancelledTrips: 'Show cancelled trips',
            settingsShowCancelledTripsDesc: 'If disabled, fully cancelled trips are hidden in both the upcoming and past view and are also excluded from the ICS and CSV exports. Partially cancelled trips are always shown.',
            settingsGroupGeneral:       'General',
            settingsGroupPast:          'Past view',
            settingsGroupTripExports:        'Trip exports',
            settingsGroupExternalLinks: 'External data links',
            settingsGroupData:          'Data & backup',
            settingsGroupDev:           'Developer options',
            settingsDownloadBulkJson:   'Download bulk API JSON',
            bulkJsonStillLoading:       'Data is still loading - please try again in a moment.',
            settingsArchiveRawApi:      'Archive raw API data on WebDAV',
            settingsArchiveRawApiDesc:  'Requires WebDAV sync. Raw API responses are stored as JSON files in a "raw/" subfolder of the sync folder. Use the archive button to save details. Trips shown only from the cache display an icon if details were previously saved. The files contain personal booking data (names, addresses, prices).',
            settingsArchiveRawIncidental:     'Collect incidentally',
            settingsArchiveRawIncidentalDesc: 'Also stores responses the script receives anyway: trip lists on every load, trip and order details fetched by other features. No extra requests to bahn.de; files are only re-uploaded when their content changes.',
            rawArchiveTt:               'Store raw API data on WebDAV',
            rawArchiveCachedTt:         'Raw data saved on WebDAV. This trip is only in the cache.',
            rawArchiveError:            'Could not store the raw API data. Details are in the debug log.',
            settingsDebugLogging:       'Enable debug logging',
            settingsDebugLoggingDesc:   'Logs navigation, lifecycle, and API events to localStorage so you can read them after a reload.',
            settingsDebugLogCopy:       'Copy log',
            settingsDebugLogClear:      'Clear log',
            settingsDebugLogEntries:    n => `${n} entr${n === 1 ? 'y' : 'ies'} stored`,
            settingsUnmappedEnumCopy:    'Copy unmapped values',
            settingsUnmappedEnumClear:   'Clear unmapped values',
            settingsUnmappedEnumEntries: n => `${n} unmapped enum value${n === 1 ? '' : 's'} seen`,
            settingsUsePastCacheLabel:  'Enhance past view from cache',
            settingsUsePastCacheDesc:   'Can display trip details from previous visits, including for trips no longer present in the past trips API response. Only works if panel was loaded at least once before the trip.',
            settingsAutoDetailLabel:    'Auto-load details during disruptions',
            settingsAutoDetailDesc:     'For live trips with a relevant deviation (from 2 h before departure until arrival), automatically fetches the detail information with per-stop delays and messages — same as clicking the warning button.',
            fromAll:           'From (all)',
            toAll:             'To (all)',
            dayAll:            'All',
            dayN:              n => `${n}D`,
            onlyIssues:        'Issues only',
            tabUpcoming:       'Upcoming',
            tabPast:           'Past',
            tabChanges:        'Changes',
            noTrips:           'No trips.',
            noTripsFilter:     'No trips for this filter.',
            noChangesSince:    d => `No changes since ${d}`,
            changesRemoved:    'Removed',
            changeLogNew:      'New',
            changeLogEmpty:    'No tracked changes yet.',
            changeLogScope:    'Trip and booking changes, plus automatic PDF saves in this browser. Live updates appear in the trip overview.',
            ttChangeLogClear:  'Delete all collected changes',
            neverVisited:      'never',
            tagsLabel:         'Tags',
            panelLoading:      'Loading…',
            tagClass1:         '1st class',
            tagStorniert:         'Cancelled',
            tagTeilweiseStorniert:'Partially cancelled',
            tagAuftragStatusLabel: 'Order',
            tagZugbindung:     'Train binding lifted',
            tagZugbindungBesteht: 'Train binding',
            tagNotRecon:       'Not reconstructable',
            tagGebrochen:      'Connection broken',
            tagBeingReplanned: 'Connection is being replanned',
            tagMustReroute:     'Connection not available',
            tagAltPossible:    'Alternatives available',
            tagDisruption:     'Disruption',
            tagSaved:          'Saved',
            tagWiederholend:   'Recurring',
            tagSeatCancelled:  'Seat cancelled',
            tagBikeCancelled:  'Bike spot cancelled',
            tagReservationOnly: 'Reservation only',
            tagPartFare:       'Part fare',
            tagRegionalTicket: 'Regional ticket',
            tagRerouted:       'Itinerary changed',
            tagReroutedByUser: 'Alternative chosen',
            tagReassigned:     'Seat reassigned',
            tagMuted:          'No alerts',
            tagAuftragStatus:  s => `Order: ${s}`,
            indicatorBooking:  'Booking',
            indicatorAlertsOn: 'Alerts on',
            settingsCustomTags:       'Custom tags setup',
            customTagNamePlaceholder: 'Tag label',
            customTagAdd:             'Add',
            customTagColorInfo:       'Blue',
            customTagColorOk:         'Green',
            customTagColorWarn:       'Yellow',
            customTagColorBad:        'Red',
            customTagDeleteTt:        'Delete tag',
            customTagEditTt:          'Edit tag',
            customTagAssignTt:        'Assign custom tags',
            noteTt:                   'Edit note',
            notePlaceholder:          'Add a note…',
            cacheLabel:        'Cache',
            cacheNotificationsLabel: 'Notifications',
            cacheUpdatedAt:    d => `As of ${d}`,
            cacheMissing:      'No cached trip details available.',
            planChangedFrom:   'was',
            metaValidLabel:    'Valid:',
            metaPlatform:      'Pl.',
            metaPersons:       n => `${n} persons`,
            metaOrder:         nr => `Order #${nr}`,
            metaBooked:        d => `booked ${d}`,
            metaValidRange:    (a, b) => `Valid ${a}–${b}`,
            metaRecurringName: n => `Series: ${n}`,
            icsTooltip:        'Download ICS file',
            pdfTooltip:        'Download ticket PDF',
            pdfUploadTooltip:  'Save ticket PDF to WebDAV',
            pdfArchiveTooltip: 'Download saved ticket PDF from WebDAV',
            ticketStoredAt:    d => `Stored ${d}`,
            ticketUploadError: 'Could not save the ticket to WebDAV. Details are in the console.',
            shareTooltip:      'Share connection',
            routeTooltip:      'Open route',
            rawJsonTooltip:    'Download complete raw API JSON',
            gpxTooltip:        'Download GPX track',
            geojsonTooltip:    'Download GeoJSON track',
            filenameTicket:      'Ticket',
            filenameCalendar:    'Calendar',
            filenameRawData:     'RawData',
            filenameRoute:       'Route',
            filenameTripDetails: 'Trip Details',
            deleteCachedTripTooltip: 'Delete trip from script cache',
            shareCopied:       'Copied!',
            shareText:         p => `Connection on ${p.date}\n`
                + `• from ${p.from}, departure ${p.dep}${p.depTrack ? ` platform ${p.depTrack}` : ''}${p.depTrain ? ` with ${p.depTrain}` : ''}\n`
                + `• to ${p.to}, arrival ${p.arr}${p.arrTrack ? ` platform ${p.arrTrack}` : ''}${p.arrTrain ? ` with ${p.arrTrain}` : ''}\n`
                + `View connection: ${p.url}`,
            shareError:        'Share failed — see console.',
            routeError:        'Route link failed — see console.',
            trainLinkError:    'Train link failed — see console.',
            rawJsonError:      'Raw JSON download failed — see console.',
            geoError:          'Geo data download failed — see console.',
            geoNoData:         'No route geometry available for geo data export.',
            abweichungTooltip: 'Show disruption details',
            abweichungNone:    'No current alerts.',
            abweichungError:   'Failed to load — see console.',
            deviationArr:      'arr',
            deviationDep:      'dep',
            deviationStopCancelled: 'stop cancelled',
            fgrBtnTooltip:     'Passenger rights claim filed?',
            fgrNone:           'No passenger rights claim filed.',
            fgrError:          'Failed to load — see console.',
            fgrClaim:          (date, ids) => `Claim filed ${date} · ${ids.join(', ')}`,
            fieldLabels: {
                zugbindung:          'Train binding',
                status:              'Status',
                relevanteAbweichung: 'Disruption',
                alternativensuche:   'Alternatives',
                departure:           'Departure',
                arrival:             'Arrival',
                departureRt:         'Departure (actual)',
                arrivalRt:           'Arrival (actual)',
                departureTrack:      'Departure platform',
                departureTrackRt:    'Departure platform (actual)',
                arrivalTrack:        'Arrival platform',
                arrivalTrackRt:      'Arrival platform (actual)',
                zuege:               'Trains',
                seats:               'Reservations',
                leistungsname:       'Fare',
                storniertStatus:     'Cancellation',
                auftragStatus:       'Order status',
                sitzplatzStorniert:  'Seat cancelled',
                stellplatzStorniert: 'Bike spot cancelled'
            },
            storno: {
                STORNIERT:           'Cancelled',
                TEILWEISE_STORNIERT: 'Partially cancelled'
            },
            // User-facing labels for raw API enum values in the change block,
            // keyed per diff field. Unmapped values fall back to the raw string.
            diffValues: {
                status: {
                    FAHRBAR:                          'OK',
                    NICHT_REKONSTRUIERBAR:            'Not reconstructable',
                    GEBROCHEN:                        'Connection broken',
                    VORLAEUFIG_NICHT_REKONSTRUIERBAR: 'Connection is being replanned'
                },
                zugbindung: {
                    BESTEHT:    'in effect',
                    AUFGEHOBEN: 'lifted'
                },
                alternativensuche: {
                    ALTERNATIVEN_KEINE: 'not needed',
                    ALTERNATIVEN_KANN:  'Alternatives available',
                    ALTERNATIVEN_MUSS:  'Connection not available'
                },
                storniertStatus: {
                    NICHT_STORNIERT:     'Not cancelled',
                    STORNIERT:           'Cancelled',
                    TEILWEISE_STORNIERT: 'Partially cancelled'
                },
                auftragStatus: {
                    ABGESCHLOSSEN: 'Completed',
                    STORNIERT:     'Cancelled'
                }
            },
            settingsGroupSync:          'Sync',
            settingsWebDavEnabled:      'Enable WebDAV sync',
            settingsWebDavSyncDesc:     'Syncs history, tags, and notes to the file dbmrpp-sync.json in a WebDAV folder (e.g. on Nextcloud). Enter the folder URL; a missing folder is created if its parent exists. Credentials are stored locally only and are never synced.',
            settingsWebDavUrl:          'Folder URL',
            settingsWebDavUsername:     'Username',
            settingsWebDavPassword:     'Password',
            settingsWebDavSave:         'Save',
            settingsWebDavSyncNow:      'Sync now',
            webDavStatusNever:          'Not synced yet.',
            webDavStatusSyncing:        'Syncing…',
            webDavStatusOk:             d => `Synced ${d}`,
            webDavStatusError:          e => `Sync error: ${e}`,
            settingsCalDavEnabled:      'Enable CalDAV push',
            settingsCalDavSyncDesc:     'Pushes trips as calendar events to a CalDAV calendar. Enter the full URL to the calendar collection, or a server address (e.g. https://caldav.icloud.com/ — for iCloud use an app-specific password) and pick a calendar via "Find calendars". Events are only pushed from here to the calendar, never the other way around.',
            settingsCalDavUrl:          'Calendar URL',
            settingsCalDavUsername:     'Username',
            settingsCalDavPassword:     'Password',
            settingsCalDavSave:         'Save',
            settingsCalDavSyncNow:      'Push now',
            settingsCalDavIncludePast:  'Push past trips',
            settingsCalDavIncludePastDesc: 'Also pushes trips to the calendar that have already departed (up to ~14 months back, based on order history).',
            settingsCalDavIncludeLeistung: 'Push add-on tickets (e.g. bike day tickets)',
            settingsCalDavIncludeLeistungDesc: 'Pushes standalone add-on products (bike day tickets, etc.) as all-day calendar events on the date they are valid.',
            settingsCalDavIncludeCached: 'Include saved trips from cache',
            settingsCalDavIncludeCachedDesc: 'Also pushes trips to the calendar that are only available from the local cache (previously visited trips no longer returned by the DB API). Requires "Enhance past view from cache" to have been used before.',
            settingsCalDavDiscover:     'Find calendars',
            calDavDiscoverSearching:    'Searching calendars…',
            calDavDiscoverNone:         'No calendars found.',
            calDavDiscoverPick:         'Select the target calendar:',
            calDavDiscoverError:        e => `Discovery error: ${e}`,
            calDavStatusNever:          'Not pushed yet.',
            calDavStatusSyncing:        'Pushing…',
            calDavStatusOk:             d => `Pushed ${d}`,
            calDavStatusError:          e => `Push error: ${e}`,
            alertIcsNoAuftrag:   'ICS export not possible: order number or last name missing.',
            alertIcsUnknownType: 'Unknown trip type.',
            alertIcsFailed:      c => `ICS export failed (HTTP ${c}). See console for details.`,
            alertIcsNoSegs:      'No connections found in the detail response.',
            alertIcsBadFormat:   'Unexpected ICS response format — see console.',
            alertIcsError:       'ICS export failed — see console.',
            alertPdfNoId:        'PDF download not possible: bundle ID missing.',
            alertPdfError:       'PDF download failed — see console.',
            alertNoTripsExport:  'No trips to export.',
            alertResetConfirm:   'Delete ALL local script data — trip cache, tracked changes, tags, notes, settings and WebDAV/CalDAV credentials? Credentials are not part of the standard export. A WebDAV backup on the server is kept. Cannot be undone.',
            alertImportCredsConfirm: 'The file contains WebDAV/CalDAV credentials. Apply them?',
            alertChangeLogClearConfirm: 'Delete all recorded changes and local PDF activity? Saved PDFs will be kept.',
            alertDeleteCachedTripConfirm: 'Delete cached details for this trip? Only affects script cache, not the website data. Cannot be undone.',
            alertImportMergeConfirm: 'Import file and merge with local data (newest wins)?',
            alertImportInvalid:  'Invalid import file. Expected a JSON export of the script data.',
            alertImportError:    'Import failed — see console.',
            alertImportSuccess:  'Import completed.',
            alertExportError:    'Export failed — see console.',
            icsDescTrains:       t => `Trains: ${t}`,
            icsDescOrder:        n => `Order: ${n}`,
            icsDescSeat:         s => `Seat: ${s}`,
            icsDescZugbindung:   'Train binding lifted',
            icsDescLink:         url => `Details: ${url}`,
            csvHeaders: [
                'Date', 'Departure', 'Arrival', 'Departure (actual)', 'Arrival (actual)',
                'From', 'To', 'Departure platform', 'Arrival platform', 'Trains',
                'Fare', 'Class', 'Class (API)', 'Type',
                'Order number', 'Booked on', 'Booked by',
                'Train binding', 'Cancellation status', 'Order status', 'Status',
                'Seats', 'Seat available', 'Seat cancelled', 'Bike spot available', 'Bike spot cancelled', 'Reservation only',
                'CityTicket', 'Regional add-on', 'Regional code', 'Part fare',
                'Valid from', 'Valid until',
                'Disruption', 'Alternatives',
                'Travellers',
                'UUID', 'KundenwunschID', 'LeistungsbuendelID',
                'Notifications', 'Seat reassigned', 'Itinerary changed',
                'From (ID)', 'To (ID)',
                'Alert name', 'Recurring (days)', 'Recurring (until)',
                'Tags', 'Notes'
            ]
        };
        const de = {
            title:             'DB Meine Reisen++',
            ttReload:          'Neu laden',
            ttIcsBulk:         'Alle sichtbaren Reisen als ICS herunterladen',
            ttCsv:             'Alle sichtbaren Reisen als CSV herunterladen',
            ttReset:           'Löscht alle gespeicherten Skript-Daten',
            ttSettings:        'Einstellungen',
            ttClose:           'Schließen',
            ttReleaseLog:      'Changelog öffnen',
            ttDetailPrint:     'Drucken / als PDF speichern (setzt einen hilfreichen Dateinamen)',
            ttStaleHint:       'Zeigt zwischengespeicherte Daten – aktuelle Daten werden geladen',
            staleAsOf:         'Stand',
            settingsTitle:     'Einstellungen',
            settingsRememberFilter: 'Filter merken',
            settingsOpenOnLoad: 'Panel beim Laden öffnen',
            settingsOpenOnLoadDesc: 'Gilt nur für die Reiseübersicht (bahn.de/buchung/reiseuebersicht). Der Button selbst wird bei Anmeldung immer auch auf anderen Seiten angezeigt.',
            settingsShowJsonButton: 'JSON-Download-Button anzeigen {…}',
            settingsShowJsonButtonDesc: 'Zeigt bei jeder Reise einen Button, mit dem die vollständigen Bulk-API-Rohantworten als kombinierte JSON-Datei heruntergeladen werden kann.',
            settingsShowGeoButton:  'Geo-Export-Button anzeigen',
            settingsShowGeoButtonDesc: 'Zeigt bei jeder Reise einen Button zum Export der Streckengeometrie als GPX- oder GeoJSON-Datei. Die Bahn-API liefert das nur für zukünftige Reisen aus.',
            settingsUploadTickets:     'Ticket-PDFs auf WebDAV speichern',
            settingsUploadTicketsDesc: 'Setzt WebDAV-Sync voraus. Der Ticket-Button lädt das PDF in den Unterordner „tickets/“ des Sync-Ordners hoch, statt es herunterzuladen. Das Symbol wird grün, sobald das Ticket gespeichert ist.',
            settingsRefreshTickets:     'Gespeicherte PDFs bei Aufhebung der Zugbindung aktualisieren',
            settingsRefreshTicketsDesc: 'Die DB vermerkt die Aufhebung oft auf dem Ticket. Erkennt das Skript, dass die Zugbindung aufgehoben wurde, ruft es das PDF automatisch erneut bei der DB ab und ersetzt die bereits auf WebDAV gespeicherte Datei.',
            settingsAutoTickets: 'Ticket-PDFs automatisch archivieren',
            settingsAutoTicketsDesc: `Bei geöffneter Reiseübersicht ruft das Skript pro Durchlauf bis zu ${TICKET_BATCH_SIZE} PDFs ab. Zwischen Anfragen liegen mindestens ${TICKET_SPACING / 1000} Sekunden. Für automatisches Speichern und Aktualisieren gelten in diesem Browser zusammen ${TICKET_BATCH_INTERVAL / 60000} Minuten Pause zwischen Durchläufen und höchstens ${TICKET_REQUEST_LIMIT} Ticketanfragen in 24 Stunden.`,
            settingsPastTickets: 'Vergangene Reisen einbeziehen, älteste zuerst',
            settingsPastTicketsDesc: `Das Skript überspringt Reisen, deren Abfahrt mindestens ${TICKET_WINDOW_DAYS} Tage zurückliegt. Bereits gespeicherte PDFs kannst du weiterhin über den Ticket-Button von WebDAV herunterladen.`,
            ticketsSaved: n => n === 1 ? '1 Ticket-PDF archiviert' : `${n} Ticket-PDFs archiviert`,
            ticketsUpdated: n => n === 1 ? '1 Ticket-PDF aktualisiert' : `${n} Ticket-PDFs aktualisiert`,
            ticketsPaused: until => `PDF-Abruf vorsorglich bis ${until} pausiert.`,
            ticketsPausedSession: 'Automatischer PDF-Abruf für diese Sitzung pausiert.',
            ticketSaveFailed: 'PDF konnte nicht archiviert werden.',
            ticketUnavailable: 'Ticket-PDF derzeit nicht abrufbar.',
            settingsGeoFormat:      'Exportformat',
            settingsGeoFormatGpx:   'GPX',
            settingsGeoFormatGeojson: 'GeoJSON',
            settingsExportBackup: 'Daten exportieren',
            settingsImportBackup: 'Daten importieren',
            settingsResetAll:  'Alle Daten zurücksetzen',
            settingsExportCreds:    'WebDAV/CalDAV-Zugangsdaten einschließen (Klartext!)',
            settingsSnapshotDataDesc: 'Exportiert alle Skript-Daten (Reise-Cache, gesammelte Änderungen, Tags, Notizen, Einstellungen) als JSON-Datei — dasselbe Bundle wie beim WebDAV-Sync. Der Import führt sie mit den lokalen Daten zusammen, der neuere Stand gewinnt.',
            settingsTrainLinksEnabled: 'Zugnummern extern verlinken',
            settingsTrainLinksDesc: 'Macht Zugnummern in der Reiseansicht zu anklickbaren Links zu einem externen Dienst. Zugfinder.net hat Daten zu Verspätungen. Bahn.expert hat mehr Echtzeitdaten und zeigt auch historische Verspätungsdaten für spezifische vergangene Fahrten an.',
            settingsTrainLinkProvider: 'Anbieter für Zuglinks',
            settingsTrainProviderZugfinder: 'zugfinder.net',
            settingsTrainProviderBahnExpert: 'bahn.expert',
            settingsRoutingProviders: 'Routing-Anbieter',
            settingsRoutingProvidersDesc: 'Zeigt bei jeder Reise einen Routing-Button, sobald mindestens ein Anbieter ausgewählt ist. Ein einzelner Anbieter öffnet direkt, bei mehreren öffnet der Button eine Auswahl. Die Routing-Links werden heuristisch mit den verfügbaren Reisedaten generiert. Es kann also sein, dass bei manchen Reisen nicht alle Anbieter funktionieren oder dass die generierten Verbindungen von der tatsächlichen Reise abweichen.',
            settingsRoutingProviderBahnDe: 'bahn.de',
            settingsRoutingProviderBahnExpert: 'bahn.expert',
            settingsRoutingProviderChuuchuu: 'chuuchuu.com',
            settingsRoutingProviderTransitous: 'transitous.org',
            settingsRoutingProviderBleibZuHause: 'bleibzuhause.com',
            settingsShowCancelledTrips: 'Stornierte Reisen anzeigen',
            settingsShowCancelledTripsDesc: 'Wenn deaktiviert, werden vollständig stornierte Reisen weder in der bevorstehenden noch in der vergangenen Ansicht angezeigt und auch vom ICS- und CSV-Export ausgenommen. Teilweise stornierte Reisen werden immer angezeigt.',
            settingsGroupGeneral:       'Allgemein',
            settingsGroupPast:          'Vergangenheitsansicht',
            settingsGroupTripExports:        'Reisen-Exporte',
            settingsGroupExternalLinks: 'Externe Datenlinks',
            settingsGroupData:          'Daten & Backup',
            settingsGroupDev:           'Entwickleroptionen',
            settingsDownloadBulkJson:   'Bulk-API-JSON herunterladen',
            bulkJsonStillLoading:       'Daten werden noch geladen - bitte versuche es gleich nochmal.',
            settingsArchiveRawApi:      'API-Rohdaten auf WebDAV archivieren',
            settingsArchiveRawApiDesc:  'Setzt WebDAV-Sync voraus. API-Rohantworten werden als JSON-Dateien im Unterordner „raw/“ des Sync-Ordners abgelegt. Mit dem Archivbutton lassen sich die Detaildaten speichern. Bei Reisen, die nur noch im Cache sind, zeigt ein Symbol an, ob bereits Daten gespeichert wurden. Die Dateien enthalten persönliche Buchungsdaten (Namen, Adressen, Preise).',
            settingsArchiveRawIncidental:     'Nebenbei sammeln',
            settingsArchiveRawIncidentalDesc: 'Speichert zusätzlich Antworten, die das Skript ohnehin erhält: Reiselisten bei jedem Laden, Reise- und Auftragsdetails, die andere Funktionen abrufen. Keine zusätzlichen Anfragen an bahn.de; Dateien werden nur bei geändertem Inhalt erneut hochgeladen.',
            rawArchiveTt:               'API-Rohdaten auf WebDAV speichern',
            rawArchiveCachedTt:         'Rohdaten auf WebDAV gespeichert. Diese Reise ist nur noch im Cache.',
            rawArchiveError:            'Die API-Rohdaten konnten nicht gespeichert werden. Details stehen im Debug-Log.',
            settingsDebugLogging:       'Debug-Logging aktivieren',
            settingsDebugLoggingDesc:   'Protokolliert Navigation, Skript-Lebenszyklus und API-Aufrufe in localStorage, damit du sie auch nach einem Reload lesen kannst.',
            settingsDebugLogCopy:       'Log kopieren',
            settingsDebugLogClear:      'Log löschen',
            settingsDebugLogEntries:    n => `${n} Eintr${n === 1 ? 'ag' : 'äge'} gespeichert`,
            settingsUnmappedEnumCopy:    'Unbekannte Werte kopieren',
            settingsUnmappedEnumClear:   'Unbekannte Werte löschen',
            settingsUnmappedEnumEntries: n => `${n} unbekannte${n === 1 ? 'r' : ''} Enum-Wert${n === 1 ? '' : 'e'} gesehen`,
            settingsUsePastCacheLabel:  'Vergangenheitsansicht mit Cache anreichern',
            settingsUsePastCacheDesc:   'Kann Reisedetails aus vorherigen Besuchen anzeigen, auch für Reisen, die nicht mehr in der API-Antwort zu vergangenen Reisen enthalten sind. Funktioniert nur, wenn das Panel vor der Fahrt mindestens einmal geöffnet wurde.',
            settingsAutoDetailLabel:    'Bei Störung Details automatisch laden',
            settingsAutoDetailDesc:     'Lädt für laufende Reisen mit relevanter Abweichung (ab 2 Std. vor Abfahrt bis zur Ankunft) automatisch die Detailinformationen mit Verspätungen und Meldungen — wie ein Klick auf den Warn-Button.',
            fromAll:           'Von (alle)',
            toAll:             'Nach (alle)',
            dayAll:            'Alle',
            dayN:              n => `${n}T`,
            onlyIssues:        'Mit Problem',
            tabUpcoming:       'Bevorstehend',
            tabPast:           'Vergangen',
            tabChanges:        'Änderungen',
            noTrips:           'Keine Reisen.',
            noTripsFilter:     'Keine Reisen für diesen Filter.',
            noChangesSince:    d => `Keine Reise-Änderungen seit ${d}`,
            changesRemoved:    'Entfernt',
            changeLogNew:      'Neu',
            changeLogEmpty:    'Noch keine gesammelten Änderungen.',
            changeLogScope:    'Fahrplan- und Buchungsänderungen sowie automatische PDF-Ablage in diesem Browser. Echtzeitinfos stehen in der Reiseübersicht.',
            ttChangeLogClear:  'Alle gesammelten Änderungen löschen',
            neverVisited:      'noch nie',
            tagsLabel:         'Tags',
            panelLoading:      'Lade…',
            tagClass1:         '1. Klasse',
            tagStorniert:         'Storniert',
            tagTeilweiseStorniert:'Teilweise storniert',
            tagAuftragStatusLabel: 'Auftrag',
            tagZugbindung:     'Zugbindung aufgehoben',
            tagZugbindungBesteht: 'Zugbindung',
            tagNotRecon:       'Nicht rekonstruierbar',
            tagGebrochen:      'Verbindung gebrochen',
            tagBeingReplanned: 'Verbindung wird umgeplant',
            tagMustReroute:     'Verbindung nicht möglich',
            tagAltPossible:    'Alternative möglich',
            tagDisruption:     'Abweichung',
            tagSaved:          'Gemerkt',
            tagWiederholend:   'Wiederholend',
            tagSeatCancelled:  'Sitzplatz storniert',
            tagBikeCancelled:  'Stellplatz storniert',
            tagReservationOnly: 'Nur Reservierung',
            tagPartFare:       'Teilpreis',
            tagRegionalTicket: 'Verbundticket',
            tagRerouted:       'Reiseplan geändert',
            tagReroutedByUser: 'Alternative gewählt',
            tagReassigned:     'Umplatziert',
            tagMuted:          'Keine Benachrichtigungen',
            tagAuftragStatus:  s => `Auftrag: ${s}`,
            indicatorBooking:  'Buchung',
            indicatorAlertsOn: 'Benachrichtigungen aktiv',
            settingsCustomTags:       'Eigene Tags definieren',
            customTagNamePlaceholder: 'Tag-Label',
            customTagAdd:             'Hinzufügen',
            customTagColorInfo:       'Blau',
            customTagColorOk:         'Grün',
            customTagColorWarn:       'Gelb',
            customTagColorBad:        'Rot',
            customTagDeleteTt:        'Tag löschen',
            customTagEditTt:          'Tag bearbeiten',
            customTagAssignTt:        'Eigene Tags zuweisen',
            noteTt:                   'Notiz bearbeiten',
            notePlaceholder:          'Notiz hinzufügen…',
            cacheLabel:        'Cache',
            cacheNotificationsLabel: 'Benachrichtigungen',
            cacheUpdatedAt:    d => `Stand ${d}`,
            cacheMissing:      'Keine zwischengespeicherten Reisedetails verfügbar.',
            planChangedFrom:   'war',
            metaValidLabel:    'Gültig:',
            metaPlatform:      'Gl.',
            metaPersons:       n => `${n} Personen`,
            metaOrder:         nr => `Auftrag #${nr}`,
            metaBooked:        d => `gebucht ${d}`,
            metaValidRange:    (a, b) => `Gültig ${a}–${b}`,
            metaRecurringName: n => `Serie: ${n}`,
            icsTooltip:        'ICS-Datei herunterladen',
            pdfTooltip:        'Ticket-PDF herunterladen',
            pdfUploadTooltip:  'Ticket-PDF auf WebDAV speichern',
            pdfArchiveTooltip: 'Gespeichertes Ticket-PDF von WebDAV herunterladen',
            ticketStoredAt:    d => `Gespeichert ${d}`,
            ticketUploadError: 'Das Ticket konnte nicht auf WebDAV gespeichert werden. Details stehen in der Konsole.',
            shareTooltip:      'Verbindung teilen',
            routeTooltip:      'Route extern öffnen',
            rawJsonTooltip:    'Vollständiges Raw-API-JSON herunterladen',
            gpxTooltip:        'GPX-Track herunterladen',
            geojsonTooltip:    'GeoJSON-Track herunterladen',
            filenameTicket:      'Ticket',
            filenameCalendar:    'Kalender',
            filenameRawData:     'Rohdaten',
            filenameRoute:       'Route',
            filenameTripDetails: 'Reisedetails',
            deleteCachedTripTooltip:     'Reise aus Skript-Cache löschen',
            shareCopied:       'Link kopiert!',
            shareText:         p => `Verbindung am ${p.date}\n`
                + `• von ${p.from}, Abfahrt ${p.dep} Uhr${p.depTrack ? ` Gl. ${p.depTrack}` : ''}${p.depTrain ? ` mit ${p.depTrain}` : ''}\n`
                + `• nach ${p.to}, Ankunft ${p.arr} Uhr${p.arrTrack ? ` Gl. ${p.arrTrack}` : ''}${p.arrTrain ? ` mit ${p.arrTrain}` : ''}\n`
                + `Verbindung ansehen: ${p.url}`,
            shareError:        'Teilen fehlgeschlagen — siehe Konsole.',
            routeError:        'Routing-Link fehlgeschlagen — siehe Konsole.',
            trainLinkError:    'Zug-Link fehlgeschlagen — siehe Konsole.',
            rawJsonError:      'Raw-JSON-Download fehlgeschlagen — siehe Konsole.',
            geoError:          'Geo-Daten-Download fehlgeschlagen — siehe Konsole.',
            geoNoData:         'Keine Streckengeometrie für Geo-Daten-Export verfügbar.',
            abweichungTooltip: 'Abweichungsdetails anzeigen',
            abweichungNone:    'Keine aktuellen Meldungen.',
            abweichungError:   'Laden fehlgeschlagen — siehe Konsole.',
            deviationArr:      'an',
            deviationDep:      'ab',
            deviationStopCancelled: 'Halt entfällt',
            fgrBtnTooltip:     'Fahrgastrechte-Antrag gestellt?',
            fgrNone:           'Kein Fahrgastrechte-Antrag gestellt.',
            fgrError:          'Laden fehlgeschlagen — siehe Konsole.',
            fgrClaim:          (date, ids) => `FGR-Antrag vom ${date} · ${ids.join(', ')}`,
            fieldLabels: {
                zugbindung:          'Zugbindung',
                status:              'Status',
                relevanteAbweichung: 'Relevante Abweichung',
                alternativensuche:   'Alternativensuche',
                departure:           'Abfahrt',
                arrival:             'Ankunft',
                departureRt:         'Abfahrt (aktuell)',
                arrivalRt:           'Ankunft (aktuell)',
                departureTrack:      'Gleis Abfahrt',
                departureTrackRt:    'Gleis Abfahrt (aktuell)',
                arrivalTrack:        'Gleis Ankunft',
                arrivalTrackRt:      'Gleis Ankunft (aktuell)',
                zuege:               'Züge',
                seats:               'Reservierungen',
                leistungsname:       'Tarif',
                storniertStatus:     'Stornierungsstatus',
                auftragStatus:       'Auftragsstatus',
                sitzplatzStorniert:  'Sitzplatz storniert',
                stellplatzStorniert: 'Stellplatz storniert'
            },
            storno: {
                STORNIERT:           'Storniert',
                TEILWEISE_STORNIERT: 'Teilweise storniert'
            },
            diffValues: {
                status: {
                    FAHRBAR:                          'Fahrbar',
                    NICHT_REKONSTRUIERBAR:            'Nicht rekonstruierbar',
                    GEBROCHEN:                        'Verbindung gebrochen',
                    VORLAEUFIG_NICHT_REKONSTRUIERBAR: 'Verbindung wird umgeplant'
                },
                zugbindung: {
                    BESTEHT:    'besteht',
                    AUFGEHOBEN: 'aufgehoben'
                },
                alternativensuche: {
                    ALTERNATIVEN_KEINE: 'nicht nötig',
                    ALTERNATIVEN_KANN:  'Alternative möglich',
                    ALTERNATIVEN_MUSS:  'Verbindung nicht möglich'
                },
                storniertStatus: {
                    NICHT_STORNIERT:     'Nicht storniert',
                    STORNIERT:           'Storniert',
                    TEILWEISE_STORNIERT: 'Teilweise storniert'
                },
                auftragStatus: {
                    ABGESCHLOSSEN: 'Abgeschlossen',
                    STORNIERT:     'Storniert'
                }
            },
            settingsGroupSync:          'Synchronisierung',
            settingsWebDavEnabled:      'WebDAV-Sync aktivieren',
            settingsWebDavSyncDesc:     'Synchronisiert Verlauf, Tags und Notizen mit der Datei dbmrpp-sync.json in einem WebDAV-Ordner (z. B. auf Nextcloud). Die Ordner-URL angeben; ein fehlender Ordner wird angelegt, sofern der übergeordnete existiert. Zugangsdaten werden nur lokal gespeichert und niemals synchronisiert.',
            settingsWebDavUrl:          'Ordner-URL',
            settingsWebDavUsername:     'Benutzername',
            settingsWebDavPassword:     'Passwort',
            settingsWebDavSave:         'Speichern',
            settingsWebDavSyncNow:      'Jetzt synchronisieren',
            webDavStatusNever:          'Noch nicht synchronisiert.',
            webDavStatusSyncing:        'Synchronisiere…',
            webDavStatusOk:             d => `Synchronisiert ${d}`,
            webDavStatusError:          e => `Sync-Fehler: ${e}`,
            settingsCalDavEnabled:      'CalDAV-Push aktivieren',
            settingsCalDavSyncDesc:     'Überträgt Reisen als Kalendereinträge auf einen CalDAV-Kalender. Die vollständige URL zur Kalendersammlung angeben, oder eine Server-Adresse (z. B. https://caldav.icloud.com/ — bei iCloud ein anwendungsspezifisches Passwort verwenden) und den Kalender über „Kalender suchen" wählen. Ereignisse werden nur von hier in den Kalender übertragen, niemals zurück.',
            settingsCalDavUrl:          'Kalender-URL',
            settingsCalDavUsername:     'Benutzername',
            settingsCalDavPassword:     'Passwort',
            settingsCalDavSave:         'Speichern',
            settingsCalDavSyncNow:      'Jetzt übertragen',
            settingsCalDavIncludePast:  'Vergangene Reisen in Kalender übertragen',
            settingsCalDavIncludePastDesc: 'Überträgt auch bereits absolvierte Reisen (bis zu ca. 14 Monate, basierend auf dem Auftragsverlauf).',
            settingsCalDavIncludeLeistung: 'Zusatztickets übertragen (z. B. Fahrradtageskarten)',
            settingsCalDavIncludeLeistungDesc: 'Überträgt eigenständige Zusatzprodukte (Fahrradtageskarten etc.) als ganztägige Kalendereinträge für den jeweiligen Gültigkeitstag.',
            settingsCalDavIncludeCached: 'Gespeicherte Reisen aus Cache einschließen',
            settingsCalDavIncludeCachedDesc: 'Überträgt auch Reisen in den Kalender, die nur im lokalen Cache verfügbar sind (früher besuchte Reisen, die von der DB-API nicht mehr zurückgegeben werden). Erfordert, dass zuvor die Option „Vergangenheitsansicht mit Cache anreichern" genutzt wurde.',
            settingsCalDavDiscover:     'Kalender suchen',
            calDavDiscoverSearching:    'Suche Kalender…',
            calDavDiscoverNone:         'Keine Kalender gefunden.',
            calDavDiscoverPick:         'Ziel-Kalender auswählen:',
            calDavDiscoverError:        e => `Suche fehlgeschlagen: ${e}`,
            calDavStatusNever:          'Noch nicht übertragen.',
            calDavStatusSyncing:        'Übertrage…',
            calDavStatusOk:             d => `Übertragen ${d}`,
            calDavStatusError:          e => `Übertragungs-Fehler: ${e}`,
            alertIcsNoAuftrag:   'ICS-Export nicht möglich: Auftragsnummer oder Nachname fehlt.',
            alertIcsUnknownType: 'Unbekannter Reisetyp.',
            alertIcsFailed:      c => `ICS-Export fehlgeschlagen (HTTP ${c}). Details in der Konsole.`,
            alertIcsNoSegs:      'Keine Zugverbindungen in der Detail-Antwort gefunden.',
            alertIcsBadFormat:   'ICS-Antwort hat unerwartetes Format – siehe Konsole.',
            alertIcsError:       'ICS-Export fehlgeschlagen – siehe Konsole.',
            alertPdfNoId:        'PDF-Download nicht möglich: leistungsbuendelId fehlt.',
            alertPdfError:       'PDF-Download fehlgeschlagen – siehe Konsole.',
            alertNoTripsExport:  'Keine Reisen zum Exportieren.',
            alertResetConfirm:   'ALLE lokalen Skript-Daten löschen – Reise-Cache, gesammelte Änderungen, Tags, Notizen, Einstellungen und WebDAV/CalDAV-Zugangsdaten? Zugangsdaten sind nicht im Standard-Export enthalten. Eine WebDAV-Sicherung auf dem Server bleibt bestehen. Kann nicht rückgängig gemacht werden.',
            alertImportCredsConfirm: 'Die Datei enthält WebDAV/CalDAV-Zugangsdaten. Übernehmen?',
            alertChangeLogClearConfirm: 'Alle Änderungen und lokalen PDF-Hinweise löschen? Gespeicherte PDFs bleiben erhalten.',
            alertDeleteCachedTripConfirm: 'Zwischengespeicherte Details für diese Reise löschen? Betrifft nur den lokalen Skript-Cache, nicht die Daten der Webseite. Kann nicht rückgängig gemacht werden.',
            alertImportMergeConfirm: 'Datei importieren und mit den lokalen Daten zusammenführen (neuester Stand gewinnt)?',
            alertImportInvalid:  'Ungültige Import-Datei. Erwartet wird ein JSON-Export der Skript-Daten.',
            alertImportError:    'Import fehlgeschlagen — siehe Konsole.',
            alertImportSuccess:  'Import abgeschlossen.',
            alertExportError:    'Export fehlgeschlagen — siehe Konsole.',
            icsDescTrains:       t => `Züge: ${t}`,
            icsDescOrder:        n => `Auftrag: ${n}`,
            icsDescSeat:         s => `Sitzplatz: ${s}`,
            icsDescZugbindung:   'Zugbindung aufgehoben',
            icsDescLink:         url => `Details: ${url}`,
            csvHeaders: [
                'Datum', 'Abfahrt', 'Ankunft', 'Abfahrt aktuell', 'Ankunft aktuell',
                'Von', 'Nach', 'Gleis Abfahrt', 'Gleis Ankunft', 'Züge',
                'Tarif', 'Klasse', 'Klasse (API)', 'Typ',
                'Auftragsnummer', 'Gebucht am', 'Gebucht von',
                'Zugbindung', 'Stornierungsstatus', 'Auftragsstatus', 'Status',
                'Plätze', 'Sitzplatz vorhanden', 'Sitzplatz storniert',
                'Stellplatz vorhanden', 'Stellplatz storniert', 'Nur Reservierung',
                'CityTicket', 'Verbundticket', 'Verbund-Code', 'Teilpreis',
                'Gültig von', 'Gültig bis',
                'Relevante Abweichung', 'Alternativensuche',
                'Reisende',
                'UUID', 'KundenwunschID', 'LeistungsbuendelID',
                'Benachrichtigungen', 'Umplatziert', 'Reiseplan geändert',
                'Von (ID)', 'Nach (ID)',
                'Abo-Name', 'Wiederholung (Tage)', 'Wiederholung (bis)',
                'Tags', 'Notizen'
            ]
        };
        return IS_INT ? en : de;
    })();

    // Header title with the trailing "++" stripped for display; a logo icon replaces it visually.
    const TITLE_BASE = T.title.replace(/\+\+$/, '');

    // =========================================================
    // 3) Module-level state
    // =========================================================
    let bearerToken    = null;
    let kundenprofilId = localStorage.getItem(KUNDENPROFIL_KEY) || null;
    let alreadyRan     = false;
    let runInProgress   = false;
    let runTimerId      = null;
    let lastRenderArgs  = null;
    let filterState     = { from: '', to: '', days: 0, onlyProblems: false, tags: [] };
    let uiSettings      = loadUiSettings();
    let settingsOpen    = false;
    let exportCredsChecked = false; // session-only, deliberately not persisted
    let activeView      = 'current';
    let changesBadgeSeen = false;   // once the Änderungen pane was opened, the tab badge stays hidden
    let pastTrips       = null;
    let auftraegeCache  = null;
    let tripHistory = loadTripHistory();
    let customTagDefs        = loadCustomTagDefs();
    let customTagTombstones  = loadCustomTagTombstones();
    let customTagAssignments = loadCustomTagAssignments();
    let tripNotes            = loadTripNotes();
    let fgrClaims            = loadFgrClaims();
    let rawArchiveDetails    = loadRawArchiveDetails();
    let ticketArchive        = loadTicketArchive();
    let panelVisible    = !!uiSettings.openOnLoad;
    let dataIsStale     = false; // panel currently shows cached data; a refresh is pending
    let staleCachedAt   = null;  // cachedAt (ms) of the render cache currently on screen
    let rawReisekettenMap = new Map();
    let _debugBuffer    = [];
    let _debugFlushTimer = null;
    let detailTitleTimerId = null;
    let detailTitleValue   = null;
    let webdavConfig    = loadWebDavConfig();
    let webdavSyncState = loadWebDavSyncState();
    let webdavSyncTimer = null;
    let webdavSyncInProgress = false;
    let webdavRemoteCache = { etag: null, text: null }; // last GET/PUT body, keyed by ETag
    let caldavConfig    = loadCalDavConfig();
    let caldavSyncState = loadCalDavSyncState();
    let caldavSyncTimer = null;
    let rawArchiveQueue = new Map(); // path → { url, data, h, at }
    let rawArchiveTimer = null;
    let rawArchiveDrain = null;      // in-flight drain promise
    let rawIndex        = null;      // { etag, files } of raw/index.json, loaded on the first drain

    function loadUiSettings() { 
        const defaults = {
            rememberFilter: false,
            openOnLoad: false,
            usePastCache: false,
            autoLoadDisruptionDetails: true,
            showJsonButton: false,
            trainLinksEnabled: false,
            'traininfo-provider': 'bahn.expert',
            routingProviders: [],
            showGeoButton: false,
            'geo-format': 'gpx',
            debugLogging: false,
            archiveRawApi: false,
            archiveRawIncidental: false,
            uploadTicketsWebDav: false,
            refreshTicketsOnLift: false,
            autoArchiveTickets: false,
            archivePastTickets: false,
            showCancelledTrips: true
        };
        try {
            const parsed = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
            return {
                rememberFilter: !!parsed.rememberFilter,
                openOnLoad: !!parsed.openOnLoad,
                usePastCache: parsed.usePastCache === true,
                autoLoadDisruptionDetails: parsed.autoLoadDisruptionDetails !== false,
                showJsonButton: parsed.showJsonButton !== false,
                trainLinksEnabled: !!parsed.trainLinksEnabled,
                'traininfo-provider': normalizeTrainProvider(parsed['traininfo-provider']),
                routingProviders: normalizeRoutingProviders(parsed.routingProviders),
                showGeoButton: parsed.showGeoButton !== false,
                'geo-format': parsed['geo-format'] === 'geojson' ? 'geojson' : 'gpx',
                debugLogging: !!parsed.debugLogging,
                archiveRawApi: !!parsed.archiveRawApi,
                archiveRawIncidental: !!parsed.archiveRawIncidental,
                uploadTicketsWebDav: !!parsed.uploadTicketsWebDav,
                refreshTicketsOnLift: parsed.refreshTicketsOnLift === true,
                autoArchiveTickets: parsed.autoArchiveTickets === true,
                archivePastTickets: parsed.archivePastTickets === true,
                showCancelledTrips: parsed.showCancelledTrips !== false
            };
        } catch (_) {
            return defaults;
        }
    }

    function saveUiSettings() {
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(uiSettings));
            localStorage.setItem(SETTINGS_UPDATED_AT_KEY, new Date().toISOString());
        } catch (_) {}
    }

    function saveFilterState() {
        if (!uiSettings.rememberFilter) {
            try { localStorage.removeItem(FILTER_STATE_KEY); } catch (_) {}
            return;
        }
        try {
            localStorage.setItem(FILTER_STATE_KEY, JSON.stringify({
                from: filterState.from || '',
                to: filterState.to || '',
                days: Number(filterState.days) || 0,
                onlyProblems: !!filterState.onlyProblems,
                tags: Array.isArray(filterState.tags) ? filterState.tags.slice() : [],
                activeView
            }));
        } catch (_) {}
    }

    function loadFilterStateIfEnabled() {
        if (!uiSettings.rememberFilter) return;
        try {
            const parsed = JSON.parse(localStorage.getItem(FILTER_STATE_KEY) || '{}');
            filterState = {
                from: parsed.from || '',
                to: parsed.to || '',
                days: Number(parsed.days) || 0,
                onlyProblems: !!parsed.onlyProblems,
                tags: Array.isArray(parsed.tags) ? parsed.tags.slice() : []
            };
            if (['past', 'current', 'changes'].includes(parsed.activeView)) {
                activeView = parsed.activeView;
            }
        } catch (_) {}
    }

    function rememberUiState() {
        saveUiSettings();
        saveFilterState();
    }

    function loadCustomTagDefs() {
        try { return JSON.parse(localStorage.getItem(CUSTOM_TAG_DEFS_KEY) || '[]'); } catch (_) { return []; }
    }
    function saveCustomTagDefs() {
        try {
            localStorage.setItem(CUSTOM_TAG_DEFS_KEY, JSON.stringify(customTagDefs));
            localStorage.setItem(TAG_DEFS_UPDATED_AT_KEY, new Date().toISOString());
        } catch (_) {}
    }
    // id -> deletedAt ISO; ids are never reused, so a tombstone always wins.
    function loadCustomTagTombstones() {
        try { return JSON.parse(localStorage.getItem(CUSTOM_TAG_TOMBSTONES_KEY) || '{}'); } catch (_) { return {}; }
    }
    function saveCustomTagTombstones() {
        try { localStorage.setItem(CUSTOM_TAG_TOMBSTONES_KEY, JSON.stringify(customTagTombstones)); } catch (_) {}
    }
    function loadCustomTagAssignments() {
        try { return JSON.parse(localStorage.getItem(CUSTOM_TAG_ASSIGNMENTS_KEY) || '{}'); } catch (_) { return {}; }
    }
    function saveCustomTagAssignments() {
        try {
            localStorage.setItem(CUSTOM_TAG_ASSIGNMENTS_KEY, JSON.stringify(customTagAssignments));
            localStorage.setItem(TAG_ASSIGNMENTS_UPDATED_AT_KEY, new Date().toISOString());
        } catch (_) {}
    }
    function loadTripNotes() {
        try { return JSON.parse(localStorage.getItem(NOTES_KEY) || '{}'); } catch (_) { return {}; }
    }
    function saveTripNotes() {
        try {
            localStorage.setItem(NOTES_KEY, JSON.stringify(tripNotes));
            localStorage.setItem(TRIP_NOTES_UPDATED_AT_KEY, new Date().toISOString());
        } catch (_) {}
    }
    function loadFgrClaims() {
        try { return JSON.parse(localStorage.getItem(FGR_CLAIMS_KEY) || '{}'); } catch (_) { return {}; }
    }
    function saveFgrClaims() {
        try {
            localStorage.setItem(FGR_CLAIMS_KEY, JSON.stringify(fgrClaims));
            localStorage.setItem(FGR_CLAIMS_UPDATED_AT_KEY, new Date().toISOString());
        } catch (_) {}
    }
    function loadRawArchiveDetails() {
        try { return JSON.parse(localStorage.getItem(RAW_ARCHIVE_DETAILS_KEY) || '{}'); } catch (_) { return {}; }
    }
    function saveRawArchiveDetails() {
        try {
            localStorage.setItem(RAW_ARCHIVE_DETAILS_KEY, JSON.stringify(rawArchiveDetails));
            localStorage.setItem(RAW_ARCHIVE_DETAILS_UPDATED_AT_KEY, new Date().toISOString());
        } catch (_) {}
    }
    function loadTicketArchive() {
        try { return JSON.parse(localStorage.getItem(TICKET_ARCHIVE_KEY) || '{}'); } catch (_) { return {}; }
    }
    function saveTicketArchive() {
        try {
            localStorage.setItem(TICKET_ARCHIVE_KEY, JSON.stringify(ticketArchive));
            localStorage.setItem(TICKET_ARCHIVE_UPDATED_AT_KEY, new Date().toISOString());
        } catch (_) {}
    }
    function loadChangeLog() {
        try {
            const parsed = JSON.parse(localStorage.getItem(CHANGE_LOG_KEY) || '[]');
            return Array.isArray(parsed) ? parsed : [];
        } catch (_) { return []; }
    }
    function saveChangeLog(log) {
        try { localStorage.setItem(CHANGE_LOG_KEY, JSON.stringify(log)); } catch (_) {}
    }

    function loadTicketActivity() {
        try { return JSON.parse(localStorage.getItem(TICKET_ACTIVITY_KEY) || '[]'); } catch (_) { return []; }
    }

    function recordTicketActivity(batch, trip, kind, until) {
        const log = loadTicketActivity();
        let group = log.find(g => g.batch === batch);
        if (!group) {
            group = { batch, items: [] };
            log.push(group);
        }
        group.detectedAt = new Date().toISOString();
        group.items.push({ kind, until, route: tripRouteLabel(trip), departure: trip.departure });
        try { localStorage.setItem(TICKET_ACTIVITY_KEY, JSON.stringify(log.slice(-50))); } catch (_) {}
        if (activeView === 'changes') {
            const area = document.querySelector('#dbmrpp-content .dbmrpp-scroll-area');
            if (area && !area.scrollTop && !area.querySelector('details[open]')) reRenderContent();
        }
    }

    loadFilterStateIfEnabled();
    seedTripHistoryFromSnapshotStorage();

    // =========================================================
    // Debug logging (opt-in via settings)
    // =========================================================
    function dbLog(msg) {
        if (!uiSettings.debugLogging) return;
        const now = new Date();
        const t = now.toTimeString().slice(0, 8) + '.' + String(now.getMilliseconds()).padStart(3, '0');
        _debugBuffer.push(t + '  ' + msg);
        if (_debugFlushTimer === null) {
            _debugFlushTimer = setTimeout(flushDebugLog, 5000);
        }
    }

    function flushDebugLog() {
        _debugFlushTimer = null;
        if (!_debugBuffer.length) return;
        try {
            const existing = JSON.parse(localStorage.getItem(DEBUG_LOG_KEY) || '[]');
            const combined = existing.concat(_debugBuffer);
            const trimmed = combined.length > DEBUG_LOG_MAX_ENTRIES
                ? combined.slice(combined.length - DEBUG_LOG_MAX_ENTRIES)
                : combined;
            localStorage.setItem(DEBUG_LOG_KEY, JSON.stringify(trimmed));
            _debugBuffer = [];
        } catch (_) {}
    }

    function clearDebugLog() {
        _debugBuffer = [];
        if (_debugFlushTimer !== null) { clearTimeout(_debugFlushTimer); _debugFlushTimer = null; }
        try { localStorage.removeItem(DEBUG_LOG_KEY); } catch (_) {}
    }

    // Deduped, unbounded-by-log-volume record of enum values with no diffValues
    // label, so a rare sighting can't be pushed out by the 500-entry log ring buffer.
    // Unlike dbLog, this is always recorded, not gated on uiSettings.debugLogging.
    function logUnmappedEnum(field, v) {
        dbLog('unmapped enum value: ' + field + '=' + v);
        try {
            const store = JSON.parse(localStorage.getItem(UNMAPPED_ENUM_KEY) || '{}');
            const key = field + '=' + v;
            store[key] = { count: (store[key] && store[key].count || 0) + 1, last: new Date().toISOString() };
            localStorage.setItem(UNMAPPED_ENUM_KEY, JSON.stringify(store));
        } catch (_) {}
    }

    function unmappedEnumCount() {
        try { return Object.keys(JSON.parse(localStorage.getItem(UNMAPPED_ENUM_KEY) || '{}')).length; }
        catch (_) { return 0; }
    }

    function clearUnmappedEnums() {
        try { localStorage.removeItem(UNMAPPED_ENUM_KEY); } catch (_) {}
    }

    // localStorage (not sessionStorage) so the panel can render instantly on a
    // fresh visit, long before the site's own JS has booted and a token exists.
    // Tagged with kundenprofilId so a cache written by another account is discarded.
    // No TTL: however old the data, it renders with the stale hint (which
    // carries the cache timestamp) until the background refresh replaces it.
    function saveRenderCache(trips, orphans, changes, lastVisit) {
        try {
            localStorage.setItem(RENDER_CACHE_KEY, JSON.stringify({
                cachedAt: Date.now(),
                kundenprofilId,
                trips, orphans, changes, lastVisit
            }));
        } catch (_) {}
    }

    function loadRenderCache() {
        try {
            const raw = localStorage.getItem(RENDER_CACHE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || !parsed.cachedAt) return null;
            if (parsed.kundenprofilId !== kundenprofilId) return null;
            return parsed;
        } catch (_) { return null; }
    }

    function clearRenderCache() {
        try { localStorage.removeItem(RENDER_CACHE_KEY); } catch (_) {}
    }

    // Cache for reiseketten (journey-chain) detail responses.
    // Share links and disruption details reuse the same endpoint.
    const detailCache = new Map(); // uuid → Promise<data>
    const auftragDetailCache = new Map(); // auftragsnummer -> Promise<data>
    let orderQueue = Promise.resolve();

    // =========================================================
    // 4) Token-Capture
    // =========================================================
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
        let url = '';
        try { url = typeof input === 'string' ? input : (input && input.url) || ''; } catch (_) {}
        try {
            captureFromUrl(url);
            let headers;
            if (init && init.headers) headers = init.headers;
            else if (input && typeof input === 'object' && input.headers) headers = input.headers;
            captureFromHeaders(headers);
        } catch (_) {}
        const prom = origFetch(input, init);
        try {
            if (url.includes('/openid-connect/token')) {
                return prom.then(res => {
                    try {
                        res.clone().json().then(d => {
                            if (d && d.access_token) rememberToken('Bearer ' + d.access_token);
                        }).catch(() => {});
                    } catch (_) {}
                    return res;
                });
            }
        } catch (_) {}
        return prom;
    };

    const origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
        try { captureFromUrl(url); } catch (_) {}
        return origOpen.apply(this, arguments);
    };

    function captureFromUrl(url) {
        if (!url || typeof url !== 'string') return;
        const m = url.match(/[?&]kundenprofilId=([0-9a-fA-F-]+)/);
        if (m && m[1] && kundenprofilId !== m[1]) {
            if (kundenprofilId) clearRenderCache(); // account switch — cached render belongs to the old profile
            kundenprofilId = m[1];
            try { localStorage.setItem(KUNDENPROFIL_KEY, kundenprofilId); } catch (_) {}
        }
    }

    function captureFromHeaders(headers) {
        if (!headers) return;
        let auth = null;
        if (headers instanceof Headers) {
            auth = headers.get('authorization');
        } else if (Array.isArray(headers)) {
            const e = headers.find(h => Array.isArray(h) && h[0] && h[0].toLowerCase() === 'authorization');
            if (e) auth = e[1];
        } else if (typeof headers === 'object') {
            for (const k of Object.keys(headers)) {
                if (k.toLowerCase() === 'authorization') { auth = headers[k]; break; }
            }
        }
        if (auth && auth.startsWith('Bearer ')) rememberToken(auth);
    }

    // sessionStorage.token is the site's own source of truth for the current
    // access token — reading it directly is synchronous and doesn't depend on
    // catching the right fetch/XHR at the right moment.
    function readSessionToken() {
        try {
            const parsed = JSON.parse(sessionStorage.getItem('token'));
            if (parsed && typeof parsed.accessToken === 'string') {
                rememberToken('Bearer ' + parsed.accessToken);
            }
        } catch (_) {}
    }

    function isTargetPath() {
        return location.pathname.includes('/buchung/reiseuebersicht');
    }

    // The trip detail page — reached from a booking or a saved-trip card.
    // endsWith (not includes) so this doesn't also match /buchung/reiseuebersicht.
    function isDetailPath() {
        return location.pathname.endsWith('/buchung/reise');
    }

    function rememberToken(t) {
        if (bearerToken === t) return;
        bearerToken = t;
        dbLog('token captured');
        injectFab(); // login-gated visibility site-wide; never triggers a fetch on its own
        // Only trigger run() when actually on the target page — @match now covers the
        // whole domain so token capture can happen on any bahn.de page.
        if (!alreadyRan && isTargetPath()) {
            alreadyRan = true;
            scheduleRun();
        }
        if (isDetailPath()) scheduleDetailTitle();
    }

    function scheduleRun() {
        if (!isTargetPath()) return;
        if (runTimerId !== null) clearTimeout(runTimerId);
        runTimerId = setTimeout(() => {
            runTimerId = null;
            run();
        }, RUN_DELAY_MS);
    }

    function cleanup() {
        dbLog('cleanup');
        flushDebugLog();
        panelVisible    = !!uiSettings.openOnLoad;
        settingsOpen    = false;
        runInProgress   = false;
        dataIsStale     = false;
        staleCachedAt   = null;
        if (runTimerId !== null) {
            clearTimeout(runTimerId);
            runTimerId = null;
        }
        if (webdavSyncTimer !== null) { clearTimeout(webdavSyncTimer); webdavSyncTimer = null; }
        if (caldavSyncTimer  !== null) { clearTimeout(caldavSyncTimer);  caldavSyncTimer  = null; }
        lastRenderArgs  = null;
        pastTrips       = null;
        auftraegeCache  = null;
        rawReisekettenMap = new Map();
        detailCache.clear();
        auftragDetailCache.clear();
        filterState     = { from: '', to: '', days: 0, onlyProblems: false, tags: [] };
        activeView      = 'current';
        const root = document.getElementById('dbmrpp-root');
        if (root) root.remove();
        // FAB stays — it's login-scoped, not page-scoped (see rememberToken()).
    }

    // Renders the persisted cache (if any) as a stale view. Returns whether it rendered,
    // so callers can fall back to something else (a stub, or doing nothing) when there's no cache yet.
    function renderStaleFromCache(label) {
        const cache = loadRenderCache();
        if (!cache) return false;
        dbLog(label + ' (' + cache.trips.length + ' trips)');
        dataIsStale = true;
        staleCachedAt = cache.cachedAt;
        renderUI(cache.trips, cache.orphans, cache.changes, cache.lastVisit)
            .catch(err => dbLog(label + ' failed: ' + err.message));
        return true;
    }

    function handleNavigation() {
        // sessionStorage may hold a fresher token than memory (e.g. idle tab). Checked on
        // every navigation, not just target-page, so the FAB (via rememberToken) appears everywhere.
        readSessionToken();

        if (isTargetPath()) {
            dbLog('handleNavigation: on-target alreadyRan=' + alreadyRan + ' token=' + !!bearerToken);
            resetDetailTitle();
            removeDetailPrintButton();
            // Token-free early render so panel + FAB exist before the site's JS boots
            if (!document.getElementById('dbmrpp-root')) renderStaleFromCache('early render from cache');
            // Token already captured (SPA nav from another page in same session) — trigger run
            if (!alreadyRan && bearerToken) {
                alreadyRan = true;
                scheduleRun();
            }
            // If !bearerToken: rememberToken() will fire when the page makes its first API call
        } else {
            dbLog('handleNavigation: off-target → cleanup (' + location.pathname + ')');
            // Navigated away — reset so the script re-runs on next visit to the target
            alreadyRan = false;
            cleanup();
            if (isDetailPath()) {
                injectDetailPrintButton();
                scheduleDetailTitle();
            } else {
                resetDetailTitle();
                removeDetailPrintButton();
            }
        }
    }

    // Called from inside the site's router: a throw here makes bahn.de reload the page in a loop.
    function safeHandleNavigation() {
        try { handleNavigation(); } catch (err) { console.error('[DBMRPP] handleNavigation', err); }
    }

    // Intercept SPA navigation (pushState / replaceState / popstate)
    const _origPush    = history.pushState.bind(history);
    const _origReplace = history.replaceState.bind(history);
    history.pushState = function (...args) { dbLog('pushState → ' + args[2]); _origPush(...args); safeHandleNavigation(); };
    history.replaceState = function (...args) { dbLog('replaceState → ' + args[2]); _origReplace(...args); safeHandleNavigation(); };
    window.addEventListener('popstate', () => { dbLog('popstate → ' + location.href); safeHandleNavigation(); });
    window.addEventListener('beforeunload', () => { dbLog('beforeunload'); flushDebugLog(); });

    // =========================================================
    // 4b) Detail page: helpful print/PDF filename + print button
    // =========================================================
    // document.title only matters as the print dialog's suggested filename; the
    // dialog snapshots it when it opens, so it's set on beforeprint (also covers
    // Ctrl+P). Prefetched at load — beforeprint is sync and can't await the API.
    function resetDetailTitle() {
        detailTitleValue = null;
        if (detailTitleTimerId !== null) { clearTimeout(detailTitleTimerId); detailTitleTimerId = null; }
    }

    window.addEventListener('beforeprint', () => {
        if (detailTitleValue) document.title = detailTitleValue;
    });

    const RESERVED_WIN_FILENAMES = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
    const FILENAME_MAX_LEN = 180;

    // Windows-forbidden chars, control chars and spaces collapse to a single '-'
    // (edges trimmed); umlauts/ß pass through untouched — legal everywhere.
    function sanitizeFilenamePart(s) {
        let out = String(s || '')
            .replace(/[<>:"/\\|?*\x00-\x1F ]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .replace(/[. ]+$/, '');
        if (out && RESERVED_WIN_FILENAMES.test(out)) out += '-Bahnhof';
        return out;
    }

    // {YYYY-MM-DD}_{From}-{To}_{Auftragsnummer|UUID-prefix}_{content}[.{ext}]
    // Route-less trips (e.g. LEISTUNG day tickets) fall back to leistungsname.
    function buildTripFilename(t, contentLabel, ext) {
        if (!t) return '';
        const date  = t.departure ? t.departure.slice(0, 10) : '';
        const from  = sanitizeFilenamePart(t.from);
        const to    = sanitizeFilenamePart(t.to);
        const route = from && to ? `${from}-${to}` : (from || to || sanitizeFilenamePart(t.leistungsname));
        const order = t.auftragsnummer
            ? String(t.auftragsnummer).replace(/[^0-9A-Za-z]+/g, '')
            : (t.uuid || '').slice(0, 8);
        let name = [date, route, order, contentLabel].filter(Boolean).join('_');
        if (name.length > FILENAME_MAX_LEN) name = name.slice(0, FILENAME_MAX_LEN).replace(/[-_]+$/, '');
        return ext ? `${name}.${ext}` : name;
    }

    // Segment shape shared by reisekette detail (trips[0].verbindungsAbschnitte)
    // and auftrag detail (gesamtangebot.<richtung>.verbindung.verbindungsAbschnitte):
    // plain-string abfahrtsOrt/ankunftsOrt, abfahrt.sollzeit (see fixtures/).
    function tripInfoFromSegments(segs) {
        if (!Array.isArray(segs) || !segs.length) return null;
        const first = segs[0];
        return {
            from: first.abfahrtsOrt || null,
            to: segs[segs.length - 1].ankunftsOrt || null,
            departure: (first.abfahrt && first.abfahrt.sollzeit) || null
        };
    }

    function extractAuftragTripInfoForTitle(auftrag) {
        if (!auftrag) return null;
        // findDeepKey because the segments' gesamtangebot.<richtung> key varies
        const info = tripInfoFromSegments(findDeepKey(auftrag, 'verbindungsAbschnitte'));
        if (info) return info;
        // Route-less orders (e.g. day tickets) have no segments; haltIntervall
        // is the only from/to source then, and there is no departure date.
        const halt = Array.isArray(auftrag.dokumentAnzeige) && auftrag.dokumentAnzeige[0] && auftrag.dokumentAnzeige[0].haltIntervall;
        return halt ? { from: halt.abfahrtHalt || null, to: halt.ankunftHalt || null, departure: null } : null;
    }

    function scheduleDetailTitle() {
        if (!isDetailPath()) return;
        if (detailTitleTimerId !== null) clearTimeout(detailTitleTimerId);
        detailTitleTimerId = setTimeout(() => {
            detailTitleTimerId = null;
            applyDetailTitle().catch(err => dbLog('detail title error: ' + err.message));
        }, RUN_DELAY_MS);
    }

    async function applyDetailTitle() {
        // Firefox never sniffs the token (Violentmonkey content-mode under
        // bahn.de's CSP) — sessionStorage is the only source there, and a fresh
        // tab's navigation-time read ran before the site wrote it.
        if (!bearerToken) readSessionToken();
        if (!isDetailPath() || !bearerToken) return;
        const params = new URLSearchParams(location.search);
        const auftragsnummer = params.get('auftragsnummer');
        const uuid = params.get('reisekettenuuid');
        let info = null;
        // Reisekette first; its trips is [] for NICHT_REKONSTRUIERBAR journeys and
        // it 404s once a past trip expires — the auftrag endpoint still has the route.
        if (uuid) {
            try { info = tripInfoFromSegments(getDetailTrip(await fetchDetail(uuid)).verbindungsAbschnitte); }
            catch (err) { dbLog('detail title: reisekette fetch failed ' + (err && err.message)); }
        }
        if (!info && auftragsnummer) {
            try { info = extractAuftragTripInfoForTitle(await fetchAuftragDetail(auftragsnummer)); }
            catch (err) { dbLog('detail title: auftrag fetch failed ' + (err && err.message)); }
        }
        if (!isDetailPath()) return; // navigated away while awaiting
        if (info) { info.auftragsnummer = auftragsnummer; info.uuid = uuid; }
        detailTitleValue = buildTripFilename(info, T.filenameTripDetails) || null;
        dbLog('detail title: ' + (detailTitleValue || '(none)'));
    }

    function injectDetailPrintButton() {
        if (!document.body) {
            new MutationObserver((_, obs) => {
                if (document.body) { obs.disconnect(); injectDetailPrintButton(); }
            }).observe(document.documentElement, { childList: true });
            return;
        }
        if (document.getElementById('dbmrpp-print-btn')) return;
        injectStyles();
        const btn = document.createElement('button');
        btn.id = 'dbmrpp-print-btn';
        btn.type = 'button';
        btn.title = T.ttDetailPrint;
        btn.innerHTML = icon('printer');
        btn.addEventListener('click', async (ev) => {
            dbLog('detail print click');
            ev.preventDefault();
            ev.stopPropagation();
            // Prefetch may not have landed yet (late token); beforeprint sets the title
            if (!detailTitleValue) {
                try { await applyDetailTitle(); } catch (err) { dbLog('print: title fetch failed ' + (err && err.message)); }
            }
            window.print();
        });
        ['touchstart', 'touchend', 'touchcancel', 'pointerdown', 'pointerup'].forEach(type => {
            btn.addEventListener(type, ev => ev.stopPropagation(), { passive: true });
        });
        document.body.appendChild(btn);
    }

    function removeDetailPrintButton() {
        const btn = document.getElementById('dbmrpp-print-btn');
        if (btn) btn.remove();
    }

    // =========================================================
    // 5) Authenticated fetch wrapper
    // =========================================================
    // Shared by the initial attempt and the 401 retry so the two can't drift —
    // the Accept-Language override (RIS/HIM disruption text otherwise follows
    // the browser's language instead of the site's, only observable on the
    // German site since int.bahn.de already carries its locale in the path).
    function buildAuthHeaders(extra) {
        return Object.assign(
            { 'Authorization': bearerToken, 'Accept': 'application/json', ...(!IS_INT && { 'Accept-Language': 'de' }) },
            extra || {}
        );
    }

    function logDbResponse(logUrl, res) {
        if (!uiSettings.debugLogging) return;
        const fields = ['fetch ← ' + res.status + ' ' + logUrl];
        const retryAfter = res.headers.get('Retry-After');
        if (res.status === 429 || retryAfter !== null) {
            fields.push('Retry-After: ' + (retryAfter ?? '(absent)'));
        }
        for (const [name, value] of res.headers) {
            if (/^(?:x-)?rate-?limit(?:-|$)/i.test(name)) fields.push(name + ': ' + value);
        }
        dbLog(fields.join(' | '));
    }

    function retryAfterTime(value, now) {
        return /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value);
    }

    // Reserve each attempt before sending. Keep the cross-tab lock through the
    // response headers so a 429 reaches the shared budget before the next request.
    async function tryOrderRequest(send, profile) {
        if (profile && (profile !== kundenprofilId || profile !== localStorage.getItem(KUNDENPROFIL_KEY))) {
            throw new Error('DB profile changed');
        }
        const now = Date.now();
        const budget = JSON.parse(localStorage.getItem(ORDER_BUDGET_KEY)) || { requests: [], pauseUntil: 0 };
        budget.requests = budget.requests.filter(at => at > now - ORDER_WINDOW_MS);
        const nextSlot = budget.requests.length >= ORDER_REQUEST_LIMIT ? budget.requests[0] + ORDER_WINDOW_MS : 0;
        const until = Math.max(nextSlot, budget.pauseUntil);
        if (until > now) return { until };

        budget.requests.push(now);
        localStorage.setItem(ORDER_BUDGET_KEY, JSON.stringify(budget));
        const res = await send();
        if (res.status === 429) {
            const received = Date.now();
            const retryAt = retryAfterTime(res.headers.get('Retry-After'), received);
            budget.pauseUntil = retryAt > received ? retryAt : received + ORDER_WINDOW_MS;
            localStorage.setItem(ORDER_BUDGET_KEY, JSON.stringify(budget));
        }
        return { res };
    }

    async function sendOrderRequest(send, profile) {
        const attempt = () => tryOrderRequest(send, profile);
        for (;;) {
            const { res, until } = navigator.locks
                ? await navigator.locks.request(ORDER_BUDGET_KEY, attempt)
                : await attempt();
            if (res) return res;
            dbLog('order detail: waiting until ' + new Date(until).toISOString());
            await new Promise(resolve => setTimeout(resolve, Math.max(0, until - Date.now())));
        }
    }

    function dbFetch(url, init = {}, retryAuth = true) {
        const logUrl = url.split('?')[0];
        const isOrderDetail = logUrl !== AUFTRAG_PATH && logUrl.startsWith(AUFTRAG_DETAIL_PATH + '/');
        const profile = kundenprofilId;
        let headers;
        const send = async () => {
            dbLog('fetch → ' + logUrl);
            headers = buildAuthHeaders(init.headers);
            const res = await origFetch(url, { ...init, headers, credentials: 'include' });
            logDbResponse(logUrl, res);
            return res;
        };
        async function runRequest() {
            let retryLimit = isOrderDetail;
            for (;;) {
                const res = isOrderDetail ? await sendOrderRequest(send, profile) : await send();
                if (res.status === 429 && retryLimit) {
                    retryLimit = false;
                    continue;
                }
                if (res.status !== 401 || !retryAuth) return res;
                retryAuth = false;
                console.log('[DBMRPP] Got 401 — refreshing token from website state...');
                // Check the site's own sessionStorage first — it may already have a
                // fresher token than the one we just tried, no sniffing race involved.
                readSessionToken();
                if (bearerToken === headers['Authorization']) {
                    // Nothing newer in sessionStorage — fall back to nudging the site
                    // into refreshing and hoping we sniff (or storage picks up) the result.
                    try {
                        await origFetch('/web/api/kundenkonto/v2', { credentials: 'include' });
                    } catch (_) {}
                    await new Promise(resolve => setTimeout(resolve, 50));
                    readSessionToken();
                }
            }
        }
        if (!isOrderDetail) return runRequest();
        const pending = orderQueue.then(runRequest);
        orderQueue = pending.then(() => {}, () => {});
        return pending;
    }

    // Cached JSON fetch: one in-flight/settled promise per key; evicted on
    // failure so the next call retries instead of returning the cached error.
    // onFresh fires once per network response, not on cache hits.
    function cachedJsonFetch(cache, key, url, onFresh) {
        if (!cache.has(key)) {
            const p = dbFetch(url)
                .then(res => {
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    return res.json();
                })
                .then(data => { if (onFresh) onFresh(data); return data; });
            p.catch(() => { if (cache.get(key) === p) cache.delete(key); });
            cache.set(key, p);
        }
        return cache.get(key);
    }

    // Detail fetch shared by share link + warning button; cached until the next full refresh.
    function fetchDetail(uuid) {
        const url = `${ENDPOINT_PATH}/${encodeURIComponent(uuid)}`;
        return cachedJsonFetch(detailCache, uuid, url, d => archiveRaw('reiseketten', uuid, url, d));
    }

    // Manual and automatic lookups share one promise per order.
    function fetchAuftragDetail(auftragsnummer) {
        if (!auftragsnummer) return Promise.resolve(null);
        const url = `${AUFTRAG_DETAIL_PATH}/${encodeURIComponent(auftragsnummer)}`;
        return cachedJsonFetch(auftragDetailCache, auftragsnummer, url, d => archiveRaw('auftrag', auftragsnummer, url, d));
    }

    // Detail APIs are not always shape-stable. These helpers normalize common wrappers
    // so features that depend on detail payloads (share/ICS/disruption) keep working.
    function getDetailRoot(data) {
        if (!data || typeof data !== 'object') return {};
        const candidates = [data, data.data, data.result, data.payload].filter(Boolean);
        const best = candidates.find(c =>
            c && typeof c === 'object' && (
                Array.isArray(c.trips) ||
                Array.isArray(c.reiseketten) ||
                c.trip ||
                c.ctxRecon ||
                c.hinfahrtRecon ||
                (c.verbindung && c.verbindung.ctxRecon)
            )
        );
        return best || data;
    }

    function getDetailTrip(data) {
        const root = getDetailRoot(data);
        if (Array.isArray(root.trips) && root.trips.length) return root.trips[0] || {};
        if (root.trip && typeof root.trip === 'object') return root.trip;
        if (Array.isArray(root.reiseketten) && root.reiseketten.length) return root.reiseketten[0] || {};
        return {};
    }

    function findDeepKey(obj, keyName, maxNodes = 2500) {
        if (!obj || typeof obj !== 'object') return null;
        const stack = [obj];
        const seen = new Set();
        let visited = 0;
        while (stack.length && visited < maxNodes) {
            const cur = stack.pop();
            if (!cur || typeof cur !== 'object' || seen.has(cur)) continue;
            seen.add(cur);
            visited++;
            if (Object.prototype.hasOwnProperty.call(cur, keyName) && cur[keyName]) return cur[keyName];
            const vals = Array.isArray(cur) ? cur : Object.values(cur);
            vals.forEach(v => {
                if (v && typeof v === 'object' && !seen.has(v)) stack.push(v);
            });
        }
        return null;
    }

    function extractCtxReconFromDetail(data) {
        const root = getDetailRoot(data);
        const trip = getDetailTrip(data);
        const direct = [
            trip.ctxRecon,
            trip.hinfahrtRecon,
            trip.verbindung && trip.verbindung.ctxRecon,
            root.ctxRecon,
            root.hinfahrtRecon,
            root.verbindung && root.verbindung.ctxRecon,
            root.gesamtangebot && root.gesamtangebot.hinfahrt &&
                root.gesamtangebot.hinfahrt.verbindung && root.gesamtangebot.hinfahrt.verbindung.ctxRecon
        ].find(Boolean);
        return direct || findDeepKey(root, 'ctxRecon');
    }

    function extractCtxReconFromAuftrag(auftrag) {
        return auftrag && auftrag.gesamtangebot &&
               auftrag.gesamtangebot.hinfahrt &&
               auftrag.gesamtangebot.hinfahrt.verbindung &&
               auftrag.gesamtangebot.hinfahrt.verbindung.ctxRecon;
    }

    // =========================================================
    // 6) Data fetching
    // =========================================================
    // force: fetch even off the reiseuebersicht page. The bulk API only needs a valid
    // token, not the target path; isTargetPath just gates the automatic on-load run.
    async function run({ force = false } = {}) {
        if (!isTargetPath() && !force) return;
        if (runInProgress) return;
        runInProgress = true;
        dbLog('run: start');
        try {
            // Ensure kundenprofilId is available before fetching auftraege (orders).
            // URL-sniffing may not fire in time (or at all) on int.bahn.de due to
            // separate localStorage origin — fall back to kundenkonto/v2.
            if (!kundenprofilId) await fetchKundenprofil();

            rawReisekettenMap = new Map();
            const [reisekettenData, auftraege, archiveAvailable] = await Promise.all([
                fetchReiseketten(),
                fetchAllAuftraege(),
                webdavPullMerge()
            ]);
            if (!reisekettenData) return;

            detailCache.clear(); // invalidate on refresh
            auftragDetailCache.clear();
            (reisekettenData.reiseketten || []).forEach(r => {
                if (r && r.reisekettenUuid) rawReisekettenMap.set(r.reisekettenUuid, r);
            });

            const auftragMap = buildAuftragMap(auftraege);
            const trips = (reisekettenData.reiseketten || []).map(simplify);
            trips.forEach(t => mergeAuftrag(t, auftragMap[t.kundenwunschId]));
            trips.forEach(adoptCachedNotifications);
            rememberTicketLifts(trips);
            upsertTripHistoryFromReiseketten(trips);
            trips.forEach(deriveBookedZuege);
            upsertTripHistoryFromAuftraege(auftraege);

            auftraegeCache = auftraege;
            pastTrips = null;
            archiveBulkItems();

            const matchedKeys = new Set();
            trips.forEach(t => getTripMatchKeys(t).forEach(k => matchedKeys.add(k)));
            trips.push(...buildCurrentSupplementalTrips(auftraege));
            trips.sort((a, b) => (a.departure || '').localeCompare(b.departure || ''));
            const orphans = buildOrphans(auftraege, matchedKeys);

            const lastVisit = localStorage.getItem(LAST_VISIT_KEY);
            const lastVisitMs = lastVisit ? Date.parse(lastVisit) : 0;
            const shouldUpdateBaseline = !lastVisit || (Date.now() - lastVisitMs > SNAPSHOT_COOLDOWN_MS);

            const current = {};
            trips.forEach(t => current[t.uuid] = t);
            // Skip diff on first run — no previous snapshot means nothing meaningful to compare.
            const previous = lastVisit ? JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') : null;
            const changes = previous ? diffSnapshots(previous, current) : { neu: [], entfernt: [], geaendert: [] };
            // Mirror before renderUI — the Changes pane renders straight from the log.
            syncChangeLog(changes, lastVisit);

            dataIsStale = false;
            staleCachedAt = null;
            await renderUI(trips, orphans, changes, lastVisit);
            saveRenderCache(trips, orphans, changes, lastVisit);
            dbLog('run: done (' + trips.length + ' trips)');
            // Fire-and-forget: the panel is already rendered, fresh details
            // land via reRenderContent when the fetches settle.
            autoLoadDisruptionDetails(trips).catch(err => dbLog('auto-detail error: ' + err.message));

            if (shouldUpdateBaseline) {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
                localStorage.setItem(LAST_VISIT_KEY, new Date().toISOString());
            }
            scheduleWebDavSync();
            scheduleCalDavSync();
            if (archiveAvailable && isTargetPath() && ticketUploadReady() &&
                (uiSettings.autoArchiveTickets || uiSettings.refreshTicketsOnLift)) {
                runTicketBatch(trips, auftraege).catch(err => dbLog('ticket batch: ' + err.message));
            }
        } catch (err) {
            dbLog('run: error ' + err.message);
            console.error('[DBMRPP]', err);
            // a failed refresh must not leave the stale panel's spinner button stuck disabled
            const btn = document.querySelector('#dbmrpp-root .dbmrpp-refresh');
            if (btn && btn.disabled) {
                btn.disabled = false;
                btn.innerHTML = icon('refresh');
                btn.title = T.ttReload;
            }
        } finally {
            runInProgress = false;
        }
    }

    async function fetchReiseketten() {
        const all = [];
        let startIndex = 0;
        while (true) {
            const url = `${ENDPOINT_PATH}?startIndex=${startIndex}&pagesize=${PAGESIZE}&types%5B%5D=AUFTRAG&types%5B%5D=FREI&types%5B%5D=WIEDERHOLEND`;
            const res = await dbFetch(url);
            if (!res.ok) {
                console.warn('[DBMRPP] reiseketten HTTP', res.status);
                return all.length ? { reiseketten: all } : null;
            }
            const data = await res.json();
            const batch = data.reiseketten || [];
            all.push(...batch);

            // Prefer explicit hasMore flags when present, otherwise fall back to
            // the batch size heuristic to avoid endless loops.
            const hasMore = (typeof data.hasMoreReiseketten === 'boolean')
                ? data.hasMoreReiseketten
                : ((typeof data.hasMore === 'boolean') ? data.hasMore : (batch.length === PAGESIZE));
            if (!hasMore || batch.length === 0) break;

            startIndex += batch.length;
            if (all.length > 1000) break;
        }
        return { reiseketten: all };
    }

    // Fetches kundenprofilId from /web/api/kundenkonto/v2 when URL-sniffing has not
    // captured it yet (e.g. on int.bahn.de which has a separate localStorage origin).
    async function fetchKundenprofil() {
        try {
            const res = await dbFetch('/web/api/kundenkonto/v2');
            if (!res.ok) return;
            const data = await res.json();
            const id = data.kundenProfile && data.kundenProfile[0] && data.kundenProfile[0].id;
            if (id) {
                if (kundenprofilId && kundenprofilId !== id) clearRenderCache();
                kundenprofilId = id;
                try { localStorage.setItem(KUNDENPROFIL_KEY, id); } catch (_) {}
                console.log('[DBMRPP] kundenprofilId from kundenkonto/v2:', id);
            }
        } catch (_) {}
    }

    async function fetchAllAuftraege() {
        if (!kundenprofilId) {
            console.info('[DBMRPP] no kundenprofilId — skipping auftrag enrichment');
            return [];
        }
        const all = [];
        let startIndex = 0;
        const now = new Date();
        const stamp = new Date(now.getFullYear(), now.getMonth() - 15, 1).toISOString(); // the API seems to have a hard rolling window of 14 months for past trips
        while (true) {
            const url = `${AUFTRAG_PATH}?startIndex=${startIndex}`
                      + `&letzterGeltungszeitpunktNach=${encodeURIComponent(stamp)}`
                      + `&auftraegeReturnSize=${AUFTRAG_PAGESIZE}`
                      + `&auftragSortOrder=ASCENDING`
                      + `&kundenprofilId=${encodeURIComponent(kundenprofilId)}`;
            const res = await dbFetch(url);
            if (!res.ok) { console.warn('[DBMRPP] auftrag HTTP', res.status); break; }
            const data = await res.json();
            const batch = data.auftraege || [];
            all.push(...batch);
            if (!data.hasMoreAuftraege || batch.length === 0) break;
            startIndex += batch.length;
            if (all.length > 1000) break;
        }
        return all;
    }

    // =========================================================
    // 7) Auftrag helpers + trip history
    // =========================================================

    // Besides regular hin/rueckfahrt legs, some products are exposed only as
    // katalogwunsch LEISTUNG entries (for example bike day tickets).
    function extractAuftragItems(a) {
        const items = [];
        if (a.gesamtreisen && a.gesamtreisen[0]) {
            if (a.gesamtreisen[0].hinfahrt) items.push(a.gesamtreisen[0].hinfahrt);
            if (a.gesamtreisen[0].rueckfahrt) items.push(a.gesamtreisen[0].rueckfahrt);
        }
        const leistung = normalizeKatalogwunschLeistung(a && a.katalogwunsch);
        if (leistung) items.push(leistung);
        return items;
    }

    function normalizeKatalogwunschLeistung(katalogwunsch) {
        if (!katalogwunsch || katalogwunsch.positionTyp !== 'LEISTUNG') return null;
        return {
            positionTyp: katalogwunsch.positionTyp,
            status: katalogwunsch.status || null,
            name: katalogwunsch.name || null,
            leistungsname: katalogwunsch.name || null,
            leistungsklasse: katalogwunsch.klasse || null,
            leistungsbuendelId: katalogwunsch.leistungsbuendelId || null,
            materialisierungsKanalNames: Array.isArray(katalogwunsch.materialisierungsKanalNames)
                ? katalogwunsch.materialisierungsKanalNames.slice()
                : [],
            abfahrt: katalogwunsch.ersterGeltungszeitpunkt || null,
            ankunft: katalogwunsch.letzterGeltungszeitpunkt || null,
            zeitlicheGueltigkeit: {
                ersterGeltungszeitpunkt: katalogwunsch.ersterGeltungszeitpunkt || null,
                letzterGeltungszeitpunkt: katalogwunsch.letzterGeltungszeitpunkt || null
            },
            reisende: []
        };
    }

    function isLeistungAuftragItem(item) {
        return !!(item && item.positionTyp === 'LEISTUNG');
    }

    // Identity helpers:
    // - Keep a stable, source-aware ids model on trips.
    // - Continue supporting legacy top-level fields for backward compatibility.
    function getTripIds(t) {
        const ids = (t && t.ids && typeof t.ids === 'object') ? t.ids : {};
        const kundenwunschId = ids.kundenwunschId || (t && t.kundenwunschId) || null;
        const auftragsnummer = ids.auftragsnummer || (t && t.auftragsnummer) || null;
        const reisekettenUuid = ids.reisekettenUuid || ((t && t.fromReiseketten) ? t.uuid : null) || null;
        const syntheticId = ids.syntheticId || null;
        return { reisekettenUuid, kundenwunschId, auftragsnummer, syntheticId };
    }

    function getTripMatchKeys(t) {
        const ids = getTripIds(t);
        const keys = [];
        if (ids.kundenwunschId) keys.push(`kw:${ids.kundenwunschId}`);
        if (ids.auftragsnummer) keys.push(`ao:${ids.auftragsnummer}`);
        if (ids.reisekettenUuid) keys.push(`rk:${ids.reisekettenUuid}`);
        return keys;
    }

    function loadTripHistory() {
        try {
            const parsed = JSON.parse(localStorage.getItem(REISEKETTEN_HISTORY_KEY) || '{}');
            if (parsed && typeof parsed === 'object' && parsed.entries && typeof parsed.entries === 'object') {
                return normalizeTripHistory(parsed);
            }
        } catch (_) {}
        return { entries: {} };
    }

    // cachedAt: first cached, never moves. updatedAt: bumps on content change, orders sync merges.
    function makeHistoryEntryShape(src, ids, cachedAt, updatedAt) {
        return {
            uuid: src.uuid || ids.reisekettenUuid || null,
            typ: src.typ || null,
            from: src.from || null,
            to: src.to || null,
            ids,
            fromExtId: src.fromExtId || null,
            toExtId: src.toExtId || null,
            departure: src.departure || null,
            arrival: src.arrival || null,
            departureTrack: src.departureTrack || null,
            departureTrackRt: src.departureTrackRt || null,
            arrivalTrack: src.arrivalTrack || null,
            arrivalTrackRt: src.arrivalTrackRt || null,
            departureRt: src.departureRt || null,
            arrivalRt: src.arrivalRt || null,
            zuege: src.zuege || '',
            firstSeenZuege: src.firstSeenZuege || null,
            seats: src.seats || '',
            zugbindung: src.zugbindung || null,
            status: src.status || null,
            relevanteAbweichung: !!src.relevanteAbweichung,
            alternativensuche: src.alternativensuche || null,
            ueberwacht: src.ueberwacht === undefined ? null : src.ueberwacht,
            ueberwachungName: src.ueberwachungName || null,
            wiederholung: src.wiederholung || null,
            umreserviert: !!src.umreserviert,
            letzterReiseplanBearbeiter: src.letzterReiseplanBearbeiter || null,
            notifications: normalizeNotificationEntries(src.notifications || []),
            cachedAt,
            updatedAt: updatedAt || null
        };
    }

    function normalizeHistoryEntry(entry) {
        if (!entry || typeof entry !== 'object') return null;
        const ids = getTripIds(entry);
        if (!ids.kundenwunschId && !ids.reisekettenUuid && !ids.auftragsnummer) return null;
        return makeHistoryEntryShape(entry, ids, entry.cachedAt || null, entry.updatedAt || null);
    }

    function normalizeTripHistory(raw) {
        const entriesRaw = (raw && raw.entries && typeof raw.entries === 'object') ? raw.entries : {};
        const normalizedEntries = {};
        Object.entries(entriesRaw).forEach(([key, entry]) => {
            const n = normalizeHistoryEntry(entry);
            if (n) normalizedEntries[key] = n;
        });
        return {
            schemaVersion: REISEKETTEN_HISTORY_SCHEMA_VERSION,
            entries: normalizedEntries
        };
    }

    function saveTripHistory() {
        try {
            const normalized = normalizeTripHistory(tripHistory);
            localStorage.setItem(REISEKETTEN_HISTORY_KEY, JSON.stringify(normalized));
            tripHistory = normalized;
        } catch (_) {}
    }

    function toNotificationText(m) {
        if (m === null || m === undefined) return '';
        const raw = typeof m === 'string'
            ? m
            : (m.text || m.meldungsText || m.kopfText || m.titel || m.title || '');
        const text = String(raw || '').trim().replace(/\s+/g, ' ');
        if (!text) return '';
        return text.slice(0, CACHE_NOTIFICATION_TEXT_MAX_CHARS);
    }

    function normalizeNotificationEntries(entries) {
        const seen = new Set();
        const out = [];
        (entries || []).forEach(m => {
            if (out.length >= CACHE_NOTIFICATIONS_MAX_ITEMS) return;
            const text = toNotificationText(m);
            if (!text || seen.has(text)) return;
            seen.add(text);
            // kind marks synthesized entries (e.g. 'deviation') for renderers
            out.push(m && m.kind ? { text, kind: m.kind } : { text });
        });
        return out;
    }

    // Flattens him/priorisierte/ris messages from the top level and every
    // abschnitt; labelSegments prefixes segment messages with their train name.
    function collectTripMessages(tripLike, { labelSegments = false } = {}) {
        if (!tripLike || typeof tripLike !== 'object') return [];
        const msgsOf = o => [
            ...((o && o.himMeldungen) || []),
            ...((o && o.priorisierteMeldungen) || []),
            ...((o && o.risNotizen) || [])
        ];
        const abschnitte = Array.isArray(tripLike.verbindungsAbschnitte) ? tripLike.verbindungsAbschnitte : [];
        const segMsgs = abschnitte.flatMap(a => {
            const raw = msgsOf(a);
            if (!labelSegments || !raw.length) return raw;
            const vm = (a && a.verkehrsmittel) || {};
            const label = vm.langText || vm.mittelText || vm.name || '';
            if (!label) return raw;
            return raw.map(m => {
                const text = toNotificationText(m);
                return text ? { text: `${label}: ${text}` } : m;
            });
        });
        return [...msgsOf(tripLike), ...segMsgs];
    }

    function collectNotificationsFromTripShape(tripLike) {
        return normalizeNotificationEntries(collectTripMessages(tripLike));
    }

    function buildTripHistoryEntry(t, cachedAtOverride) {
        const ids = getTripIds(t);
        if (!ids.kundenwunschId && !ids.reisekettenUuid && !ids.auftragsnummer) return null;
        return makeHistoryEntryShape(t, ids, cachedAtOverride || new Date().toISOString());
    }

    // Timestamp-agnostic; both sides come from makeHistoryEntryShape, so JSON compare is safe.
    function historyEntryContentEquals(a, b) {
        if (!a || !b) return false;
        const strip = e => {
            const { cachedAt, updatedAt, ...rest } = e;
            return rest;
        };
        return JSON.stringify(strip(a)) === JSON.stringify(strip(b));
    }

    // The API erases rt values and blanks zuege/seats/tracks as trips age out:
    // once the stop's time passed, empty means "aged out", not "removed" —
    // keep the last known value while the plan time is unchanged.
    function preservePastData(entry, prev) {
        const passed = iso => iso && new Date(iso).getTime() < Date.now();
        const keep = (fields, blank) => fields.forEach(f => { entry[f] = entry[f] || prev[f] || blank; });
        if (entry.departure === prev.departure && passed(entry.departure)) {
            keep(['departureRt', 'departureTrackRt', 'departureTrack'], null);
            keep(['zuege', 'seats'], '');
        }
        if (entry.arrival === prev.arrival && passed(entry.arrival)) {
            keep(['arrivalRt', 'arrivalTrackRt', 'arrivalTrack'], null);
        }
    }

    // A disturbed trip stays disturbed (DB unflags aged trips): keep flag +
    // deviation lines while the plan departure is unchanged.
    function preserveDisruption(entry, prev) {
        if (entry.departure !== prev.departure) return;
        if (prev.relevanteAbweichung) entry.relevanteAbweichung = true;
        const prevDevs = (prev.notifications || []).filter(isDeviationEntry);
        if (prevDevs.length && !(entry.notifications || []).some(isDeviationEntry)) {
            entry.notifications = normalizeNotificationEntries([...prevDevs, ...(entry.notifications || [])]);
        }
    }

    // Preserves updatedAt while content is unchanged, bumps it on change;
    // skips identical writes. Returns whether anything was written.
    function commitHistoryEntry(key, entry, prev) {
        if (prev) {
            preservePastData(entry, prev);
            preserveDisruption(entry, prev);
        }
        const unchanged = prev && historyEntryContentEquals(prev, entry);
        entry.updatedAt = (unchanged && prev.updatedAt) ? prev.updatedAt : new Date().toISOString();
        if (unchanged && prev.updatedAt === entry.updatedAt) return false;
        tripHistory.entries[key] = entry;
        return true;
    }

    function historyEntryPrimaryKey(entry) {
        if (!entry || !entry.ids) return null;
        if (entry.ids.kundenwunschId) return `kw:${entry.ids.kundenwunschId}`;
        if (entry.ids.reisekettenUuid) return `rk:${entry.ids.reisekettenUuid}`;
        if (entry.ids.auftragsnummer) return `ao:${entry.ids.auftragsnummer}:${entry.departure || ''}`;
        return null;
    }

    function deleteCachedTrip(trip) {
        if (!trip) return;
        const entry = findTripHistoryEntry(trip);
        if (!entry) return;
        const key = historyEntryPrimaryKey(entry);
        if (!key) return;
        delete tripHistory.entries[key];
        saveTripHistory();
        pastTrips = null;
        reRender();
    }

    function pruneTripHistory() {
        const entries = Object.entries(tripHistory.entries || {});
        if (entries.length <= REISEKETTEN_HISTORY_MAX_ENTRIES) return;
        entries.sort((a, b) => {
            const ta = parseTs(a[1] && a[1].cachedAt);
            const tb = parseTs(b[1] && b[1].cachedAt);
            return tb - ta;
        });
        tripHistory.entries = Object.fromEntries(entries.slice(0, REISEKETTEN_HISTORY_MAX_ENTRIES));
    }

    function upsertTripHistoryFromReiseketten(trips) {
        if (!tripHistory || !tripHistory.entries) tripHistory = { entries: {} };
        let changed = false;
        (trips || []).forEach(t => {
            if (!t || !t.fromReiseketten) return;
            const entry = buildTripHistoryEntry(t);
            if (!entry) return;
            const key = historyEntryPrimaryKey(entry);
            if (!key) return;
            const prev = tripHistory.entries[key] || null;
            if (prev && prev.cachedAt) entry.cachedAt = prev.cachedAt;
            // Frozen once set, like cachedAt: the train first seen for this trip.
            entry.firstSeenZuege = (prev && prev.firstSeenZuege) || entry.zuege || null;
            if (commitHistoryEntry(key, entry, prev)) changed = true;
        });
        if (!changed) return;
        pruneTripHistory();
        saveTripHistory();
    }

    // Keeps detail-fetched notifications and API-blanked rt/track/zuege/seats data
    // alive on the live trip too — the bulk feed erases both once a stop's time
    // has passed, even while the reisekette itself is still "bevorstehend".
    // Runs before the upsert.
    function adoptCachedNotifications(t) {
        if (!t || !t.fromReiseketten) return;
        const entry = findTripHistoryEntry(t);
        if (!entry) return;
        preservePastData(t, entry);
        if (entry.relevanteAbweichung && entry.departure === t.departure && !t.relevanteAbweichung) {
            // Restored from cache, not reported live: diffSnapshots must not
            // treat this as an ongoing disruption.
            t.relevanteAbweichung = true;
            t.abweichungPreserved = true;
        }
        if (!t.relevanteAbweichung) return;
        if (Array.isArray(t.notifications) && t.notifications.length) return;
        if (Array.isArray(entry.notifications) && entry.notifications.length) {
            t.notifications = normalizeNotificationEntries(entry.notifications);
        }
    }

    // Stores a baseline entry from the Auftraege API for trips not already covered
    // by a richer Reiseketten entry. Called after upsertTripHistoryFromReiseketten
    // so Reiseketten data always wins when both are available.
    function upsertTripHistoryFromAuftraege(auftraege) {
        if (!tripHistory || !tripHistory.entries) tripHistory = { entries: {} };
        let changed = false;
        (auftraege || []).forEach(a => {
            extractAuftragItems(a).forEach(fahrt => {
                if (!fahrt.abfahrt) return;
                const gs  = fahrt.gueltigkeitsstrecke || {};
                const ids = {
                    reisekettenUuid: null,
                    kundenwunschId:  fahrt.kundenwunschId || null,
                    auftragsnummer:  a.auftragsnummer    || null,
                    syntheticId:     null
                };
                if (!ids.kundenwunschId && !ids.auftragsnummer) return;
                const key  = historyEntryPrimaryKey({ ids });
                if (!key) return;
                const prev = tripHistory.entries[key] || null;
                // A Reiseketten entry for this trip already exists — don't overwrite it.
                if (prev && prev.ids && prev.ids.reisekettenUuid) return;
                const src = {
                    typ:       'AUFTRAG',
                    from:      fahrt.startort || gs.abgangsbahnhofName || null,
                    to:        fahrt.zielort  || gs.zielbahnhofName    || null,
                    departure: fahrt.abfahrt  || null,
                    arrival:   fahrt.ankunft  || null,
                };
                const entry = makeHistoryEntryShape(src, ids, (prev && prev.cachedAt) || new Date().toISOString());
                if (commitHistoryEntry(key, entry, prev)) changed = true;
            });
        });
        if (!changed) return;
        pruneTripHistory();
        saveTripHistory();
    }

    function seedTripHistoryFromSnapshot(snapshotObj) {
        if (!isPlainObject(snapshotObj)) return;
        const trips = Object.values(snapshotObj).filter(t =>
            !!t && (
                t.fromReiseketten === true ||
                t.source === 'reisekette' ||
                t.source === 'merged'
            )
        );
        if (!trips.length) return;
        upsertTripHistoryFromReiseketten(trips);
    }

    function seedTripHistoryFromSnapshotStorage() {
        try {
            const hasEntries = Object.keys((tripHistory && tripHistory.entries) || {}).length > 0;
            if (hasEntries) return;
            const snapshot = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
            seedTripHistoryFromSnapshot(snapshot);
        } catch (_) {}
    }

    function findTripHistoryEntry(trip) {
        const ids = getTripIds(trip);
        const entries = Object.values((tripHistory && tripHistory.entries) || {});
        if (!entries.length) return null;

        if (ids.kundenwunschId) {
            const byKw = entries.find(e => e && e.ids && e.ids.kundenwunschId === ids.kundenwunschId);
            if (byKw) return byKw;
        }
        if (ids.reisekettenUuid) {
            const byRk = entries.find(e => e && e.ids && e.ids.reisekettenUuid === ids.reisekettenUuid);
            if (byRk) return byRk;
        }
        if (!ids.auftragsnummer) return null;

        const depTs = trip && trip.departure ? Date.parse(trip.departure) : NaN;
        let best = null;
        let bestDelta = Infinity;
        entries.forEach(e => {
            if (!e || !e.ids || e.ids.auftragsnummer !== ids.auftragsnummer) return;
            if (!Number.isFinite(depTs) || !e.departure) {
                if (!best) best = e;
                return;
            }
            const eTs = Date.parse(e.departure);
            if (!Number.isFinite(eTs)) return;
            const delta = Math.abs(eTs - depTs);
            if (delta < bestDelta) {
                bestDelta = delta;
                best = e;
            }
        });
        if (!best) return null;
        // Keep fallback strict enough to avoid cross-matching unrelated order legs.
        if (Number.isFinite(depTs) && best.departure && bestDelta > 36 * 3600 * 1000) return null;
        return best;
    }

    function mergeTripHistoryIntoPastTrip(trip, entry) {
        if (!trip || !entry) return trip;
        const fillIfMissing = ['fromExtId','toExtId','departureTrack','departureTrackRt','arrivalTrack','arrivalTrackRt','departureRt','arrivalRt','status',
            'alternativensuche','ueberwacht','ueberwachungName','wiederholung','letzterReiseplanBearbeiter','zugbindung'];
        fillIfMissing.forEach(f => {
            if (trip[f] === null || trip[f] === undefined || trip[f] === '') trip[f] = entry[f];
        });
        if (!trip.zuege && entry.zuege) trip.zuege = entry.zuege;
        if (!trip.seats && entry.seats) trip.seats = entry.seats;
        if ((!Array.isArray(trip.notifications) || !trip.notifications.length) && Array.isArray(entry.notifications) && entry.notifications.length) {
            trip.notifications = normalizeNotificationEntries(entry.notifications);
        }
        if (entry.relevanteAbweichung) trip.relevanteAbweichung = true;
        if (entry.umreserviert) trip.umreserviert = true;

        if (!trip.ids || typeof trip.ids !== 'object') trip.ids = {};
        if (!trip.ids.reisekettenUuid && entry.ids && entry.ids.reisekettenUuid) {
            trip.ids.reisekettenUuid = entry.ids.reisekettenUuid;
        }
        trip.cacheInfo = {
            departureRt: entry.departureRt || null,
            arrivalRt: entry.arrivalRt || null,
            departureTrack: entry.departureTrack || null,
            departureTrackRt: entry.departureTrackRt || null,
            arrivalTrack: entry.arrivalTrack || null,
            arrivalTrackRt: entry.arrivalTrackRt || null,
            zugbindung: entry.zugbindung || null,
            status: entry.status || null,
            relevanteAbweichung: !!entry.relevanteAbweichung,
            alternativensuche: entry.alternativensuche || null,
            zuege: entry.zuege || '',
            seats: entry.seats || '',
            notifications: normalizeNotificationEntries(entry.notifications || []),
            cachedAt: entry.cachedAt || null,
            updatedAt: entry.updatedAt || null
        };
        trip.hasTripHistoryEntry = true;
        trip.source = 'merged';
        return trip;
    }

    // Builds the common base for synthetic trip objects (orphans + past trips).
    // Specific fields are supplied via overrides which are spread on top.
    function buildSyntheticTrip(a, fahrt, overrides = {}) {
        const kanals = fahrt.materialisierungsKanalNames || [];
        return {
            typ:                 'AUFTRAG',
            source:              'auftrag',
            fromReiseketten:     false,
            positionTyp:         fahrt.positionTyp || null,
            ids:                 {
                reisekettenUuid: null,
                kundenwunschId: fahrt.kundenwunschId || null,
                auftragsnummer: a.auftragsnummer || null,
                syntheticId: null
            },
            from:                fahrt.startort || null,
            to:                  fahrt.zielort  || null,
            departure:           fahrt.abfahrt  || null,
            arrival:             fahrt.ankunft  || null,
            leistungsname:       fahrt.leistungsname || fahrt.name || null,
            storniertStatus:     fahrt.storniertStatus || null,
            auftragStatus:       a.status || null,
            auftragsnummer:      a.auftragsnummer || null,
            kundenwunschId:      fahrt.kundenwunschId || null,
            leistungsbuendelId:  fahrt.leistungsbuendelId || null,
            anlagedatum:         a.anlagedatum || null,
            nachname:            (a.hauptadresse && a.hauptadresse.nachname) || null,
            pdfVerfuegbar:       !!(kanals.includes('WEB') || kanals.includes('BUCHUNG')),
            gueltigVon:          fahrt.zeitlicheGueltigkeit && fahrt.zeitlicheGueltigkeit.ersterGeltungszeitpunkt || null,
            gueltigBis:          fahrt.zeitlicheGueltigkeit && fahrt.zeitlicheGueltigkeit.letzterGeltungszeitpunkt || null,
            reisende:            fahrt.reisende || [],
            cityTicket:          fahrt.cityTicket
                                     ? `${fahrt.cityTicket.abgangsBahnhof || ''}/${fahrt.cityTicket.zielBahnhof || ''}`
                                     : null,
            teilpreis:           !!fahrt.isTeilpreis,
            sitzplatzStorniert:  !!fahrt.isSitzplatzReservierungsangebotStorniert,
            stellplatzStorniert: !!fahrt.isStellplatzReservierungsangebotStorniert,
            hasSitzplatz:        !!fahrt.hasSitzplatzReservierungsangebot,
            hasStellplatz:       !!fahrt.hasStellplatzReservierungsangebot,
            hasReiseangebot:     fahrt.hasReiseangebot !== false,
            klasse:              2,
            // Fields only present in reiseketten responses: safe defaults for display + diff.
            zuege: '', seats: '', zugbindung: null, status: null,
            relevanteAbweichung: false, alternativensuche: null,
            departureRt: null, arrivalRt: null, departureTrack: null, departureTrackRt: null, arrivalTrack: null, arrivalTrackRt: null,
            notifications: [],
            ueberwacht: null, umreserviert: false, letzterReiseplanBearbeiter: null,
            ...overrides
        };
    }

    function buildAuftragMap(auftraege) {
        const map = {};
        auftraege.forEach(a => {
            extractAuftragItems(a).forEach(fahrt => {
                if (!fahrt.kundenwunschId) return;
                const kanals = fahrt.materialisierungsKanalNames || [];
                map[fahrt.kundenwunschId] = {
                    leistungsname:       fahrt.leistungsname || fahrt.name || null,
                    leistungsklasse:     fahrt.leistungsklasse || null,
                    storniertStatus:     fahrt.storniertStatus || null,
                    auftragStatus:       a.status || null,
                    sitzplatzStorniert:  !!fahrt.isSitzplatzReservierungsangebotStorniert,
                    stellplatzStorniert: !!fahrt.isStellplatzReservierungsangebotStorniert,
                    hasSitzplatz:        !!fahrt.hasSitzplatzReservierungsangebot,
                    hasStellplatz:       !!fahrt.hasStellplatzReservierungsangebot,
                    hasReiseangebot:     fahrt.hasReiseangebot !== false,
                    cityTicket:          fahrt.cityTicket
                                             ? `${fahrt.cityTicket.abgangsBahnhof || ''}/${fahrt.cityTicket.zielBahnhof || ''}`
                                             : null,
                    anlagedatum:         a.anlagedatum || null,
                    nachname:            (a.hauptadresse && a.hauptadresse.nachname) || null,
                    reisende:            fahrt.reisende || [],
                    pdfVerfuegbar:       !!(kanals.includes('WEB') || kanals.includes('BUCHUNG')),
                    teilpreis:           !!fahrt.isTeilpreis,
                    gueltigVon:          fahrt.zeitlicheGueltigkeit && fahrt.zeitlicheGueltigkeit.ersterGeltungszeitpunkt || null,
                    gueltigBis:          fahrt.zeitlicheGueltigkeit && fahrt.zeitlicheGueltigkeit.letzterGeltungszeitpunkt || null,
                    bookedDeparture:     fahrt.abfahrt || null,
                    bookedArrival:       fahrt.ankunft || null
                };
            });
        });
        return map;
    }

    function buildCurrentSupplementalTrips(auftraege) {
        const now = Date.now();
        const result = [];
        auftraege.forEach(a => {
            extractAuftragItems(a).forEach((fahrt, idx) => {
                if (!isLeistungAuftragItem(fahrt)) return;
                const end = fahrt.ankunft ? new Date(fahrt.ankunft).getTime() : NaN;
                if (!Number.isFinite(end) || end <= now) return;
                const syntheticId = `${a.auftragsnummer}_leistung_${idx}`;
                result.push(buildSyntheticTrip(a, fahrt, {
                    uuid: syntheticId,
                    ids: {
                        reisekettenUuid: null,
                        kundenwunschId: null,
                        auftragsnummer: a.auftragsnummer || null,
                        syntheticId
                    },
                    leistungsklasse: fahrt.leistungsklasse || null,
                    klasse: fahrt.leistungsklasse === 'KLASSE_1' ? 1 : 2,
                    isLeistungTicket: true
                }));
            });
        });
        return result;
    }

    function buildOrphans(auftraege, matchedKeys) {
        const cutoff = Date.now() - 2 * 3600 * 1000;
        const result = [];
        auftraege.forEach(a => {
            extractAuftragItems(a).forEach(fahrt => {
                if (!fahrt.kundenwunschId) return;
                if (matchedKeys.has(`kw:${fahrt.kundenwunschId}`)) return;
                const dep = fahrt.abfahrt ? new Date(fahrt.abfahrt).getTime() : 0;
                if (dep <= cutoff) return;
                if (fahrt.storniertStatus === 'NICHT_STORNIERT') return;
                result.push(buildSyntheticTrip(a, fahrt, {
                    uuid:       fahrt.kundenwunschId,
                    ids: {
                        reisekettenUuid: null,
                        kundenwunschId: fahrt.kundenwunschId,
                        auftragsnummer: a.auftragsnummer || null,
                        syntheticId: null
                    },
                    isOrphaned: true
                }));
            });
        });
        result.sort((a, b) => (a.departure || '').localeCompare(b.departure || ''));
        return result;
    }

    function buildPastTrips(auftraege, includeHistoryCache = null) {
        const now = Date.now();
        const result = [];
        auftraege.forEach(a => {
            extractAuftragItems(a).forEach((fahrt, idx) => {
                if (!fahrt.abfahrt) return;
                if (new Date(fahrt.abfahrt).getTime() >= now) return;
                const isVerbundticket = !!fahrt.verbundCode;
                const gs = fahrt.gueltigkeitsstrecke || {};
                const kanals = fahrt.materialisierungsKanalNames || [];
                const syntheticId = isLeistungAuftragItem(fahrt)
                    ? `${a.auftragsnummer}_leistung_${idx}`
                    : `${a.auftragsnummer}_${idx}`;
                const tripUuid = fahrt.kundenwunschId || syntheticId;
                const trip = buildSyntheticTrip(a, fahrt, {
                    uuid:         tripUuid,
                    ids: {
                        reisekettenUuid: null,
                        kundenwunschId: fahrt.kundenwunschId || null,
                        auftragsnummer: a.auftragsnummer || null,
                        syntheticId
                    },
                    from:         fahrt.startort || gs.abgangsbahnhofName || null,
                    to:           fahrt.zielort  || gs.zielbahnhofName    || null,
                    pdfVerfuegbar: !isVerbundticket && !!(kanals.includes('WEB') || kanals.includes('BUCHUNG')),
                    leistungsklasse: fahrt.leistungsklasse || null,
                    klasse:       fahrt.leistungsklasse === 'KLASSE_1' ? 1 : 2,
                    isVerbundticket,
                    verbundCode:  fahrt.verbundCode || null,
                    isLeistungTicket: isLeistungAuftragItem(fahrt),
                    isPastTrip:   true
                });
                if (uiSettings.usePastCache) {
                    const cached = findTripHistoryEntry(trip);
                    result.push(mergeTripHistoryIntoPastTrip(trip, cached));
                } else {
                    result.push(trip);
                }
            });
        });
        // Add cached trips (any type) not already present in the result.
        // Trips from auftraege use kundenwunschId as uuid; history entries use
        // reisekettenUuid — so we track all known identifiers per trip to avoid
        // cross-scheme false misses or duplicates.
        const useCache = includeHistoryCache !== null ? includeHistoryCache : uiSettings.usePastCache;
        if (useCache && tripHistory && tripHistory.entries) {
            const now = Date.now();
            const existingIds = new Set();
            result.forEach(t => {
                const ids = getTripIds(t);
                if (t.uuid)              existingIds.add(t.uuid);
                if (ids.reisekettenUuid) existingIds.add(ids.reisekettenUuid);
                if (ids.kundenwunschId)  existingIds.add(ids.kundenwunschId);
                if (ids.auftragsnummer && t.departure) existingIds.add(`ao:${ids.auftragsnummer}:${t.departure}`);
            });
            Object.entries(tripHistory.entries).forEach(([entryKey, t]) => {
                if (!t) return;
                if (t.departure && new Date(t.departure).getTime() < now) {
                    const histIds = t.ids || {};
                    const rkUuid = histIds.reisekettenUuid || t.uuid || null;
                    const aoKey  = `ao:${histIds.auftragsnummer || ''}:${t.departure || ''}`;
                    if (
                        (rkUuid && existingIds.has(rkUuid)) ||
                        (histIds.kundenwunschId && existingIds.has(histIds.kundenwunschId)) ||
                        (t.uuid && existingIds.has(t.uuid)) ||
                        (histIds.auftragsnummer && existingIds.has(aoKey))
                    ) return;

                    // Clone the persisted entry so we do not mutate history records in-place.
                    const cachedTrip = {
                        ...t,
                        uuid: rkUuid || t.uuid || `hist:${entryKey}`,
                        fromReiseketten: !!rkUuid,
                        isPastTrip: true,
                        isFromHistoryCache: true,
                        hasTripHistoryEntry: true,
                        cacheInfo: {
                            departureRt: t.departureRt || null,
                            arrivalRt: t.arrivalRt || null,
                            departureTrack: t.departureTrack || null,
                            departureTrackRt: t.departureTrackRt || null,
                            arrivalTrack: t.arrivalTrack || null,
                            arrivalTrackRt: t.arrivalTrackRt || null,
                            zugbindung: t.zugbindung || null,
                            status: t.status || null,
                            relevanteAbweichung: !!t.relevanteAbweichung,
                            alternativensuche: t.alternativensuche || null,
                            zuege: t.zuege || '',
                            seats: t.seats || '',
                            notifications: normalizeNotificationEntries(t.notifications || []),
                            cachedAt: t.cachedAt || null,
                            updatedAt: t.updatedAt || null
                        }
                    };
                    if (rkUuid) existingIds.add(rkUuid);
                    if (histIds.kundenwunschId) existingIds.add(histIds.kundenwunschId);
                    if (t.uuid) existingIds.add(t.uuid);
                    if (histIds.auftragsnummer) existingIds.add(aoKey);
                    result.push(cachedTrip);
                }
            });
        }
        result.sort((a, b) => (b.departure || '').localeCompare(a.departure || ''));
        return result;
    }

    // =========================================================
    // 8) ICS download via /web/api/buchung/kalender
    // =========================================================
    async function downloadIcs(t) {
        try {
            if (!isIcsSupportedTrip(t)) {
                alert(T.alertIcsUnknownType);
                return;
            }
            let payload = null;
            if (t.typ === 'AUFTRAG') {
                if (!t.auftragsnummer || !t.nachname) { alert(T.alertIcsNoAuftrag); return; }
                payload = { auftragsnummer: t.auftragsnummer, nachname: t.nachname };
            } else if (t.typ === 'FREI' || t.typ === 'WIEDERHOLEND') {
                payload = await buildFreiKalenderPayload(t);
                if (!payload) return;
            } else {
                alert(T.alertIcsUnknownType);
                return;
            }

            const res = await dbFetch('/web/api/buchung/kalender', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/calendar, */*' },
                body: JSON.stringify(payload)
            });
            if (!res.ok) {
                const body = await res.text().catch(() => '');
                console.error('[DBMRPP] Kalender HTTP', res.status, body);
                alert(T.alertIcsFailed(res.status));
                return;
            }

            const ct = (res.headers.get('content-type') || '').toLowerCase();
            const raw = await res.text();
            let ics = null;
            if (ct.includes('text/calendar') || raw.startsWith('BEGIN:VCALENDAR')) {
                ics = raw;
            } else {
                try {
                    const json = JSON.parse(raw);
                    ics = json.data || json.ics || json.calendar || json.content || null;
                    if (ics && /^[A-Za-z0-9+/=\s]+$/.test(ics) && !ics.includes('BEGIN:VCALENDAR')) {
                        try { ics = atob(ics.replace(/\s+/g, '')); } catch (_) {}
                    }
                } catch (_) { ics = raw; }
            }
            if (!ics || !ics.includes('BEGIN:VCALENDAR')) {
                console.error('[DBMRPP] Unerwartete Kalender-Antwort', { contentType: ct, raw });
                alert(T.alertIcsBadFormat);
                return;
            }

            const stableUid = (t.typ === 'AUFTRAG' && t.kundenwunschId)
                ? `${t.kundenwunschId}@db-meine-reisen-plus-plus`
                : `${t.uuid}@db-meine-reisen-plus-plus`;
            ics = ics.replace(/^UID:.*$/m, `UID:${stableUid}`);

            triggerDownload(
                new Blob([ics], { type: 'text/calendar;charset=utf-8' }),
                buildTripFilename(t, T.filenameCalendar, 'ics')
            );
        } catch (err) {
            console.error('[DBMRPP] ICS-Fehler', err);
            alert(T.alertIcsError);
        }
    }

    async function buildFreiKalenderPayload(t) {
        let data;
        try {
            data = await fetchDetail(t.uuid);
        } catch (err) {
            console.error('[DBMRPP] Detail fetch failed', err);
            alert(T.alertIcsFailed('?'));
            return null;
        }
        const trip = getDetailTrip(data);
        const segs = (trip.verbindungsAbschnitte || [])
            .filter(va => va.verkehrsmittel && va.verkehrsmittel.typ !== 'WALK')
            .map((va, idx) => {
                const vm = va.verkehrsmittel || {};
                return {
                    ankunftsOrt: { name: va.ankunftsOrt, externeBahnhofsId: va.externeBahnhofsinfoIdDestination, dateTime: va.ankunft && va.ankunft.sollzeit },
                    abfahrtsOrt: { name: va.abfahrtsOrt, externeBahnhofsId: va.externeBahnhofsinfoIdOrigin,      dateTime: va.abfahrt && va.abfahrt.sollzeit },
                    direction: vm.richtung, productMittelText: vm.mittelText,
                    produktLangText: vm.langText, durationInSeconds: va.abschnittsDauer,
                    number: String(idx)
                };
            });
        if (segs.length === 0) { alert(T.alertIcsNoSegs); return null; }
        if (t.departureTrack) segs[0].abfahrtsOrt.track = t.departureTrack;
        if (t.arrivalTrack)   segs[segs.length - 1].ankunftsOrt.track = t.arrivalTrack;
        return { hinfahrt: { verbindungsDauerInSeconds: trip.verbindungsDauerInSeconds, verbindungsAbschnitte: segs } };
    }

    // =========================================================
    // 9) PDF download via /web/api/buchung/ticket
    // =========================================================
    function outsideTicketWindow(t) {
        if (!t.departure) return false;
        const parts = TICKET_BERLIN_DATE.formatToParts(Date.now());
        const { year, month, day } = Object.fromEntries(parts.map(p => [p.type, p.value]));
        const today = Date.UTC(year, month - 1, day);
        return Date.parse(t.departure.slice(0, 10)) <= today - TICKET_WINDOW_DAYS * TICKET_DAY;
    }

    async function fetchTicketPdf(t, reserveRequest) {
        if (outsideTicketWindow(t)) return null;
        const order = await auftragDetailCache.get(t.auftragsnummer)?.catch(() => null);
        const preferred = order?.ticketMaterialisierungsInfos?.find(
            info => info.leistungsbuendelId === t.leistungsbuendelId
        )?.materialisierungsArtId;
        const formats = new Set([preferred, '2', '52'].filter(Boolean));
        let formatRejected = false;
        for (const artId of formats) {
            try {
                if (reserveRequest && !(await reserveRequest())) return;
                dbLog('ticket: requesting PDF format ' + artId);
                const res = await dbFetch('/web/api/buchung/ticket', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ticketMaterialisierungsInfo: { leistungsbuendelId: t.leistungsbuendelId, materialisierungsArtId: artId } })
                }, !reserveRequest);
                if (!res.ok) {
                    if (res.status === 429) pauseTicketBatch(res.headers.get('Retry-After'));
                    if (res.status === 412) formatRejected = true;
                    if (reserveRequest && ![400, 404, 412].includes(res.status)) {
                        throw Object.assign(new Error('Ticket HTTP ' + res.status), { status: res.status });
                    }
                    console.warn('[DBMRPP] ticket HTTP', res.status, '(artId', artId + ')');
                    if ([401, 403, 429].includes(res.status)) return null;
                    continue;
                }
                const json = await res.json();
                const b64 = json && json.data;
                if (!b64) { console.warn('[DBMRPP] ticket: keine Daten (artId', artId + ')'); continue; }
                return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
            } catch (err) {
                if (reserveRequest) throw err;
                console.error('[DBMRPP] PDF-Fehler (artId', artId + ')', err);
            }
        }
        if (reserveRequest && formatRejected) throw Object.assign(new Error('Ticket HTTP 412'), { status: 412 });
        return null;
    }

    async function downloadPdf(t) {
        if (!t.leistungsbuendelId) { alert(T.alertPdfNoId); return; }
        if (outsideTicketWindow(t)) {
            const path = ticketArchive[t.leistungsbuendelId]?.path;
            if (!path || !webdavReady()) { alert(T.ticketUnavailable); return; }
            try {
                const res = await gmXhr('GET', webdavConfig.folder + path, webdavAuthHeaders(), undefined, 'blob');
                if (res.status !== 200) throw new Error('WebDAV HTTP ' + res.status);
                if ((await res.response.slice(0, 5).text()) !== '%PDF-') throw new Error('Expected a PDF from WebDAV');
                triggerDownload(res.response, buildTripFilename(t, T.filenameTicket, 'pdf'));
            } catch (err) {
                console.error('[DBMRPP] Archived ticket download failed', err);
                alert(T.ticketUnavailable);
            }
            return;
        }
        const bytes = await fetchTicketPdf(t);
        if (!bytes) { alert(T.alertPdfError); return; }
        triggerDownload(new Blob([bytes], { type: 'application/pdf' }), buildTripFilename(t, T.filenameTicket, 'pdf'));
    }

    function ticketUploadReady() {
        return uiSettings.uploadTicketsWebDav && webdavReady();
    }

    function hasTicketPdf(t) {
        return t.pdfVerfuegbar && t.leistungsbuendelId && t.storniertStatus !== 'STORNIERT';
    }

    // Keep a lift pending across cooldowns. A newer upload, including a manual one, satisfies it.
    function rememberTicketLifts(trips) {
        if (!uiSettings.refreshTicketsOnLift || !ticketUploadReady()) return;
        try {
            const pending = JSON.parse(localStorage.getItem(TICKET_LIFTS_KEY) || '{}');
            const next = {};
            for (const t of trips) {
                const id = t.leistungsbuendelId;
                const saved = ticketArchive[id];
                if (t.zugbindung !== 'AUFGEHOBEN' || !saved?.path) continue;
                const prev = tripHistory.entries[historyEntryPrimaryKey(t)];
                if (prev?.zugbindung === 'BESTEHT' || pending[id] === saved.t) next[id] = saved.t;
            }
            localStorage.setItem(TICKET_LIFTS_KEY, JSON.stringify(next));
        } catch (err) { dbLog('ticket lifts: ' + err.message); }
    }

    function ticketCandidates(trips, orders, budget) {
        const pending = JSON.parse(localStorage.getItem(TICKET_LIFTS_KEY) || '{}');
        const saved = loadTicketArchive();
        const tickets = new Map();
        function add(t, refresh) {
            const id = t.leistungsbuendelId;
            if (!hasTicketPdf(t) || outsideTicketWindow(t) || tickets.has(id) || budget.skip[id] > Date.now()) return;
            if (refresh) {
                if (t.zugbindung !== 'AUFGEHOBEN' || !saved[id]?.path || pending[id] !== saved[id].t) return;
            } else if (saved[id]) return;
            tickets.set(id, { trip: t, refresh, savedAt: saved[id]?.t });
        }
        if (uiSettings.refreshTicketsOnLift) trips.forEach(t => add(t, true));
        if (uiSettings.autoArchiveTickets) {
            filterUpcomingTrips(trips).forEach(t => add(t, false));
            if (uiSettings.archivePastTickets && tickets.size < TICKET_BATCH_SIZE) {
                buildPastTrips(orders, false).reverse().forEach(t => add(t, false));
            }
        }
        return Array.from(tickets.values()).slice(0, TICKET_BATCH_SIZE);
    }

    function pauseTicketBatch(retryAfter) {
        const now = Date.now();
        const retryAt = retryAfterTime(retryAfter, now);
        const until = retryAt > now ? Math.max(now + TICKET_BATCH_INTERVAL, retryAt) : now + TICKET_DAY;
        try {
            if (until > Number(localStorage.getItem(TICKET_PAUSE_KEY))) localStorage.setItem(TICKET_PAUSE_KEY, String(until));
        } catch (err) { dbLog('ticket pause: ' + err.message); }
    }

    function ticketStillNeeded({ trip, refresh, savedAt }) {
        const settings = loadUiSettings();
        if (!settings.uploadTicketsWebDav) return false;
        const saved = loadTicketArchive()[trip.leistungsbuendelId];
        if (refresh) return settings.refreshTicketsOnLift && saved?.t === savedAt;
        return !saved && settings.autoArchiveTickets && (!trip.isPastTrip || settings.archivePastTickets);
    }

    async function runTicketBatch(trips, orders) {
        if (!navigator.locks || sessionStorage.getItem(TICKET_AUTH_PAUSE_KEY)) return;
        const folder = webdavConfig.folder;
        const profile = kundenprofilId;
        function stillActive() {
            const config = loadWebDavConfig();
            return isTargetPath() && lastRenderArgs?.trips === trips && profile === kundenprofilId &&
                ticketUploadReady() && webdavConfig.folder === folder && !webdavSyncState.lastError &&
                config.enabled && config.folder === folder && Number(localStorage.getItem(TICKET_PAUSE_KEY)) <= Date.now();
        }
        await new Promise(resolve => setTimeout(resolve, 5000));
        // One batch across tabs. Reserve each POST before sending, including the second PDF format.
        await navigator.locks.request(TICKET_BATCH_KEY, { ifAvailable: true }, async lock => {
            if (!lock || !stillActive()) return;
            const now = Date.now();
            const budget = JSON.parse(localStorage.getItem(TICKET_BATCH_KEY)) || { requests: [], skip: {} };
            budget.requests = budget.requests.filter(at => at > now - TICKET_DAY);
            if (budget.requests.length && budget.requests.at(-1) + TICKET_BATCH_INTERVAL > now) return;
            if (budget.requests.length >= TICKET_REQUEST_LIMIT) return;
            for (const [id, until] of Object.entries(budget.skip)) {
                if (until <= now) delete budget.skip[id];
            }
            const saveBudget = () => localStorage.setItem(TICKET_BATCH_KEY, JSON.stringify(budget));
            async function reserveRequest(candidate) {
                if (budget.requests.length >= TICKET_REQUEST_LIMIT) return false;
                const wait = (budget.requests.at(-1) || 0) + TICKET_SPACING - Date.now();
                if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
                if (!stillActive() || !ticketStillNeeded(candidate) || outsideTicketWindow(candidate.trip)) return false;
                budget.requests.push(Date.now());
                saveBudget();
                return true;
            }
            const candidates = ticketCandidates(trips, orders, budget);
            for (const candidate of candidates) {
                if (budget.requests.length >= TICKET_REQUEST_LIMIT || !stillActive()) break;
                const { trip, refresh } = candidate;
                try {
                    const bytes = await fetchTicketPdf(trip, () => reserveRequest(candidate));
                    // A deferred request leaves the ticket eligible for the next batch.
                    if (bytes === undefined) continue;
                    if (!bytes) {
                        budget.skip[trip.leistungsbuendelId] = Date.now() + TICKET_DAY;
                        saveBudget();
                        recordTicketActivity(now, trip, 'failed');
                        continue;
                    }
                    if (!stillActive() || !ticketStillNeeded(candidate)) break;
                    await storeTicketPdf(trip, bytes);
                    recordTicketActivity(now, trip, refresh ? 'updated' : 'saved');
                } catch (err) {
                    dbLog('ticket request failed: ' + err.message);
                    if (err.status === 412 || err.status === 500) {
                        budget.skip[trip.leistungsbuendelId] = Date.now() + TICKET_UNAVAILABLE_RETRY;
                        saveBudget();
                        recordTicketActivity(now, trip, 'unavailable');
                        if (err.status === 412) continue;
                    } else if (err.status === 429) {
                        recordTicketActivity(now, trip, 'paused', Number(localStorage.getItem(TICKET_PAUSE_KEY)));
                    } else if (err.status === 401 || err.status === 403) {
                        sessionStorage.setItem(TICKET_AUTH_PAUSE_KEY, '1');
                        recordTicketActivity(now, trip, 'session');
                    } else {
                        recordTicketActivity(now, trip, 'failed');
                    }
                    break;
                }
            }
        });
    }

    async function uploadTicketPdf(t) {
        const bytes = await fetchTicketPdf(t);
        if (!bytes) throw new Error('ticket PDF fetch failed');
        await storeTicketPdf(t, bytes);
    }

    async function storeTicketPdf(t, bytes) {
        const id = t.leistungsbuendelId;
        const base = webdavConfig.folder;
        const path = (ticketArchive[id] && ticketArchive[id].path) || 'tickets/' + encodeURIComponent(buildTripFilename(t, T.filenameTicket, 'pdf'));
        const headers = { ...webdavAuthHeaders(), 'Content-Type': 'application/pdf' };
        const res = await webdavPutCreatingDirs(base + path, headers, new Blob([bytes], { type: 'application/pdf' }), [base, base + 'tickets/']);
        dbLog('ticket-upload: PUT ' + path + ' ' + res.status);
        if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
        ticketArchive = loadTicketArchive();
        ticketArchive[id] = { path, t: new Date().toISOString() };
        saveTicketArchive();
        refreshTicketButtons();
        scheduleWebDavSync();
    }

    function ticketBtnState(id) {
        const entry = ticketArchive[id];
        return entry
            ? { cls: ' dbmrpp-raw-archive-full', title: `${T.pdfUploadTooltip}\n${T.ticketStoredAt(formatDateTime(entry.t))}` }
            : { cls: '', title: T.pdfUploadTooltip };
    }

    function refreshTicketButtons() {
        document.querySelectorAll('.dbmrpp-pdf-upload').forEach(btn => {
            const { cls, title } = ticketBtnState(btn.dataset.lb);
            btn.classList.toggle('dbmrpp-raw-archive-full', !!cls);
            btn.title = title;
        });
    }

    async function downloadRawJson(t) {
        try {
            const assignedTagIds = customTagAssignments[t.uuid] || [];
            const resolvedCustomTags = customTagDefs.filter(d => assignedTagIds.includes(d.id));

            const endpoints = {
                reisekette: {
                    url: ENDPOINT_PATH,
                    data: null
                },
                reiseketteDetail: {
                    url: t.uuid ? `${ENDPOINT_PATH}/${encodeURIComponent(t.uuid)}` : ENDPOINT_PATH,
                    data: null
                },
                auftragListEntry: {
                    url: AUFTRAG_PATH,
                    data: null
                },
                auftrag: {
                    url: t.auftragsnummer ? `${AUFTRAG_DETAIL_PATH}/${encodeURIComponent(t.auftragsnummer)}` : AUFTRAG_DETAIL_PATH,
                    data: null
                }
            };

            const out = {
                exportedAt: new Date().toISOString(),
                dbmrppTripSummary: t,
                dbmrppCachedLiveState: findTripHistoryEntry(t) || null,
                customTags: resolvedCustomTags,
                endpoints
            };

            if (t.uuid && rawReisekettenMap.has(t.uuid)) {
                endpoints.reisekette.data = rawReisekettenMap.get(t.uuid);
            }

            if (!t.isFromHistoryCache && t.fromReiseketten && t.uuid) {
                try {
                    endpoints.reiseketteDetail.data = await fetchDetail(t.uuid);
                } catch (err) {
                    console.warn('[DBMRPP] Raw JSON: reiseketten detail failed', err);
                }
            }

            if (t.auftragsnummer && auftraegeCache) {
                endpoints.auftragListEntry.data = auftraegeCache.find(a => a.auftragsnummer === t.auftragsnummer) || null;
            }

            if (!t.isFromHistoryCache && t.auftragsnummer) {
                try {
                    endpoints.auftrag.data = await fetchAuftragDetail(t.auftragsnummer);
                } catch (err) {
                    console.warn('[DBMRPP] Raw JSON: auftrag detail failed', err);
                }
            }

            const filename = buildTripFilename(t, T.filenameRawData, 'json');
            triggerDownload(
                new Blob([JSON.stringify(out, null, 2)], { type: 'application/json;charset=utf-8' }),
                filename
            );
        } catch (err) {
            console.error('[DBMRPP] Raw JSON-Fehler', err);
            alert(T.rawJsonError);
        }
    }

    function downloadBulkRawJson() {
        if (runInProgress) { alert(T.bulkJsonStillLoading); return; }
        try {
            const out = {
                exportedAt: new Date().toISOString(),
                endpoints: {
                    reiseketten: {
                        url: ENDPOINT_PATH,
                        data: Array.from(rawReisekettenMap.values())
                    },
                    auftraege: {
                        url: AUFTRAG_PATH,
                        data: auftraegeCache || []
                    }
                }
            };
            triggerDownload(
                new Blob([JSON.stringify(out, null, 2)], { type: 'application/json;charset=utf-8' }),
                `DB_BULK_${new Date().toISOString().slice(0, 10)}.json`
            );
        } catch (err) {
            console.error('[DBMRPP] Bulk JSON error', err);
            alert(T.rawJsonError);
        }
    }

    // =========================================================
    // 10) Geo export (GPX + GeoJSON)
    // =========================================================
    // Works on any string carrying '@X=…@Y=…' fragments (halt ids, ctxRecon segments).
    function coordFromHaltId(id) {
        const s = String(id || '');
        const xm = /@X=(-?\d+(?:\.\d+)?)/.exec(s);
        const ym = /@Y=(-?\d+(?:\.\d+)?)/.exec(s);
        if (!xm || !ym) return null;
        const rawLon = Number(xm[1]);
        const rawLat = Number(ym[1]);
        if (!Number.isFinite(rawLon) || !Number.isFinite(rawLat)) return null;
        return {
            lon: Math.abs(rawLon) > 180 ? rawLon / 1e6 : rawLon,
            lat: Math.abs(rawLat) > 90  ? rawLat / 1e6 : rawLat
        };
    }

    function tripToGpx(data, t) {
        const trip = getDetailTrip(data);
        const abschnitte = trip.verbindungsAbschnitte || [];
        const xmlEsc = s => String(s || '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const from = t.from || '';
        const to   = t.to   || '';
        const title = xmlEsc(`${from} → ${to}`);

        let gpx = `<?xml version="1.0" encoding="UTF-8"?>\n`;
        gpx += `<gpx version="1.1" creator="DB Meine Reisen++" xmlns="http://www.topografix.com/GPX/1/1">\n`;
        gpx += `  <metadata><name>${title}</name><time>${xmlEsc(new Date().toISOString())}</time></metadata>\n`;

        // Waypoints — one per unique stop across all segments
        const seenStop = new Set();
        for (const abschnitt of abschnitte) {
            for (const halt of abschnitt.halte || []) {
                const key = halt.extId || halt.id;
                if (!key || seenStop.has(key)) continue;
                seenStop.add(key);
                const coord = coordFromHaltId(halt.id);
                if (!coord) continue;
                const time = halt.abfahrt?.sollzeit || halt.ankunft?.sollzeit || '';
                gpx += `  <wpt lat="${coord.lat}" lon="${coord.lon}">`;
                gpx += `<name>${xmlEsc(halt.name || '')}</name>`;
                if (time) gpx += `<time>${xmlEsc(time)}</time>`;
                gpx += `</wpt>\n`;
            }
        }

        // Track — one trk per Abschnitt, named with train and route
        for (const abschnitt of abschnitte) {
            const coords = (abschnitt.polylineGroup?.polylineDescriptions || [])
                .flatMap(d => d.coordinates || []);
            if (!coords.length) continue;

            const vm = abschnitt.verkehrsmittel || {};
            const trainName = vm.langText || vm.mittelText || vm.name || '';
            const origin = abschnitt.startHalt?.name || '';
            const dest   = abschnitt.zielHalt?.name  || '';
            const trkName = xmlEsc(`${trainName} ${origin} → ${dest}`);

            // Build ordered halt anchor list for timestamp matching
            const haltAnchors = [];
            for (const halt of abschnitt.halte || []) {
                const coord = coordFromHaltId(halt.id);
                const time  = halt.abfahrt?.sollzeit || halt.ankunft?.sollzeit;
                if (coord && time) haltAnchors.push({ lat: coord.lat, lon: coord.lon, time, used: false });
            }

            gpx += `  <trk><name>${trkName}</name>\n    <trkseg>\n`;
            for (const p of coords) {
                if (p == null || p.lat == null || p.lng == null) continue;
                // Stamp only the first trkpt within ~200 m of each halt (no interpolation)
                let matchTime = null;
                for (const h of haltAnchors) {
                    if (!h.used && Math.abs(p.lat - h.lat) < 0.002 && Math.abs(p.lng - h.lon) < 0.002) {
                        matchTime = h.time;
                        h.used = true;
                        break;
                    }
                }
                gpx += `      <trkpt lat="${p.lat}" lon="${p.lng}">`;
                if (matchTime) gpx += `<time>${xmlEsc(matchTime)}</time>`;
                gpx += `</trkpt>\n`;
            }
            gpx += `    </trkseg>\n  </trk>\n`;
        }

        gpx += `</gpx>`;
        return gpx;
    }

    function tripToGeoJson(data, t) {
        const trip = getDetailTrip(data);
        const abschnitte = trip.verbindungsAbschnitte || [];
        const from = t.from || '';
        const to   = t.to   || '';
        const features = [];
        const seenStop = new Set();

        for (const abschnitt of abschnitte) {
            // LineString per segment
            const coords = (abschnitt.polylineGroup?.polylineDescriptions || [])
                .flatMap(d => d.coordinates || [])
                .filter(p => p && p.lat != null && p.lng != null)
                .map(p => [p.lng, p.lat]);
            if (coords.length) {
                const vm = abschnitt.verkehrsmittel || {};
                features.push({
                    type: 'Feature',
                    geometry: { type: 'LineString', coordinates: coords },
                    properties: {
                        train:     vm.langText || vm.mittelText || vm.name || '',
                        trainType: vm.produktGattung || '',
                        operator:  (vm.zugattribute || []).find(a => a.key === 'BEF')?.value || '',
                        from:      abschnitt.startHalt?.name || '',
                        to:        abschnitt.zielHalt?.name  || '',
                        departure: abschnitt.startHalt?.abfahrt?.sollzeit || '',
                        arrival:   abschnitt.zielHalt?.ankunft?.sollzeit  || ''
                    }
                });
            }

            // Point per unique stop
            for (const halt of abschnitt.halte || []) {
                const key = halt.extId || halt.id;
                if (!key || seenStop.has(key)) continue;
                seenStop.add(key);
                const coord = coordFromHaltId(halt.id);
                if (!coord) continue;
                features.push({
                    type: 'Feature',
                    geometry: { type: 'Point', coordinates: [coord.lon, coord.lat] },
                    properties: {
                        name:     halt.name || '',
                        time:     halt.abfahrt?.sollzeit || halt.ankunft?.sollzeit || '',
                        platform: halt.gleis || ''
                    }
                });
            }
        }

        return JSON.stringify({
            type: 'FeatureCollection',
            name: `${from} → ${to}`,
            features
        }, null, 2);
    }

    async function downloadGeo(t) {
        const isGeoJson = uiSettings['geo-format'] === 'geojson';
        try {
            const data = await fetchDetail(t.uuid);
            const trip = getDetailTrip(data);
            const hasGeometry = (trip.verbindungsAbschnitte || []).some(a =>
                (a.polylineGroup?.polylineDescriptions || []).some(d => d.coordinates?.length)
            );
            if (!hasGeometry) {
                alert(T.geoNoData);
                return;
            }
            const content  = isGeoJson ? tripToGeoJson(data, t) : tripToGpx(data, t);
            const mimeType = isGeoJson ? 'application/geo+json;charset=utf-8' : 'application/gpx+xml;charset=utf-8';
            const ext      = isGeoJson ? 'geojson' : 'gpx';
            const filename = buildTripFilename(t, T.filenameRoute, ext);
            triggerDownload(new Blob([content], { type: mimeType }), filename);
        } catch (err) {
            console.error('[DBMRPP] Geo-Export-Fehler', err);
            alert(T.geoError);
        }
    }

    // =========================================================
    // 11) Share link generation
    // =========================================================
    async function getShareLink(t) {
        let ctxRecon = null;
        if (t.fromReiseketten) {
            try {
                const data = await fetchDetail(t.uuid);
                // The share endpoint expects this as "hinfahrtRecon".
                // Response shape can vary across account/ticket types, so resolve robustly.
                const trip0 = getDetailTrip(data);
                ctxRecon = extractCtxReconFromDetail(data);
                if (!ctxRecon) {
                    const root = getDetailRoot(data);
                    console.warn('[DBMRPP] getShareLink: ctxRecon missing in detail. root keys:',
                                 Object.keys(root || {}),
                                 'trip keys:', trip0 && typeof trip0 === 'object' ? Object.keys(trip0) : 'no trip');
                }
            } catch (err) {
                console.warn('[DBMRPP] getShareLink: detail fetch failed, trying auftrag fallback', err);
            }
        }

        // Fallback (and primary path for non-reiseketten trips): ctxRecon from auftrag detail.
        if (!ctxRecon && t.auftragsnummer) {
            const auftrag = await fetchAuftragDetail(t.auftragsnummer);
            ctxRecon = extractCtxReconFromAuftrag(auftrag) || null;
        }

        if (!ctxRecon) {
            throw new Error('ctxRecon not found in detail or auftrag response');
        }

        const payload = {
            startOrt:      t.from,
            zielOrt:       t.to,
            // departure is stored as local time string; new Date() treats no-tz as local → correct UTC
            hinfahrtDatum: t.departure ? new Date(t.departure).toISOString() : undefined,
            hinfahrtRecon: ctxRecon
        };
        // drop undefined fields
        Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);

        const shareRes = await dbFetch('/web/api/angebote/verbindung/teilen', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (!shareRes.ok) {
            let body = '';
            try { body = await shareRes.text(); } catch (_) {}
            console.error('[DBMRPP] share error body:', body);
            throw new Error(`Share HTTP ${shareRes.status}`);
        }
        const shareData = await shareRes.json();
        if (!shareData.vbid) throw new Error('No vbid in share response');
        return `https://www.bahn.de/buchung/start?vbid=${encodeURIComponent(shareData.vbid)}`;
    }

    // Emulates bahn.de's own share text (planned times/tracks; the link shows
    // realtime anyway). Bare link when connection data is missing (synthetic trips).
    function buildShareText(t, url) {
        if (!t.from || !t.to || !t.departure || !t.arrival) return url;
        const d = new Date(t.departure);
        const trains = (t.zuege || '').split(' → ').filter(Boolean);
        return T.shareText({
            date: isNaN(d.getTime()) ? t.departure
                : d.toLocaleDateString(DATE_LOCALE, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }),
            from: t.from, to: t.to,
            dep: formatTime(t.departure), arr: formatTime(t.arrival),
            depTrack: t.departureTrack, arrTrack: t.arrivalTrack,
            depTrain: trains[0] || null, arrTrain: trains[trains.length - 1] || null,
            url
        });
    }

    // =========================================================
    // 12) Disruption detail — uses fetchDetail cache
    // =========================================================
    // Per-stop rt deviations exist only in the detail response (bulk covers
    // just first departure / final arrival). Reports segment endpoints plus
    // the single worst intermediate delay to keep the noise down.
    function collectDetailDeviationEntries(trip0) {
        const abschnitte = Array.isArray(trip0 && trip0.verbindungsAbschnitte) ? trip0.verbindungsAbschnitte : [];
        const out = [];
        abschnitte.forEach(a => {
            if (!a) return;
            const vm = a.verkehrsmittel || {};
            const label = vm.mittelText || vm.name || vm.langText || '';
            const parts = [];
            const haltParts = h => {
                const res = [];
                if (!h || !h.name) return res;
                [['ankunft', T.deviationArr], ['abfahrt', T.deviationDep]].forEach(([k, word]) => {
                    const ev = h[k];
                    const min = ev ? delayMinutes(ev.sollzeit, ev.echtzeit) : null;
                    if (min === null) return;
                    const sign = min > 0 ? '+' : '';
                    res.push({ min, text: `${h.name} ${word} ${sign}${min}' (${formatTime(ev.echtzeit)})` });
                });
                return res;
            };
            const halte = Array.isArray(a.halte) && a.halte.length ? a.halte : [a.startHalt, a.zielHalt];
            haltParts(halte[0]).forEach(p => parts.push(p.text));
            const worst = halte.slice(1, -1).flatMap(haltParts)
                .reduce((w, p) => (!w || Math.abs(p.min) > Math.abs(w.min)) ? p : w, null);
            if (worst) parts.push(worst.text);
            if (halte.length > 1) haltParts(halte[halte.length - 1]).forEach(p => parts.push(p.text));
            if (a.originCancelled && a.abfahrtsOrt) parts.push(`${a.abfahrtsOrt}: ${T.deviationStopCancelled}`);
            if (a.destinationCancelled && a.ankunftsOrt) parts.push(`${a.ankunftsOrt}: ${T.deviationStopCancelled}`);
            if (!parts.length) return;
            out.push({ text: `${label ? label + ': ' : ''}${parts.join(', ')}`, kind: 'deviation' });
        });
        return out;
    }

    async function loadAbweichungMessages(t) {
        const data = await fetchDetail(t.uuid);
        const trip0 = getDetailTrip(data);
        const deviations = collectDetailDeviationEntries(trip0);
        const messages = collectTripMessages(trip0, { labelSegments: true });
        const normalized = normalizeNotificationEntries([...deviations, ...messages]);
        if (t && normalized.length) {
            t.notifications = normalized;
            if (t.fromReiseketten) upsertTripHistoryFromReiseketten([t]);
        }
        return normalized;
    }

    // Auto-pull the disruption details for disrupted live trips (2h before departure
    // until trip end). Fires per run(); qualifying trips are rare (0–2), so
    // this never iterates the whole trip list against the detail endpoint.
    async function autoLoadDisruptionDetails(trips) {
        if (!uiSettings.autoLoadDisruptionDetails) return;
        const now = Date.now();
        const live = trips.filter(t =>
            t.fromReiseketten && t.relevanteAbweichung && t.departure &&
            new Date(t.departure).getTime() - 2 * 3600 * 1000 <= now &&
            tripEndTime(t) > now);
        if (!live.length) return;
        dbLog('auto-detail: ' + live.length + ' live disrupted trip(s)');
        const results = await Promise.allSettled(live.map(t => loadAbweichungMessages(t)));
        results.forEach((r, i) => {
            if (r.status === 'rejected') dbLog('auto-detail failed for ' + live[i].uuid + ': ' + (r.reason && r.reason.message || r.reason));
        });
        if (results.some(r => r.status === 'fulfilled' && r.value.length)) reRenderContent();
    }

    // Auftrag bulk data carries no train info, so the train first seen in trip
    // history is the only available stand-in for the booked train — only covers
    // swaps that happened after tracking started.
    function deriveBookedZuege(t) {
        if (!t) return;
        const entry = findTripHistoryEntry(t);
        if (entry && entry.firstSeenZuege && entry.firstSeenZuege !== t.zuege) {
            t.bookedZuege = entry.firstSeenZuege;
        }
    }

    // =========================================================
    // 13) Reiseketten (journey-chain) simplify / merge
    // =========================================================
    function mergeAuftrag(t, info) {
        if (!info) return;
        Object.assign(t, info);
    }

    // rt values (times, tracks) appear plan-equal on travel day — store only actual deviations.
    function normalizeRtValue(soll, rt) {
        return (rt && rt !== soll) ? rt : null;
    }

    function simplify(r) {
        const wiederholung = r.ueberwachung && r.ueberwachung.wiederholung;
        const notifications = collectNotificationsFromTripShape(r);
        return {
            uuid:                    r.reisekettenUuid,
            typ:                     r.typ,
            source:                  'reisekette',
            fromReiseketten:         true,
            ids:                     {
                reisekettenUuid: r.reisekettenUuid,
                kundenwunschId: r.auftrag && r.auftrag.kundenwunschId,
                auftragsnummer: r.auftrag && r.auftrag.auftragsnummer,
                syntheticId: null
            },
            from:                    r.origin      && r.origin.name,
            to:                      r.destination && r.destination.name,
            fromExtId:               r.origin      && r.origin.extId,
            toExtId:                 r.destination && r.destination.extId,
            departure:               r.origin      && r.origin.dateTime      && r.origin.dateTime.local,
            arrival:                 r.destination && r.destination.dateTime && r.destination.dateTime.local,
            departureTrack:          r.origin      && r.origin.track      || null,
            departureTrackRt:        normalizeRtValue(r.origin && r.origin.track, r.origin && r.origin.rtTrack),
            arrivalTrack:            r.destination && r.destination.track || null,
            arrivalTrackRt:          normalizeRtValue(r.destination && r.destination.track, r.destination && r.destination.rtTrack),
            zugbindung:              r.auftrag && r.auftrag.zugbindung,
            auftragsnummer:          r.auftrag && r.auftrag.auftragsnummer,
            kundenwunschId:          r.auftrag && r.auftrag.kundenwunschId,
            leistungsbuendelId:      r.auftrag && r.auftrag.leistungsbuendelId,
            status:                  r.status,
            relevanteAbweichung:     !!r.relevanteAbweichung,
            alternativensuche:       r.alternativensuche,
            departureRt:             normalizeRtValue(r.origin && r.origin.dateTime && r.origin.dateTime.local,
                                                      r.origin && r.origin.rtDateTime && r.origin.rtDateTime.local),
            arrivalRt:               normalizeRtValue(r.destination && r.destination.dateTime && r.destination.dateTime.local,
                                                      r.destination && r.destination.rtDateTime && r.destination.rtDateTime.local),
            klasse:                  (r.einstiegsInformationen || []).some(e => e.leistungsKlasse === 'KLASSE_1') ? 1 : 2,
            zuege:                   (r.einstiegsInformationen || []).map(e => e.name).join(' → '),
            seats:                   collectSeats(r.einstiegsInformationen || []),
            notifications,
            ueberwacht:              r.ueberwacht !== undefined ? r.ueberwacht : null,
            ueberwachungName:        r.ueberwachung && r.ueberwachung.name || null,
            wiederholung:            wiederholung ? {
                                         wochentage: Array.isArray(wiederholung.wochentage) ? wiederholung.wochentage.slice() : [],
                                         aktivBis: wiederholung.aktivBis || null
                                     } : null,
            umreserviert:            (r.einstiegsInformationen || []).some(
                                         e => e.umreserviert && e.umreserviert !== 'KEINE_UMPLATZIERUNG'),
            letzterReiseplanBearbeiter: r.letzterReiseplanBearbeiter || null
        };
    }

    function collectSeats(eis) {
        const seats = [];
        eis.forEach(ei => {
            (ei.wagen || []).forEach(w => {
                const places = (w.zugeteiltePlaetze || []).map(p =>
                    (p.bisPlatz && p.bisPlatz !== p.vonPlatz) ? `${p.vonPlatz}–${p.bisPlatz}` : p.vonPlatz
                ).filter(Boolean);
                if (!places.length) return;
                const train = ei.name ? `${ei.name} ` : '';
                const wagon = w.wagennummer ? `W${w.wagennummer}` : 'W?';
                seats.push(`${train}${wagon}, Pl.${places.join(', ')}`);
            });
        });
        return seats.join('; ');
    }

    // All three categories share the { trip, changes? } shape so the changes
    // pane can render them through a single code path. Note that entfernt
    // trips are stale snapshot copies — they no longer exist in the current
    // trip pool, so uuid-based action handlers cannot resolve them.
    function diffSnapshots(prev, curr) {
        const out = { neu: [], entfernt: [], geaendert: [] };
        const now = Date.now();
        const v = (t, f) => t[f] ?? null;
        for (const [uuid, c] of Object.entries(curr)) {
            const p = prev[uuid];
            if (!p) { out.neu.push({ trip: c }); continue; }
            // Ended trips only lose data as the API ages them out (zuege/
            // seats reset, status flips back to FAHRBAR) — suppress their
            // diffs. Only a disruption the API still reports itself (not
            // one restored from cache) keeps the trip live past its end.
            if ((!c.relevanteAbweichung || c.abweichungPreserved) && tripEndTime(c) < now) continue;
            const fld = DIFF_WATCHED
                .filter(f => v(c, f) !== v(p, f))
                .map(f => ({ field: f, old: v(p, f), new: v(c, f) }));
            // alternativensuche is diffed asymmetrically: escalating to
            // KANN/MUSS is worth logging, resolving back to KEINE is the
            // disruption-over churn (also fires when the trip ends).
            const alt = v(c, 'alternativensuche'), pAlt = v(p, 'alternativensuche');
            if (alt !== pAlt && (alt === 'ALTERNATIVEN_KANN' || alt === 'ALTERNATIVEN_MUSS')) {
                fld.push({ field: 'alternativensuche', old: pAlt, new: alt });
            }
            if (fld.length) out.geaendert.push({ trip: c, changes: fld });
        }
        for (const [uuid, p] of Object.entries(prev)) {
            // Disappearing before the journey ended is a signal (cancelled/
            // rebooked); aging out of the feed afterwards is not.
            if (!curr[uuid] && tripEndTime(p) > now) out.entfernt.push({ trip: p });
        }
        return out;
    }

    // The change log only keeps what renderChangeLine and its action strip
    // read: route label, detail link, departure/arrival, routing eligibility.
    function slimTripForChangeLog(t) {
        return {
            uuid: t.uuid,
            auftragsnummer: t.auftragsnummer,
            ids: t.ids && t.ids.reisekettenUuid ? { reisekettenUuid: t.ids.reisekettenUuid } : undefined,
            from: t.from,
            to: t.to,
            fromExtId: t.fromExtId,
            toExtId: t.toExtId,
            leistungsname: t.leistungsname,
            name: t.name,
            departure: t.departure,
            arrival: t.arrival,
            fromReiseketten: t.fromReiseketten,
            isOrphaned: t.isOrphaned,
            isPastTrip: t.isPastTrip
        };
    }

    // Mirror the current diff into the persistent change log on every run.
    // Entries newer than lastVisit are pending — re-diffed against the same
    // baseline until it rotates — and are replaced wholesale each run; the
    // lastVisit write at rotation freezes them, so each change is captured
    // exactly once per baseline window.
    function syncChangeLog(changes, lastVisit) {
        if (!lastVisit) return; // no baseline yet — nothing diffed, keep an imported log intact
        const detectedAt = new Date().toISOString();
        const entries = [
            ...changes.geaendert.map(c => ({ detectedAt, kind: 'geaendert', trip: slimTripForChangeLog(c.trip), changes: c.changes })),
            ...changes.neu.map(c => ({ detectedAt, kind: 'neu', trip: slimTripForChangeLog(c.trip) })),
            ...changes.entfernt.map(c => ({ detectedAt, kind: 'entfernt', trip: slimTripForChangeLog(c.trip) }))
        ];
        const cutoff = Date.parse(lastVisit);
        const prev = loadChangeLog();
        const log = prev.filter(e => !(Date.parse(e.detectedAt) > cutoff));
        if (!entries.length && log.length === prev.length) return;
        log.push(...entries);
        if (log.length > CHANGE_LOG_MAX_ENTRIES) log.splice(0, log.length - CHANGE_LOG_MAX_ENTRIES);
        saveChangeLog(log);
    }

    // =========================================================
    // 14) Filter & export helpers
    // =========================================================
    const TRIP_TAG_DEFS = [
        { id: 'tagClass1',         cls: 'info', cond: t => t.klasse === 1,
          label: ()  => T.tagClass1 },
        { id: 'tagRegionalTicket', cls: 'ok',   cond: t => t.isVerbundticket,
          label: t  => `${esc(T.tagRegionalTicket)}${t.verbundCode ? ' ' + esc(t.verbundCode) : ''}` },
        { id: 'tagZugbindung',     cls: 'warn', cond: t => t.zugbindung === 'AUFGEHOBEN', hidden: true,
          label: ()  => T.tagZugbindung },
        { id: 'tagZugbindungBesteht', cls: 'warn', cond: t => t.zugbindung === 'BESTEHT', hidden: true,
          label: ()  => T.tagZugbindungBesteht },
        { id: 'tagNotRecon',       cls: 'bad',  cond: t => t.status === 'NICHT_REKONSTRUIERBAR',
          label: ()  => T.tagNotRecon },
        { id: 'tagGebrochen',      cls: 'bad',  cond: t => t.status === 'GEBROCHEN',
          label: ()  => T.tagGebrochen },
        { id: 'tagBeingReplanned', cls: 'warn', cond: t => t.status === 'VORLAEUFIG_NICHT_REKONSTRUIERBAR',
          label: ()  => T.tagBeingReplanned },
        { id: 'tagMustReroute',    cls: 'bad',  cond: t => t.alternativensuche === 'ALTERNATIVEN_MUSS', hidden: true,
          label: ()  => T.tagMustReroute },
        { id: 'tagAltPossible',    cls: 'info', cond: t => t.alternativensuche === 'ALTERNATIVEN_KANN',
          label: ()  => T.tagAltPossible },
        { id: 'tagDisruption',     cls: 'warn', cond: t => t.relevanteAbweichung,
          label: ()  => T.tagDisruption },
        { id: 'tagRerouted',       cls: 'info', cond: t => t.letzterReiseplanBearbeiter === 'SYSTEM',
          label: ()  => T.tagRerouted },
        { id: 'tagReroutedByUser', cls: 'info', cond: t => t.letzterReiseplanBearbeiter === 'NUTZER',
          label: ()  => T.tagReroutedByUser },
        { id: 'tagReassigned',     cls: 'warn', cond: t => t.umreserviert,
          label: ()  => T.tagReassigned },
        { id: 'tagMuted',          cls: 'warn', cond: t => t.ueberwacht === false, hidden: true,
          label: ()  => T.tagMuted },
        { id: 'tagSaved',          cls: 'ok',   cond: t => t.typ === 'FREI' || (t.isFromHistoryCache && t.typ !== 'AUFTRAG'), hidden: true,
          label: ()  => T.tagSaved },
        { id: 'tagWiederholend',   cls: 'ok',   cond: t => t.typ === 'WIEDERHOLEND', hidden: true,
          label: ()  => T.tagWiederholend },
        { id: 'tagStorniert',          cls: 'bad',  cond: t => t.storniertStatus === 'STORNIERT', hidden: true,
          label: t  => esc(formatStorno(t.storniertStatus)) },
        { id: 'tagTeilweiseStorniert', cls: 'warn', cond: t => t.storniertStatus === 'TEILWEISE_STORNIERT',
          label: t  => esc(formatStorno(t.storniertStatus)) },
        { id: 'tagAuftragStatus',  cls: 'warn', cond: t => t.auftragStatus && t.auftragStatus !== 'ABGESCHLOSSEN' && t.typ === 'AUFTRAG',
          label: t  => esc(T.tagAuftragStatus(t.auftragStatus)) },
        { id: 'tagSeatCancelled',  cls: 'warn', cond: t => t.sitzplatzStorniert,
          label: ()  => T.tagSeatCancelled },
        { id: 'tagBikeCancelled',  cls: 'warn', cond: t => t.stellplatzStorniert,
          label: ()  => T.tagBikeCancelled },
        { id: 'tagPartFare',       cls: 'info', cond: t => t.teilpreis,
          label: ()  => T.tagPartFare },
        { id: 'tagReservationOnly', cls: 'info', cond: t => t.hasReiseangebot === false && (t.hasSitzplatz || t.hasStellplatz),
          label: ()  => T.tagReservationOnly },
    ];

    function getTripTagIds(t) {
        const ids = TRIP_TAG_DEFS.filter(d => d.cond(t)).map(d => d.id);
        (customTagAssignments[t.uuid] || []).forEach(id => {
            if (customTagDefs.some(d => d.id === id)) ids.push(id);
        });
        return ids;
    }

    function collectAvailableTags(trips) {
        const tags = new Set();
        trips.forEach(t => {
            getTripTagIds(t).forEach(id => tags.add(id));
        });
        return Array.from(tags).sort();
    }

    function getTagLabel(tagId) {
        const labels = {
            tagClass1: T.tagClass1,
            tagRegionalTicket: T.tagRegionalTicket,
            tagZugbindung: T.tagZugbindung,
            tagZugbindungBesteht: T.tagZugbindungBesteht,
            tagNotRecon: T.tagNotRecon,
            tagGebrochen: T.tagGebrochen,
            tagBeingReplanned: T.tagBeingReplanned,
            tagMustReroute: T.tagMustReroute,
            tagAltPossible: T.tagAltPossible,
            tagDisruption: T.tagDisruption,
            tagRerouted: T.tagRerouted,
            tagReroutedByUser: T.tagReroutedByUser,
            tagReassigned: T.tagReassigned,
            tagMuted: T.tagMuted,
            tagSaved: T.tagSaved,
            tagWiederholend: T.tagWiederholend,
            tagStorniert: T.tagStorniert,
            tagTeilweiseStorniert: T.tagTeilweiseStorniert,
            tagAuftragStatus: T.tagAuftragStatusLabel,
            tagSeatCancelled: T.tagSeatCancelled,
            tagBikeCancelled: T.tagBikeCancelled,
            tagReservationOnly: T.tagReservationOnly,
            tagPartFare: T.tagPartFare
        };
        const customDef = customTagDefs.find(d => d.id === tagId);
        if (customDef) return customDef.label;
        return labels[tagId] || tagId;
    }

    function filterTrips(trips, fs, pastView = false) {
        let result = trips;
        if (fs.from) result = result.filter(t => t.from === fs.from);
        if (fs.to)   result = result.filter(t => t.to   === fs.to);
        if (fs.days > 0) {
            if (pastView) {
                const cutoff = Date.now() - fs.days * 24 * 3600 * 1000;
                result = result.filter(t => !t.departure || new Date(t.departure).getTime() >= cutoff);
            } else {
                const cutoff = Date.now() + fs.days * 24 * 3600 * 1000;
                result = result.filter(t => !t.departure || new Date(t.departure).getTime() <= cutoff);
            }
        }
        if (fs.onlyProblems) {
            result = result.filter(t =>
                t.relevanteAbweichung ||
                t.zugbindung === 'AUFGEHOBEN' ||
                t.alternativensuche === 'ALTERNATIVEN_MUSS' ||
                (t.storniertStatus && t.storniertStatus !== 'NICHT_STORNIERT') ||
                t.status === 'NICHT_REKONSTRUIERBAR' ||
                t.status === 'GEBROCHEN' ||
                t.sitzplatzStorniert || t.stellplatzStorniert ||
                t.status === 'VORLAEUFIG_NICHT_REKONSTRUIERBAR'
            );
        }
        if (fs.tags && fs.tags.length > 0) {
            result = result.filter(t =>
                fs.tags.every(tagId => getTripTagIds(t).includes(tagId))
            );
        }
        return result;
    }

    // Single source for both the rendered list and the ICS/CSV exports.
    function visibleTripPool(trips, orphans, isPast) {
        if (isPast && pastTrips === null && auftraegeCache) pastTrips = buildPastTrips(auftraegeCache);
        const raw = isPast ? (pastTrips || []) : [...filterUpcomingTrips(trips), ...orphans];
        return uiSettings.showCancelledTrips ? raw : raw.filter(t => t.storniertStatus !== 'STORNIERT');
    }

    // Realtime-aware end of a trip: a delayed trip lives until its rt arrival
    // + 2h, not the planned one. 0 when the trip has no usable timestamps.
    function tripEndTime(t) {
        const arr = t.arrivalRt || t.arrival;
        if (arr) return new Date(arr).getTime() + 2 * 3600 * 1000;
        const dep = t.departureRt || t.departure;
        if (dep) return new Date(dep).getTime() + 12 * 3600 * 1000;
        return 0;
    }

    function filterUpcomingTrips(trips) {
        const now = Date.now();
        return trips.filter(t => tripEndTime(t) > now);
    }

    function reRender() {
        if (!lastRenderArgs) return;
        const { trips, orphans, changes, lastVisit } = lastRenderArgs;
        renderUI(trips, orphans, changes, lastVisit);
    }

    // Swaps only #dbmrpp-content; header/settings DOM stays alive, so open
    // <details>, focus and scroll survive filter interactions.
    function reRenderContent() {
        if (!lastRenderArgs) return;
        const content = document.getElementById('dbmrpp-content');
        if (!content) { reRender(); return; }
        const { trips, orphans, changes, lastVisit } = lastRenderArgs;
        content.innerHTML = buildContent(trips, orphans, changes, lastVisit);
    }

    function formatReisende(reisende) {
        if (!reisende || !reisende.length) return '';
        return reisende.map(r => {
            const disc = r.ermaessigungen && r.ermaessigungen.length
                ? ` (${r.ermaessigungen.join(', ')})` : '';
            return `${r.anzahl}× ${r.typ}${disc}`;
        }).join('; ');
    }

    function exportCsv(trips) {
        const bool = v => v ? (IS_INT ? 'yes' : 'ja') : '';
        const rows = trips.map(t => [
            t.departure        ? t.departure.slice(0, 10)        : '',
            t.departure        ? formatDateTime(t.departure)     : '',
            t.arrival          ? formatDateTime(t.arrival)       : '',
            t.departureRt      ? formatDateTime(t.departureRt)   : '',
            t.arrivalRt        ? formatDateTime(t.arrivalRt)     : '',
            t.from             || '',
            t.to               || '',
            t.departureTrack   || '',
            t.arrivalTrack     || '',
            t.zuege            || '',
            t.leistungsname    || '',
            t.klasse           || '',
            t.leistungsklasse  || '',
            t.typ              || '',
            t.auftragsnummer   || '',
            t.anlagedatum      ? formatDate(t.anlagedatum)       : '',
            t.nachname         || '',
            t.zugbindung       || '',
            t.storniertStatus  || '',
            t.auftragStatus    || '',
            t.status           || '',
            t.seats            || '',
            bool(t.hasSitzplatz),
            bool(t.sitzplatzStorniert),
            bool(t.hasStellplatz),
            bool(t.stellplatzStorniert),
            t.hasReiseangebot === false ? 'TRUE' : '',
            t.cityTicket       || '',
            bool(t.isVerbundticket),
            t.verbundCode      || '',
            bool(t.teilpreis),
            t.gueltigVon       ? formatDate(t.gueltigVon)        : '',
            t.gueltigBis       ? formatDate(t.gueltigBis)        : '',
            bool(t.relevanteAbweichung),
            t.alternativensuche || '',
            formatReisende(t.reisende),
            t.uuid             || '',
            t.kundenwunschId   || '',
            t.leistungsbuendelId || '',
            t.ueberwacht === null ? '' : bool(t.ueberwacht),
            bool(t.umreserviert),
            t.letzterReiseplanBearbeiter || '',
            t.fromExtId || '',
            t.toExtId   || '', // bulk reiseketten API may return the train's terminus instead of the booked destination
            t.ueberwachungName || '',
            t.wiederholung ? (t.wiederholung.wochentage || []).join(', ') : '',
            t.wiederholung && t.wiederholung.aktivBis ? formatDate(t.wiederholung.aktivBis) : '',
            (customTagAssignments[t.uuid] || [])
                .map(id => { const d = customTagDefs.find(x => x.id === id); return d ? d.label : null; })
                .filter(Boolean)
                .join(', '),
            tripNotes[t.uuid] || ''
        ]);
        const q = v => '"' + String(v).replace(/"/g, '""') + '"';
        const csv = [T.csvHeaders.map(q).join(','), ...rows.map(r => r.map(q).join(','))].join('\r\n');
        triggerDownload(
            new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }),
            `db-reisen-${new Date().toISOString().slice(0, 10)}.csv`
        );
    }

    // =========================================================
    // 15) Bulk ICS (client-side, no API calls)
    // =========================================================
    function formatIcsDt(iso) { return iso.replace(/[-:]/g, '').slice(0, 15); }

    function icsEscape(s) {
        return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    }

    function icsFold(line) {
        if (line.length <= 75) return line;
        let out = '';
        while (line.length > 75) { out += line.slice(0, 75) + '\r\n '; line = line.slice(75); }
        return out + line;
    }

    function buildBulkIcs(trips) {
        const dtstamp = new Date().toISOString().replace(/[-:.]/g, '').slice(0, 15) + 'Z';
        const events = trips.map(t => {
            if (!t.departure) return '';
            const uid = (t.typ === 'AUFTRAG' && t.kundenwunschId)
                ? `${t.kundenwunschId}@db-meine-reisen-plus-plus`
                : `${t.uuid}@db-meine-reisen-plus-plus`;
            const dtstart = formatIcsDt(t.departure);
            const dtend = t.arrival
                ? formatIcsDt(t.arrival)
                : formatIcsDt(new Date(new Date(t.departure).getTime() + 3600000).toISOString().slice(0, 19));
            const descParts = [];
            if (tripNotes[t.uuid])  descParts.push(tripNotes[t.uuid]);
            if (t.leistungsname)  descParts.push(t.leistungsname);
            if (t.zuege)          descParts.push(T.icsDescTrains(t.zuege));
            if (t.auftragsnummer) descParts.push(T.icsDescOrder(t.auftragsnummer));
            if (t.seats)          descParts.push(T.icsDescSeat(t.seats));
            if (t.zugbindung === 'AUFGEHOBEN') descParts.push(T.icsDescZugbindung);
            if (t.auftragsnummer || t.uuid) descParts.push(T.icsDescLink(buildDetailUrl(t)));
            return [
                'BEGIN:VEVENT',
                `UID:${uid}`,
                `DTSTAMP:${dtstamp}`,
                `DTSTART;TZID=Europe/Berlin:${dtstart}`,
                `DTEND;TZID=Europe/Berlin:${dtend}`,
                `SUMMARY:${icsEscape(`${t.from || '?'} → ${t.to || '?'}`)}`,
                descParts.length ? `DESCRIPTION:${icsEscape(descParts.join('\n'))}` : '',
                t.from ? `LOCATION:${icsEscape(t.from)}` : '',
                'END:VEVENT'
            ].filter(Boolean).map(icsFold).join('\r\n');
        }).filter(Boolean);
        return [
            'BEGIN:VCALENDAR', 'VERSION:2.0',
            `PRODID:-//DB Meine Reisen++//${IS_INT ? 'EN' : 'DE'}`,
            'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
            ...events,
            'END:VCALENDAR'
        ].join('\r\n');
    }

    // =========================================================
    // 16) Snapshot export / WebDAV / CalDAV sync
    // =========================================================
    function triggerDownload(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function isPlainObject(v) {
        return !!v && typeof v === 'object' && !Array.isArray(v);
    }

    // '' not 0: Date.parse(0) parses as year 2000
    const parseTs = v => Date.parse(v || '') || 0;

    function exportBackupFile() {
        try {
            const bundle = buildSyncBundle();
            // Credentials go on the file-export bundle only, never into buildSyncBundle — it feeds the WebDAV upload.
            if (exportCredsChecked) bundle.syncConfigs = { webdav: { ...webdavConfig }, caldav: { ...caldavConfig } };
            triggerDownload(
                new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json;charset=utf-8' }),
                `dbmrpp-backup-${new Date().toISOString().slice(0, 10)}.json`
            );
        } catch (err) {
            console.error('[DBMRPP] Backup-Export-Fehler', err);
            alert(T.alertExportError);
        }
    }

    function mergeObjects(localObj, importedObj, preferImported) {
        const localSafe = isPlainObject(localObj) ? localObj : {};
        const importedSafe = isPlainObject(importedObj) ? importedObj : {};
        return preferImported
            ? { ...localSafe, ...importedSafe }
            : { ...importedSafe, ...localSafe };
    }

    // Orders by updatedAt (legacy fallback: cachedAt); ties keep local. The
    // losing entry feeds the preserve helpers, so newer-but-thinner drops nothing.
    function mergeHistoryEntriesNewestWins(localEntries, importedEntries) {
        const merged = { ...(isPlainObject(localEntries) ? localEntries : {}) };
        const entryTs = e => parseTs(e && (e.updatedAt || e.cachedAt));
        Object.entries(isPlainObject(importedEntries) ? importedEntries : {}).forEach(([key, importedEntry]) => {
            const localEntry = merged[key];
            if (!localEntry) {
                merged[key] = importedEntry;
                return;
            }
            const importedNewer = entryTs(importedEntry) > entryTs(localEntry);
            const winner = { ...(importedNewer ? importedEntry : localEntry) };
            const loser  = importedNewer ? localEntry : importedEntry;
            preservePastData(winner, loser);
            preserveDisruption(winner, loser);
            merged[key] = winner;
        });
        return merged;
    }

    // Only entries frozen by a baseline rotation (≤ the owning side's lastVisit)
    // sync; pending ones stay local — they get re-diffed each run, and a newer
    // remote baseline's frozen log covers their window. clearedAt propagates Clear.
    function mergeChangeLogs(localLog, remoteLog, localLastVisit, remoteLastVisit, clearedAt) {
        const entryTs   = e => parseTs(e && e.detectedAt);
        const localTs   = parseTs(localLastVisit);
        const remoteTs  = parseTs(remoteLastVisit);
        const clearedTs = parseTs(clearedAt);
        const maxTs     = Math.max(localTs, remoteTs);
        const keepLocal  = e => !localTs  || entryTs(e) <= localTs || entryTs(e) > maxTs;
        const keepRemote = e => !remoteTs || entryTs(e) <= remoteTs;
        const seen = new Set();
        const merged = [
            ...(Array.isArray(localLog)  ? localLog  : []).filter(keepLocal),
            ...(Array.isArray(remoteLog) ? remoteLog : []).filter(keepRemote)
        ].filter(e => {
            if (!e || !e.detectedAt || entryTs(e) <= clearedTs) return false;
            const key = `${e.detectedAt}|${e.kind}|${(e.trip && e.trip.uuid) || ''}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
        merged.sort((a, b) => entryTs(a) - entryTs(b));
        if (merged.length > CHANGE_LOG_MAX_ENTRIES) merged.splice(0, merged.length - CHANGE_LOG_MAX_ENTRIES);
        return merged;
    }

    function buildHistoryEntriesFromSnapshot(snapshotObj, cachedAtOverride) {
        if (!isPlainObject(snapshotObj)) return {};
        const entries = {};
        const trips = Object.values(snapshotObj).filter(t =>
            !!t && (
                t.fromReiseketten === true ||
                t.source === 'reisekette' ||
                t.source === 'merged'
            )
        );
        trips.forEach(t => {
            const entry = buildTripHistoryEntry(t, cachedAtOverride);
            if (!entry) return;
            const key = historyEntryPrimaryKey(entry);
            if (!key) return;
            entry.updatedAt = entry.cachedAt;
            entries[key] = entry;
        });
        return entries;
    }

    // Maps legacy export shapes (reisekettenHistory key, bundles predating
    // tripHistory) onto the current bundle fields.
    function normalizeImportedBundle(data) {
        const history = data.tripHistory || data.reisekettenHistory;
        data.tripHistory = isPlainObject(history) && isPlainObject(history.entries)
            ? history
            : { entries: buildHistoryEntriesFromSnapshot(data.snapshot, typeof data.lastVisit === 'string' ? data.lastVisit : null) };
        return data;
    }

    async function importBackupFile(file) {
        try {
            const text = await file.text();
            const data = JSON.parse(text);
            const looksLikeBundle = data && data.format === 'dbmrpp-snapshot-export-v1';
            const hasShape = isPlainObject(data && data.snapshot) && isPlainObject(data && data.settings);
            if (!looksLikeBundle || !hasShape) {
                alert(T.alertImportInvalid);
                return;
            }
            if (!confirm(T.alertImportMergeConfirm)) return;

            applyBundle(mergeBundles(buildSyncBundle(), normalizeImportedBundle(data)));

            // mergeBundles emits only known fields, so syncConfigs never reaches the sync path.
            const creds = data.syncConfigs;
            if (isPlainObject(creds) && (isPlainObject(creds.webdav) || isPlainObject(creds.caldav)) && confirm(T.alertImportCredsConfirm)) {
                try {
                    if (isPlainObject(creds.webdav)) localStorage.setItem(WEBDAV_CONFIG_KEY, JSON.stringify(creds.webdav));
                    if (isPlainObject(creds.caldav)) localStorage.setItem(CALDAV_CONFIG_KEY, JSON.stringify(creds.caldav));
                } catch (_) {}
                // Round-trip through the sanitizing loaders so storage holds the clean shape.
                webdavConfig = loadWebDavConfig(); saveWebDavConfig();
                caldavConfig = loadCalDavConfig(); saveCalDavConfig();
                webdavRemoteCache = { etag: null, text: null }; // parity with manual save — the old server's ETag must not leak
            }

            filterState = { from: '', to: '', days: 0, onlyProblems: false, tags: [] };
            activeView = 'current';
            loadFilterStateIfEnabled();

            alert(T.alertImportSuccess);
            run({ force: true });
        } catch (err) {
            console.error('[DBMRPP] Backup-Import-Fehler', err);
            alert(T.alertImportError);
        }
    }

    // =========================================================
    // WebDAV sync
    // =========================================================
    // Legacy configs hold the sync file's full URL in `url`; split it into folder + file.
    function loadWebDavConfig() {
        try {
            const raw = JSON.parse(localStorage.getItem(WEBDAV_CONFIG_KEY) || '{}');
            const legacyUrl = typeof raw.folder !== 'string' && typeof raw.url === 'string' ? raw.url : '';
            return {
                enabled:  !!raw.enabled,
                folder:   legacyUrl ? legacyUrl.replace(/[^/]*$/, '') : (typeof raw.folder === 'string' ? raw.folder : ''),
                file:     (legacyUrl && legacyUrl.replace(/^.*\//, '')) || (typeof raw.file === 'string' && raw.file) || WEBDAV_SYNC_FILE,
                username: typeof raw.username === 'string' ? raw.username : '',
                password: typeof raw.password === 'string' ? raw.password : ''
            };
        } catch (_) {
            return { enabled: false, folder: '', file: WEBDAV_SYNC_FILE, username: '', password: '' };
        }
    }

    function saveWebDavConfig() {
        try { localStorage.setItem(WEBDAV_CONFIG_KEY, JSON.stringify(webdavConfig)); } catch (_) {}
    }

    function loadWebDavSyncState() {
        try {
            const raw = JSON.parse(localStorage.getItem(WEBDAV_SYNC_STATE_KEY) || '{}');
            return { lastSyncedAt: raw.lastSyncedAt || null, lastError: raw.lastError || null };
        } catch (_) {
            return { lastSyncedAt: null, lastError: null };
        }
    }

    function saveWebDavSyncState() {
        try { localStorage.setItem(WEBDAV_SYNC_STATE_KEY, JSON.stringify(webdavSyncState)); } catch (_) {}
    }

    function webdavReady() {
        return !!(webdavConfig.enabled && webdavConfig.folder);
    }

    function webdavSyncStatusText() {
        if (webdavSyncState.lastError) return T.webDavStatusError(webdavSyncState.lastError);
        if (webdavSyncState.lastSyncedAt) return T.webDavStatusOk(formatDateTime(webdavSyncState.lastSyncedAt));
        return T.webDavStatusNever;
    }

    // text overrides for transient states ("syncing…"); default reflects webdavSyncState
    function reRenderSyncStatus(text) {
        const el = document.getElementById('dbmrpp-webdav-status');
        if (el) el.textContent = text || webdavSyncStatusText();
    }

    function scheduleWebDavSync() {
        if (!webdavReady()) return;
        if (webdavSyncTimer !== null) clearTimeout(webdavSyncTimer);
        webdavSyncTimer = setTimeout(() => { webdavSyncTimer = null; webdavSync(); }, 2000);
    }

    function gmXhr(method, url, headers, body, responseType) {
        return new Promise((resolve, reject) => {
            const req = {
                method, url, headers, timeout: 15000,
                anonymous: true,
                onload:    r => resolve(r),
                onerror:   e => reject(new Error('Network error' + (e && e.error ? ': ' + e.error : ''))),
                ontimeout: () => reject(new Error('Timeout'))
            };
            if (body !== undefined) req.data = body;
            if (responseType) req.responseType = responseType;
            GM_xmlhttpRequest(req);
        });
    }

    function responseEtag(r) {
        const m = /^etag:\s*(.+?)\s*$/im.exec((r && r.responseHeaders) || '');
        // Apache mod_deflate appends -gzip inside the quotes; SabreDAV stores the bare value
        return m ? m[1].replace(/^W\//, '').replace(/-(gzip|br)(?=")/, '') : null;
    }

    // Whole-map stores synced newest-wins on a single timestamp; one row drives
    // buildSyncBundle, mergeBundles and applyBundle alike.
    const SYNCED_MAPS = [
        { field: 'customTagAssignments', tsField: 'customTagAssignmentsUpdatedAt', key: CUSTOM_TAG_ASSIGNMENTS_KEY, tsKey: TAG_ASSIGNMENTS_UPDATED_AT_KEY,
          get: () => customTagAssignments, set: v => { customTagAssignments = v; } },
        { field: 'tripNotes', tsField: 'tripNotesUpdatedAt', key: NOTES_KEY, tsKey: TRIP_NOTES_UPDATED_AT_KEY,
          get: () => tripNotes, set: v => { tripNotes = v; } },
        { field: 'fgrClaims', tsField: 'fgrClaimsUpdatedAt', key: FGR_CLAIMS_KEY, tsKey: FGR_CLAIMS_UPDATED_AT_KEY,
          get: () => fgrClaims, set: v => { fgrClaims = v; } },
        { field: 'rawArchiveDetails', tsField: 'rawArchiveDetailsUpdatedAt', key: RAW_ARCHIVE_DETAILS_KEY, tsKey: RAW_ARCHIVE_DETAILS_UPDATED_AT_KEY,
          get: () => rawArchiveDetails, set: v => { rawArchiveDetails = v; } },
        { field: 'ticketArchive', tsField: 'ticketArchiveUpdatedAt', key: TICKET_ARCHIVE_KEY, tsKey: TICKET_ARCHIVE_UPDATED_AT_KEY,
          get: () => ticketArchive, set: v => { ticketArchive = v; } }
    ];

    function buildSyncBundle() {
        const snapshot = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
        const history  = JSON.parse(localStorage.getItem(REISEKETTEN_HISTORY_KEY) || '{}');
        const bundle = {
            format:     'dbmrpp-snapshot-export-v1',
            exportedAt: new Date().toISOString(),
            snapshot:   isPlainObject(snapshot) ? snapshot : {},
            lastVisit:  localStorage.getItem(LAST_VISIT_KEY),
            settings:   isPlainObject(settings) ? settings : {},
            settingsUpdatedAt: localStorage.getItem(SETTINGS_UPDATED_AT_KEY) || null,
            tripHistory: isPlainObject(history) && isPlainObject(history.entries)
                ? { entries: history.entries }
                : { entries: {} },
            changeLog: loadChangeLog(),
            changeLogClearedAt: localStorage.getItem(CHANGE_LOG_CLEARED_AT_KEY) || null,
            customTagDefs: customTagDefs.slice(),
            customTagDefsUpdatedAt: localStorage.getItem(TAG_DEFS_UPDATED_AT_KEY) || null,
            customTagTombstones: { ...customTagTombstones }
        };
        SYNCED_MAPS.forEach(s => {
            bundle[s.field]   = { ...s.get() };
            bundle[s.tsField] = localStorage.getItem(s.tsKey) || null;
        });
        return bundle;
    }

    function mergeBundles(local, remote) {
        const preferRemoteSnapshot = parseTs(remote.lastVisit) > parseTs(local.lastVisit);
        const preferRemoteSettings = parseTs(remote.settingsUpdatedAt) > parseTs(local.settingsUpdatedAt);

        // bundle shape is { entries } (schemaVersion is storage-internal, and the
        // shape must match buildSyncBundle's for the changed-detection to settle)
        const mergedHistory = {
            entries: normalizeTripHistory({
                entries: mergeHistoryEntriesNewestWins(
                    (local.tripHistory  && local.tripHistory.entries)  || {},
                    (remote.tripHistory && remote.tripHistory.entries) || {}
                )
            }).entries
        };

        // ISO strings compare chronologically
        const mergedClearedAt = [local.changeLogClearedAt, remote.changeLogClearedAt]
            .filter(Boolean).sort().pop() || null;
        const mergedChangeLog = mergeChangeLogs(local.changeLog, remote.changeLog, local.lastVisit, remote.lastVisit, mergedClearedAt);

        const preferRemoteDefs = parseTs(remote.customTagDefsUpdatedAt) > parseTs(local.customTagDefsUpdatedAt);

        // Union of both sides' tombstones — a def missing on one side is otherwise
        // indistinguishable from a new def on the other, so deletions need them to
        // survive the round-trip. Expired ones drop out here on both sides.
        const tombstoneCutoff = Date.now() - TAG_TOMBSTONE_TTL_MS;
        const mergedTombstones = {};
        [local.customTagTombstones, remote.customTagTombstones].forEach(src => {
            if (!isPlainObject(src)) return;
            Object.entries(src).forEach(([id, ts]) => {
                if (typeof ts !== 'string' || parseTs(ts) < tombstoneCutoff) return;
                if (!mergedTombstones[id] || ts > mergedTombstones[id]) mergedTombstones[id] = ts;
            });
        });

        const mergedDefs = (local.customTagDefs || []).filter(d => d && d.id && !mergedTombstones[d.id]);
        const localDefIds = new Map(mergedDefs.map((d, i) => [d.id, i]));
        (remote.customTagDefs || []).forEach(def => {
            if (!def || !def.id || !def.label || mergedTombstones[def.id]) return;
            const idx = localDefIds.get(def.id);
            if (idx === undefined) { mergedDefs.push(def); localDefIds.set(def.id, mergedDefs.length - 1); }
            else if (preferRemoteDefs) mergedDefs[idx] = def;
        });

        const pick = (l, r, preferRemote) => preferRemote ? (r || l) : (l || r);

        const merged = {
            format:     'dbmrpp-snapshot-export-v1',
            exportedAt: new Date().toISOString(),
            // snapshot + lastVisit are written as a pair at rotation; a uuid only
            // on the losing side is a deleted trip, so the newer baseline wins wholesale.
            snapshot:   preferRemoteSnapshot
                ? (isPlainObject(remote.snapshot) ? remote.snapshot : (isPlainObject(local.snapshot) ? local.snapshot : {}))
                : (isPlainObject(local.snapshot) ? local.snapshot : (isPlainObject(remote.snapshot) ? remote.snapshot : {})),
            lastVisit:  pick(local.lastVisit, remote.lastVisit, preferRemoteSnapshot),
            settings:   mergeObjects(local.settings, remote.settings, preferRemoteSettings),
            settingsUpdatedAt: pick(local.settingsUpdatedAt, remote.settingsUpdatedAt, preferRemoteSettings),
            tripHistory: mergedHistory,
            changeLog: mergedChangeLog,
            changeLogClearedAt: mergedClearedAt,
            customTagDefs: mergedDefs,
            customTagDefsUpdatedAt: pick(local.customTagDefsUpdatedAt, remote.customTagDefsUpdatedAt, preferRemoteDefs),
            customTagTombstones: mergedTombstones
        };
        SYNCED_MAPS.forEach(s => {
            const preferRemote = parseTs(remote[s.tsField]) > parseTs(local[s.tsField]);
            merged[s.field]   = mergeObjects(local[s.field], remote[s.field], preferRemote);
            merged[s.tsField] = pick(local[s.tsField], remote[s.tsField], preferRemote);
        });
        Object.keys(merged.customTagAssignments).forEach(uuid => {
            merged.customTagAssignments[uuid] = (Array.isArray(merged.customTagAssignments[uuid]) ? merged.customTagAssignments[uuid] : [])
                .filter(id => !mergedTombstones[id]);
        });
        return merged;
    }

    function applyBundle(bundle) {
        if (!isPlainObject(bundle)) return;
        const store = (key, value, tsKey, tsValue) => {
            try {
                localStorage.setItem(key, JSON.stringify(value));
                if (tsKey && tsValue) localStorage.setItem(tsKey, tsValue);
            } catch (_) {}
        };
        if (isPlainObject(bundle.snapshot)) store(STORAGE_KEY, bundle.snapshot);
        if (typeof bundle.lastVisit === 'string' && bundle.lastVisit) {
            try { localStorage.setItem(LAST_VISIT_KEY, bundle.lastVisit); } catch (_) {}
        }
        if (isPlainObject(bundle.settings)) {
            store(SETTINGS_KEY, bundle.settings, SETTINGS_UPDATED_AT_KEY, bundle.settingsUpdatedAt);
            uiSettings = loadUiSettings();
        }
        if (isPlainObject(bundle.tripHistory) && isPlainObject(bundle.tripHistory.entries)) {
            tripHistory = normalizeTripHistory(bundle.tripHistory);
            store(REISEKETTEN_HISTORY_KEY, tripHistory);
        }
        if (Array.isArray(bundle.changeLog)) saveChangeLog(bundle.changeLog);
        if (bundle.changeLogClearedAt) {
            try { localStorage.setItem(CHANGE_LOG_CLEARED_AT_KEY, bundle.changeLogClearedAt); } catch (_) {}
        }
        if (Array.isArray(bundle.customTagDefs)) {
            customTagDefs = bundle.customTagDefs;
            // not saveCustomTagDefs(): bumping the timestamp here would make local always win
            store(CUSTOM_TAG_DEFS_KEY, customTagDefs, TAG_DEFS_UPDATED_AT_KEY, bundle.customTagDefsUpdatedAt);
        }
        if (isPlainObject(bundle.customTagTombstones)) {
            customTagTombstones = bundle.customTagTombstones;
            store(CUSTOM_TAG_TOMBSTONES_KEY, customTagTombstones);
        }
        SYNCED_MAPS.forEach(s => {
            if (!isPlainObject(bundle[s.field])) return;
            s.set(bundle[s.field]);
            store(s.key, bundle[s.field], s.tsKey, bundle[s.tsField]);
        });
    }

    function webdavAuthHeaders() {
        return { 'Authorization': 'Basic ' + btoa(unescape(encodeURIComponent(webdavConfig.username + ':' + webdavConfig.password))) };
    }

    function webdavFileUrl() {
        return webdavConfig.folder + webdavConfig.file;
    }

    // A PUT below a missing collection: 404 on Nextcloud, 409 per RFC 4918.
    // dirs are created in order (MKCOL on an existing one answers 405), then the PUT is retried once.
    async function webdavPutCreatingDirs(url, headers, body, dirs) {
        const res = await gmXhr('PUT', url, headers, body);
        if (res.status !== 404 && res.status !== 409) return res;
        for (const dir of dirs) {
            const r = await gmXhr('MKCOL', dir, webdavAuthHeaders(), undefined);
            dbLog('webdav: MKCOL ' + dir + ' ' + r.status);
        }
        return gmXhr('PUT', url, headers, body);
    }

    // bundle is null on 404/invalid body; 304 reuses the cached body.
    // Throws on other HTTP errors.
    async function fetchRemoteBundle(headers) {
        const getHeaders = { ...headers };
        if (webdavRemoteCache.etag && webdavRemoteCache.text) getHeaders['If-None-Match'] = webdavRemoteCache.etag;
        const getRes = await gmXhr('GET', webdavFileUrl(), getHeaders, undefined);
        dbLog('webdav: GET ' + getRes.status);
        let text = null;
        let etag = null;
        if (getRes.status === 304) {
            ({ etag, text } = webdavRemoteCache);
        } else if (getRes.status === 200) {
            text = getRes.responseText || null;
            etag = responseEtag(getRes);
            webdavRemoteCache = { etag, text };
        } else if (getRes.status === 404) {
            webdavRemoteCache = { etag: null, text: null };
        } else {
            dbLog('webdav: GET resp-hdrs: ' + (getRes.responseHeaders || '(none)').replace(/\r?\n/g, ' | '));
            throw new Error(`HTTP ${getRes.status}`);
        }
        let bundle = null;
        if (text) {
            try {
                const parsed = JSON.parse(text);
                if (parsed && parsed.format === 'dbmrpp-snapshot-export-v1') bundle = parsed;
            } catch (_) {}
        }
        return { bundle, etag, missing: getRes.status === 404 };
    }

    // GET-merge-apply shared by pull-merge and full sync. Applies before any
    // PUT, so a failed upload still leaves the pulled data local. changed
    // compares everything but exportedAt — false means local storage untouched.
    function mergeRemoteBundle(remoteBundle) {
        const local = buildSyncBundle();
        if (!remoteBundle) return { merged: local, body: JSON.stringify(local), changed: false };
        const merged = mergeBundles(local, remoteBundle);
        const body = JSON.stringify(merged);
        const changed = body !== JSON.stringify({ ...local, exportedAt: merged.exportedAt });
        if (changed) applyBundle(merged);
        return { merged, body, changed };
    }

    // Pull-before-upsert: remote entries must be local before run() commits
    // live data. Best effort, no PUT — the scheduled full sync pushes.
    async function webdavPullMerge() {
        if (!webdavReady()) return;
        try {
            const { bundle } = await fetchRemoteBundle(webdavAuthHeaders());
            const changed = !!bundle && mergeRemoteBundle(bundle).changed;
            dbLog('webdav: pull-merge done (remote=' + !!bundle + ', changed=' + changed + ')');
            return true;
        } catch (err) {
            dbLog('webdav: pull-merge error ' + (err.message || err));
        }
    }

    async function webdavSync() {
        if (!webdavReady()) return;
        // re-schedule instead of racing an in-flight GET/merge/PUT cycle
        if (webdavSyncInProgress) { scheduleWebDavSync(); return; }
        webdavSyncInProgress = true;
        const headers = webdavAuthHeaders();
        reRenderSyncStatus(T.webDavStatusSyncing);
        dbLog('webdav: sync start → ' + webdavFileUrl());

        let pulledChanges = false;
        try {
            // one retry: 412 means another device PUT between our GET and PUT
            for (let attempt = 0; ; attempt++) {
                const { bundle: remoteBundle, etag, missing } = await fetchRemoteBundle(headers);
                const { merged, body, changed } = mergeRemoteBundle(remoteBundle);
                pulledChanges = pulledChanges || changed;
                dbLog('webdav: merged (remote=' + !!remoteBundle + ', changed=' + changed + ')');

                if (remoteBundle && body === JSON.stringify({ ...remoteBundle, exportedAt: merged.exportedAt })) {
                    dbLog('webdav: unchanged, PUT skipped');
                    break;
                }
                const putHeaders = { ...headers, 'Content-Type': 'application/json' };
                if (etag) putHeaders['If-Match'] = etag;
                else if (missing) putHeaders['If-None-Match'] = '*';
                const putRes = await webdavPutCreatingDirs(webdavFileUrl(), putHeaders, body, [webdavConfig.folder]);
                dbLog('webdav: PUT ' + putRes.status);
                if (putRes.status === 412 && attempt === 0) {
                    webdavRemoteCache = { etag: null, text: null };
                    continue;
                }
                if (putRes.status < 200 || putRes.status >= 300) {
                    dbLog('webdav: PUT resp-hdrs: ' + (putRes.responseHeaders || '(none)').replace(/\r?\n/g, ' | '));
                    dbLog('webdav: PUT resp-body: ' + (putRes.responseText || '(empty)').slice(0, 400));
                    throw new Error(`HTTP ${putRes.status}`);
                }
                const putEtag = responseEtag(putRes);
                webdavRemoteCache = putEtag ? { etag: putEtag, text: body } : { etag: null, text: null };
                break;
            }

            webdavSyncState = { lastSyncedAt: new Date().toISOString(), lastError: null };
            dbLog('webdav: sync done');
        } catch (err) {
            dbLog('webdav: sync error ' + (err.message || err));
            webdavSyncState = { ...webdavSyncState, lastError: err.message || String(err) };
            console.error('[DBMRPP] WebDAV sync error:', err);
        } finally {
            webdavSyncInProgress = false;
            saveWebDavSyncState();
            reRenderSyncStatus();
            // full re-render only when the merge pulled remote data in; a
            // push-only sync must not rebuild the DOM mid-interaction
            if (pulledChanges) { pastTrips = null; reRender(); }
        }
    }

    // =========================================================
    // Raw API archive (WebDAV, raw/ in the sync folder)
    // =========================================================
    // One file per endpoint+id, overwritten only when the payload hash changes.
    // Hashes live in raw/index.json on the server, not in the sync bundle.
    const RAW_INDEX_PATH = 'raw/index.json';
    const RAW_DETAIL_KINDS = ['reiseketten', 'auftrag'];

    function rawArchiveReady() {
        return uiSettings.archiveRawApi && webdavReady();
    }

    function rawArchivePath(kind, id) {
        return `raw/${kind}/${encodeURIComponent(id)}.json`;
    }

    async function hashText(text) {
        const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
        return Array.from(new Uint8Array(buf).slice(0, 8), b => b.toString(16).padStart(2, '0')).join('');
    }

    // force: manual upload; bypasses the incidental switch and the unchanged-hash skip.
    async function archiveRaw(kind, id, url, data, { force = false } = {}) {
        if (!rawArchiveReady() || !id || !data) return;
        if (!force && !uiSettings.archiveRawIncidental) return;
        const path = rawArchivePath(kind, id);
        const at = new Date().toISOString();
        const h = await hashText(JSON.stringify(data));
        const queued = rawArchiveQueue.get(path);
        rawArchiveQueue.set(path, { kind, id, url, data, h, at, force: force || !!(queued && queued.force) });
        if (rawArchiveTimer !== null) clearTimeout(rawArchiveTimer);
        rawArchiveTimer = setTimeout(() => { rawArchiveTimer = null; drainRawArchive(); }, 2000);
    }

    function archiveBulkItems() {
        if (!rawArchiveReady() || !uiSettings.archiveRawIncidental) return;
        rawReisekettenMap.forEach((item, uuid) => archiveRaw('reiseketten-list', uuid, ENDPOINT_PATH, item));
        (auftraegeCache || []).forEach(a => archiveRaw('auftrag-list', a.auftragsnummer, AUFTRAG_PATH, a));
    }

    // index.json: path → { h: payload hash, t: fetchedAt }
    async function loadRawIndex(base) {
        const res = await gmXhr('GET', base + RAW_INDEX_PATH, webdavAuthHeaders(), undefined);
        dbLog('raw-archive: index GET ' + res.status);
        if (res.status === 404) return { etag: null, files: {} };
        if (res.status !== 200) throw new Error(`index HTTP ${res.status}`);
        const parsed = JSON.parse(res.responseText || '{}');
        return { etag: responseEtag(res), files: isPlainObject(parsed) ? parsed : {} };
    }

    // One retry: 412 means another device wrote the index since our GET.
    async function saveRawIndex(base, updates) {
        for (let attempt = 0; ; attempt++) {
            const files = { ...rawIndex.files, ...updates };
            const headers = { ...webdavAuthHeaders(), 'Content-Type': 'application/json' };
            if (rawIndex.etag) headers['If-Match'] = rawIndex.etag;
            else headers['If-None-Match'] = '*';
            const res = await webdavPutCreatingDirs(base + RAW_INDEX_PATH, headers, JSON.stringify(files), [base, base + 'raw/']);
            dbLog('raw-archive: index PUT ' + res.status);
            if (res.status === 412 && attempt === 0) { rawIndex = await loadRawIndex(base); continue; }
            if (res.status < 200 || res.status >= 300) throw new Error(`index HTTP ${res.status}`);
            rawIndex = { etag: responseEtag(res), files };
            return;
        }
    }

    // Joins an in-flight drain; its loop picks up entries queued meanwhile.
    function drainRawArchive() {
        if (!rawArchiveDrain) rawArchiveDrain = drainRawArchiveQueue().finally(() => { rawArchiveDrain = null; });
        return rawArchiveDrain;
    }

    // Resolves to the paths whose upload failed.
    async function drainRawArchiveQueue() {
        const failed = [];
        if (!rawArchiveReady()) { rawArchiveQueue.clear(); return failed; }
        const base = webdavConfig.folder;
        if (!rawIndex) {
            try {
                rawIndex = await loadRawIndex(base);
            } catch (err) {
                dbLog('raw-archive: ' + (err.message || err));
                failed.push(...rawArchiveQueue.keys());
                rawArchiveQueue.clear();
                return failed;
            }
        }
        const putHeaders = { ...webdavAuthHeaders(), 'Content-Type': 'application/json' };
        const updates = {};
        let detailsChanged = false;
        while (rawArchiveQueue.size) {
            const [path, entry] = rawArchiveQueue.entries().next().value;
            rawArchiveQueue.delete(path);
            const known = updates[path] || rawIndex.files[path];
            if (!entry.force && known && known.h === entry.h) continue;
            const body = JSON.stringify({ fetchedAt: entry.at, url: entry.url, data: entry.data }, null, 2);
            try {
                const dirs = [base, base + 'raw/', base + path.slice(0, path.lastIndexOf('/') + 1)];
                const res = await webdavPutCreatingDirs(base + path, putHeaders, body, dirs);
                if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
                updates[path] = { h: entry.h, t: entry.at };
                if (RAW_DETAIL_KINDS.includes(entry.kind)) {
                    rawArchiveDetails[`${entry.kind}/${entry.id}`] = entry.at;
                    detailsChanged = true;
                }
            } catch (err) {
                dbLog('raw-archive: PUT ' + path + ' failed ' + (err.message || err));
                failed.push(path);
            }
        }
        const stored = Object.keys(updates).length;
        if (stored) {
            dbLog('raw-archive: stored ' + stored + ' file(s)');
            try { await saveRawIndex(base, updates); } catch (err) { dbLog('raw-archive: ' + (err.message || err)); }
        }
        if (detailsChanged) {
            saveRawArchiveDetails();
            refreshRawArchiveButtons();
            scheduleWebDavSync();
        }
        return failed;
    }

    // History retains the IDs of archived details after the live trip disappears.
    function rawArchiveDetailKeys(rk, ao) {
        return [rk && `reiseketten/${rk}`, ao && `auftrag/${ao}`].filter(Boolean);
    }

    function rawArchiveBtnState(rk, ao, cached = false) {
        const keys = rawArchiveDetailKeys(rk, ao);
        const stored = keys.filter(k => rawArchiveDetails[k]);
        const cls = !stored.length ? '' : stored.length === keys.length ? ' dbmrpp-raw-archive-full' : ' dbmrpp-raw-archive-partial';
        const lines = keys.map(k => `${k}: ${rawArchiveDetails[k] ? formatDateTime(rawArchiveDetails[k]) : '—'}`);
        return { cls, title: [cached ? T.rawArchiveCachedTt : T.rawArchiveTt, ...lines].join('\n') };
    }

    function refreshRawArchiveButtons() {
        document.querySelectorAll('.dbmrpp-raw-archive-btn').forEach(btn => {
            const { cls, title } = rawArchiveBtnState(btn.dataset.rk, btn.dataset.ao);
            btn.classList.remove('dbmrpp-raw-archive-full', 'dbmrpp-raw-archive-partial');
            if (cls) btn.classList.add(cls.trim());
            btn.title = title;
        });
    }

    async function storeTripRawArchive(trip) {
        const rk = trip.fromReiseketten ? trip.uuid : null;
        const ao = trip.auftragsnummer || null;
        const jobs = [];
        if (rk) {
            jobs.push(fetchDetail(rk).then(d => archiveRaw('reiseketten', rk, `${ENDPOINT_PATH}/${encodeURIComponent(rk)}`, d, { force: true })));
            jobs.push(archiveRaw('reiseketten-list', rk, ENDPOINT_PATH, rawReisekettenMap.get(rk), { force: true }));
        }
        if (ao) {
            jobs.push(fetchAuftragDetail(ao).then(d => archiveRaw('auftrag', ao, `${AUFTRAG_DETAIL_PATH}/${encodeURIComponent(ao)}`, d, { force: true })));
            jobs.push(archiveRaw('auftrag-list', ao, AUFTRAG_PATH, (auftraegeCache || []).find(a => a.auftragsnummer === ao), { force: true }));
        }
        const results = await Promise.allSettled(jobs);
        const failedPaths = await drainRawArchive();
        const rejected = results.find(r => r.status === 'rejected');
        if (rejected) throw rejected.reason;
        const detailPaths = [rk && rawArchivePath('reiseketten', rk), ao && rawArchivePath('auftrag', ao)];
        if (detailPaths.some(p => p && failedPaths.includes(p))) throw new Error('upload failed');
    }

    // =========================================================
    // CalDAV push
    // =========================================================
    function loadCalDavConfig() {
        try {
            const raw = JSON.parse(localStorage.getItem(CALDAV_CONFIG_KEY) || '{}');
            return {
                enabled:             !!raw.enabled,
                url:                 typeof raw.url      === 'string' ? raw.url      : '',
                username:            typeof raw.username === 'string' ? raw.username : '',
                password:            typeof raw.password === 'string' ? raw.password : '',
                includePastTrips:       raw.includePastTrips !== false,
                includeCachedTrips:     !!raw.includeCachedTrips,
                includeLeistungTickets: !!raw.includeLeistungTickets
            };
        } catch (_) {
            return { enabled: false, url: '', username: '', password: '', includePastTrips: true, includeCachedTrips: false, includeLeistungTickets: false };
        }
    }

    function saveCalDavConfig() {
        try { localStorage.setItem(CALDAV_CONFIG_KEY, JSON.stringify(caldavConfig)); } catch (_) {}
    }

    function loadCalDavSyncState() {
        try {
            const raw = JSON.parse(localStorage.getItem(CALDAV_SYNC_STATE_KEY) || '{}');
            return {
                lastSyncedAt:       raw.lastSyncedAt || null,
                lastError:          raw.lastError    || null,
                pushedFingerprints: isPlainObject(raw.pushedFingerprints) ? raw.pushedFingerprints : {}
            };
        } catch (_) {
            return { lastSyncedAt: null, lastError: null, pushedFingerprints: {} };
        }
    }

    function saveCalDavSyncState() {
        try { localStorage.setItem(CALDAV_SYNC_STATE_KEY, JSON.stringify(caldavSyncState)); } catch (_) {}
    }

    function calDavSyncStatusText() {
        if (caldavSyncState.lastError) return T.calDavStatusError(caldavSyncState.lastError);
        if (caldavSyncState.lastSyncedAt) return T.calDavStatusOk(formatDateTime(caldavSyncState.lastSyncedAt));
        return T.calDavStatusNever;
    }

    function reRenderCalDavStatus() {
        const el = document.getElementById('dbmrpp-caldav-status');
        if (el) el.textContent = calDavSyncStatusText();
    }

    function scheduleCalDavSync() {
        if (!caldavConfig.enabled || !caldavConfig.url) return;
        if (caldavSyncTimer !== null) clearTimeout(caldavSyncTimer);
        caldavSyncTimer = setTimeout(() => { caldavSyncTimer = null; caldavSync(); }, 2000);
    }

    function caldavBerlinDate(iso) {
        const dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' })
            .format(new Date(iso));
        // dateStr is YYYY-MM-DD; add one day via noon-UTC trick to avoid DST edge cases
        const next = new Date(dateStr + 'T12:00:00Z');
        next.setUTCDate(next.getUTCDate() + 1);
        const nextStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' })
            .format(next);
        return { start: dateStr.replace(/-/g, ''), end: nextStr.replace(/-/g, '') };
    }

    function buildCalDavEventIcs(t) {
        const dtstamp = new Date().toISOString().replace(/[-:.]/g, '').slice(0, 15) + 'Z';
        const uid = caldavEventUid(t);

        let vevent;
        if (t.isLeistungTicket) {
            const { start, end } = caldavBerlinDate(t.departure);
            const descParts = [];
            if (tripNotes[t.uuid])  descParts.push(tripNotes[t.uuid]);
            if (t.auftragsnummer) descParts.push(T.icsDescOrder(t.auftragsnummer));
            if (t.auftragsnummer || t.uuid) descParts.push(T.icsDescLink(buildDetailUrl(t)));
            vevent = [
                'BEGIN:VEVENT',
                `UID:${uid}`,
                `DTSTAMP:${dtstamp}`,
                `DTSTART;VALUE=DATE:${start}`,
                `DTEND;VALUE=DATE:${end}`,
                `SUMMARY:${icsEscape(t.leistungsname || 'Ticket')}`,
                descParts.length ? `DESCRIPTION:${icsEscape(descParts.join('\n'))}` : '',
                'END:VEVENT'
            ].filter(Boolean).map(icsFold).join('\r\n');
        } else {
        const dtstart = formatIcsDt(t.departure);
        const dtend = t.arrival
            ? formatIcsDt(t.arrival)
            : formatIcsDt(new Date(new Date(t.departure).getTime() + 3600000).toISOString().slice(0, 19));
        const descParts = [];
        if (tripNotes[t.uuid])  descParts.push(tripNotes[t.uuid]);
        if (t.leistungsname)  descParts.push(t.leistungsname);
        if (t.zuege)          descParts.push(T.icsDescTrains(t.zuege));
        if (t.auftragsnummer) descParts.push(T.icsDescOrder(t.auftragsnummer));
        if (t.seats)          descParts.push(T.icsDescSeat(t.seats));
        if (t.zugbindung === 'AUFGEHOBEN') descParts.push(T.icsDescZugbindung);
        if (t.auftragsnummer || t.uuid) descParts.push(T.icsDescLink(buildDetailUrl(t)));
        vevent = [
            'BEGIN:VEVENT',
            `UID:${uid}`,
            `DTSTAMP:${dtstamp}`,
            `DTSTART;TZID=Europe/Berlin:${dtstart}`,
            `DTEND;TZID=Europe/Berlin:${dtend}`,
            `SUMMARY:${icsEscape(`${t.from || '?'} → ${t.to || '?'}`)}`,
            descParts.length ? `DESCRIPTION:${icsEscape(descParts.join('\n'))}` : '',
            t.from ? `LOCATION:${icsEscape(t.from)}` : '',
            'END:VEVENT'
        ].filter(Boolean).map(icsFold).join('\r\n');
        }
        const needsTz = !t.isLeistungTicket;
        return [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            `PRODID:-//DB Meine Reisen++//${IS_INT ? 'EN' : 'DE'}`,
            'CALSCALE:GREGORIAN',
            needsTz ? [
                'BEGIN:VTIMEZONE',
                'TZID:Europe/Berlin',
                'BEGIN:STANDARD',
                'TZOFFSETFROM:+0200',
                'TZOFFSETTO:+0100',
                'TZNAME:CET',
                'DTSTART:19701025T030000',
                'RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10',
                'END:STANDARD',
                'BEGIN:DAYLIGHT',
                'TZOFFSETFROM:+0100',
                'TZOFFSETTO:+0200',
                'TZNAME:CEST',
                'DTSTART:19700329T020000',
                'RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3',
                'END:DAYLIGHT',
                'END:VTIMEZONE'
            ].join('\r\n') : null,
            vevent,
            'END:VCALENDAR'
        ].filter(Boolean).join('\r\n');
    }

    function caldavEventUid(t) {
        return (t.typ === 'AUFTRAG' && t.kundenwunschId)
            ? `${t.kundenwunschId}@db-meine-reisen-plus-plus`
            : `${t.uuid}@db-meine-reisen-plus-plus`;
    }

    function caldavEventFilename(t) {
        return caldavEventUid(t).replace(/[^a-zA-Z0-9@._-]/g, '_') + '.ics';
    }

    function caldavTripFingerprint(t) {
        if (t.isLeistungTicket) {
            return JSON.stringify({ dep: t.departure, name: t.leistungsname, order: t.auftragsnummer });
        }
        return JSON.stringify({
            dep: t.departure, arr: t.arrival, from: t.from, to: t.to,
            zuege: t.zuege, seats: t.seats, leistungsname: t.leistungsname,
            auftragsnummer: t.auftragsnummer, zugbindung: t.zugbindung
        });
    }

    function caldavAuthHeader() {
        return 'Basic ' + btoa(unescape(encodeURIComponent(caldavConfig.username + ':' + caldavConfig.password)));
    }

    const DAV_NS = 'DAV:', CALDAV_NS = 'urn:ietf:params:xml:ns:caldav';

    function caldavPropfind(url, depth, props) {
        return gmXhr('PROPFIND', url, {
            'Authorization': caldavAuthHeader(),
            'Depth': String(depth),
            'Content-Type': 'application/xml; charset=utf-8'
        }, '<?xml version="1.0" encoding="UTF-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop>' + props + '</d:prop></d:propfind>');
    }

    function caldavParseMultistatus(res) {
        if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
        const doc = new DOMParser().parseFromString(res.responseText, 'application/xml');
        if (doc.getElementsByTagName('parsererror').length) throw new Error('Bad XML response');
        return doc;
    }

    function caldavHrefIn(doc, ns, tag) {
        const el = doc.getElementsByTagNameNS(ns, tag)[0];
        const href = el && el.getElementsByTagNameNS(DAV_NS, 'href')[0];
        return href ? href.textContent.trim() : null;
    }

    // RFC 6764/4791 discovery: current-user-principal → calendar-home-set → VEVENT collections.
    // Hrefs may be relative or absolute; each step resolves against finalUrl since
    // servers (iCloud) redirect to per-user hosts.
    async function caldavDiscoverCalendars() {
        let url = caldavConfig.url.trim();
        if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
        let res = await caldavPropfind(url, 0, '<d:current-user-principal/>');
        if (res.status === 404 || res.status === 405) {
            res = await caldavPropfind(new URL('/.well-known/caldav', url).href, 0, '<d:current-user-principal/>');
        }
        let base = res.finalUrl || url;
        const principal = caldavHrefIn(caldavParseMultistatus(res), DAV_NS, 'current-user-principal');
        if (!principal) throw new Error('no principal');
        const principalUrl = new URL(principal, base).href;
        res = await caldavPropfind(principalUrl, 0, '<c:calendar-home-set/>');
        base = res.finalUrl || principalUrl;
        const home = caldavHrefIn(caldavParseMultistatus(res), CALDAV_NS, 'calendar-home-set');
        if (!home) throw new Error('no calendar home');
        const homeUrl = new URL(home, base).href;
        res = await caldavPropfind(homeUrl, 1, '<d:displayname/><d:resourcetype/><c:supported-calendar-component-set/>');
        const doc = caldavParseMultistatus(res);
        base = res.finalUrl || homeUrl;
        const cals = [];
        for (const r of doc.getElementsByTagNameNS(DAV_NS, 'response')) {
            const hrefEl = r.getElementsByTagNameNS(DAV_NS, 'href')[0];
            const rtype  = r.getElementsByTagNameNS(DAV_NS, 'resourcetype')[0];
            if (!hrefEl || !rtype || !rtype.getElementsByTagNameNS(CALDAV_NS, 'calendar').length) continue;
            const comps = [...r.getElementsByTagNameNS(CALDAV_NS, 'comp')];
            if (comps.length && !comps.some(c => c.getAttribute('name') === 'VEVENT')) continue;
            const href = hrefEl.textContent.trim();
            const nameEl = r.getElementsByTagNameNS(DAV_NS, 'displayname')[0];
            cals.push({
                url: new URL(href, base).href,
                name: (nameEl && nameEl.textContent.trim()) || decodeURIComponent(href.replace(/\/+$/, '').split('/').pop() || href)
            });
        }
        return cals;
    }

    async function caldavSync() {
        if (!caldavConfig.enabled || !caldavConfig.url) return;
        const trips = lastRenderArgs ? lastRenderArgs.trips : [];
        if (!trips.length) return;

        const headers = { 'Authorization': caldavAuthHeader() };
        const baseUrl = caldavConfig.url.endsWith('/') ? caldavConfig.url : caldavConfig.url + '/';

        const statusEl = document.getElementById('dbmrpp-caldav-status');
        if (statusEl) statusEl.textContent = T.calDavStatusSyncing;
        dbLog('caldav: push start → ' + baseUrl);

        let pushed = 0, failed = 0;
        try {
            const currentUids = new Set(trips.map(caldavEventUid));
            const pastTripsAll = (caldavConfig.includePastTrips && auftraegeCache)
                ? buildPastTrips(auftraegeCache, caldavConfig.includeCachedTrips)
                : [];
            const pastNew = pastTripsAll.filter(t => !currentUids.has(caldavEventUid(t)));
            const pushable = [...trips, ...pastNew].filter(t => {
                if (!t.departure || t.isVerbundticket) return false;
                if (t.storniertStatus === 'STORNIERT') return false;
                if (t.isLeistungTicket) return !!caldavConfig.includeLeistungTickets;
                return true;
            });

            const fingerprints = isPlainObject(caldavSyncState.pushedFingerprints)
                ? { ...caldavSyncState.pushedFingerprints }
                : {};
            let skipped = 0;
            for (const t of pushable) {
                const uid = caldavEventUid(t);
                const fp  = caldavTripFingerprint(t);
                if (fingerprints[uid] === fp) { skipped++; continue; }
                const filename = caldavEventFilename(t);
                const icsContent = buildCalDavEventIcs(t);
                try {
                    const putRes = await gmXhr('PUT', baseUrl + filename,
                        { ...headers, 'Content-Type': 'text/calendar; charset=utf-8' },
                        icsContent
                    );
                    dbLog('caldav: PUT ' + putRes.status + ' ' + filename);
                    if (putRes.status >= 200 && putRes.status < 300) {
                        fingerprints[uid] = fp;
                        pushed++;
                    } else {
                        dbLog('caldav: PUT err: ' + (putRes.responseText || '').slice(0, 300));
                        failed++;
                    }
                } catch (e) {
                    dbLog('caldav: PUT error ' + e.message);
                    failed++;
                }
            }
            caldavSyncState = {
                lastSyncedAt:       new Date().toISOString(),
                lastError:          failed > 0 ? `${failed} event(s) failed` : null,
                pushedFingerprints: fingerprints
            };
            saveCalDavSyncState();
            reRenderCalDavStatus();
            dbLog(`caldav: push done (${pushed} pushed, ${skipped} skipped, ${failed} failed)`);
        } catch (err) {
            dbLog('caldav: push error ' + (err.message || err));
            caldavSyncState = { ...caldavSyncState, lastError: err.message || String(err) };
            saveCalDavSyncState();
            reRenderCalDavStatus();
            console.error('[DBMRPP] CalDAV push error:', err);
        }
    }

    // =========================================================
    // 17) UI — FAB toggle + styles
    // =========================================================
    function showPanel() {
        dbLog('panel: open');
        panelVisible = true;
        let root = document.getElementById('dbmrpp-root');
        if (!root) {
            if (lastRenderArgs) {
                reRender(); // recreates root; renderUI will respect panelVisible
            } else if (!renderStaleFromCache('panel: open from cache')) {
                // No in-memory render and no cache — show a stub; renderUI replaces it when ready
                injectStyles();
                root = document.createElement('div');
                root.id = 'dbmrpp-root';
                root.innerHTML = `<h2><span class="dbmrpp-title-wrap"><span class="dbmrpp-title-text">${esc(TITLE_BASE)}${dbLogoSvg('dbmrpp-title-icon')}</span><a href="${CHANGELOG_URL}" target="_blank" rel="noopener noreferrer" class="dbmrpp-version-link" title="${esc(T.ttReleaseLog)}">v${esc(SCRIPT_VERSION)}</a></span><span class="dbmrpp-header-actions"><span class="dbmrpp-stale-hint">${esc(T.panelLoading)}</span><button type="button">${icon('close')}</button></span></h2>`;
                document.body.appendChild(root);
                const stubClose = root.querySelector('button');
                if (stubClose) stubClose.addEventListener('click', hidePanel);
            }
        } else {
            root.style.display = '';
        }
        // Off-target the panel opens on cached/stale data; refresh in place unless fresh
        // in-memory data is already showing. On-target the on-load run() owns this.
        if (!isTargetPath() && bearerToken && !runInProgress && (dataIsStale || !lastRenderArgs)) {
            dbLog('panel: off-target refresh');
            run({ force: true }).catch(err => dbLog('off-target refresh error: ' + err.message));
        }
        const fab = document.getElementById('dbmrpp-fab');
        if (fab) fab.classList.add('active');
    }

    function hidePanel() {
        dbLog('panel: close');
        panelVisible = false;
        const root = document.getElementById('dbmrpp-root');
        if (root) root.style.display = 'none';
        const fab = document.getElementById('dbmrpp-fab');
        if (fab) fab.classList.remove('active');
    }

    // openOnLoad arms panelVisible before any panel exists — open requires a root
    function togglePanel() { if (panelVisible && document.getElementById('dbmrpp-root')) hidePanel(); else showPanel(); }

    // Shared logo glyph (white paths, transparent bg); `cls` selects CSS sizing —
    // `.dbmrpp-fab-icon` for the FAB, `.dbmrpp-title-icon` for the panel header.
    function dbLogoSvg(cls) {
        return `<svg class="${cls}" aria-hidden="true" viewBox="26 183 355 160" fill="#fff">`
            + '<path d="M274 248l-3 30h60c0 0 55 1 49-9c-5-7-29-20-39-21z"/>'
            + '<rect x="-80" y="-12" width="160" height="30" transform="matrix(1,0,-0.364,1,113,260)"/>'
            + '<rect x="-12" y="-80" width="30" height="160" transform="matrix(1,0,-0.364,1,114,263)"/>'
            + '<rect x="-54" y="-12" width="108" height="30" transform="matrix(1,0,-0.364,1,262,260)"/>'
            + '<rect x="-12" y="-80" width="30" height="160" transform="matrix(1,0,-0.364,1,285,263)"/>'
            + '</svg>';
    }

    // UI icons: path data from Lucide (https://lucide.dev), ISC License, Copyright (c) 2020-present Lucide Contributors.
    // Inner markup of their 24×24 stroke icons.
    const ICONS = {
        history:  '<path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
        refresh:  '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
        loading:  '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>',
        check:    '<path d="M20 6 9 17l-5-5"/>',
        close:    '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
        settings: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
        share:    '<path d="M12 2v13"/><path d="m16 6-4-4-4 4"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>',
        trash:    '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
        compass:  '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/>',
        warning:  '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
        calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
        receipt:  '<path d="M13 16H8"/><path d="M14 8H8"/><path d="M16 12H8"/><path d="M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z"/>',
        route:    '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
        pencil:   '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
        tag:      '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
        printer:  '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
        train:    '<path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1"/><path d="m15 15 1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/>',
        seat:     '<path d="M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3"/><path d="M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M5 18v2"/><path d="M19 18v2"/>',
        ticket:   '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
        ticketX:  '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="m9.5 14.5 5-5"/><path d="m9.5 9.5 5 5"/>',
        bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
        repeat:   '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
        bell:     '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
        bellOff:  '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M17 17H4a1 1 0 0 1-.74-1.673C4.59 13.956 6 12.499 6 8a6 6 0 0 1 .258-1.742"/><path d="m2 2 20 20"/><path d="M8.668 3.01A6 6 0 0 1 18 8c0 2.687.77 4.653 1.707 6.05"/>',
        link:     '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
        unlink:   '<path d="m18.84 12.25 1.72-1.71h-.02a5.004 5.004 0 0 0-.12-7.07 5.006 5.006 0 0 0-6.95 0l-1.72 1.71"/><path d="m5.17 11.75-1.71 1.71a5.004 5.004 0 0 0 .12 7.07 5.006 5.006 0 0 0 6.95 0l1.71-1.71"/><path d="m8 2 .5 2"/><path d="M2 8l2 .5"/><path d="m16 22-.5-2"/><path d="M22 16l-2-.5"/>',
        link2Off: '<path d="M9 17H7A5 5 0 0 1 7 7"/><path d="M15 7h2a5 5 0 0 1 4 8"/><line x1="8" x2="12" y1="12" y2="12"/><line x1="2" x2="22" y1="2" y2="22"/>',
        fileBracesCorner: '<path d="M14 22h4a2 2 0 0 0 2-2V8a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 14 2H6a2 2 0 0 0-2 2v6"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M5 14a1 1 0 0 0-1 1v2a1 1 0 0 1-1 1 1 1 0 0 1 1 1v2a1 1 0 0 0 1 1"/><path d="M9 22a1 1 0 0 0 1-1v-2a1 1 0 0 1 1-1 1 1 0 0 1-1-1v-2a1 1 0 0 0-1-1"/>',
        archive:  '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
        scale:    '<path d="M12 3v18"/><path d="m19 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1"/><path d="m5 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M7 21h10"/>',
        info:     '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'
    };

    function icon(name, cls) {
        return `<svg class="dbmrpp-icon${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    }

    function injectFab() {
        // rememberToken() can fire this at document-start, before body exists. Defer
        // instead of throwing — off-target nothing else re-injects the FAB.
        if (!document.body) {
            new MutationObserver((_, obs) => {
                if (document.body) { obs.disconnect(); injectFab(); }
            }).observe(document.documentElement, { childList: true });
            return;
        }
        if (document.getElementById('dbmrpp-fab')) return;
        injectStyles();
        const fab = document.createElement('button');
        fab.id = 'dbmrpp-fab';
        fab.type = 'button';
        fab.title = T.title;
        // white glyphs from icon.svg; button background supplies the DB red
        fab.innerHTML = dbLogoSvg('dbmrpp-fab-icon');
        fab.addEventListener('click', (ev) => {
            dbLog('FAB click');
            ev.preventDefault();
            ev.stopPropagation();
            togglePanel();
        });
        ['touchstart', 'touchend', 'touchcancel', 'pointerdown', 'pointerup'].forEach(type => {
            fab.addEventListener(type, ev => ev.stopPropagation(), { passive: true });
        });
        document.body.appendChild(fab);
    }

    function injectStyles() {
        if (document.getElementById('dbmrpp-styles')) return;
        const s = document.createElement('style');
        s.id = 'dbmrpp-styles';
                s.textContent = `
                    :root {
                        --dbmrpp-accent: #ec0016;
                        --dbmrpp-accent-hover: #c4000f;
                        --dbmrpp-accent-active: #880010;
                        --dbmrpp-text: #222;
                        --dbmrpp-text-muted: #666;
                        --dbmrpp-text-soft: #555;
                        --dbmrpp-text-faint: #888;
                        --dbmrpp-border: #ccc;
                        --dbmrpp-navy: #1a3a8a;
                        --dbmrpp-blue: #4a7cdc;
                        --dbmrpp-divider: #eee;
                        --dbmrpp-ok-text: #265c26;
                        --dbmrpp-warn-bg: #ffe9b3;
                        --dbmrpp-warn-text: #8a5a00;
                        --dbmrpp-info-bg: #dde8ff;
                        --dbmrpp-surface: #f0f3f5; /* bahn.de page background tone: cards, filter/settings bars */
                        /* type scale — the only font sizes in the panel */
                        --dbmrpp-fs-lg:  14px;  /* panel title */
                        --dbmrpp-fs-md:  13px;  /* trip content, h3 */
                        --dbmrpp-fs-sm:  12px;  /* controls, buttons, inputs */
                        --dbmrpp-fs-xs:  11px;  /* meta, notes, statuses */
                        --dbmrpp-fs-xxs: 10px;  /* chips, badges, markers */
                        /* one height for the title line and the header buttons — keeps them exactly flush */
                        --dbmrpp-header-h: calc(var(--dbmrpp-fs-lg) + 6px);
                    }

                    #dbmrpp-fab {
                        position: fixed;
                        bottom: 24px;
                        right: 24px;
                        width: 88px;
                        height: 52px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        border: none;
                        border-radius: 12px;
                        background: var(--dbmrpp-accent);
                        color: #fff;
                        cursor: pointer;
                        box-shadow: 0 2px 10px rgba(0,0,0,.3);
                        z-index: 99998;
                        transition: background .15s, transform .15s;
                    }

                    #dbmrpp-fab:hover { background: var(--dbmrpp-accent-hover); transform: scale(1.08); }
                    #dbmrpp-fab.active { background: var(--dbmrpp-accent-active); }
                    .dbmrpp-fab-icon { height: 30px; width: auto; display: block; }

                    #dbmrpp-print-btn {
                        position: fixed;
                        bottom: 84px;
                        right: 24px;
                        width: 52px;
                        height: 52px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        border: none;
                        border-radius: 12px;
                        background: var(--dbmrpp-accent);
                        color: #fff;
                        font-size: 22px;
                        cursor: pointer;
                        box-shadow: 0 2px 10px rgba(0,0,0,.3);
                        z-index: 99998;
                        transition: background .15s, transform .15s;
                    }
                    #dbmrpp-print-btn:hover { background: var(--dbmrpp-accent-hover); transform: scale(1.08); }

                    @media print {
                        #dbmrpp-fab, #dbmrpp-print-btn, #dbmrpp-root { display: none !important; }
                    }

                    #dbmrpp-root {
                        position: fixed;
                        top: 10px;
                        right: 10px;
                        width: min(450px, calc(100vw - 20px));
                        height: min(88vh, calc(100dvh - 20px));
                        display: flex;
                        flex-direction: column;
                        overflow: hidden;
                        background: #fff;
                        border: none;
                        border-radius: 8px;
                        box-shadow: 0 4px 24px rgba(0,0,0,.18);
                        z-index: 99999;
                        font-family: system-ui, -apple-system, "Segoe UI", sans-serif !important;
                        font-size: var(--dbmrpp-fs-md);
                        color: var(--dbmrpp-text);
                    }

                    #dbmrpp-root:has(.dbmrpp-stale-hint) { height: auto; }

                    /* Host page rules that target tags directly (button, input, h2, ...) beat an
                       inherited font-family regardless of !important, since inheritance carries
                       no priority of its own — force every descendant back to the container's font. */
                    #dbmrpp-root * {
                        font-family: inherit !important;
                    }

                    /* header bar: title block (title over version link) left, button row right */
                    #dbmrpp-root h2 {
                        margin: 0;
                        padding: 10px 14px;
                        background: var(--dbmrpp-accent);
                        color: #fff;
                        font-weight: 600;
                        display: flex;
                        justify-content: space-between;
                        align-items: flex-start;
                        gap: 12px;
                        flex-wrap: wrap;
                        flex-shrink: 0;
                    }

                    .dbmrpp-title-wrap {
                        display: flex;
                        flex-direction: column;
                        align-items: flex-start;
                    }

                    /* line-height 1 makes the line box exactly --dbmrpp-header-h, same as the buttons */
                    .dbmrpp-title-text {
                        text-transform: uppercase;
                        font-size: var(--dbmrpp-header-h);
                        line-height: 1;
                    }

                    /* Normal inline flow, not a flex item: a replaced element's default
                       vertical-align is "baseline", which sits its bottom edge exactly on
                       the text baseline — flush with the bottom of the all-caps title. Sizing
                       in em keeps it flush with the top (cap-height) automatically if the
                       header's font-size ever changes, no px retuning needed. */
                    .dbmrpp-title-icon {
                        height: 0.75em;
                        width: auto;
                        display: inline-block;
                        vertical-align: baseline;
                    }

                    /* negative margin pulls the link into the title's descender space —
                       the all-caps title renders nothing below its baseline */
                    .dbmrpp-version-link {
                        color: rgba(255,255,255,.92);
                        font-size: var(--dbmrpp-fs-xs);
                        font-weight: 400;
                        line-height: 1;
                        margin-top: -1px;
                        text-decoration: underline;
                        text-underline-offset: 2px;
                        white-space: nowrap;
                    }

                    .dbmrpp-version-link:hover { color: #fff; }

                    .dbmrpp-stale-hint {
                        color: rgba(255,255,255,.85);
                        font-size: var(--dbmrpp-fs-xs);
                        font-weight: 400;
                        white-space: nowrap;
                    }

                    .dbmrpp-header-actions {
                        display: flex;
                        align-items: center;
                        gap: 4px;
                        flex-wrap: wrap;
                    }

                    #dbmrpp-root h2 button {
                        background: transparent;
                        border: 1px solid rgba(255,255,255,.6);
                        color: #fff;
                        box-sizing: border-box;
                        height: var(--dbmrpp-header-h);
                        padding: 0 4px;
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        cursor: pointer;
                        border-radius: 3px;
                        font-size: var(--dbmrpp-fs-sm);
                    }

                    .dbmrpp-icon { width: 1.1em; height: 1.1em; vertical-align: -0.2em; }
                    .dbmrpp-icon-spin { animation: dbmrpp-spin 1s linear infinite; }
                    @keyframes dbmrpp-spin { to { transform: rotate(360deg); } }
                    @media (prefers-reduced-motion: reduce) { .dbmrpp-icon-spin { animation: none; } }

                    /* icon-only buttons: fixed square so the icon (refresh vs. spinner) can't change the width */
                    #dbmrpp-root h2 .dbmrpp-refresh,
                    #dbmrpp-root h2 .dbmrpp-close {
                        width: var(--dbmrpp-header-h);
                        padding: 0;
                    }

                    #dbmrpp-root h2 button:hover { background: rgba(255,255,255,.15); }
                    /* font-family must be set directly: the host page styles h3/h4
                       by element, which beats inheritance from #dbmrpp-root. */
                    #dbmrpp-root h3 { margin: 0 0 8px; font-family: inherit; font-size: var(--dbmrpp-fs-md); color: var(--dbmrpp-accent); }
                    #dbmrpp-root h4 { margin: 10px 0 4px; font-family: inherit; font-size: var(--dbmrpp-fs-xs); font-weight: 600; color: var(--dbmrpp-text-soft); text-transform: uppercase; letter-spacing: .04em; }

                    /* Keep the header and bottom navigation outside the scrolling view. */
                    #dbmrpp-content { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
                    .dbmrpp-section { padding: 10px 14px; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
                    .dbmrpp-scroll-area { flex: 1 1 auto; min-width: 0; min-height: 0; overflow-y: auto; overflow-x: hidden; }
                    .dbmrpp-changes-new { background: #fff5f5; border-radius: 4px; padding: 2px 8px 6px; margin: 0 -8px; }
                    .dbmrpp-changes-none, .dbmrpp-changes-scope { color: var(--dbmrpp-text-muted); font-size: var(--dbmrpp-fs-xs); }
                    .dbmrpp-changes-scope { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; }
                    .dbmrpp-ticket-activity { color: var(--dbmrpp-text-muted); font-size: var(--dbmrpp-fs-xs); margin: 6px 0; }
                    .dbmrpp-ticket-activity summary { cursor: pointer; }
                    .dbmrpp-ticket-activity div { padding-left: 14px; }
                    /* card look for every trip; the ribbon color marks the data source */
                    .dbmrpp-trip {
                        padding: 6px 8px;
                        background: var(--dbmrpp-surface);
                        border-left: 4px solid var(--dbmrpp-border);
                        border-radius: 4px;
                    }
                    .dbmrpp-trip + .dbmrpp-trip { margin-top: 8px; }
                    /* column card: indicator icons left (trip lists only), body, action buttons right */
                    .dbmrpp-trip-cols { display: flex; gap: 8px; }
                    .dbmrpp-trip-indicators {
                        flex: none;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 4px;
                        padding-top: 2px;
                        color: var(--dbmrpp-text-muted);
                    }
                    .dbmrpp-trip-indicators .dbmrpp-icon { width: 15px; height: 15px; }
                    .dbmrpp-ind { display: inline-flex; line-height: 1; }
                    .dbmrpp-ind-bad  { color: var(--dbmrpp-accent); }
                    .dbmrpp-ind-warn { color: var(--dbmrpp-warn-text); }
                    .dbmrpp-ind-ok   { color: var(--dbmrpp-ok-text); }
                    .dbmrpp-trip-body { flex: 1 1 auto; min-width: 0; }
                    .dbmrpp-trip-actions {
                        flex: none;
                        display: flex;
                        flex-direction: column;
                        justify-content: flex-end;
                        align-items: center;
                        gap: 4px;
                    }

                    .dbmrpp-route {
                        font-weight: 600;
                        display: flex;
                        flex-wrap: wrap;
                        align-items: center;
                        gap: 2px;
                    }

                    .dbmrpp-route-link, .dbmrpp-train-link { color: var(--dbmrpp-navy); text-decoration: none; }
                    .dbmrpp-route-link:hover, .dbmrpp-train-link:hover { text-decoration: underline; }
                    .dbmrpp-route-link { word-break: break-word; overflow-wrap: break-word; }
                    .dbmrpp-route-cached { color: #000; font-weight: bold; cursor: default; }
                    .dbmrpp-route-cached:hover { text-decoration: none; }
                    button.dbmrpp-train-link { background: none; border: none; padding: 0; cursor: pointer; font: inherit; }

                    /* fixed px, not em: keeps size locked regardless of browser text-zoom
                       or host-page font-size rules bleeding onto button/summary elements */
                    .dbmrpp-action-icon {
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        width: 15px;
                        height: 15px;
                        line-height: 1;
                        opacity: 0.7;
                        text-decoration: none;
                        user-select: none;
                    }
                    .dbmrpp-action-icon .dbmrpp-icon { width: 15px; height: 15px; }

                    .dbmrpp-action-icon:hover { opacity: 1; }
                    a.dbmrpp-action-icon { cursor: pointer; }
                    /* summary has no button-like UA styling to reset, but needs the same
                       zeroed box model to render identically to the button variants */
                    button.dbmrpp-action-icon, summary.dbmrpp-action-icon {
                        background: transparent;
                        border: none;
                        margin: 0;
                        cursor: pointer;
                        padding: 0;
                    }

                    /* attachment blocks: small uniform indent ties them to their trip */
                    .dbmrpp-abweichung-detail, .dbmrpp-fgr-detail, .dbmrpp-cache-block {
                        margin: 4px 0 2px 10px;
                        padding: 5px 10px;
                        border-left: 3px solid;
                        border-radius: 2px;
                        color: var(--dbmrpp-text-soft);
                    }
                    .dbmrpp-abweichung-detail { margin-top: 5px; background: #fff9e6; border-left-color: #f5a623; font-size: var(--dbmrpp-fs-xs); }

                    .dbmrpp-abweichung-msg, .dbmrpp-fgr-claim { margin: 2px 0; line-height: 1.4; }

                    .dbmrpp-fgr-detail, .dbmrpp-cache-block { border-left-color: var(--dbmrpp-blue); }
                    .dbmrpp-fgr-detail { font-size: var(--dbmrpp-fs-xs); }
                    .dbmrpp-cache-block { font-size: var(--dbmrpp-fs-xs); line-height: 1.35; }

                    .dbmrpp-meta { color: var(--dbmrpp-text-muted); font-size: var(--dbmrpp-fs-xs); line-height: 1.4; }
                    .dbmrpp-meta-label { font-size: var(--dbmrpp-fs-xxs); text-transform: uppercase; letter-spacing: .04em; color: #999; }
                    .dbmrpp-cache-inline {
                        margin: 4px 0 2px;
                        color: var(--dbmrpp-text-muted);
                        font-size: var(--dbmrpp-fs-xs);
                        line-height: 1.35;
                    }
                    .dbmrpp-cached-trip { border-left-color: var(--dbmrpp-blue); }
                    .dbmrpp-cache-badge {
                        background: #e8f0ff;
                        color: var(--dbmrpp-navy);
                        padding: 2px 6px;
                        margin-right: 6px;
                        border-radius: 4px;
                        font-weight: 700;
                        font-size: var(--dbmrpp-fs-sm);
                    }
                    .dbmrpp-cache-label { font-weight: 600; color: var(--dbmrpp-text); }
                    .dbmrpp-cache-msg { margin-top: 3px; padding-left: 2px; }
                    .dbmrpp-trip-notifications {
                        margin: 2px 0;
                        color: var(--dbmrpp-text-muted);
                        font-size: var(--dbmrpp-fs-xs);
                        line-height: 1.4;
                    }
                    .dbmrpp-notif-collapse summary { cursor: pointer; }
                    .dbmrpp-notif-collapse[open] summary { margin-bottom: 2px; }
                    .dbmrpp-notif-msg { margin: 2px 0 2px 16px; }
                    .dbmrpp-cache-missing { border-left-color: #9ca3af; color: var(--dbmrpp-text-muted); }
                    .dbmrpp-cache-tags { margin-top: 4px; }

                    .dbmrpp-tag {
                        display: inline-block;
                        padding: 1px 6px;
                        border-radius: 3px;
                        font-size: var(--dbmrpp-fs-xxs);
                        margin: 2px 4px 0 0;
                        font-weight: 600;
                    }

                    .dbmrpp-tag-warn { background: var(--dbmrpp-warn-bg); color: var(--dbmrpp-warn-text); }
                    .dbmrpp-tag-bad  { background: #ffd0d0; color: var(--dbmrpp-accent); }
                    .dbmrpp-tag-ok   { background: #d6f3d6; color: var(--dbmrpp-ok-text); }
                    .dbmrpp-tag-info { background: var(--dbmrpp-info-bg); color: var(--dbmrpp-navy); }

                    .dbmrpp-diff { margin: 0; font-size: var(--dbmrpp-fs-xs); line-height: 1.4; color: #333; }
                    .dbmrpp-diff-old { color: var(--dbmrpp-text-faint); text-decoration: line-through; }
                    .dbmrpp-diff-new, .dbmrpp-delay { color: var(--dbmrpp-accent); font-weight: 600; }
                    .dbmrpp-early { color: var(--dbmrpp-ok-text); font-weight: 600; }
                    .dbmrpp-plan-change { color: #7a5c00; font-size: var(--dbmrpp-fs-xs); font-weight: 500; }

                    .dbmrpp-filter-bar {
                        display: grid;
                        gap: 6px;
                        padding: 6px 14px;
                        border-bottom: 1px solid var(--dbmrpp-divider);
                        background: var(--dbmrpp-surface);
                        margin: -10px -14px 10px;
                        flex-shrink: 0;
                    }

                    .dbmrpp-filter-row {
                        display: flex;
                        align-items: center;
                        gap: 6px;
                        flex-wrap: wrap;
                    }

                    .dbmrpp-settings-bar {
                        display: grid;
                        align-content: start;
                        grid-auto-rows: max-content;
                        gap: 8px;
                        padding: 8px 14px;
                        background: var(--dbmrpp-surface);
                        flex: 1 1 auto;
                        overflow-y: auto;
                    }

                    .dbmrpp-settings-title {
                        font-size: var(--dbmrpp-fs-sm);
                        font-weight: 700;
                        color: #27408a;
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                    }

                    /* buttons don't inherit color; keep the title's blue */
                    .dbmrpp-settings-close { color: inherit; }

                    .dbmrpp-settings-btn-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
                    .dbmrpp-settings-status { font-size: var(--dbmrpp-fs-xs); color: var(--dbmrpp-text-muted); }
                    .dbmrpp-settings-hr { margin: 10px 0; border: none; border-top: 1px solid var(--dbmrpp-border); }

                    .dbmrpp-settings-group {
                        border-top: 1px solid var(--dbmrpp-border);
                        margin: 0;
                        padding: 0;
                    }
                    .dbmrpp-settings-group > summary {
                        font-size: var(--dbmrpp-fs-sm);
                        font-weight: 700;
                        color: #27408a;
                        letter-spacing: .04em;
                        cursor: pointer;
                        padding: 5px 0;
                        user-select: none;
                        list-style: none;
                    }
                    .dbmrpp-settings-group > summary::-webkit-details-marker { display: none; }
                    /* fixed-width marker so heading text and body content share one left edge */
                    .dbmrpp-settings-group > summary::before { content: '▸'; display: inline-block; width: 14px; }
                    .dbmrpp-settings-group[open] > summary::before { content: '▾'; }
                    .dbmrpp-settings-group-body {
                        display: grid;
                        gap: 6px;
                        padding: 2px 0 8px 14px;
                        justify-items: start;
                    }
                    .dbmrpp-settings-sub { padding-left: 20px; }
                    .dbmrpp-settings-check-group {
                        display: grid;
                        gap: 3px;
                        font-size: var(--dbmrpp-fs-sm);
                        color: #333;
                    }
                    .dbmrpp-settings-row { display: flex; align-items: center; gap: 4px; position: relative; }
                    /* host page sets label { margin-bottom: .5rem }, which skews the centring */
                    .dbmrpp-settings-row > label { margin: 0; }
                    .dbmrpp-settings-info { display: inline-flex; color: var(--dbmrpp-text-faint); cursor: help; }
                    .dbmrpp-settings-info:hover, .dbmrpp-settings-info:focus { color: var(--dbmrpp-navy); outline: none; }
                    .dbmrpp-settings-info-bubble {
                        display: none;
                        position: absolute;
                        top: calc(100% + 2px);
                        left: 0;
                        z-index: 200;
                        width: 320px;
                        max-width: calc(100vw - 90px); /* fits the panel incl. .dbmrpp-settings-sub indent */
                        background: #fff;
                        border: 1px solid var(--dbmrpp-border);
                        border-radius: 4px;
                        box-shadow: 0 2px 8px rgba(0,0,0,.18);
                        padding: 6px 8px;
                        font-size: var(--dbmrpp-fs-xs);
                        font-weight: normal;
                        color: var(--dbmrpp-text-soft);
                        line-height: 1.4;
                        cursor: auto;
                    }
                    .dbmrpp-settings-info:hover > .dbmrpp-settings-info-bubble,
                    .dbmrpp-settings-info:focus > .dbmrpp-settings-info-bubble { display: block; }

                    .dbmrpp-settings-toggle, .dbmrpp-settings-provider {
                        display: inline-flex;
                        align-items: center;
                        gap: 6px;
                        font-size: var(--dbmrpp-fs-sm);
                        color: #333;
                    }
                    .dbmrpp-settings-toggle { cursor: pointer; user-select: none; }
                    .dbmrpp-settings-toggle input { margin: 0; width: 14px; height: 14px; flex: none; }

                    .dbmrpp-settings-provider select {
                        min-width: 140px;
                        padding: 2px 6px;
                        border: 1px solid var(--dbmrpp-border);
                        border-radius: 3px;
                        background: #fff;
                        font-size: var(--dbmrpp-fs-sm);
                    }

                    .dbmrpp-webdav-row {
                        display: grid;
                        grid-template-columns: 90px 1fr;
                        align-items: center;
                        gap: 6px;
                        width: 100%;
                        font-size: var(--dbmrpp-fs-sm);
                        color: #333;
                    }
                    .dbmrpp-webdav-input {
                        padding: 2px 5px;
                        border: 1px solid var(--dbmrpp-border);
                        border-radius: 3px;
                        font-size: var(--dbmrpp-fs-sm);
                        width: 100%;
                        box-sizing: border-box;
                    }
                    .dbmrpp-settings-provider select:disabled,
                    .dbmrpp-webdav-input:disabled { background: #f0f0f0; color: var(--dbmrpp-text-faint); }

                    .dbmrpp-day-btn, .dbmrpp-changes-toggle, .dbmrpp-settings-action {
                        border: 1px solid var(--dbmrpp-border);
                        border-radius: 3px;
                        cursor: pointer;
                        font-size: var(--dbmrpp-fs-xs);
                        background: #fff;
                    }
                    .dbmrpp-day-btn { padding: 2px 7px; }
                    .dbmrpp-changes-toggle, .dbmrpp-settings-action { padding: 2px 8px; }
                    .dbmrpp-changes-toggle { white-space: nowrap; }

                    #dbmrpp-content[hidden], .dbmrpp-settings-bar[hidden] { display: none; }

                    .dbmrpp-filter-row-top .dbmrpp-select {
                        flex: 1;
                        min-width: 80px;
                    }

                    .dbmrpp-select {
                        min-width: 90px;
                        padding: 3px 6px;
                        border: 1px solid var(--dbmrpp-border);
                        border-radius: 3px;
                        font-size: var(--dbmrpp-fs-sm);
                        background: #fff;
                        cursor: pointer;
                    }

                    .dbmrpp-day-btns { display: flex; gap: 3px; }
                    .dbmrpp-day-btn.active { background: var(--dbmrpp-accent); color: #fff; border-color: var(--dbmrpp-accent); }
                    .dbmrpp-changes-toggle.active { background: var(--dbmrpp-warn-bg); border-color: var(--dbmrpp-warn-text); color: var(--dbmrpp-warn-text); }

                    .dbmrpp-selected-tags { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }

                    .dbmrpp-tag-filter { display: inline-flex; align-items: center; gap: 4px; background: var(--dbmrpp-info-bg); color: var(--dbmrpp-navy); padding: 2px 6px; border-radius: 3px; font-size: var(--dbmrpp-fs-xs); white-space: nowrap; }

                    .dbmrpp-tag-remove { border: none; background: none; color: inherit; cursor: pointer; padding: 0; margin: 0; font-size: var(--dbmrpp-fs-lg); line-height: 1; }
                    .dbmrpp-tag-remove:hover { opacity: 0.7; }

                    .dbmrpp-view-tabs {
                        display: grid;
                        grid-template-columns: repeat(4, minmax(0, 1fr));
                        flex-shrink: 0;
                        padding: 6px;
                        gap: 4px;
                        border-top: 1px solid var(--dbmrpp-divider);
                        background: #fff;
                    }

                    .dbmrpp-view-tab {
                        position: relative;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: center;
                        gap: 4px;
                        min-height: 56px;
                        padding: 6px 0;
                        border-radius: 6px;
                        background: transparent;
                        border: none;
                        cursor: pointer;
                        font-size: var(--dbmrpp-fs-md);
                        font-weight: 600;
                        line-height: 1.2;
                        color: var(--dbmrpp-text-soft);
                    }

                    .dbmrpp-view-tab .dbmrpp-icon { width: 20px; height: 20px; }
                    .dbmrpp-view-tab:hover { background: var(--dbmrpp-surface); }
                    .dbmrpp-view-tab[aria-pressed="true"] { background: var(--dbmrpp-accent); color: #fff; }
                    .dbmrpp-view-tab:focus-visible { outline: 2px solid var(--dbmrpp-navy); outline-offset: 1px; }
                    .dbmrpp-tab-badge {
                        position: absolute;
                        top: 2px;
                        left: 55%;
                        padding: 2px 5px;
                        border-radius: 10px;
                        background: var(--dbmrpp-accent);
                        color: #fff;
                        font-size: var(--dbmrpp-fs-xxs);
                        font-weight: 700;
                    }
                    @media (max-width: 410px) {
                        .dbmrpp-view-tabs { gap: 2px; padding: 4px 2px; }
                        .dbmrpp-view-tab { font-size: clamp(10px, 3vw, 12px); }
                    }
                    .dbmrpp-view-count {
                        margin-left: auto;
                        font-size: var(--dbmrpp-fs-sm);
                        font-weight: 700;
                        color: var(--dbmrpp-accent);
                        padding-right: 2px;
                    }
                    .dbmrpp-changelog-clear {
                        margin-left: auto;
                        display: inline-flex;
                        align-items: center;
                        background: transparent;
                        border: 1px solid var(--dbmrpp-divider);
                        border-radius: 3px;
                        padding: 3px;
                        color: var(--dbmrpp-text-muted);
                        cursor: pointer;
                    }
                    .dbmrpp-changelog-clear .dbmrpp-icon { width: 14px; height: 14px; }
                    .dbmrpp-changelog-clear:hover { color: var(--dbmrpp-accent); border-color: var(--dbmrpp-accent); }
                    .dbmrpp-orphan { opacity: 0.55; }
                    .dbmrpp-orphan .dbmrpp-route-link { text-decoration: line-through; color: var(--dbmrpp-text-faint); }

                    @media (max-width: 640px) {
                        #dbmrpp-root {
                            top: 0;
                            right: 0;
                            left: 0;
                            bottom: 0;
                            width: 100%;
                            height: 100dvh;
                            border-radius: 0;
                        }

                        #dbmrpp-fab { bottom: 16px; right: 16px; width: 80px; height: 46px; border-radius: 10px; }
                        .dbmrpp-fab-icon { height: 26px; }
                        #dbmrpp-print-btn { bottom: 68px; right: 16px; width: 46px; height: 46px; border-radius: 10px; font-size: 18px; }
                        .dbmrpp-action-icon { font-size: 16px; width: 1.35em; height: 1.35em; opacity: 0.8; }
                        .dbmrpp-select { min-width: 100px; }
                        .dbmrpp-filter-row-top .dbmrpp-select { min-width: 90px; }
                    }

                    .dbmrpp-action-details {
                        position: relative;
                        display: inline-flex;
                        align-items: center;
                    }
                    .dbmrpp-action-details > summary {
                        list-style: none;
                        cursor: pointer;
                    }
                    .dbmrpp-action-details > summary::-webkit-details-marker { display: none; }
                    .dbmrpp-custom-tag-assigned { color: var(--dbmrpp-navy) !important; opacity: 1 !important; }
                    .dbmrpp-action-picker {
                        position: absolute;
                        top: calc(100% + 2px);
                        left: 0;
                        z-index: 200;
                        background: #fff;
                        border: 1px solid var(--dbmrpp-border);
                        border-radius: 4px;
                        box-shadow: 0 2px 8px rgba(0,0,0,.18);
                        padding: 4px;
                        min-width: 130px;
                        display: flex;
                        flex-direction: column;
                        gap: 2px;
                        white-space: nowrap;
                    }
                    /* bottom-anchored in the action column: open upward and right-aligned
                       so the picker stays over the card instead of clipping at the edges */
                    .dbmrpp-trip-actions .dbmrpp-action-picker {
                        top: auto;
                        bottom: calc(100% + 2px);
                        left: auto;
                        right: 0;
                    }
                    .dbmrpp-custom-tag-toggle, .dbmrpp-route-provider-btn {
                        border: 1px solid transparent;
                        background: none;
                        cursor: pointer;
                        padding: 2px 6px;
                        text-align: left;
                        border-radius: 3px;
                        display: flex;
                        align-items: center;
                    }
                    .dbmrpp-custom-tag-toggle:hover, .dbmrpp-route-provider-btn:hover { background: #f0f0f0; border-color: var(--dbmrpp-border); }
                    .dbmrpp-route-provider-btn { font-size: var(--dbmrpp-fs-sm); color: #333; }
                    .dbmrpp-custom-tag-toggle.active { outline: 2px solid var(--dbmrpp-accent); outline-offset: -2px; }
                    .dbmrpp-custom-tag-def-row { display: flex; align-items: center; gap: 6px; }
                    .dbmrpp-custom-tag-create {
                        display: flex;
                        gap: 4px;
                        align-items: center;
                        flex-wrap: wrap;
                        margin-top: 6px;
                    }
                    .dbmrpp-custom-tag-create input,
                    .dbmrpp-custom-tag-create select {
                        border: 1px solid var(--dbmrpp-border);
                        border-radius: 3px;
                        font-size: var(--dbmrpp-fs-sm);
                    }
                    .dbmrpp-custom-tag-create input { padding: 2px 6px; min-width: 100px; max-width: 160px; }
                    .dbmrpp-custom-tag-create select { padding: 2px 4px; }

                    .dbmrpp-note, .dbmrpp-note-summary {
                        margin: 3px 0 0;
                        font-size: var(--dbmrpp-fs-xs);
                        color: var(--dbmrpp-text-soft);
                        font-style: italic;
                        padding: 0 0 0 6px;
                        border-left: 2px solid var(--dbmrpp-border);
                        white-space: nowrap;
                        overflow: hidden;
                        text-overflow: ellipsis;
                    }
                    .dbmrpp-note-details { margin: 3px 0 0; }
                    .dbmrpp-note-details > .dbmrpp-note-summary {
                        margin: 0;
                        cursor: pointer;
                        list-style: none;
                    }
                    .dbmrpp-note-details > .dbmrpp-note-summary::-webkit-details-marker { display: none; }
                    .dbmrpp-note-details > .dbmrpp-note-summary::before { content: '▸ '; font-style: normal; font-size: var(--dbmrpp-fs-xxs); }
                    .dbmrpp-note-details[open] > .dbmrpp-note-summary::before { content: '▾ '; }
                    .dbmrpp-note-body {
                        font-size: var(--dbmrpp-fs-xs);
                        color: var(--dbmrpp-text-soft);
                        font-style: italic;
                        padding: 2px 0 0 6px;
                        border-left: 2px solid var(--dbmrpp-border);
                        white-space: pre-wrap;
                        word-break: break-word;
                        margin-top: 1px;
                    }
                    .dbmrpp-note-area { margin-top: 4px; }
                    .dbmrpp-note-edit {
                        display: block;
                        width: 100%;
                        font-size: var(--dbmrpp-fs-sm);
                        border: 1px solid var(--dbmrpp-border);
                        border-radius: 3px;
                        padding: 4px 6px;
                        font-family: inherit;
                        resize: vertical;
                        min-height: 38px;
                        box-sizing: border-box;
                    }
                    .dbmrpp-note-btn-active { opacity: 1 !important; color: var(--dbmrpp-navy); }
                    .dbmrpp-raw-archive-full    { opacity: 1 !important; color: var(--dbmrpp-ok-text); }
                    .dbmrpp-raw-archive-partial { opacity: 1 !important; color: var(--dbmrpp-warn-text); }
                `;
        document.head.appendChild(s);
    }

    async function renderUI(trips, orphans, changes, lastVisit) {
        if (!document.body) {
            await new Promise(res => {
                const obs = new MutationObserver(() => { if (document.body) { obs.disconnect(); res(); } });
                obs.observe(document.documentElement, { childList: true });
            });
        }

        const root = initPanelDOM(trips, orphans, changes, lastVisit);
        bindSettingsHandlers(root, trips, orphans);
        bindTripActionHandlers(root, trips, orphans);
        bindFilterHandlers(root);
    }

    function initPanelDOM(trips, orphans, changes, lastVisit) {
        injectStyles();
        injectFab();
        lastRenderArgs = { trips, orphans, changes, lastVisit };

        const old = document.getElementById('dbmrpp-root');
        let settingsGroupStates = null;
        if (old) {
            settingsGroupStates = Array.from(old.querySelectorAll('.dbmrpp-settings-group')).map(el => el.open);
            old.remove();
        }

        const root = document.createElement('div');
        root.id = 'dbmrpp-root';
        root.innerHTML = buildHTML(trips, orphans, changes, lastVisit);
        syncPanelView(root);
        if (settingsGroupStates) {
            root.querySelectorAll('.dbmrpp-settings-group').forEach((el, i) => {
                if (i < settingsGroupStates.length) el.open = settingsGroupStates[i];
            });
        }
        // Panel starts hidden; showPanel() / togglePanel() reveals it
        root.style.display = panelVisible ? '' : 'none';
        document.body.appendChild(root);

        const fab = document.getElementById('dbmrpp-fab');
        if (fab) fab.classList.toggle('active', panelVisible);

        return root;
    }

    function syncPanelView(root) {
        const view = settingsOpen ? 'settings' : activeView;
        root.querySelector('.dbmrpp-settings-bar').hidden = !settingsOpen;
        root.querySelector('#dbmrpp-content').hidden = settingsOpen;
        root.querySelectorAll('.dbmrpp-view-tab').forEach(tab => {
            tab.setAttribute('aria-pressed', tab.dataset.view === view);
        });
        if (view === 'changes') {
            changesBadgeSeen = true;
            root.querySelector('.dbmrpp-tab-badge')?.remove();
        }
    }

    function bindSettingsHandlers(root, trips, orphans) {
        root.querySelector('.dbmrpp-close').addEventListener('click', hidePanel);
        root.querySelector('.dbmrpp-settings-close').addEventListener('click', () => {
            settingsOpen = false;
            syncPanelView(root);
            root.querySelector('[data-view="settings"]').focus();
        });

        const exportBackupBtn = root.querySelector('.dbmrpp-export-backup');
        if (exportBackupBtn) exportBackupBtn.addEventListener('click', () => exportBackupFile());

        // Held in a module var: sync completions call reRender(), which would silently drop DOM-only state.
        const exportCredsCb = root.querySelector('#dbmrpp-setting-export-creds');
        if (exportCredsCb) exportCredsCb.addEventListener('change', e => { exportCredsChecked = !!e.target.checked; });

        const importBackupBtn = root.querySelector('.dbmrpp-import-backup');
        if (importBackupBtn) importBackupBtn.addEventListener('click', () => {
            const picker = document.createElement('input');
            picker.type = 'file';
            picker.accept = '.json,application/json';
            picker.addEventListener('change', async () => {
                const file = picker.files && picker.files[0];
                if (file) await importBackupFile(file);
            }, { once: true });
            picker.click();
        });

        const bulkJsonBtn = root.querySelector('.dbmrpp-settings-bulk-json');
        if (bulkJsonBtn) bulkJsonBtn.addEventListener('click', () => downloadBulkRawJson());

        root.querySelector('.dbmrpp-reset-all').addEventListener('click', () => {
            if (confirm(T.alertResetConfirm)) {
                // Kill pending syncs first — a debounced merge firing before navigation would re-write wiped keys.
                webdavConfig.enabled = false;
                caldavConfig.enabled = false;
                if (webdavSyncTimer !== null) { clearTimeout(webdavSyncTimer); webdavSyncTimer = null; }
                if (caldavSyncTimer  !== null) { clearTimeout(caldavSyncTimer);  caldavSyncTimer  = null; }
                // Prefix wipe so future keys are covered too; reload rebuilds all in-memory state.
                Object.keys(localStorage).forEach(k => { if (k.startsWith('dbmrpp.')) localStorage.removeItem(k); });
                location.reload();
            }
        });

        bindTagHandlers(root, trips, orphans);
        bindWebDavHandlers(root);
        bindCalDavHandlers(root);

        const rememberFilterCb = root.querySelector('#dbmrpp-setting-remember-filter');
        if (rememberFilterCb) rememberFilterCb.addEventListener('change', e => {
            uiSettings.rememberFilter = !!e.target.checked;
            if (!uiSettings.rememberFilter) {
                try { localStorage.removeItem(FILTER_STATE_KEY); } catch (_) {}
            }
            rememberUiState();
        });

        const openOnLoadCb = root.querySelector('#dbmrpp-setting-open-on-load');
        if (openOnLoadCb) openOnLoadCb.addEventListener('change', e => {
            uiSettings.openOnLoad = !!e.target.checked;
            rememberUiState();
        });

        const showCancelledTripsCb = root.querySelector('#dbmrpp-setting-show-cancelled-trips');
        if (showCancelledTripsCb) showCancelledTripsCb.addEventListener('change', e => {
            uiSettings.showCancelledTrips = !!e.target.checked;
            rememberUiState();
            reRender();
        });

        const usePastCacheCb = root.querySelector('#dbmrpp-setting-use-past-cache');
        if (usePastCacheCb) usePastCacheCb.addEventListener('change', e => {
            uiSettings.usePastCache = !!e.target.checked;
            pastTrips = null;
            rememberUiState();
            reRender();
        });

        const autoDetailCb = root.querySelector('#dbmrpp-setting-auto-detail');
        if (autoDetailCb) autoDetailCb.addEventListener('change', e => {
            uiSettings.autoLoadDisruptionDetails = !!e.target.checked;
            saveUiSettings();
        });

        const showJsonButtonCb = root.querySelector('#dbmrpp-setting-show-json-button');
        if (showJsonButtonCb) showJsonButtonCb.addEventListener('change', e => {
            uiSettings.showJsonButton = !!e.target.checked;
            rememberUiState();
            reRender();
        });

        const archiveRawApiCb = root.querySelector('#dbmrpp-setting-archive-raw-api');
        if (archiveRawApiCb) archiveRawApiCb.addEventListener('change', e => {
            uiSettings.archiveRawApi = !!e.target.checked;
            rememberUiState();
            reRender();
            archiveBulkItems();
        });

        const uploadTicketsCb = root.querySelector('#dbmrpp-setting-upload-tickets');
        if (uploadTicketsCb) uploadTicketsCb.addEventListener('change', e => {
            uiSettings.uploadTicketsWebDav = !!e.target.checked;
            rememberUiState();
            reRender();
        });

        const refreshTicketsCb = root.querySelector('#dbmrpp-setting-refresh-tickets');
        if (refreshTicketsCb) refreshTicketsCb.addEventListener('change', e => {
            uiSettings.refreshTicketsOnLift = e.target.checked;
            saveUiSettings();
            if (!e.target.checked) localStorage.removeItem(TICKET_LIFTS_KEY);
        });

        root.querySelector('#dbmrpp-setting-auto-tickets')?.addEventListener('change', e => {
            uiSettings.autoArchiveTickets = e.target.checked;
            saveUiSettings();
            reRender();
        });

        root.querySelector('#dbmrpp-setting-past-tickets')?.addEventListener('change', e => {
            uiSettings.archivePastTickets = e.target.checked;
            saveUiSettings();
        });

        const archiveRawIncidentalCb = root.querySelector('#dbmrpp-setting-archive-raw-incidental');
        if (archiveRawIncidentalCb) archiveRawIncidentalCb.addEventListener('change', e => {
            uiSettings.archiveRawIncidental = !!e.target.checked;
            rememberUiState();
            archiveBulkItems();
        });

        const debugLoggingCb = root.querySelector('#dbmrpp-setting-debug-logging');
        if (debugLoggingCb) debugLoggingCb.addEventListener('change', e => {
            uiSettings.debugLogging = !!e.target.checked;
            rememberUiState();
            reRender();
        });

        const debugLogCopyBtn = root.querySelector('.dbmrpp-debug-log-copy');
        if (debugLogCopyBtn) debugLogCopyBtn.addEventListener('click', () => {
            flushDebugLog();
            const lines = (() => { try { return JSON.parse(localStorage.getItem(DEBUG_LOG_KEY) || '[]'); } catch(_) { return []; } })();
            const text = lines.join('\n');
            const doFallback = () => {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px';
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand('copy'); } catch(_) {}
                ta.remove();
            };
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).catch(doFallback);
            } else {
                doFallback();
            }
            flashCheck(debugLogCopyBtn);
        });

        const debugLogClearBtn = root.querySelector('.dbmrpp-debug-log-clear');
        if (debugLogClearBtn) debugLogClearBtn.addEventListener('click', () => {
            clearDebugLog();
            const countEl = root.querySelector('.dbmrpp-debug-log-count');
            if (countEl) countEl.textContent = T.settingsDebugLogEntries(0);
        });

        const unmappedEnumCopyBtn = root.querySelector('.dbmrpp-unmapped-enum-copy');
        if (unmappedEnumCopyBtn) unmappedEnumCopyBtn.addEventListener('click', () => {
            const text = localStorage.getItem(UNMAPPED_ENUM_KEY) || '{}';
            const pretty = JSON.stringify(JSON.parse(text), null, 2);
            const doFallback = () => {
                const ta = document.createElement('textarea');
                ta.value = pretty;
                ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px';
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand('copy'); } catch(_) {}
                ta.remove();
            };
            if (navigator.clipboard) {
                navigator.clipboard.writeText(pretty).catch(doFallback);
            } else {
                doFallback();
            }
            flashCheck(unmappedEnumCopyBtn);
        });

        const unmappedEnumClearBtn = root.querySelector('.dbmrpp-unmapped-enum-clear');
        if (unmappedEnumClearBtn) unmappedEnumClearBtn.addEventListener('click', () => {
            clearUnmappedEnums();
            reRender();
        });

        const showGeoButtonCb = root.querySelector('#dbmrpp-setting-show-geo-button');
        if (showGeoButtonCb) showGeoButtonCb.addEventListener('change', e => {
            uiSettings.showGeoButton = !!e.target.checked;
            const formatSel = root.querySelector('#dbmrpp-setting-geo-format');
            if (formatSel) formatSel.disabled = !uiSettings.showGeoButton;
            rememberUiState();
            reRender();
        });

        const geoFormatSel = root.querySelector('#dbmrpp-setting-geo-format');
        if (geoFormatSel) geoFormatSel.addEventListener('change', e => {
            uiSettings['geo-format'] = e.target.value === 'geojson' ? 'geojson' : 'gpx';
            rememberUiState();
            reRender();
        });

        const trainLinksCb = root.querySelector('#dbmrpp-setting-train-links');
        if (trainLinksCb) trainLinksCb.addEventListener('change', e => {
            uiSettings.trainLinksEnabled = !!e.target.checked;
            rememberUiState();
            reRender();
        });

        const routingProviderCbs = root.querySelectorAll('.dbmrpp-routing-provider-cb');
        routingProviderCbs.forEach(cb => cb.addEventListener('change', () => {
            uiSettings.routingProviders = normalizeRoutingProviders(
                Array.from(routingProviderCbs).filter(x => x.checked).map(x => x.getAttribute('data-provider'))
            );
            rememberUiState();
            reRender();
        }));

        const trainProviderSel = root.querySelector('#dbmrpp-setting-traininfo-provider');
        if (trainProviderSel) trainProviderSel.addEventListener('change', e => {
            uiSettings['traininfo-provider'] = normalizeTrainProvider(e.target.value);
            rememberUiState();
            reRender();
        });

    }

    function bindTagHandlers(root, trips, orphans) {
        const customTagAddBtn = root.querySelector('#dbmrpp-custom-tag-add');
        if (customTagAddBtn) customTagAddBtn.addEventListener('click', () => {
            const nameInput = root.querySelector('#dbmrpp-custom-tag-name');
            const colorSel  = root.querySelector('#dbmrpp-custom-tag-color');
            const label = nameInput ? nameInput.value.trim() : '';
            if (!label) return;
            const color = (colorSel && ['info','ok','warn','bad'].includes(colorSel.value)) ? colorSel.value : 'info';
            customTagDefs.push({ id: 'custom-' + Date.now(), label, color });
            saveCustomTagDefs();
            scheduleWebDavSync();
            reRender();
        });

        root.querySelectorAll('.dbmrpp-custom-tag-edit').forEach(btn =>
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                const def = customTagDefs.find(d => d.id === id);
                if (!def) return;
                const newLabel = prompt(T.customTagEditTt, def.label);
                if (newLabel === null) return;
                const trimmed = newLabel.trim();
                if (!trimmed) return;
                def.label = trimmed;
                saveCustomTagDefs();
                scheduleWebDavSync();
                reRender();
            })
        );

        root.querySelectorAll('.dbmrpp-custom-tag-delete').forEach(btn =>
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                customTagDefs = customTagDefs.filter(d => d.id !== id);
                customTagTombstones[id] = new Date().toISOString();
                Object.keys(customTagAssignments).forEach(uuid => {
                    customTagAssignments[uuid] = (customTagAssignments[uuid] || []).filter(tid => tid !== id);
                    if (!customTagAssignments[uuid].length) delete customTagAssignments[uuid];
                });
                saveCustomTagDefs();
                saveCustomTagTombstones();
                saveCustomTagAssignments();
                scheduleWebDavSync();
                reRender();
            })
        );

        root.addEventListener('click', ev => {
            const btn = ev.target.closest('.dbmrpp-custom-tag-toggle');
            if (!btn) return;
            const uuid  = btn.getAttribute('data-uuid');
            const tagId = btn.getAttribute('data-tagid');
            if (!uuid || !tagId) return;
            const assigned = customTagAssignments[uuid] || [];
            const isNowAssigned = !assigned.includes(tagId);
            // keep [] — a deleted key can't win the sync merge, the empty entry can
            customTagAssignments[uuid] = isNowAssigned
                ? [...assigned, tagId]
                : assigned.filter(id => id !== tagId);
            saveCustomTagAssignments();
            scheduleWebDavSync();
            btn.classList.toggle('active', isNowAssigned);
            const tripDiv = btn.closest('.dbmrpp-trip');
            if (tripDiv) {
                const trip = trips.find(x => x.uuid === uuid) ||
                             (pastTrips || []).find(x => x.uuid === uuid) ||
                             orphans.find(x => x.uuid === uuid);
                if (trip) {
                    const newTagsHtml = buildTripTags(trip).join('');
                    const tagsDiv = tripDiv.querySelector('.dbmrpp-trip-tags');
                    if (tagsDiv) tagsDiv.innerHTML = newTagsHtml;
                    const cacheTagsDiv = tripDiv.querySelector('.dbmrpp-cache-tags');
                    if (cacheTagsDiv) cacheTagsDiv.innerHTML = newTagsHtml;
                    const summary = btn.closest('details') && btn.closest('details').querySelector('summary');
                    if (summary) {
                        const hasAny = (customTagAssignments[uuid] || []).some(id => customTagDefs.some(d => d.id === id));
                        summary.classList.toggle('dbmrpp-custom-tag-assigned', hasAny);
                    }
                }
            }
        });
    }

    function bindWebDavHandlers(root) {
        const webdavEnabledCb = root.querySelector('#dbmrpp-webdav-enabled');
        if (webdavEnabledCb) webdavEnabledCb.addEventListener('change', e => {
            webdavConfig.enabled = !!e.target.checked;
            saveWebDavConfig();
            reRender();
        });

        const webdavSaveBtn = root.querySelector('.dbmrpp-webdav-save');
        if (webdavSaveBtn) webdavSaveBtn.addEventListener('click', () => {
            const urlInput  = root.querySelector('#dbmrpp-webdav-url');
            const userInput = root.querySelector('#dbmrpp-webdav-username');
            const passInput = root.querySelector('#dbmrpp-webdav-password');
            if (urlInput) webdavConfig.folder = urlInput.value.trim().replace(/([^/])$/, '$1/');
            webdavConfig.username = userInput ? userInput.value.trim() : webdavConfig.username;
            webdavConfig.password = passInput ? passInput.value        : webdavConfig.password;
            webdavRemoteCache = { etag: null, text: null };
            rawIndex = null;
            saveWebDavConfig();
            if (webdavReady()) webdavSync();
        });

        const webdavSyncNowBtn = root.querySelector('.dbmrpp-webdav-sync-now');
        if (webdavSyncNowBtn) webdavSyncNowBtn.addEventListener('click', () => webdavSync());
    }

    function bindCalDavHandlers(root) {
        const caldavEnabledCb = root.querySelector('#dbmrpp-caldav-enabled');
        if (caldavEnabledCb) caldavEnabledCb.addEventListener('change', e => {
            caldavConfig.enabled = !!e.target.checked;
            saveCalDavConfig();
            reRender();
        });

        const caldavIncludePastCb   = root.querySelector('#dbmrpp-caldav-include-past');
        const caldavIncludeCachedCb = root.querySelector('#dbmrpp-caldav-include-cached');
        if (caldavIncludePastCb) caldavIncludePastCb.addEventListener('change', e => {
            caldavConfig.includePastTrips = !!e.target.checked;
            if (caldavIncludeCachedCb) caldavIncludeCachedCb.disabled = !caldavConfig.includePastTrips;
            saveCalDavConfig();
        });
        if (caldavIncludeCachedCb) caldavIncludeCachedCb.addEventListener('change', e => {
            caldavConfig.includeCachedTrips = !!e.target.checked;
            saveCalDavConfig();
        });

        const caldavIncludeLeistungCb = root.querySelector('#dbmrpp-caldav-include-leistung');
        if (caldavIncludeLeistungCb) caldavIncludeLeistungCb.addEventListener('change', e => {
            caldavConfig.includeLeistungTickets = !!e.target.checked;
            saveCalDavConfig();
        });

        const caldavSaveBtn = root.querySelector('.dbmrpp-caldav-save');
        if (caldavSaveBtn) caldavSaveBtn.addEventListener('click', () => {
            const urlInput  = root.querySelector('#dbmrpp-caldav-url');
            const userInput = root.querySelector('#dbmrpp-caldav-username');
            const passInput = root.querySelector('#dbmrpp-caldav-password');
            const pastCb    = root.querySelector('#dbmrpp-caldav-include-past');
            const cachedCb  = root.querySelector('#dbmrpp-caldav-include-cached');
            caldavConfig.url                = urlInput  ? urlInput.value.trim()  : caldavConfig.url;
            caldavConfig.username           = userInput ? userInput.value.trim() : caldavConfig.username;
            caldavConfig.password           = passInput ? passInput.value        : caldavConfig.password;
            caldavConfig.includePastTrips      = pastCb    ? !!pastCb.checked    : caldavConfig.includePastTrips;
            caldavConfig.includeCachedTrips    = cachedCb  ? !!cachedCb.checked  : caldavConfig.includeCachedTrips;
            const leistungCb = root.querySelector('#dbmrpp-caldav-include-leistung');
            caldavConfig.includeLeistungTickets = leistungCb ? !!leistungCb.checked : caldavConfig.includeLeistungTickets;
            saveCalDavConfig();
            if (caldavConfig.enabled && caldavConfig.url) caldavSync();
        });

        const caldavPushNowBtn = root.querySelector('.dbmrpp-caldav-push-now');
        if (caldavPushNowBtn) caldavPushNowBtn.addEventListener('click', () => caldavSync());

        const caldavDiscoverBtn = root.querySelector('.dbmrpp-caldav-discover');
        if (caldavDiscoverBtn) caldavDiscoverBtn.addEventListener('click', async () => {
            const urlInput  = root.querySelector('#dbmrpp-caldav-url');
            const userInput = root.querySelector('#dbmrpp-caldav-username');
            const passInput = root.querySelector('#dbmrpp-caldav-password');
            caldavConfig.url      = urlInput  ? urlInput.value.trim()  : caldavConfig.url;
            caldavConfig.username = userInput ? userInput.value.trim() : caldavConfig.username;
            caldavConfig.password = passInput ? passInput.value        : caldavConfig.password;
            saveCalDavConfig();
            const listEl = root.querySelector('#dbmrpp-caldav-calendars');
            if (!listEl || !caldavConfig.url) return;
            listEl.textContent = T.calDavDiscoverSearching;
            try {
                const cals = await caldavDiscoverCalendars();
                dbLog('caldav: discover found ' + cals.length);
                if (!cals.length) { listEl.textContent = T.calDavDiscoverNone; return; }
                listEl.innerHTML = `<div>${esc(T.calDavDiscoverPick)}</div>`
                    + cals.map(c => `<button class="dbmrpp-settings-action dbmrpp-caldav-cal" data-url="${esc(c.url)}">${esc(c.name)}</button>`).join(' ');
                listEl.querySelectorAll('.dbmrpp-caldav-cal').forEach(btn => btn.addEventListener('click', () => {
                    caldavConfig.url = btn.dataset.url;
                    saveCalDavConfig();
                    if (urlInput) urlInput.value = caldavConfig.url;
                    listEl.textContent = '';
                    if (caldavPushNowBtn) caldavPushNowBtn.disabled = !(caldavConfig.enabled && caldavConfig.url);
                }));
            } catch (e) {
                dbLog('caldav: discover error ' + (e.message || e));
                listEl.textContent = T.calDavDiscoverError(e.message || String(e));
            }
        });
    }

    // Unified loading indicator for buttons whose click triggers an API call:
    // swap in the loading icon while the action runs, restore afterwards.
    async function withLoadingIcon(btn, action) {
        const orig = btn.innerHTML;
        btn.innerHTML = icon('loading', 'dbmrpp-icon-spin');
        btn.style.opacity = '1';
        btn.disabled = true;
        try {
            return await action();
        } finally {
            btn.innerHTML = orig;
            btn.style.opacity = '';
            btn.disabled = false;
        }
    }

    // Brief success feedback: swap to the check icon, restore the button afterwards.
    function flashCheck(btn, ms = 1500, onRestore) {
        const orig = btn.innerHTML;
        btn.innerHTML = icon('check');
        setTimeout(() => { btn.innerHTML = orig; if (onRestore) onRestore(); }, ms);
    }

    async function openRoutingProvider(btn, trip, provider) {
        const popup = window.open('about:blank', '_blank');
        try {
            await withLoadingIcon(btn, async () => {
                const url = await getExternalRoutingUrl(trip, provider);
                if (!url) throw new Error('No external routing URL available');
                if (!openExternalUrlInNewTab(url, popup)) throw new Error('Could not open routing URL');
            });
        } catch (err) {
            console.error('[DBMRPP] Routing-Link-Fehler', err);
            if (popup && !popup.closed) popup.close();
            alert(T.routeError);
        }
    }

    // Direct button — rendered only when exactly one provider is selected.
    async function onRouteExtClick(btn, trip) {
        await openRoutingProvider(btn, trip, uiSettings.routingProviders[0]);
    }

    async function onRouteProviderClick(btn, trip) {
        const details = btn.closest('details');
        if (details) details.open = false;
        // Loading icon on the summary: the picker itself is closed already.
        const indicator = details ? details.querySelector('summary') : btn;
        await openRoutingProvider(indicator, trip, btn.getAttribute('data-provider'));
    }

    async function onShareClick(btn, trip) {
        const origTitle = btn.title;
        try {
            await withLoadingIcon(btn, async () => {
                await navigator.clipboard.writeText(buildShareText(trip, await getShareLink(trip)));
            });
            btn.title = T.shareCopied; btn.style.opacity = '1';
            flashCheck(btn, 2000, () => { btn.title = origTitle; btn.style.opacity = ''; });
        } catch (err) {
            console.error('[DBMRPP] Share-Fehler', err);
            alert(T.shareError);
        }
    }

    async function onRawArchiveClick(btn, trip) {
        if (trip.isFromHistoryCache) return;
        try {
            await withLoadingIcon(btn, () => storeTripRawArchive(trip));
            flashCheck(btn);
        } catch (err) {
            console.error('[DBMRPP] Raw archive error', err);
            alert(T.rawArchiveError);
        }
    }

    async function onTicketUploadClick(btn, trip) {
        if (outsideTicketWindow(trip)) return withLoadingIcon(btn, () => downloadPdf(trip));
        try {
            await withLoadingIcon(btn, () => uploadTicketPdf(trip));
            flashCheck(btn);
        } catch (err) {
            console.error('[DBMRPP] Ticket upload error', err);
            alert(T.ticketUploadError);
        }
    }

    async function onFgrClick(btn, trip) {
        const tripDiv = btn.closest('.dbmrpp-trip');
        const existing = tripDiv.querySelector('.dbmrpp-fgr-detail');
        if (existing) { existing.remove(); return; }
        let resultText = null;
        try {
            await withLoadingIcon(btn, async () => {
                const auftrag = await fetchAuftragDetail(trip.auftragsnummer);
                const ga = auftrag && auftrag.gesamtangebot;
                const legs = ga ? [ga.hinfahrt, ga.rueckfahrt].filter(Boolean) : [];
                const leg = legs.find(l => l.kundenwunschId === trip.kundenwunschId) || legs[0];
                const submitted = (leg && leg.fahrgastrechte && leg.fahrgastrechte.submittedAntragList) || [];
                if (!submitted.length) {
                    // No claim found — evict cache so a re-click always fetches
                    // fresh data (the user might file a claim in the meantime).
                    auftragDetailCache.delete(trip.auftragsnummer);
                    resultText = T.fgrNone;
                    return;
                }
                fgrClaims[trip.auftragsnummer] = {
                    savedAt: new Date().toISOString(),
                    claims: submitted.map(a => ({ date: a.date || null, antragIds: a.antragIds || [] }))
                };
                saveFgrClaims();
                scheduleWebDavSync();
                // Re-render the trip div: the claim now appears permanently in the
                // meta area and the fahrgastrechte button disappears (it has no further purpose).
                const tmpWrap = document.createElement('div');
                tmpWrap.innerHTML = renderTripLine(trip).trim();
                const newEl = tmpWrap.firstElementChild;
                if (newEl) tripDiv.replaceWith(newEl);
            });
        } catch (err) {
            console.error('[DBMRPP] FGR-Fehler', err);
            resultText = T.fgrError;
        }
        if (resultText) {
            const detailDiv = document.createElement('div');
            detailDiv.className = 'dbmrpp-fgr-detail';
            detailDiv.textContent = resultText;
            tripBodyEl(tripDiv).appendChild(detailDiv);
        }
    }

    async function onTrainNumClick(btn) {
        const uuid = btn.getAttribute('data-uuid');
        const trainNum = btn.getAttribute('data-train-num');
        const departure = btn.getAttribute('data-departure');
        if (!uuid || !trainNum) return;
        const provider = normalizeTrainProvider(uiSettings['traininfo-provider']);
        const popup = window.open('about:blank', '_blank');
        try {
            await withLoadingIcon(btn, async () => {
                const detail = await fetchDetail(uuid);
                const letters = findLettersFromDetail(detail, trainNum);
                if (!letters) throw new Error(`No train type found for run number ${trainNum}`);
                let url;
                if (provider === 'zugfinder') {
                    url = `https://www.zugfinder.net/de/zug-${encodeURIComponent(letters)}_${encodeURIComponent(trainNum)}`;
                } else {
                    url = buildTrainBahnExpertUrl(`${letters} ${trainNum}`, departure);
                }
                openExternalUrlInNewTab(url, popup);
            });
        } catch (err) {
            console.error('[DBMRPP] Train-Name-Lookup-Fehler', err);
            if (popup && !popup.closed) popup.close();
            alert(T.trainLinkError);
        }
    }

    // Dynamic blocks belong in the body column, not appended to the flex card root.
    function tripBodyEl(tripDiv) {
        return tripDiv.querySelector('.dbmrpp-trip-body') || tripDiv;
    }

    function onNoteClick(btn) {
        const uuid = btn.getAttribute('data-uuid');
        const tripDiv = btn.closest('.dbmrpp-trip');
        if (!tripDiv) return;
        const existingArea = tripDiv.querySelector('.dbmrpp-note-area');
        if (existingArea) { existingArea.remove(); return; }
        const area = document.createElement('div');
        area.className = 'dbmrpp-note-area';
        const ta = document.createElement('textarea');
        ta.className = 'dbmrpp-note-edit';
        ta.placeholder = T.notePlaceholder;
        ta.value = tripNotes[uuid] || '';
        ta.rows = 2;
        ta.addEventListener('input', () => {
            const val = ta.value;
            // keep '' — a deleted key can't win the sync merge, the empty entry can
            tripNotes[uuid] = val.trim() ? val : '';
            saveTripNotes();
            scheduleWebDavSync();
            const existingDisplay = tripDiv.querySelector('.dbmrpp-note, .dbmrpp-note-details');
            if (existingDisplay) existingDisplay.remove();
            if (val.trim()) {
                const nd = document.createElement('div');
                nd.className = 'dbmrpp-note';
                nd.textContent = val;
                area.before(nd);
            }
            btn.classList.toggle('dbmrpp-note-btn-active', !!val.trim());
        });
        area.appendChild(ta);
        tripBodyEl(tripDiv).appendChild(area);
        ta.focus();
    }

    async function onAbweichungClick(btn, trip) {
        const tripDiv = btn.closest('.dbmrpp-trip');
        const existing = tripDiv.querySelector('.dbmrpp-abweichung-detail');
        if (existing) { existing.remove(); return; }
        const detailDiv = document.createElement('div');
        detailDiv.className = 'dbmrpp-abweichung-detail';
        try {
            await withLoadingIcon(btn, async () => {
                const msgs = await loadAbweichungMessages(trip);
                if (!msgs.length) {
                    detailDiv.textContent = T.abweichungNone;
                } else {
                    detailDiv.innerHTML = msgs.map(m => {
                        const text = (m && m.text) || '';
                        const html = isDeviationEntry(m) ? deviationTextHtml(text) : esc(text);
                        return `<div class="dbmrpp-abweichung-msg">${html}</div>`;
                    }).join('');
                }
            });
        } catch (err) {
            console.error('[DBMRPP] Abweichung-Fehler', err);
            detailDiv.textContent = T.abweichungError;
        }
        tripBodyEl(tripDiv).appendChild(detailDiv);
    }

    // Delegated per-trip button actions: selector → handler(btn, trip).
    // Entries with needsTrip: false read their data from the button's
    // attributes instead of a resolved trip object.
    const TRIP_ACTIONS = [
        { selector: '.dbmrpp-ics-link',         handler: (btn, trip) => withLoadingIcon(btn, () => downloadIcs(trip)) },
        { selector: '.dbmrpp-pdf-link',         handler: (btn, trip) => withLoadingIcon(btn, () => downloadPdf(trip)) },
        { selector: '.dbmrpp-json-link',        handler: (btn, trip) => withLoadingIcon(btn, () => downloadRawJson(trip)) },
        { selector: '.dbmrpp-pdf-upload',       handler: onTicketUploadClick },
        { selector: '.dbmrpp-raw-archive-btn',  handler: onRawArchiveClick },
        { selector: '.dbmrpp-geo-link',         handler: (btn, trip) => withLoadingIcon(btn, () => downloadGeo(trip)) },
        { selector: '.dbmrpp-delete-cache-btn', handler: (btn, trip) => { if (confirm(T.alertDeleteCachedTripConfirm)) deleteCachedTrip(trip); } },
        { selector: '.dbmrpp-route-ext-btn',    handler: onRouteExtClick },
        { selector: '.dbmrpp-route-provider-btn', handler: onRouteProviderClick },
        { selector: '.dbmrpp-share-btn',        handler: onShareClick },
        { selector: '.dbmrpp-fgr-btn',          handler: onFgrClick },
        { selector: '.dbmrpp-train-num-link',   needsTrip: false, handler: onTrainNumClick },
        { selector: '.dbmrpp-note-btn',         needsTrip: false, handler: onNoteClick },
        { selector: '.dbmrpp-abweichung-btn',   handler: onAbweichungClick },
    ];

    function bindTripActionHandlers(root, trips, orphans) {
        const getFilteredPool = () => {
            const isPast = activeView === 'past';
            return filterTrips(visibleTripPool(trips, orphans, isPast), filterState, isPast);
        };

        root.querySelector('.dbmrpp-ics-bulk').addEventListener('click', () => {
            const filtered = getFilteredPool();
            const icsTrips = filtered.filter(isIcsSupportedTrip);
            if (!icsTrips.length) { alert(T.alertNoTripsExport); return; }
            triggerDownload(
                new Blob([buildBulkIcs(icsTrips)], { type: 'text/calendar;charset=utf-8' }),
                `db-reisen-${new Date().toISOString().slice(0, 10)}.ics`
            );
        });
        root.querySelector('.dbmrpp-export').addEventListener('click', () => exportCsv(getFilteredPool()));
        root.querySelector('.dbmrpp-refresh').addEventListener('click', ev => withLoadingIcon(ev.currentTarget, () => run({ force: true })));

        root.addEventListener('click', async (ev) => {
            const findTrip = uuid =>
                trips.find(x => x.uuid === uuid) ||
                (pastTrips || []).find(x => x.uuid === uuid) ||
                orphans.find(x => x.uuid === uuid);
            for (const action of TRIP_ACTIONS) {
                const btn = ev.target.closest(action.selector);
                if (!btn) continue;
                ev.preventDefault();
                if (action.needsTrip === false) {
                    await action.handler(btn);
                } else {
                    const trip = findTrip(btn.getAttribute('data-uuid'));
                    if (trip) await action.handler(btn, trip);
                }
                return;
            }
        });
    }

    // Delegate from the root so filters survive #dbmrpp-content swaps.
    function bindFilterHandlers(root) {
        root.addEventListener('change', e => {
            const id = e.target.id;
            if (id === 'dbmrpp-from-sel') {
                filterState.from = e.target.value;
            } else if (id === 'dbmrpp-to-sel') {
                filterState.to = e.target.value;
            } else if (id === 'dbmrpp-tag-sel') {
                if (!e.target.value) return;
                if (!filterState.tags.includes(e.target.value)) {
                    filterState.tags.push(e.target.value);
                }
            } else {
                return;
            }
            rememberUiState();
            reRenderContent();
        });

        root.addEventListener('click', ev => {
            const dayBtn = ev.target.closest('.dbmrpp-day-btn');
            if (dayBtn) {
                filterState.days = Number(dayBtn.getAttribute('data-days'));
                rememberUiState();
                reRenderContent();
                return;
            }
            const tagRemove = ev.target.closest('.dbmrpp-tag-remove');
            if (tagRemove) {
                const tagId = tagRemove.getAttribute('data-tag');
                filterState.tags = filterState.tags.filter(t => t !== tagId);
                rememberUiState();
                reRenderContent();
                return;
            }
            if (ev.target.closest('.dbmrpp-changes-toggle')) {
                filterState.onlyProblems = !filterState.onlyProblems;
                rememberUiState();
                reRenderContent();
                return;
            }
            if (ev.target.closest('.dbmrpp-changelog-clear')) {
                if (!confirm(T.alertChangeLogClearConfirm)) return;
                try {
                    localStorage.removeItem(CHANGE_LOG_KEY);
                    localStorage.removeItem(TICKET_ACTIVITY_KEY);
                    localStorage.setItem(CHANGE_LOG_CLEARED_AT_KEY, new Date().toISOString());
                } catch (_) {}
                scheduleWebDavSync();
                reRenderContent();
                return;
            }
            const tab = ev.target.closest('.dbmrpp-view-tab');
            if (tab) {
                const view = tab.dataset.view;
                settingsOpen = view === 'settings' && !settingsOpen;
                if (view === 'settings' || view === activeView) {
                    syncPanelView(root);
                    return;
                }
                activeView = view;
                syncPanelView(root);
                if (!uiSettings.rememberFilter) {
                    filterState.from = ''; filterState.to = ''; filterState.tags = []; filterState.days = 0;
                    if (activeView === 'past') filterState.onlyProblems = false;
                }
                rememberUiState();
                reRenderContent();
            }
        });
    }

    // =========================================================
    // 18) HTML builders
    // =========================================================
    // ⓘ with a CSS-only bubble on hover/focus. Must stay outside <label>, or clicks toggle the checkbox.
    // span+tabindex, not <button>: Safari doesn't focus buttons on click.
    function settingsInfo(desc) {
        return `<span class="dbmrpp-settings-info" tabindex="0">${icon('info')}<span class="dbmrpp-settings-info-bubble">${desc}</span></span>`;
    }

    // One checkbox setting, optionally with an ⓘ bubble.
    // opts: desc (info text), disabled.
    function settingsToggle(id, checked, label, opts = {}) {
        return `<div class="dbmrpp-settings-row"><label class="dbmrpp-settings-toggle">
                        <input type="checkbox" id="${id}"${checked ? ' checked' : ''}${opts.disabled ? ' disabled' : ''}>
                        <span>${label}</span>
                    </label>${opts.desc ? settingsInfo(opts.desc) : ''}</div>`;
    }

    // Dependent provider/format dropdown; options is an array of [value, label].
    function settingsSelect(id, label, enabled, current, options) {
        return `<label class="dbmrpp-settings-provider dbmrpp-settings-sub">
                        <span>${label}</span>
                        <select id="${id}"${enabled ? '' : ' disabled'}>
                            ${options.map(([v, l]) => `<option value="${v}"${current === v ? ' selected' : ''}>${l}</option>`).join('')}
                        </select>
                    </label>`;
    }

    // Labelled text/password input row for the sync settings.
    // opts: type ('text' default), placeholder, autocomplete.
    function settingsInput(id, label, value, enabled, opts = {}) {
        return `<label class="dbmrpp-webdav-row">
                        <span>${label}</span>
                        <input type="${opts.type || 'text'}" id="${id}" class="dbmrpp-webdav-input" value="${esc(value)}"${opts.placeholder ? ` placeholder="${opts.placeholder}"` : ''}${opts.autocomplete ? ` autocomplete="${opts.autocomplete}"` : ''}${enabled ? '' : ' disabled'}>
                    </label>`;
    }

    function debugLogEntryCount() {
        try { return JSON.parse(localStorage.getItem(DEBUG_LOG_KEY) || '[]').length + _debugBuffer.length; }
        catch (_) { return _debugBuffer.length; }
    }

    function buildHTML(trips, orphans, changes, lastVisit) {
        // while a background refresh runs, the refresh button itself is the loading indicator
        const refreshBtn = dataIsStale
            ? `<button class="dbmrpp-refresh" disabled title="${T.ttStaleHint}${staleCachedAt ? ` (${T.staleAsOf} ${new Date(staleCachedAt).toLocaleString()})` : ''}">${icon('loading', 'dbmrpp-icon-spin')}</button>`
            : `<button class="dbmrpp-refresh" title="${T.ttReload}">${icon('refresh')}</button>`;
        return `
        <h2>
            <span class="dbmrpp-title-wrap">
                <span class="dbmrpp-title-text">${TITLE_BASE}${dbLogoSvg('dbmrpp-title-icon')}</span>
                <a class="dbmrpp-version-link" href="${CHANGELOG_URL}" target="_blank" rel="noopener noreferrer" title="${T.ttReleaseLog}">v${esc(SCRIPT_VERSION)}</a>
            </span>
            <span class="dbmrpp-header-actions">
                ${refreshBtn}
                <button class="dbmrpp-ics-bulk" title="${T.ttIcsBulk}">${icon('calendar')} ICS</button>
                <button class="dbmrpp-export"   title="${T.ttCsv}">CSV</button>
                <button class="dbmrpp-close" title="${T.ttClose}">${icon('close')}</button>
            </span>
        </h2>
        ${buildSettingsBar()}
        <div id="dbmrpp-content">${buildContent(trips, orphans, changes, lastVisit)}</div>
        ${buildViewTabs(changes)}`;
    }

    function buildSettingsBar() {
        return `
        <div class="dbmrpp-settings-bar">
            <div class="dbmrpp-settings-title">${T.settingsTitle}<button type="button" class="dbmrpp-settings-close dbmrpp-action-icon" title="${T.ttClose}">${icon('close')}</button></div>
            <details class="dbmrpp-settings-group" name="dbmrpp-settings-group" open>
                <summary>${T.settingsGroupGeneral}</summary>
                <div class="dbmrpp-settings-group-body">
                    ${settingsToggle('dbmrpp-setting-remember-filter', uiSettings.rememberFilter, T.settingsRememberFilter)}
                    ${settingsToggle('dbmrpp-setting-open-on-load', uiSettings.openOnLoad, T.settingsOpenOnLoad, { desc: T.settingsOpenOnLoadDesc })}
                    ${settingsToggle('dbmrpp-setting-show-cancelled-trips', uiSettings.showCancelledTrips, T.settingsShowCancelledTrips, { desc: T.settingsShowCancelledTripsDesc })}
                    ${settingsToggle('dbmrpp-setting-use-past-cache', uiSettings.usePastCache, T.settingsUsePastCacheLabel, { desc: T.settingsUsePastCacheDesc })}
                    ${settingsToggle('dbmrpp-setting-auto-detail', uiSettings.autoLoadDisruptionDetails, T.settingsAutoDetailLabel, { desc: T.settingsAutoDetailDesc })}
                </div>
            </details>
            <details class="dbmrpp-settings-group" name="dbmrpp-settings-group">
                <summary>${T.settingsGroupTripExports}</summary>
                <div class="dbmrpp-settings-group-body">
                    ${settingsToggle('dbmrpp-setting-show-geo-button', uiSettings.showGeoButton, T.settingsShowGeoButton, { desc: T.settingsShowGeoButtonDesc })}
                    ${settingsSelect('dbmrpp-setting-geo-format', T.settingsGeoFormat, uiSettings.showGeoButton, uiSettings['geo-format'], [
                        ['gpx', T.settingsGeoFormatGpx],
                        ['geojson', T.settingsGeoFormatGeojson],
                    ])}
                    ${settingsToggle('dbmrpp-setting-upload-tickets', uiSettings.uploadTicketsWebDav, T.settingsUploadTickets, { desc: T.settingsUploadTicketsDesc, disabled: !webdavReady() })}
                    ${settingsToggle('dbmrpp-setting-refresh-tickets', uiSettings.refreshTicketsOnLift, T.settingsRefreshTickets, { desc: T.settingsRefreshTicketsDesc, disabled: !ticketUploadReady() })}
                    ${settingsToggle('dbmrpp-setting-auto-tickets', uiSettings.autoArchiveTickets, T.settingsAutoTickets, { desc: T.settingsAutoTicketsDesc, disabled: !ticketUploadReady() })}
                    <div class="dbmrpp-settings-sub">
                        ${settingsToggle('dbmrpp-setting-past-tickets', uiSettings.archivePastTickets, T.settingsPastTickets, { desc: T.settingsPastTicketsDesc, disabled: !ticketUploadReady() || !uiSettings.autoArchiveTickets })}
                    </div>
                </div>
            </details>
            <details class="dbmrpp-settings-group" name="dbmrpp-settings-group">
                <summary>${T.settingsGroupExternalLinks}</summary>
                <div class="dbmrpp-settings-group-body">
                    <div class="dbmrpp-settings-check-group">
                        <div class="dbmrpp-settings-row"><span>${T.settingsRoutingProviders}</span>${settingsInfo(T.settingsRoutingProvidersDesc)}</div>
                        ${ROUTING_PROVIDERS.map(p => `<label class="dbmrpp-settings-toggle dbmrpp-settings-sub"><input type="checkbox" class="dbmrpp-routing-provider-cb" data-provider="${p}"${uiSettings.routingProviders.includes(p) ? ' checked' : ''}><span>${routingProviderLabel(p)}</span></label>`).join('')}
                    </div>
                    ${settingsToggle('dbmrpp-setting-train-links', uiSettings.trainLinksEnabled, T.settingsTrainLinksEnabled, { desc: T.settingsTrainLinksDesc })}
                    ${settingsSelect('dbmrpp-setting-traininfo-provider', T.settingsTrainLinkProvider, uiSettings.trainLinksEnabled, uiSettings['traininfo-provider'], [
                        ['bahn.expert', T.settingsTrainProviderBahnExpert],
                        ['zugfinder', T.settingsTrainProviderZugfinder],
                    ])}
                </div>
            </details>
            <details class="dbmrpp-settings-group" name="dbmrpp-settings-group">
                <summary>${T.settingsGroupData}</summary>
                <div class="dbmrpp-settings-group-body">
                    <div class="dbmrpp-settings-btn-row dbmrpp-settings-row">
                        <button class="dbmrpp-export-backup dbmrpp-settings-action">${T.settingsExportBackup}</button>
                        ${settingsToggle('dbmrpp-setting-export-creds', exportCredsChecked, esc(T.settingsExportCreds))}
                        ${settingsInfo(esc(T.settingsSnapshotDataDesc))}
                    </div>
                    <button class="dbmrpp-import-backup dbmrpp-settings-action">${T.settingsImportBackup}</button>
                    <button class="dbmrpp-settings-action dbmrpp-reset-all" title="${T.ttReset}">${T.settingsResetAll}</button>
                </div>
            </details>
            <details class="dbmrpp-settings-group" name="dbmrpp-settings-group">
                <summary>${esc(T.settingsGroupSync)}</summary>
                <div class="dbmrpp-settings-group-body">
                    ${settingsToggle('dbmrpp-webdav-enabled', webdavConfig.enabled, esc(T.settingsWebDavEnabled), { desc: esc(T.settingsWebDavSyncDesc) })}
                    ${settingsInput('dbmrpp-webdav-url', esc(T.settingsWebDavUrl), webdavConfig.folder, webdavConfig.enabled, { placeholder: 'https://…/dbmrpp/' })}
                    ${settingsInput('dbmrpp-webdav-username', esc(T.settingsWebDavUsername), webdavConfig.username, webdavConfig.enabled, { autocomplete: 'off' })}
                    ${settingsInput('dbmrpp-webdav-password', esc(T.settingsWebDavPassword), webdavConfig.password, webdavConfig.enabled, { type: 'password', autocomplete: 'new-password' })}
                    <div class="dbmrpp-settings-btn-row">
                        <button class="dbmrpp-settings-action dbmrpp-webdav-save">${esc(T.settingsWebDavSave)}</button>
                        <button class="dbmrpp-settings-action dbmrpp-webdav-sync-now"${webdavReady() ? '' : ' disabled'}>${esc(T.settingsWebDavSyncNow)}</button>
                    </div>
                    <div id="dbmrpp-webdav-status" class="dbmrpp-settings-status">${esc(webdavSyncStatusText())}</div>
                    <hr class="dbmrpp-settings-hr">
                    ${settingsToggle('dbmrpp-caldav-enabled', caldavConfig.enabled, esc(T.settingsCalDavEnabled), { desc: esc(T.settingsCalDavSyncDesc) })}
                    ${settingsInput('dbmrpp-caldav-url', esc(T.settingsCalDavUrl), caldavConfig.url, caldavConfig.enabled, { placeholder: 'https://…/dav/calendars/user/trips/' })}
                    ${settingsInput('dbmrpp-caldav-username', esc(T.settingsCalDavUsername), caldavConfig.username, caldavConfig.enabled, { autocomplete: 'off' })}
                    ${settingsInput('dbmrpp-caldav-password', esc(T.settingsCalDavPassword), caldavConfig.password, caldavConfig.enabled, { type: 'password', autocomplete: 'new-password' })}
                    ${settingsToggle('dbmrpp-caldav-include-past', caldavConfig.includePastTrips, esc(T.settingsCalDavIncludePast), { desc: esc(T.settingsCalDavIncludePastDesc), disabled: !caldavConfig.enabled })}
                    ${settingsToggle('dbmrpp-caldav-include-cached', caldavConfig.includeCachedTrips, esc(T.settingsCalDavIncludeCached), { desc: esc(T.settingsCalDavIncludeCachedDesc), disabled: !(caldavConfig.enabled && caldavConfig.includePastTrips) })}
                    ${settingsToggle('dbmrpp-caldav-include-leistung', caldavConfig.includeLeistungTickets, esc(T.settingsCalDavIncludeLeistung), { desc: esc(T.settingsCalDavIncludeLeistungDesc), disabled: !caldavConfig.enabled })}
                    <div class="dbmrpp-settings-btn-row">
                        <button class="dbmrpp-settings-action dbmrpp-caldav-save">${esc(T.settingsCalDavSave)}</button>
                        <button class="dbmrpp-settings-action dbmrpp-caldav-discover"${caldavConfig.enabled ? '' : ' disabled'}>${esc(T.settingsCalDavDiscover)}</button>
                        <button class="dbmrpp-settings-action dbmrpp-caldav-push-now"${caldavConfig.enabled && caldavConfig.url ? '' : ' disabled'}>${esc(T.settingsCalDavSyncNow)}</button>
                    </div>
                    <div id="dbmrpp-caldav-calendars" class="dbmrpp-settings-status"></div>
                    <div id="dbmrpp-caldav-status" class="dbmrpp-settings-status">${esc(calDavSyncStatusText())}</div>
                </div>
            </details>
            <details class="dbmrpp-settings-group" name="dbmrpp-settings-group">
                <summary>${T.settingsGroupDev}</summary>
                <div class="dbmrpp-settings-group-body">
                    ${settingsToggle('dbmrpp-setting-show-json-button', uiSettings.showJsonButton, T.settingsShowJsonButton, { desc: T.settingsShowJsonButtonDesc })}
                    <button class="dbmrpp-settings-bulk-json dbmrpp-settings-action">${T.settingsDownloadBulkJson}</button>
                    ${settingsToggle('dbmrpp-setting-archive-raw-api', uiSettings.archiveRawApi, T.settingsArchiveRawApi, { desc: T.settingsArchiveRawApiDesc, disabled: !webdavReady() })}
                    <div class="dbmrpp-settings-sub">
                        ${settingsToggle('dbmrpp-setting-archive-raw-incidental', uiSettings.archiveRawIncidental, T.settingsArchiveRawIncidental, { desc: T.settingsArchiveRawIncidentalDesc, disabled: !rawArchiveReady() })}
                    </div>
                    ${settingsToggle('dbmrpp-setting-debug-logging', uiSettings.debugLogging, T.settingsDebugLogging, { desc: T.settingsDebugLoggingDesc })}
                    ${uiSettings.debugLogging ? `<div class="dbmrpp-settings-btn-row">
                        <button class="dbmrpp-debug-log-copy dbmrpp-settings-action">${esc(T.settingsDebugLogCopy)}</button>
                        <button class="dbmrpp-debug-log-clear dbmrpp-settings-action">${esc(T.settingsDebugLogClear)}</button>
                        <span class="dbmrpp-debug-log-count dbmrpp-settings-status">${esc(T.settingsDebugLogEntries(debugLogEntryCount()))}</span>
                    </div>` : ''}
                    ${unmappedEnumCount() > 0 ? `<div class="dbmrpp-settings-btn-row">
                        <button class="dbmrpp-unmapped-enum-copy dbmrpp-settings-action">${esc(T.settingsUnmappedEnumCopy)}</button>
                        <button class="dbmrpp-unmapped-enum-clear dbmrpp-settings-action">${esc(T.settingsUnmappedEnumClear)}</button>
                        <span class="dbmrpp-unmapped-enum-count dbmrpp-settings-status">${esc(T.settingsUnmappedEnumEntries(unmappedEnumCount()))}</span>
                    </div>` : ''}
                </div>
            </details>
            <details class="dbmrpp-settings-group" name="dbmrpp-settings-group">
                <summary>${esc(T.settingsCustomTags)}</summary>
                <div class="dbmrpp-settings-group-body">
                    ${customTagDefs.map(def => `<div class="dbmrpp-custom-tag-def-row">
                        <span class="dbmrpp-tag dbmrpp-tag-${def.color}">${esc(def.label)}</span>
                        <button class="dbmrpp-custom-tag-edit dbmrpp-settings-action" data-id="${esc(def.id)}" title="${esc(T.customTagEditTt)}">${icon('pencil')}</button>
                        <button class="dbmrpp-custom-tag-delete dbmrpp-settings-action" data-id="${esc(def.id)}" title="${esc(T.customTagDeleteTt)}">×</button>
                    </div>`).join('')}
                    <div class="dbmrpp-custom-tag-create">
                        <input type="text" id="dbmrpp-custom-tag-name" placeholder="${esc(T.customTagNamePlaceholder)}">
                        <select id="dbmrpp-custom-tag-color">
                            <option value="info">${esc(T.customTagColorInfo)}</option>
                            <option value="ok">${esc(T.customTagColorOk)}</option>
                            <option value="warn">${esc(T.customTagColorWarn)}</option>
                            <option value="bad">${esc(T.customTagColorBad)}</option>
                        </select>
                        <button id="dbmrpp-custom-tag-add" class="dbmrpp-settings-action">${esc(T.customTagAdd)}</button>
                    </div>
                </div>
            </details>
        </div>`;
    }

    // Kept out of buildHTML so reRenderContent can swap only this container.
    function buildContent(trips, orphans, changes, lastVisit) {
        if (activeView === 'changes') {
            const lastVisitTxt = lastVisit ? new Date(lastVisit).toLocaleString(DATE_LOCALE) : T.neverVisited;
            return buildChangeLogSection(changes, lastVisit, lastVisitTxt);
        }
        const isPast = activeView === 'past';

        const sourcePool = visibleTripPool(trips, orphans, isPast);
        const filtered    = filterTrips(sourcePool, filterState, isPast);
        const dayFiltered = filterTrips(sourcePool, { from: '', to: '', days: filterState.days, onlyProblems: false, tags: [] }, isPast);
        const availableTags = collectAvailableTags(filtered);
        const fromOptions = [...new Set(
            dayFiltered.filter(t => !filterState.to   || t.to   === filterState.to).map(t => t.from).filter(Boolean)
        )].sort();
        const toOptions = [...new Set(
            dayFiltered.filter(t => !filterState.from || t.from === filterState.from).map(t => t.to).filter(Boolean)
        )].sort();
        const count = `${filtered.length}/${sourcePool.length}`;
        return buildTripSection(filtered, sourcePool, isPast, buildFilterBar(fromOptions, toOptions, availableTags, isPast, count));
    }

    function buildFilterBar(fromOptions, toOptions, availableTags, isPast, count) {
        const opt = (val, options) => options.map(v =>
            `<option value="${esc(v)}"${filterState[val] === v ? ' selected' : ''}>${esc(v)}</option>`
        ).join('');
        return `
        <div class="dbmrpp-filter-bar">
                    <div class="dbmrpp-filter-row dbmrpp-filter-row-top">
                        <select class="dbmrpp-select" id="dbmrpp-from-sel">
                            <option value="">${T.fromAll}</option>${opt('from', fromOptions)}
                        </select>
                        <select class="dbmrpp-select" id="dbmrpp-to-sel">
                            <option value="">${T.toAll}</option>${opt('to', toOptions)}
                        </select>
                        <select class="dbmrpp-select" id="dbmrpp-tag-sel">
                            <option value="">${T.tagsLabel}</option>
                            ${availableTags.map(tagId => `<option value="${esc(tagId)}">${esc(getTagLabel(tagId))}</option>`).join('')}
                        </select>
                    </div>
                    <div class="dbmrpp-filter-row dbmrpp-filter-row-bottom">
                        <div class="dbmrpp-day-btns">
                            ${[0, 7, 30, 90].map(d =>
                                    `<button class="dbmrpp-day-btn${filterState.days === d ? ' active' : ''}" data-days="${d}">${d === 0 ? T.dayAll : T.dayN(d)}</button>`
                            ).join('')}
                        </div>
                        ${filterState.tags.length > 0 ? `<div class="dbmrpp-selected-tags">${filterState.tags.map(t => `<span class="dbmrpp-tag-filter">${esc(getTagLabel(t))} <button class="dbmrpp-tag-remove" data-tag="${esc(t)}">×</button></span>`).join('')}</div>` : ''}
                        ${isPast ? '' : `<button class="dbmrpp-changes-toggle${filterState.onlyProblems ? ' active' : ''}">${T.onlyIssues}</button>`}
                        <span class="dbmrpp-view-count">${count}</span>
                    </div>
        </div>`;
    }

    function buildViewTabs(changes) {
        const count = changes.neu.length + changes.geaendert.length + changes.entfernt.length;
        const badge = !changesBadgeSeen && count ? `<span class="dbmrpp-tab-badge">${count}</span>` : '';
        const views = [
            ['current', T.tabUpcoming, 'calendar'],
            ['past', T.tabPast, 'history'],
            ['changes', T.tabChanges, 'bell'],
            ['settings', T.ttSettings, 'settings']
        ];
        return `
            <div class="dbmrpp-view-tabs">
                ${views.map(([view, label, glyph]) =>
                    `<button type="button" class="dbmrpp-view-tab" data-view="${view}">${icon(glyph)}${label}${view === 'changes' ? badge : ''}</button>`
                ).join('')}
            </div>`;
    }

    function buildTripSection(filtered, sourcePool, isPast, filterBarHtml) {
        // past trips derive from auftraege, which the render cache doesn't hold
        const empty = isPast && !auftraegeCache ? T.panelLoading
            : filtered.length !== sourcePool.length ? T.noTripsFilter : T.noTrips;
        return `
        <div class="dbmrpp-section">
            ${filterBarHtml}
            <div class="dbmrpp-scroll-area">
                ${filtered.map(renderTripLine).join('') || `<em>${empty}</em>`}
            </div>
        </div>`;
    }

    function renderTicketActivity(group) {
        const { items, detectedAt } = group;
        const saved = items.filter(i => i.kind === 'saved').length;
        const updated = items.filter(i => i.kind === 'updated').length;
        const pause = items.find(i => i.kind === 'paused');
        const messages = [
            saved && T.ticketsSaved(saved),
            updated && T.ticketsUpdated(updated),
            items.some(i => i.kind === 'failed') && T.ticketSaveFailed,
            items.some(i => i.kind === 'unavailable') && T.ticketUnavailable,
            pause && T.ticketsPaused(formatDateTime(pause.until)),
            items.some(i => i.kind === 'session') && T.ticketsPausedSession
        ].filter(Boolean);
        const rows = items.map(i => {
            const result = i.kind === 'saved' ? T.ticketsSaved(1) :
                i.kind === 'updated' ? T.ticketsUpdated(1) :
                i.kind === 'unavailable' ? T.ticketUnavailable : T.ticketSaveFailed;
            return `<div>${esc(i.departure ? formatDate(i.departure) : '')} ${esc(i.route)} · ${esc(result)}</div>`;
        });
        return `<details class="dbmrpp-ticket-activity">
            <summary>${esc(formatDateTime(detectedAt))} · ${esc(messages.join(' · '))}</summary>
            ${rows.join('')}
        </details>`;
    }

    // Archived log, newest run first, grouped by detectedAt (shared by all
    // entries of one detection run). The current diff is already mirrored in
    // by syncChangeLog; groups newer than lastVisit are this visit's findings
    // and get the highlight background.
    function buildChangeLogSection(changes, lastVisit, lastVisitTxt) {
        const hasChanges = changes.neu.length || changes.geaendert.length || changes.entfernt.length;
        const noChangesLine = hasChanges || !lastVisit ? '' : `<div class="dbmrpp-changes-none">${T.noChangesSince(esc(lastVisitTxt))}</div>`;
        const log = loadChangeLog();
        const groups = [];
        for (const e of log) {
            const last = groups[groups.length - 1];
            if (last && last.detectedAt === e.detectedAt) last.entries.push(e);
            else groups.push({ detectedAt: e.detectedAt, entries: [e] });
        }
        groups.push(...loadTicketActivity());
        groups.sort((a, b) => Date.parse(b.detectedAt) - Date.parse(a.detectedAt));
        const newCutoff = lastVisit ? Date.parse(lastVisit) : Infinity;
        const kindBadge = k =>
            k === 'neu'      ? `<span class="dbmrpp-tag dbmrpp-tag-ok">${T.changeLogNew}</span> ` :
            k === 'entfernt' ? `<span class="dbmrpp-tag dbmrpp-tag-bad">${T.changesRemoved}</span> ` : '';
        return `
        <div class="dbmrpp-section">
            <div class="dbmrpp-changes-scope">
                ${T.changeLogScope}
                ${groups.length ? `<button class="dbmrpp-changelog-clear" title="${esc(T.ttChangeLogClear)}">${icon('trash')}</button>` : ''}
            </div>
            <div class="dbmrpp-scroll-area">
                ${noChangesLine || (!log.length ? `<div class="dbmrpp-changes-none">${T.changeLogEmpty}</div>` : '')}
                ${groups.map(g => g.items ? renderTicketActivity(g) : `
                <div${Date.parse(g.detectedAt) > newCutoff ? ' class="dbmrpp-changes-new"' : ''}>
                    <h4>${esc(formatDateTime(g.detectedAt))}</h4>
                    ${g.entries.map(e => renderChangeLine(e, e.kind === 'entfernt', kindBadge(e.kind))).join('')}
                </div>`).join('')}
            </div>
        </div>`;
    }

    // =========================================================
    // 19) Trip rendering
    // =========================================================
    function buildDetailUrl(t) {
        const params = new URLSearchParams();
        if (t.auftragsnummer) params.set('auftragsnummer', t.auftragsnummer);
        const rkUuid = (t && t.ids && t.ids.reisekettenUuid) || t.uuid;
        if (rkUuid)           params.set('reisekettenuuid', rkUuid);
        const locale = location.pathname.match(/^(\/[a-z]{2})\//)?.[1] || '';
        return `${location.origin}${locale}/buchung/reise?${params.toString()}`;
    }

    function tripRouteLabel(t) {
        const fromLabel = t && (t.from || t.fromExtId) ? (t.from || t.fromExtId) : null;
        const toLabel = t && (t.to || t.toExtId) ? (t.to || t.toExtId) : null;
        return (fromLabel || toLabel)
            ? `${fromLabel || '?'} → ${toLabel || '?'}`
            : (t.leistungsname || t.name || '?');
    }

    function renderRouteLink(t) {
        const label = tripRouteLabel(t);
        if (t.isFromHistoryCache)
            return `<span class="dbmrpp-route-link dbmrpp-route-cached">${esc(label)}</span>`;
        return `<a class="dbmrpp-route-link" href="${esc(buildDetailUrl(t))}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
    }

    // Shared template for the per-trip action-icon buttons.
    function actionButton(cls, t, title, icon) {
        return ` <button type="button" class="${cls} dbmrpp-action-icon" data-uuid="${esc(t.uuid)}" title="${title}">${icon}</button>`;
    }

    // Shared template for action-icon buttons that open a dropdown of choices
    // instead of acting directly. `summaryCls` marks the icon itself (e.g. to
    // highlight that a choice is already active).
    function actionDetails(title, icon, itemsHtml, summaryCls = '') {
        return ` <details class="dbmrpp-action-details"><summary class="dbmrpp-action-icon${summaryCls ? ' ' + summaryCls : ''}" title="${title}">${icon}</summary><div class="dbmrpp-action-picker">${itemsHtml}</div></details>`;
    }

    function renderDeleteCacheBtn(t) {
        if (!t.isFromHistoryCache) return '';
        return actionButton('dbmrpp-delete-cache-btn', t, T.deleteCachedTripTooltip, icon('trash'));
    }

    function renderShareLink(t) {
        if (t.isPastTrip) return '';
        if (t.fromReiseketten ? t.isOrphaned : (!t.auftragsnummer || !t.kundenwunschId)) return '';
        return actionButton('dbmrpp-share-btn', t, T.shareTooltip, icon('share'));
    }

    function isRoutingEligibleTrip(t) {
        if (!t || !t.fromReiseketten || t.isOrphaned || t.isPastTrip) return false;
        return tripEndTime(t) > Date.now();
    }

    function renderExternalRouteLink(t) {
        const providers = uiSettings.routingProviders;
        if (!providers.length) return '';
        if (!isRoutingEligibleTrip(t)) return '';
        if (providers.length === 1) return actionButton('dbmrpp-route-ext-btn', t, T.routeTooltip, icon('compass'));
        const items = providers.map(p =>
            `<button type="button" class="dbmrpp-route-provider-btn" data-uuid="${esc(t.uuid)}" data-provider="${esc(p)}">${esc(routingProviderLabel(p))}</button>`
        ).join('');
        return actionDetails(T.routeTooltip, icon('compass'), items);
    }

    function renderAbweichungBtn(t) {
        if (!t.relevanteAbweichung || !t.fromReiseketten || t.isPastTrip) return '';
        return actionButton('dbmrpp-abweichung-btn', t, T.abweichungTooltip, icon('warning'));
    }

    function renderIcsLink(t) {
        if (!isIcsSupportedTrip(t)) return '';
        return actionButton('dbmrpp-ics-link', t, T.icsTooltip, icon('calendar'));
    }

    function isIcsSupportedTrip(t) {
        if (!t || t.isVerbundticket) return false;
        // kalender API needs a booking that still exists in the account
        if (t.isFromHistoryCache) return false;
        // LEISTUNG-only products (for example many bike tickets) cannot be exported via kalender API.
        if (t.isLeistungTicket || t.positionTyp === 'LEISTUNG') return false;
        return (t.typ === 'AUFTRAG' && t.auftragsnummer && t.nachname)
            || t.typ === 'FREI'
            || t.typ === 'WIEDERHOLEND';
    }

    // data-lb lets refreshTicketButtons update every card sharing the ticket.
    function renderPdfLink(t) {
        if (outsideTicketWindow(t)) {
            const saved = ticketArchive[t.leistungsbuendelId];
            if (!saved?.path || !webdavReady()) return '';
            const title = `${T.pdfArchiveTooltip}\n${T.ticketStoredAt(formatDateTime(saved.t))}`;
            return actionButton('dbmrpp-pdf-link dbmrpp-raw-archive-full', t, esc(title), icon('receipt'));
        }
        if (!hasTicketPdf(t)) return '';
        if (!ticketUploadReady()) return actionButton('dbmrpp-pdf-link', t, T.pdfTooltip, icon('receipt'));
        const { cls, title } = ticketBtnState(t.leistungsbuendelId);
        return ` <button type="button" class="dbmrpp-pdf-upload${cls} dbmrpp-action-icon" data-uuid="${esc(t.uuid)}" data-lb="${esc(t.leistungsbuendelId)}" title="${esc(title)}">${icon('receipt')}</button>`;
    }

    function renderRawJsonLink(t) {
        if (uiSettings.showJsonButton === false) return '';
        if (!t.uuid) return '';
        return actionButton('dbmrpp-json-link', t, T.rawJsonTooltip, icon('fileBracesCorner'));
    }

    // data-rk/data-ao let refreshRawArchiveButtons update the state in place.
    function renderRawArchiveBtn(t) {
        if (!rawArchiveReady()) return '';
        if (t.isFromHistoryCache) {
            const ids = getTripIds(t);
            const { cls, title } = rawArchiveBtnState(ids.reisekettenUuid, ids.auftragsnummer, true);
            if (!cls) return '';
            return ` <span class="dbmrpp-action-icon${cls}" role="img" aria-label="${esc(title)}" title="${esc(title)}">${icon('archive')}</span>`;
        }
        const rk = t.fromReiseketten ? t.uuid : '';
        const ao = t.auftragsnummer || '';
        if (!rk && !ao) return '';
        const { cls, title } = rawArchiveBtnState(rk, ao);
        return ` <button type="button" class="dbmrpp-raw-archive-btn${cls} dbmrpp-action-icon" data-uuid="${esc(t.uuid)}" data-rk="${esc(rk)}" data-ao="${esc(ao)}" title="${esc(title)}">${icon('archive')}</button>`;
    }

    function renderGeoLink(t) {
        if (!uiSettings.showGeoButton) return '';
        if (!t?.fromReiseketten || !t.uuid || t.isPastTrip) return '';
        const tooltip = uiSettings['geo-format'] === 'geojson' ? T.geojsonTooltip : T.gpxTooltip;
        return actionButton('dbmrpp-geo-link', t, tooltip, icon('route'));
    }

    function renderFahrgastrechteBtn(t) {
        if (!t.auftragsnummer || !t.isPastTrip) return '';
        // Once a claim is known it is rendered permanently in the meta area,
        // so the query button has no further purpose.
        const stored = fgrClaims[t.auftragsnummer];
        if (stored && stored.claims && stored.claims.length) return '';
        return actionButton('dbmrpp-fgr-btn', t, T.fgrBtnTooltip, icon('scale'));
    }

    function parseCtxReconStops(ctxRecon) {
        const text = String(ctxRecon || '');
        if (!text) return [];
        const stops = [];
        const nameRe = /@O=([^@$§¶]+)/g;
        let match;
        while ((match = nameRe.exec(text)) !== null) {
            const name = match[1] ? match[1].trim() : '';
            const segStart = match.index;
            const segEnd = (() => {
                const d = text.indexOf('$', segStart);
                const s = text.indexOf('§', segStart);
                const p = text.indexOf('¶', segStart);
                const candidates = [d, s, p].filter(i => i !== -1);
                return candidates.length ? Math.min(...candidates) : text.length;
            })();
            const segment = text.slice(segStart, segEnd);
            const lMatch = /@L=([^@$§¶]+)/.exec(segment);
            if (!lMatch) continue;
            const coord = coordFromHaltId(segment);
            if (!coord) continue;

            stops.push({
                name,
                lon: coord.lon,
                lat: coord.lat,
                id: String(lMatch[1] || '').trim()
            });
        }
        return stops;
    }

    function parseCtxReconCoordinates(ctxRecon) {
        const points = parseCtxReconStops(ctxRecon).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon));
        if (!points.length) return null;
        return {
            from: points[0],
            to: points[points.length - 1]
        };
    }

    function extractRoutingEndpointsFromCtxRecon(ctxRecon, t) {
        const stops = parseCtxReconStops(ctxRecon);
        if (!stops.length) return null;
        const first = stops[0];
        const last = stops[stops.length - 1];
        return {
            fromId: first.id,
            toId: last.id,
            fromName: t && t.from ? t.from : first.name,
            toName: t && t.to ? t.to : last.name
        };
    }

    function getTimeZoneOffsetMinutes(timeZone, date) {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone,
            timeZoneName: 'shortOffset',
            hour: '2-digit'
        }).formatToParts(date);
        const tzPart = parts.find(p => p.type === 'timeZoneName');
        const raw = tzPart ? tzPart.value : 'GMT+0';
        const m = /^GMT([+-])(\d{1,2})(?::?(\d{2}))?$/.exec(raw);
        if (!m) return 0;
        const sign = m[1] === '-' ? -1 : 1;
        const hh = Number(m[2]) || 0;
        const mm = Number(m[3]) || 0;
        return sign * (hh * 60 + mm);
    }

    function berlinLocalIsoToUtcIso(localIso) {
        const txt = String(localIso || '').trim();
        if (!txt) return '';
        const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(txt);
        if (!m) {
            const compact = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?$/.exec(txt);
            if (compact) {
                const y = Number(compact[1]);
                const mo = Number(compact[2]);
                const d = Number(compact[3]);
                const h = Number(compact[4]);
                const mi = Number(compact[5]);
                const s = Number(compact[6] || 0);

                const guessUtc = Date.UTC(y, mo - 1, d, h, mi, s);
                const off1 = getTimeZoneOffsetMinutes('Europe/Berlin', new Date(guessUtc));
                const utc1 = guessUtc - off1 * 60000;
                const off2 = getTimeZoneOffsetMinutes('Europe/Berlin', new Date(utc1));
                const utc2 = guessUtc - off2 * 60000;
                return new Date(utc2).toISOString().replace('.000Z', 'Z');
            }
            const parsed = new Date(txt);
            return isNaN(parsed.getTime()) ? '' : parsed.toISOString().replace('.000Z', 'Z');
        }
        const y = Number(m[1]);
        const mo = Number(m[2]);
        const d = Number(m[3]);
        const h = Number(m[4]);
        const mi = Number(m[5]);
        const s = Number(m[6] || 0);

        const guessUtc = Date.UTC(y, mo - 1, d, h, mi, s);
        const off1 = getTimeZoneOffsetMinutes('Europe/Berlin', new Date(guessUtc));
        const utc1 = guessUtc - off1 * 60000;
        const off2 = getTimeZoneOffsetMinutes('Europe/Berlin', new Date(utc1));
        const utc2 = guessUtc - off2 * 60000;
        return new Date(utc2).toISOString().replace('.000Z', 'Z');
    }

    function berlinLocalIsoToOffsetIso(localIso) {
        const txt = String(localIso || '').trim();
        const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(txt);
        if (!m) return '';
        const y = Number(m[1]);
        const mo = Number(m[2]);
        const d = Number(m[3]);
        const h = Number(m[4]);
        const mi = Number(m[5]);
        const s = Number(m[6] || 0);

        const guessUtc = Date.UTC(y, mo - 1, d, h, mi, s);
        const off1 = getTimeZoneOffsetMinutes('Europe/Berlin', new Date(guessUtc));
        const utc1 = guessUtc - off1 * 60000;
        const off2 = getTimeZoneOffsetMinutes('Europe/Berlin', new Date(utc1));

        const pad = n => String(n).padStart(2, '0');
        const sign = off2 < 0 ? '-' : '+';
        const absOff = Math.abs(off2);
        return `${m[1]}-${m[2]}-${m[3]}T${pad(h)}:${pad(mi)}:${pad(s)}${sign}${pad(Math.floor(absOff / 60))}:${pad(absOff % 60)}`;
    }

    function logRoutingUrlUnavailable(reason, details = {}) {
        try {
            console.warn('[DBMRPP] routing unavailable:', reason, details);
        } catch (_) {}
    }

    function logTrainUrlUnavailable(reason, details = {}) {
        try {
            console.warn('[DBMRPP] train link unavailable:', reason, details);
        } catch (_) {}
    }

    // Filtering by ROUTING_PROVIDERS keeps canonical order and dedupes.
    function normalizeRoutingProviders(v) {
        return Array.isArray(v) ? ROUTING_PROVIDERS.filter(p => v.includes(p)) : [];
    }

    function routingProviderLabel(p) {
        return {
            'bahn.de': T.settingsRoutingProviderBahnDe,
            'bahn.expert': T.settingsRoutingProviderBahnExpert,
            'bleibzuhause.com': T.settingsRoutingProviderBleibZuHause,
            'chuuchuu.com': T.settingsRoutingProviderChuuchuu,
            'transitous.org': T.settingsRoutingProviderTransitous,
        }[p] || p;
    }

    function normalizeTrainProvider(v) {
        return TRAIN_PROVIDERS.includes(v) ? v : 'bahn.expert';
    }

    function tripDiagFields(t) {
        return {
            uuid: t.uuid,
            typ: t.typ,
            status: t.status,
            isNichtRekonstruierbar: t.status === 'NICHT_REKONSTRUIERBAR',
            departure: t.departure
        };
    }

    // Deep link into bahn.de's own connection search. Minimal A/O/L location
    // keys are accepted; hd is Berlin-local without offset, hza=D anchors it
    // as departure time, sts=true triggers the search on load.
    function buildBahnDeUrl(endpoints, t) {
        const localDateTime = String(t.departure).slice(0, 16);
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localDateTime)) {
            logRoutingUrlUnavailable('invalid-departure-time-bahn-de', tripDiagFields(t));
            return null;
        }
        const params = new URLSearchParams();
        params.set('sts', 'true');
        params.set('so', endpoints.fromName || '');
        params.set('zo', endpoints.toName || '');
        params.set('soid', `A=1@O=${endpoints.fromName || ''}@L=${endpoints.fromId}@`);
        params.set('zoid', `A=1@O=${endpoints.toName || ''}@L=${endpoints.toId}@`);
        params.set('hd', `${localDateTime}:00`);
        params.set('hza', 'D');
        params.set('ar', 'false');
        return `https://www.bahn.de/buchung/fahrplan/suche#${params.toString()}`;
    }

    function buildBahnExpertUrl(endpoints, t) {
        const utcIso = berlinLocalIsoToUtcIso(t.departure || '');
        if (!utcIso) {
            logRoutingUrlUnavailable('invalid-departure-time-bahn-expert', tripDiagFields(t));
            return null;
        }
        return `https://bahn.expert/routing/${encodeURIComponent(endpoints.fromId)}/${encodeURIComponent(endpoints.toId)}/${encodeURIComponent(utcIso)}/`;
    }

    function buildTransitousUrl(endpoints, routingCtxRecon, t) {
        const coords = parseCtxReconCoordinates(routingCtxRecon);
        if (!coords || !coords.from || !coords.to) {
            logRoutingUrlUnavailable('missing-coordinates-transitous', {
                ...tripDiagFields(t),
                hasCtxRecon: !!routingCtxRecon,
                parsedStops: parseCtxReconStops(routingCtxRecon || '').length
            });
            return null;
        }

        const utcIso = berlinLocalIsoToUtcIso(t.departure || '');
        if (!utcIso) {
            logRoutingUrlUnavailable('invalid-departure-time-transitous', tripDiagFields(t));
            return null;
        }
        // We look for the connection based on the geographical coordinates, which will add some walking at the start. To compensate for that, we set the departure time a few minutes earlier than the actual train departure, so that the correct connection is more likely to be found.
        const departureTime = new Date(utcIso);
        departureTime.setMinutes(departureTime.getMinutes() - 5);
        const adjustedTime = departureTime.toISOString().replace('.000Z', 'Z');

        const params = new URLSearchParams();
        params.set('time', adjustedTime);
        params.set('fromPlace', `${coords.from.lat},${coords.from.lon}`);
        params.set('toPlace', `${coords.to.lat},${coords.to.lon}`);
        params.set('fromName', endpoints.fromName || '');
        params.set('toName', endpoints.toName || '');
        return `https://api.transitous.org/?${params.toString()}`;
    }

    function buildChuuchuuUrl(endpoints, t) {
        const localDateTime = String(t.departure).slice(0, 16);
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localDateTime)) {
            logRoutingUrlUnavailable('invalid-departure-time-chuuchuu', tripDiagFields(t));
            return null;
        }
        const params = new URLSearchParams();
        params.set('from', endpoints.fromId);
        params.set('to', endpoints.toId);
        params.set('fromName', endpoints.fromName || '');
        params.set('toName', endpoints.toName || '');
        params.set('date', localDateTime);
        return `https://chuuchuu.com/journeys?${params.toString()}`;
    }

    function buildBleibZuHauseUrl(endpoints, t) {
        const offsetIso = berlinLocalIsoToOffsetIso(t.departure || '');
        if (!offsetIso) {
            logRoutingUrlUnavailable('invalid-departure-time-bleibzuhause', tripDiagFields(t));
            return null;
        }
        const params = new URLSearchParams();
        params.set('fromId', endpoints.fromId);
        params.set('toId', endpoints.toId);
        if (endpoints.fromName) params.set('from', endpoints.fromName);
        if (endpoints.toName) params.set('to', endpoints.toName);
        params.set('when', offsetIso);
        // URLSearchParams encodes '+' as %2B, matching the offset requirement.
        return `https://bleibzuhause.com/fahrplan?${params.toString()}`;
    }

    async function getExternalRoutingUrl(t, provider) {
        if (!t || !t.uuid || !t.departure || !t.fromReiseketten) {
            logRoutingUrlUnavailable('invalid-trip-input', {
                hasTrip: !!t,
                uuid: t && t.uuid,
                departure: t && t.departure,
                fromReiseketten: !!(t && t.fromReiseketten)
            });
            return null;
        }
        // Endpoint IDs from the detail response only: bulk reiseketten often
        // returns a wrong toExtId (the train's terminus, not the booked destination).
        const detail = await fetchDetail(t.uuid);
        const detailCtxRecon = extractCtxReconFromDetail(detail);

        // Some NICHT_REKONSTRUIERBAR trips have no usable ctxRecon in reiseketten
        // detail. Reuse auftrag-detail fallback similar to share-link handling.
        let routingCtxRecon = detailCtxRecon;
        if (!routingCtxRecon && t.auftragsnummer) {
            try {
                const auftrag = await fetchAuftragDetail(t.auftragsnummer);
                routingCtxRecon = extractCtxReconFromAuftrag(auftrag) || null;
            } catch (err) {
                console.warn('[DBMRPP] routing: auftrag fallback failed', err);
            }
        }

        const endpoints = extractRoutingEndpointsFromCtxRecon(routingCtxRecon, t) || { fromId: '', toId: '', fromName: t.from || '', toName: t.to || '' };
        if (!endpoints.fromId || !endpoints.toId) {
            logRoutingUrlUnavailable('missing-routing-endpoints', {
                ...tripDiagFields(t),
                fromId: endpoints.fromId || null,
                toId: endpoints.toId || null,
                hasCtxReconDetail: !!detailCtxRecon,
                hasCtxReconAuftragFallback: !!routingCtxRecon && !detailCtxRecon,
                parsedStops: parseCtxReconStops(routingCtxRecon || '').length
            });
            return null;
        }

        if (provider === 'bahn.de') return buildBahnDeUrl(endpoints, t);
        if (provider === 'bahn.expert') return buildBahnExpertUrl(endpoints, t);
        if (provider === 'bleibzuhause.com') return buildBleibZuHauseUrl(endpoints, t);
        if (provider === 'chuuchuu.com') return buildChuuchuuUrl(endpoints, t);
        if (provider === 'transitous.org') return buildTransitousUrl(endpoints, routingCtxRecon, t);
        logRoutingUrlUnavailable('unknown-provider', { provider, ...tripDiagFields(t) });
        return null;
    }

    function openExternalUrlInNewTab(url, popupRef) {
        if (!url) return false;
        if (popupRef && !popupRef.closed) {
            try {
                popupRef.opener = null;
                popupRef.location.replace(url);
                return true;
            } catch (err) {
                console.warn('[DBMRPP] Could not reuse pre-opened tab', err);
            }
        }
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        return true;
    }

    function parseTrainNames(zuege) {
        return String(zuege || '')
            .split('→')
            .map(s => s.trim())
            .filter(Boolean);
    }

    function isNumericOnlyTrainName(name) {
        if (!name) return false;
        return /^\d+$/.test(String(name).replace(/\s+/g, ''));
    }

    // Extract the letter prefix for a given numeric run number from a verkehrsmittel langText.
    // "RE4 (82034)" with num="82034" → "RE"
    function parseLangTextForNumber(langText, num) {
        const s = String(langText);
        const m1 = s.match(/^([A-Za-z]+)\d*\s+\((\d+)\)/);
        if (m1 && m1[2] === num) return m1[1];
        const m2 = s.match(/^([A-Za-z]+)\s+(\d+)$/);
        if (m2 && m2[2] === num) return m2[1];
        return null;
    }

    function findLettersFromDetail(detail, trainNum) {
        for (const trip of ((detail && detail.trips) || [])) {
            for (const ab of (trip.verbindungsAbschnitte || [])) {
                const lt = ab.verkehrsmittel && ab.verkehrsmittel.langText;
                if (!lt) continue;
                const letters = parseLangTextForNumber(lt, trainNum);
                if (letters) return letters;
            }
        }
        return null;
    }

    function buildTrainBahnExpertUrl(trainId, departureLocalIso) {
        const encodedId = encodeURIComponent(trainId);
        if (!departureLocalIso) return `https://bahn.expert/details/${encodedId}/`;
        const utcIso = berlinLocalIsoToUtcIso(departureLocalIso);
        if (!utcIso) {
            logTrainUrlUnavailable('invalid-departure-time-train-bahn-expert', { trainId, departureLocalIso });
            return `https://bahn.expert/details/${encodedId}/`;
        }
        return `https://bahn.expert/details/${encodedId}/${encodeURIComponent(utcIso)}`;
    }

    function getTrainExternalUrl(trainName, t) {
        if (!uiSettings.trainLinksEnabled) return null;
        const provider = normalizeTrainProvider(uiSettings['traininfo-provider']);

        if (provider === 'zugfinder') {
            if (isNumericOnlyTrainName(trainName)) return null;
            const slug = String(trainName).trim().replace(/\s+/g, '_');
            return `https://www.zugfinder.net/de/zug-${encodeURIComponent(slug)}`;
        }

        if (!t || !t.departure) {
            logTrainUrlUnavailable('missing-departure-bahn-expert', t ? tripDiagFields(t) : { trainName });
            return null;
        }
        const utcIso = berlinLocalIsoToUtcIso(t.departure);
        if (!utcIso) {
            logTrainUrlUnavailable('invalid-departure-time-bahn-expert', tripDiagFields(t));
            return null;
        }
        return buildTrainBahnExpertUrl(String(trainName).trim(), t.departure);
    }

    function renderTrainList(t, linkContext) {
        const names = parseTrainNames(t && t.zuege);
        if (!names.length) return '';
        return names.map(name => {
            if (uiSettings.trainLinksEnabled && isNumericOnlyTrainName(name)) {
                const ctx = linkContext || t;
                if (ctx && ctx.uuid && ctx.fromReiseketten) {
                    return `<button type="button" class="dbmrpp-train-link dbmrpp-train-num-link" data-uuid="${esc(ctx.uuid)}" data-train-num="${esc(name)}" data-departure="${esc(ctx.departure || '')}">${esc(name)}</button>`;
                }
            }
            const url = getTrainExternalUrl(name, linkContext || t);
            if (!url) return esc(name);
            return `<a class="dbmrpp-train-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)}</a>`;
        }).join(' → ');
    }

    // Signed delay in minutes between a scheduled and a realtime timestamp;
    // null when either is missing or invalid or the difference rounds to 0.
    function delayMinutes(soll, ist) {
        if (!soll || !ist || soll === ist) return null;
        const min = Math.round((new Date(ist) - new Date(soll)) / 60000);
        return (min && Number.isFinite(min)) ? min : null;
    }

    function delayTag(soll, ist) {
        const min = delayMinutes(soll, ist);
        if (min === null) return '';
        return min > 0 ? `<span class="dbmrpp-delay"> +${min}'</span>` : `<span class="dbmrpp-early"> ${min}'</span>`;
    }

    function trackChangedTag(rt) {
        if (!rt) return '';
        return `<span class="dbmrpp-delay"> → ${esc(rt)}</span>`;
    }

    // Renders "~~old~~ " (trailing space, old before new) so callers place it
    // immediately before the current value.
    function planChangeTag(t, field) {
        if (field === 'arrival') {
            if (!t || !t.bookedArrival || t.bookedArrival === t.arrival) return '';
            return `<span class="dbmrpp-plan-change" title="${esc(T.planChangedFrom + ' ' + formatDateTime(t.bookedArrival))}"><s>${esc(formatTime(t.bookedArrival))}</s></span> `;
        }
        if (field === 'departure') {
            if (!t || !t.bookedDeparture || t.bookedDeparture === t.departure) return '';
            return `<span class="dbmrpp-plan-change" title="${esc(T.planChangedFrom + ' ' + formatDateTime(t.bookedDeparture))}"><s>${esc(formatTime(t.bookedDeparture))}</s></span> `;
        }
        if (field === 'zuege') {
            if (!t || !t.bookedZuege || t.bookedZuege === t.zuege) return '';
            return `<span class="dbmrpp-plan-change"><s>${esc(t.bookedZuege)}</s></span> `;
        }
        return '';
    }

    // `hidden` tag defs stay filterable via getTripTagIds but render as
    // indicator icons (tripIndicators) instead of tags.
    function buildTripTags(t) {
        const tag = (cls, text) => `<span class="dbmrpp-tag ${cls}">${text}</span>`;
        const tags = TRIP_TAG_DEFS
            .filter(d => d.cond(t) && !d.hidden)
            .map(d => tag(`dbmrpp-tag-${d.cls}`, d.label(t)));
        (customTagAssignments[t.uuid] || []).forEach(cid => {
            const def = customTagDefs.find(d => d.id === cid);
            if (def) tags.push(tag(`dbmrpp-tag-${def.color}`, esc(def.label)));
        });
        return tags;
    }

    // Left-column indicators, top to bottom: trip kind first, then the
    // notification bell (skipped when ueberwacht is null/unknown).
    function tripIndicators(t) {
        const has = id => TRIP_TAG_DEFS.find(d => d.id === id).cond(t);
        const kind =
            has('tagWiederholend') ? { icon: 'repeat',   title: T.tagWiederholend } :
            has('tagSaved')        ? { icon: 'bookmark', title: T.tagSaved } :
            has('tagStorniert')    ? { icon: 'ticketX',  title: formatStorno(t.storniertStatus), cls: 'bad' } :
                                     { icon: 'ticket',   title: T.indicatorBooking };
        const out = [kind];
        if (t.ueberwacht === true) out.push({ icon: 'bell',    title: T.indicatorAlertsOn });
        if (has('tagMuted'))       out.push({ icon: 'bellOff', title: T.tagMuted, cls: 'warn' });
        if (has('tagZugbindungBesteht')) out.push({ icon: 'link',   title: T.tagZugbindungBesteht, cls: 'warn' });
        if (has('tagZugbindung'))        out.push({ icon: 'unlink', title: T.tagZugbindung, cls: 'ok' });
        if (has('tagMustReroute'))       out.push({ icon: 'link2Off', title: T.tagMustReroute, cls: 'bad' });
        return out;
    }

    function renderTripIndicators(t) {
        const items = tripIndicators(t).map(ind =>
            `<span class="dbmrpp-ind${ind.cls ? ` dbmrpp-ind-${ind.cls}` : ''}" title="${esc(ind.title)}">${icon(ind.icon)}</span>`
        ).join('');
        return `<div class="dbmrpp-trip-indicators">${items}</div>`;
    }

    function renderCustomTagBtn(t) {
        if (customTagDefs.length === 0) return '';
        const assigned = customTagAssignments[t.uuid] || [];
        const hasAssigned = assigned.some(id => customTagDefs.some(d => d.id === id));
        const items = customTagDefs.map(def => {
            const isActive = assigned.includes(def.id);
            return `<button class="dbmrpp-custom-tag-toggle${isActive ? ' active' : ''}" data-uuid="${esc(t.uuid)}" data-tagid="${esc(def.id)}"><span class="dbmrpp-tag dbmrpp-tag-${def.color}">${esc(def.label)}</span></button>`;
        }).join('');
        return actionDetails(esc(T.customTagAssignTt), icon('tag'), items, hasAssigned ? 'dbmrpp-custom-tag-assigned' : '');
    }

    function renderNoteDisplay(uuid) {
        const text = tripNotes[uuid];
        if (!text || !text.trim()) return '';
        if (!text.includes('\n')) {
            return `<div class="dbmrpp-note">${esc(text)}</div>`;
        }
        const firstLine = text.split('\n')[0] || text;
        return `<details class="dbmrpp-note-details"><summary class="dbmrpp-note-summary">${esc(firstLine)}</summary><div class="dbmrpp-note-body">${esc(text)}</div></details>`;
    }

    function renderNoteBtn(t) {
        const hasNote = !!(tripNotes[t.uuid] && tripNotes[t.uuid].trim());
        return actionButton(`dbmrpp-note-btn${hasNote ? ' dbmrpp-note-btn-active' : ''}`, t, esc(T.noteTt), icon('pencil'));
    }

    // One "[train icon] [platform] train list [platform]" meta line. `source` carries the
    // track/train data (the trip itself, or its cached live state), `t` is the
    // trip used for link context and the Verbundticket check.
    function trainMetaLine(source, t, showPlatforms, changedTag = '') {
        const platform = (track, trackRt) =>
            showPlatforms && track && !t.isVerbundticket
                ? `${esc(T.metaPlatform)} ${esc(track)}${trackChangedTag(trackRt)}`
                : '';
        const dep = platform(source.departureTrack, source.departureTrackRt);
        const arr = platform(source.arrivalTrack, source.arrivalTrackRt);
        return `${icon('train')} ${dep ? `${dep} ` : ''}${changedTag}${renderTrainList(source, t)}${arr ? ` ${arr}` : ''}`;
    }

    // Full per-trip action strip for the main trip list. Each renderer
    // decides for itself whether its button applies and returns '' if not.
    // Tag and note buttons live in the right-hand action column instead.
    function renderTripActions(t) {
        return [
            renderExternalRouteLink(t),
            renderShareLink(t),
            renderAbweichungBtn(t),
            renderIcsLink(t),
            renderPdfLink(t),
            renderGeoLink(t),
            renderRawJsonLink(t),
            renderRawArchiveBtn(t),
            renderFahrgastrechteBtn(t),
            renderDeleteCacheBtn(t)
        ].join(' ');
    }

    // Right-hand card column, filled bottom-up: note btn, custom tag btn.
    function renderTripActionColumn(t) {
        return `<div class="dbmrpp-trip-actions">${renderCustomTagBtn(t)}${renderNoteBtn(t)}</div>`;
    }

    // Removed trips are stale snapshot copies that findTrip cannot resolve, so
    // their routing button would be dead — skip it; the tag and note buttons in
    // the action column work purely off data-uuid.
    function renderChangeActions(t, removed) {
        return removed ? '' : renderExternalRouteLink(t);
    }

    function renderTripLine(t) {
        // Split into date/time so a changed-plan badge can sit between them
        // ("Fr., 31.07.2026, ~~09:47~~ 09:04") instead of before the date.
        const departureDate = t.departure ? formatDateOnly(t.departure) : null;
        const departureTime = t.departure ? formatTime(t.departure) : '?';
        const sameDay = t.departure && t.arrival &&
            t.departure.slice(0, 10) === t.arrival.slice(0, 10);
        const arrivalDate = (t.arrival && !sameDay) ? formatDateOnly(t.arrival) : null;
        const arrivalTime = t.arrival ? formatTime(t.arrival) : '?';
        const showLeistungsnameMeta = !!t.leistungsname && !!(t.from || t.to);
        // Past trips enriched from history (hasTripHistoryEntry) show platform/
        // train info in the cache block instead of the primary line.
        const showPrimaryPlatformInfo = !(t.isPastTrip && t.hasTripHistoryEntry && !t.isFromHistoryCache);
        const showPrimaryTrainInfo = !(t.isPastTrip && t.hasTripHistoryEntry && !t.isFromHistoryCache);
        // For reconstructed saved trips, avoid duplicate transport lines:
        // show them in cache details only when missing from the primary line.
        const showTransportInCacheBlock = !t.isFromHistoryCache || (!t.zuege && !t.seats);
        const tags = buildTripTags(t);
        const showCacheTagsInline = t.isPastTrip && t.hasTripHistoryEntry && tags.length > 0;
        const cacheTags = showCacheTagsInline ? `<div class="dbmrpp-cache-tags">${tags.join('')}</div>` : '';
        const recurrenceRule = formatWiederholungRule(t.wiederholung);
        return `
        <div class="dbmrpp-trip dbmrpp-trip-cols${t.isOrphaned ? ' dbmrpp-orphan' : ''}${(t.isPastTrip && t.isFromHistoryCache) ? ' dbmrpp-cached-trip' : ''}" data-uuid="${esc(t.uuid)}">
            ${renderTripIndicators(t)}
            <div class="dbmrpp-trip-body">
            <div class="dbmrpp-route">
                ${t.isFromHistoryCache ? `<span class="dbmrpp-cache-badge">${esc(T.cacheLabel)}</span> ` : ''}
                ${renderRouteLink(t)}
                ${renderTripActions(t)}
            </div>
            <div class="dbmrpp-meta">
                ${t.isVerbundticket ? `<span class="dbmrpp-meta-label">${T.metaValidLabel}</span> ` : ''}${departureDate ? `<strong>${esc(departureDate)}, </strong>` : ''}${planChangeTag(t, 'departure')}<strong>${esc(departureTime)}</strong>${delayTag(t.departure, t.departureRt)} – ${arrivalDate ? `<strong>${esc(arrivalDate)}, </strong>` : ''}${planChangeTag(t, 'arrival')}<strong>${esc(arrivalTime)}</strong>${delayTag(t.arrival, t.arrivalRt)}
                ${showLeistungsnameMeta ? ` · <strong>${esc(t.leistungsname)}</strong>` : ''}
                ${t.cityTicket ? ` · CityTicket ${esc(t.cityTicket)}` : ''}
                ${t.reisende && t.reisende.length > 1 ? ` · ${T.metaPersons(t.reisende.length)}` : ''}
                ${showPrimaryTrainInfo && t.zuege ? `<br>${trainMetaLine(t, t, showPrimaryPlatformInfo, planChangeTag(t, 'zuege'))}` : ''}
                ${showPrimaryTrainInfo && t.seats ? `<br>${icon('seat')} ${esc(t.seats)}` : ''}
                ${t.auftragsnummer ? `<br>${T.metaOrder(esc(t.auftragsnummer))}` : ''}
                ${t.anlagedatum ? ` · ${T.metaBooked(esc(formatDate(t.anlagedatum)))}` : ''}
                ${t.ueberwachungName ? `<br>${esc(T.metaRecurringName(t.ueberwachungName))}` : ''}
                ${recurrenceRule ? `<br>${esc(recurrenceRule)}` : ''}
                ${t.gueltigVon && t.gueltigBis && !t.isVerbundticket ? `<br>${T.metaValidRange(esc(formatDate(t.gueltigVon)), esc(formatDate(t.gueltigBis)))}` : ''}
            </div>
            ${renderFgrClaimBlock(t)}
            ${renderTripNotifications(t)}
            ${renderCacheInfo(t, cacheTags, { showTransportLines: showTransportInCacheBlock })}
            ${renderNoteDisplay(t.uuid)}
            ${!showCacheTagsInline ? `<div class="dbmrpp-trip-tags">${tags.join('')}</div>` : ''}
            </div>
            ${renderTripActionColumn(t)}
        </div>`;
    }

    // kind flag, or shape match for entries cached before the flag existed.
    function isDeviationEntry(e) {
        if (!e) return false;
        if (e.kind === 'deviation') return true;
        const text = e.text || '';
        return /[+-]\d+'\s*\(/.test(text) || text.includes(T.deviationStopCancelled);
    }

    // Tints delay figures / cancelled-stop notes; runs on escaped text, hence &#39;.
    function deviationTextHtml(text) {
        const cancelled = esc(T.deviationStopCancelled);
        return esc(text)
            .replace(/([+-]\d+)&#39;/g, (m, num) =>
                `<span class="${num.startsWith('-') ? 'dbmrpp-early' : 'dbmrpp-delay'}">${num}&#39;</span>`)
            .split(cancelled).join(`<span class="dbmrpp-delay">${cancelled}</span>`);
    }

    // Deviations stay visible, RIS/HIM messages collapse; caller provides the wrapper.
    function notificationListHtml(entries) {
        if (!entries || !entries.length) return '';
        const deviations = entries.filter(isDeviationEntry);
        const messages = entries.filter(e => !isDeviationEntry(e));
        const devLines = deviations.map(e => `<div>${icon('warning')} ${deviationTextHtml(e.text)}</div>`).join('');
        const msgBlock = messages.length
            ? `<details class="dbmrpp-notif-collapse"><summary>${icon('info')} ${esc(T.cacheNotificationsLabel)} (${messages.length})</summary>${messages.map(e => `<div class="dbmrpp-notif-msg">${esc(e.text)}</div>`).join('')}</details>`
            : '';
        return devLines + msgBlock;
    }

    // Past trips render notifications via the cache block — skip to avoid duplication.
    function renderTripNotifications(t) {
        if (!t || !t.fromReiseketten || t.isPastTrip || t.isFromHistoryCache) return '';
        const body = notificationListHtml(normalizeNotificationEntries(t.notifications || []));
        return body ? `<div class="dbmrpp-trip-notifications">${body}</div>` : '';
    }

    // Permanent notice for a known passenger-rights claim, styled like the
    // transient "no claim" answer so both kinds of result look the same.
    function renderFgrClaimBlock(t) {
        const rec = t.auftragsnummer ? fgrClaims[t.auftragsnummer] : null;
        if (!rec || !rec.claims || !rec.claims.length) return '';
        return `<div class="dbmrpp-fgr-detail">${rec.claims.map(a => {
            const date = a.date ? esc(formatDate(a.date)) : '?';
            const ids = (a.antragIds || []).map(esc);
            return `<div class="dbmrpp-fgr-claim">${T.fgrClaim(date, ids)}</div>`;
        }).join('')}</div>`;
    }

    function renderCacheInfo(t, tagsHtml, opts = {}) {
        if (!t) return '';
        if (!uiSettings.usePastCache) return '';
        const showTransportLines = opts.showTransportLines !== false;
        if (!t.hasTripHistoryEntry || !t.cacheInfo) {
            if (!t.isPastTrip) return '';
                if (t.isFromHistoryCache) return '';
            return `<div class="dbmrpp-cache-block dbmrpp-cache-missing"><span class="dbmrpp-cache-label">${esc(T.cacheLabel)}</span> ${icon('info')} ${esc(T.cacheMissing)}</div>`;
        }
        const c = t.cacheInfo;
        const facts = [];
        // legacy entries without updatedAt: first capture is the last known content change
        const stand = c.updatedAt || c.cachedAt;
        if (stand) facts.push(esc(T.cacheUpdatedAt(formatDateTime(stand))));

        const lines = [];
        if (facts.length) lines.push(facts.join(' · '));
        if (showTransportLines && c.zuege) lines.push(trainMetaLine(c, t, !t.isFromHistoryCache));
        if (showTransportLines && c.seats) lines.push(`${icon('seat')} ${esc(c.seats)}`);

        const notifBody = notificationListHtml(normalizeNotificationEntries(c.notifications || []));
        const notifBlock = notifBody ? `<div class="dbmrpp-cache-msg">${notifBody}</div>` : '';

        if (!lines.length && !notifBlock && !tagsHtml) return '';
        if (t.isFromHistoryCache) {
            return `<div class="dbmrpp-cache-inline">${lines.join('<br>')}${notifBlock}${tagsHtml || ''}</div>`;
        }
        return `<div class="dbmrpp-cache-block"><span class="dbmrpp-cache-label">${esc(T.cacheLabel)}</span> ${lines.join('<br>')}${notifBlock}${tagsHtml || ''}</div>`;
    }

    // One row in the change block, shared by all three categories. Removed
    // trips no longer exist in the account, so their route is rendered as
    // plain text instead of a link to a dead detail page.
    function renderChangeLine(c, removed = false, badge = '') {
        const t = c.trip;
        const route = removed
            ? `<span class="dbmrpp-route-link dbmrpp-route-cached">${esc(tripRouteLabel(t))}</span>`
            : renderRouteLink(t);
        return `
        <div class="dbmrpp-trip dbmrpp-trip-cols" data-uuid="${esc(t.uuid)}">
            <div class="dbmrpp-trip-body">
            <div class="dbmrpp-route">${badge}${route}${renderChangeActions(t, removed)}</div>
            <div class="dbmrpp-meta"><strong>${t.departure ? esc(formatDateTime(t.departure)) : '?'}</strong></div>
            ${(c.changes || []).map(d => `
            <div class="dbmrpp-diff">
                <strong>${esc(T.fieldLabels[d.field] || d.field)}:</strong>
                <span class="dbmrpp-diff-old">${esc(formatVal(d.field, d.old))}</span>
                → <span class="dbmrpp-diff-new">${esc(formatVal(d.field, d.new))}</span>
            </div>`).join('')}
            </div>
            ${renderTripActionColumn(t)}
        </div>`;
    }

    function formatStorno(s) { return T.storno[s] || s; }

    function formatVal(field, v) {
        if (v === null || v === undefined || v === '') return '–';
        if (['departure','arrival','departureRt','arrivalRt'].includes(field)) return formatDateTime(v);
        if (typeof v === 'boolean') return v ? (IS_INT ? 'yes' : 'ja') : (IS_INT ? 'no' : 'nein');
        const table = T.diffValues[field];
        const mapped = table && table[v];
        if (table && !mapped) logUnmappedEnum(field, v);
        return mapped || String(v);
    }

    function formatDateTime(iso) {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return iso;
        return d.toLocaleString(DATE_LOCALE, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    }

    function formatTime(iso) {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return iso;
        return d.toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' });
    }

    // formatDateOnly(iso) + ', ' + formatTime(iso) reproduces formatDateTime(iso).
    function formatDateOnly(iso) {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return iso;
        return d.toLocaleDateString(DATE_LOCALE, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
    }

    function formatDate(iso) {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return iso;
        return d.toLocaleDateString(DATE_LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' });
    }

    function formatWeekdayLabels(days) {
        const labels = IS_INT
            ? { MO: 'Mon', DI: 'Tue', MI: 'Wed', DO: 'Thu', FR: 'Fri', SA: 'Sat', SO: 'Sun' }
            : { MO: 'Mo', DI: 'Di', MI: 'Mi', DO: 'Do', FR: 'Fr', SA: 'Sa', SO: 'So' };
        return (Array.isArray(days) ? days : []).map(d => labels[d] || d).join(', ');
    }

    function formatWiederholungRule(wiederholung) {
        if (!wiederholung || !Array.isArray(wiederholung.wochentage) || !wiederholung.wochentage.length) return '';
        const days = formatWeekdayLabels(wiederholung.wochentage);
        const untilWord = IS_INT ? ' until ' : ' bis ';
        const until = wiederholung.aktivBis ? `${untilWord}${formatDate(wiederholung.aktivBis)}` : '';
        return `${T.tagWiederholend}: ${days}${until}`;
    }

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, m =>
            ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]
        );
    }

    // Must stay last: when injected after <body> exists, this renders synchronously and
    // touches consts declared throughout the file (ICONS, RESERVED_WIN_FILENAMES, …).
    // Token not captured yet — rememberToken will handle the actual run() trigger.
    handleNavigation();

    // Fresh tab: sessionStorage is empty at document-start and on Firefox the
    // fetch sniffer never fires — poll until the site has written its token.
    (function pollSessionToken(attempt = 0) {
        if (bearerToken || attempt >= 15) return;
        setTimeout(() => { readSessionToken(); pollSessionToken(attempt + 1); }, 2000);
    })();
})();