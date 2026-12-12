$(() => {
    if (window.__msClientLoaded) return
    window.__msClientLoaded = true

    // Bail immediately if Modern Survey Theme is not applied to this survey
    let hasModernTheme = false
    $('style').each((i, el) => {
        let txt = $(el).text()
        if (txt && txt.includes('Modern Survey Theme:')) {
            hasModernTheme = true
            return false
        }
    })
    if (!hasModernTheme) return

    // Move REDCap admin controls (#admin-controls-div) above #container so it doesn't sit in a 2nd column
    const $adminControls = $('#admin-controls-div')
    if ($adminControls.length && $('#container').length) {
        $('#container').before($adminControls)
    }

    // Reveal container cleanly once theme is verified (even on non-form survey pages)
    $('#pagecontainer').addClass('modern-survey-ready')
    $('body').addClass('modern-survey-ready')

    // Apply modern dialog styling to all REDCap jQuery UI dialogs (File Upload, Signature, Save & Return, etc.)
    $(document).on('dialogopen', '.ui-dialog-content', function () {
        const $content = $(this)
        const $wrapper = $content.closest('.ui-dialog')
        $wrapper.addClass('ms-dialog')

        const syncUploadOrSigDialog = () => {
            // Customize Signature Modal vs Regular File Upload Modal (REDCap reuses #file_upload_dialog)
            const $saveSigBtn = $content.find('button[onclick*="saveSignature"]:visible')
            const isSignatureModal = $saveSigBtn.length > 0 || $content.find('#signature-mode-selector:visible, #signature-type-panel:visible, #signature-div:visible').length > 0
            if (isSignatureModal) {
                $wrapper.addClass('ms-sig-dialog')
                const $resetBtn = $content.find('[data-kind="reset-link"]')
                const $actionsDiv = $content.find('#signature-div-actions')
                if ($resetBtn.length) {
                    $resetBtn.text('Clear').addClass('ms-sig-clear-btn').removeAttr('style')
                    if ($actionsDiv.length && !$actionsDiv.prev('.ms-sig-clear-wrap').length) {
                        const $clearWrap = $('<div class="ms-sig-clear-wrap"></div>').append($resetBtn)
                        $actionsDiv.before($clearWrap)
                    }
                }
                if ($saveSigBtn.length) {
                    $saveSigBtn.text('Save')
                    if (!$content.find('.ms-sig-cancel-btn').length) {
                        const $cancelBtn = $('<button type="button" class="ms-sig-cancel-btn">Cancel</button>')
                        $cancelBtn.on('click', () => {
                            try { $content.dialog('close') } catch (e) { $wrapper.find('.ui-dialog-titlebar-close').trigger('click') }
                        })
                        $saveSigBtn.before($cancelBtn)
                    }
                }
            } else {
                $wrapper.removeClass('ms-sig-dialog')
                // Add Cancel button to the left of Upload file button in regular File Upload dialog
                const $uploadBtn = $content.find('#f1_upload_form button[onclick*="uploadFilePreProcess"]:visible, #f1_upload_form .btn-fileupload:visible')
                if ($uploadBtn.length && !$content.find('.ms-upload-cancel-btn').length) {
                    const $cancelBtn = $('<button type="button" class="ms-upload-cancel-btn">Cancel</button>')
                    $cancelBtn.on('click', () => {
                        try { $content.dialog('close') } catch (e) { $wrapper.find('.ui-dialog-titlebar-close').trigger('click') }
                    })
                    $uploadBtn.first().before($cancelBtn)
                }
            }
        }

        syncUploadOrSigDialog()
        setTimeout(syncUploadOrSigDialog, 0)
    })

    // Only run form-specific enhancements on survey forms with #questiontable
    if (!$('#questiontable').length) return

    // Align visible right vertical radio buttons and checkboxes flush with other fields
    $('#questiontable .choicevert:not(.hidden)').css({ 'margin-left': '0', 'text-indent': '0' })
    $('#questiontable .choicevert.hidden, #questiontable .choicehoriz.hidden').hide()
    $('#questiontable div.enhancedchoice label').css({ 'margin': '0' })

    // Prevent cursor/focus from ever entering disabled, readonly, or calculated fields
    const NON_EDITABLE_SELECTOR = 'input.calc, input[readonly], textarea[readonly], .\\@READONLY-SURVEY input, .\\@READONLY-SURVEY textarea, .\\@READONLY-SURVEY select, :disabled'
    $('#questiontable').find(NON_EDITABLE_SELECTOR).attr('tabindex', '-1')
    $('#questiontable').on('mousedown', NON_EDITABLE_SELECTOR, (e) => {
        e.preventDefault()
    })
    $('#questiontable').on('focusin', NON_EDITABLE_SELECTOR, function () {
        this.blur()
    })

    // Ensure expand link container matches textarea if textarea has full width
    const alignExpandLinks = () => {
        $('.expandLinkParent').each(function () {
            const $parent = $(this)
            const $td = $parent.closest('td')
            const $ta = $td.find('textarea')
            if ($ta.length) {
                if ($ta.css('max-width') === '100%' || $ta.outerWidth() > $parent.outerWidth() + 5) {
                    $parent.css({ 'width': '100%', 'max-width': '100%' })
                }
            }
        })
    }
    alignExpandLinks()

    const DEFAULT_AUTOCOMPLETE_THRESHOLD = '5'
    const AUTOCOMPLETE_PLACEHOLDER = 'Select an option or type to search...'

    // Autocomplete Wrapper HTML Template
    const autocompleteWrapperTemplate = (name, aria = '', appPathImages = (window.app_path_images || '')) => `
        <div class="nowrap rc-autocomplete-wrapper ms-ac-container">
            <input role="combobox" type="text" class="x-form-text x-form-field rc-autocomplete" 
                   id="rc-ac-input_${name}" aria-labelledby="${aria}" 
                   placeholder="${AUTOCOMPLETE_PLACEHOLDER}" autocomplete="off">
            <button type="button" listopen="0" tabindex="-1" class="ui-button ui-widget ui-state-default ui-corner-right rc-autocomplete" aria-label="Toggle">
                <img class="rc-autocomplete" src="${appPathImages}arrow_state_grey_expanded.png" alt="Toggle">
            </button>
        </div>`

    const getAutocompleteThreshold = () => {
        let threshold = DEFAULT_AUTOCOMPLETE_THRESHOLD
        $('style').each((i, el) => {
            let content = $(el).text()
            if (content && content.includes('Modern Survey Autocomplete:')) {
                let match = content.match(/\/\* Modern Survey Autocomplete:\s*min:\s*([a-zA-Z0-9_-]+)/)
                if (match && match[1]) {
                    threshold = match[1]
                    return false
                }
            }
        })
        return threshold
    }

    const enhanceNativeAutocomplete = ($select) => {
        let name = $select.attr('name')
        if (!name) return

        let $tr = $select.closest('tr')
        let $input = $tr.find(`#rc-ac-input_${name}`)
        if (!$input.length) return

        const isSearchOnly = $select.find('option').length >= 1000
        let $wrapper = $input.closest('.nowrap')
        if ($wrapper.length) {
            $wrapper.addClass('rc-autocomplete-wrapper')
            if (isSearchOnly) {
                $wrapper.addClass('ms-ac-search-only')
            }
        }

        // Clear inline pixel width set by REDCap JS so flexbox stretches cleanly to container
        $input.css('width', '')
        if (isSearchOnly) {
            $input.attr('placeholder', 'Type to search...')
        } else if (!$input.attr('placeholder')) {
            $input.attr('placeholder', AUTOCOMPLETE_PLACEHOLDER)
        }
    }

    // Flag native REDCap autocomplete fields on initial load so they are never converted to standard dropdowns
    $('#questiontable select').each(function () {
        let $select = $(this)
        let name = $select.attr('name')
        if (!name) return

        let $tr = $select.closest('tr')
        let isNative = $select.hasClass('rc-autocomplete') ||
            (!$tr.find('.ms-ac-container').length && $tr.find(`#rc-ac-input_${name}`).length > 0)

        if (isNative) {
            $select.addClass('ms-rc-native-autocomplete')
            enhanceNativeAutocomplete($select)
        }
    })

    const enableAutocompleteForSelect = ($select) => {
        let name = $select.attr('name')
        if (!name) return

        let $tr = $select.closest('tr')
        if ($tr.find(`#rc-ac-input_${name}`).length > 0) return

        let aria = $select.attr('aria-labelledby') || ''
        let currentVal = $select.val()
        let currentText = currentVal ? $select.find('option:selected').text() : ''

        $select.addClass('rc-autocomplete').hide()
        if ($select.parent('span').length) {
            $select.parent('span').hide()
        }

        const isSearchOnly = $select.find('option').length >= 1000
        let $wrapper = $(autocompleteWrapperTemplate(name, aria, window.app_path_images))
        if (isSearchOnly) {
            $wrapper.addClass('ms-ac-search-only')
            $wrapper.find('input').attr('placeholder', 'Type to search...')
        }

        if (currentText) {
            $wrapper.find('input').val(currentText).attr('value', currentText)
        }

        if ($select.parent('span').length) {
            $select.parent('span').after($wrapper)
        } else {
            $select.after($wrapper)
        }

        if (typeof enableDropdownAutocomplete === 'function') {
            enableDropdownAutocomplete()
            $wrapper.find('input').css('width', '')
        }
    }

    const disableAutocompleteForSelect = ($select) => {
        // Dropdowns setup in REDCap to use autocomplete should never be stripped of autocomplete
        if ($select.hasClass('ms-rc-native-autocomplete')) return

        let name = $select.attr('name')
        if (!name) return

        let $tr = $select.closest('tr')
        $tr.find('.ms-ac-container').remove()
        $select.removeClass('rc-autocomplete rc-autocomplete-enabled').show().css('display', '')
        if ($select.parent('span').length) {
            $select.parent('span').show().css('display', '')
        }
    }

    const syncSurveyDropdowns = () => {
        let threshold = getAutocompleteThreshold()

        $('#questiontable select').each(function () {
            let $select = $(this)
            let name = $select.attr('name')
            if (!name) return

            let $tr = $select.closest('tr')
            let isNative = $select.hasClass('ms-rc-native-autocomplete') ||
                (!$tr.find('.ms-ac-container').length && ($select.hasClass('rc-autocomplete') || $tr.find(`#rc-ac-input_${name}`).length > 0))

            // Dropdowns configured in REDCap to use autocomplete always retain autocomplete & modern styling
            if (isNative) {
                $select.addClass('ms-rc-native-autocomplete')
                enhanceNativeAutocomplete($select)
                return
            }

            // For standard dropdowns, evaluate threshold (5, 10, always, never)
            let optionCount = $select.find('option').filter(function () {
                return this.value !== ''
            }).length

            let shouldEnable = false
            if (threshold === 'always') {
                shouldEnable = true
            } else if (threshold === 'never') {
                shouldEnable = false
            } else {
                let minChoices = parseInt(threshold, 10)
                if (isNaN(minChoices)) minChoices = parseInt(DEFAULT_AUTOCOMPLETE_THRESHOLD, 10)
                shouldEnable = (optionCount >= minChoices)
            }

            let hasAc = $tr.find('.ms-ac-container').length > 0 ||
                $tr.find(`#rc-ac-input_${name}`).length > 0

            if (shouldEnable) {
                if (!hasAc) {
                    enableAutocompleteForSelect($select)
                }
            } else {
                if (hasAc) {
                    disableAutocompleteForSelect($select)
                }
            }
        })
    }

    // Run initial sync
    syncSurveyDropdowns()

    // Ensure a 2nd click on button.rc-autocomplete always closes an open menu instead of blurring and re-opening
    document.addEventListener('mousedown', (e) => {
        const btn = e.target.closest('button.rc-autocomplete')
        if (!btn) return
        e.preventDefault()
        const $btn = $(btn)
        const $input = $btn.closest('.rc-autocomplete-wrapper, .nowrap').find('input.rc-autocomplete')
        const isOpen = $input.length && $input.data('ui-autocomplete')
            ? $input.autocomplete('widget').is(':visible')
            : $('.ui-autocomplete:visible').length > 0
        $btn.data('msWasOpen', isOpen)
    }, true)

    document.addEventListener('click', (e) => {
        const btn = e.target.closest('button.rc-autocomplete')
        if (!btn) return
        const $btn = $(btn)
        if (!$btn.data('msWasOpen')) return
        $btn.data('msWasOpen', false)
        const $input = $btn.closest('.rc-autocomplete-wrapper, .nowrap').find('input.rc-autocomplete')
        if ($input.length && $input.data('ui-autocomplete')) {
            $input.autocomplete('close')
        } else {
            $('.ui-autocomplete').hide()
        }
        $btn.attr('listopen', '0')
        e.preventDefault()
        e.stopPropagation()
        e.stopImmediatePropagation()
    }, true)

    // Keep autocomplete toggle chevron in sync when menu opens or closes via outside click/blur/Esc/selection
    $(document).on('autocompleteopen', 'input.rc-autocomplete', function () {
        $(this).closest('.rc-autocomplete-wrapper, .nowrap').find('button.rc-autocomplete').attr('listopen', '1')
    })
    $(document).on('autocompleteclose', 'input.rc-autocomplete', function () {
        $(this).closest('.rc-autocomplete-wrapper, .nowrap').find('button.rc-autocomplete').attr('listopen', '0')
    })

    // ─── Multi-Page Progress Bar ──────────────────────────────────────────────
    const isProgressBarEnabled = () => {
        let enabled = false
        $('style').each((i, el) => {
            const content = $(el).text()
            if (content && /Modern Survey ProgressBar:\s*show:\s*on/i.test(content)) {
                enabled = true
                return false
            }
        })
        return enabled
    }

    const getSurveyPageInfo = () => {
        if (window.msSurveyPageInfo && window.msSurveyPageInfo.totalPages) {
            return {
                currentPage: Math.max(1, parseInt(window.msSurveyPageInfo.currentPage, 10) || 1),
                totalPages: parseInt(window.msSurveyPageInfo.totalPages, 10) || 1,
                totalQuestions: parseInt(window.msSurveyPageInfo.totalQuestions, 10) || 0,
                questionsBeforeCurrent: parseInt(window.msSurveyPageInfo.questionsBeforeCurrent, 10) || 0,
                currentPageQuestionCount: parseInt(window.msSurveyPageInfo.currentPageQuestionCount, 10) || 0
            }
        }
        const pageTxt = $('#surveypagenum').text() || ''
        const m = pageTxt.match(/(\d+)\D+(\d+)/)
        if (m) {
            return { currentPage: parseInt(m[1], 10) || 1, totalPages: parseInt(m[2], 10) || 1, totalQuestions: 0, questionsBeforeCurrent: 0, currentPageQuestionCount: 0 }
        }
        return { currentPage: 1, totalPages: 1, totalQuestions: 0, questionsBeforeCurrent: 0, currentPageQuestionCount: 0 }
    }

    let updateProgressBar = () => {}

    const initProgressBar = () => {
        if (!isProgressBarEnabled()) return
        const { currentPage, totalPages, totalQuestions, questionsBeforeCurrent, currentPageQuestionCount } = getSurveyPageInfo()
        if (totalPages <= 1) return

        const $bar = $(`
            <div class="ms-progress-wrap" id="ms-progress-wrap" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                <div class="ms-progress-meta">
                    <span class="ms-progress-page">Page ${currentPage} of ${totalPages}</span>
                    <span class="ms-progress-pct">0%</span>
                </div>
                <div class="ms-progress-track">
                    <div class="ms-progress-fill" style="width: 0%;"></div>
                </div>
            </div>
        `)

        if ($('#surveytitlelogo').length) {
            $('#surveytitlelogo').after($bar)
        } else if ($('#container').length) {
            $('#container').prepend($bar)
        } else {
            return
        }

        const isRowAnswered = ($row) => {
            if ($row.find('input[type="radio"]:checked, input[type="checkbox"]:checked').length > 0) return true
            let answered = false
            $row.find('select').each(function () {
                const v = $(this).val()
                if (v !== '' && v !== null && v !== undefined) { answered = true; return false }
            })
            if (answered) return true
            $row.find('input:not([type="radio"]):not([type="checkbox"]):not([type="button"]):not([type="submit"]):not([type="hidden"]):not(.rc-autocomplete), textarea').each(function () {
                if (($(this).val() || '').trim() !== '') { answered = true; return false }
            })
            if (answered) return true
            // Slider or uploaded file/signature
            if ($row.find('input.sldrnum').filter((_, el) => ($(el).val() || '').trim() !== '').length > 0) return true
            if ($row.find('.deletedoc-lnk:visible, .ms-upload-has-file, .fileupload-container a.filedownloadlink[href]:not([href=""]):not([href="#"]), .sig-img img[src]:not([src=""]):visible').length > 0) return true
            return false
        }

        let pbRaf = null
        const scheduleProgressUpdate = () => {
            if (pbRaf) cancelAnimationFrame(pbRaf)
            pbRaf = requestAnimationFrame(() => {
                pbRaf = null
                runProgressUpdate()
            })
        }

        const runProgressUpdate = () => {
            const $rows = $('#questiontable > tbody > tr[id$="-tr"]').filter(function () {
                const $r = $(this)
                const id = $r.attr('id') || ''
                if (id.endsWith('_complete-tr')) return false
                if (
                    $r.css('display') === 'none' ||
                    $r.hasClass('hidden') ||
                    $r.hasClass('hide') ||
                    $r.hasClass('row-field-embedded') ||
                    $r.hasClass('@HIDDEN') ||
                    $r.hasClass('@HIDDEN-SURVEY')
                ) return false
                // Exclude descriptive-only rows that have no answerable controls
                const hasControl = $r.find('input:not([type="hidden"]), select, textarea, .fileuploadlink, .fileupload-container').length > 0
                return hasControl
            })

            const visibleCount = $rows.length
            let answeredCount = 0
            $rows.each(function () {
                if (isRowAnswered($(this))) answeredCount++
            })

            let pct
            if (totalQuestions > 0) {
                const effectiveTotal = Math.max(1, totalQuestions - currentPageQuestionCount + visibleCount)
                const completed = questionsBeforeCurrent + answeredCount
                pct = Math.min(100, Math.max(0, Math.round((completed / effectiveTotal) * 100)))
            } else {
                const base = (currentPage - 1) / totalPages
                const pageFraction = visibleCount > 0 ? (answeredCount / visibleCount) : 1
                pct = Math.min(100, Math.max(0, Math.round((base + pageFraction / totalPages) * 100)))
            }

            $bar.attr('aria-valuenow', pct)
            $bar.find('.ms-progress-fill').css('width', `${pct}%`)
            $bar.find('.ms-progress-pct').text(`${pct}%`)
        }

        updateProgressBar = scheduleProgressUpdate
        runProgressUpdate()
        $('#questiontable').on('input change', 'input, select, textarea', scheduleProgressUpdate)
        $('#questiontable').on('click', 'div.enhancedchoice label, a[onclick*="reset"]', () => setTimeout(scheduleProgressUpdate, 20))
        $(document).on('autocompleteselect autocompletechange', 'input.rc-autocomplete', scheduleProgressUpdate)
        $('#questiontable .fileupload-container').each(function () {
            new MutationObserver(scheduleProgressUpdate).observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
        })
    }

    initProgressBar()

    // Hook into REDCap branching logic evaluations if present
    if (typeof window.doBranching === 'function') {
        let origDoBranching = window.doBranching
        window.doBranching = function () {
            let r = origDoBranching.apply(this, arguments)
            syncSurveyDropdowns()
            updateProgressBar()
            return r
        }
    }

    // ─── Modern Date/Time Pickers ─────────────────────────────────────────────

    const DATE_FIELD_CONFIGS = {
        date_ymd:             { dateType: 'date',     dateOrder: 'ymd', hasTime: false, hasSeconds: false },
        date_mdy:             { dateType: 'date',     dateOrder: 'mdy', hasTime: false, hasSeconds: false },
        date_dmy:             { dateType: 'date',     dateOrder: 'dmy', hasTime: false, hasSeconds: false },
        datetime_ymd:         { dateType: 'datetime', dateOrder: 'ymd', hasTime: true,  hasSeconds: false },
        datetime_mdy:         { dateType: 'datetime', dateOrder: 'mdy', hasTime: true,  hasSeconds: false },
        datetime_dmy:         { dateType: 'datetime', dateOrder: 'dmy', hasTime: true,  hasSeconds: false },
        datetime_seconds_ymd: { dateType: 'datetime', dateOrder: 'ymd', hasTime: true,  hasSeconds: true  },
        datetime_seconds_mdy: { dateType: 'datetime', dateOrder: 'mdy', hasTime: true,  hasSeconds: true  },
        datetime_seconds_dmy: { dateType: 'datetime', dateOrder: 'dmy', hasTime: true,  hasSeconds: true  },
        time:                 { dateType: 'time',     dateOrder: null,   hasTime: true,  hasSeconds: false },
        time3:                { dateType: 'time',     dateOrder: null,   hasTime: true,  hasSeconds: true  },
        time_hh_mm_ss:        { dateType: 'time',     dateOrder: null,   hasTime: true,  hasSeconds: true  },
    }

    // Detect locale week start (0 = Sunday, 1 = Monday)
    const localeWeekStart = (() => {
        try {
            const loc = new Intl.Locale(navigator.language || 'en-US')
            const fw = loc.weekInfo?.firstDay ?? loc.getWeekInfo?.().firstDay ?? 0
            return fw === 1 ? 1 : 0
        } catch (e) { return 0 }
    })()

    const DOW_LABELS_SUN = ['Su','Mo','Tu','We','Th','Fr','Sa']
    const DOW_LABELS_MON = ['Mo','Tu','We','Th','Fr','Sa','Su']
    const MS_DOW_LABELS  = localeWeekStart === 1 ? DOW_LABELS_MON : DOW_LABELS_SUN
    const MS_MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December']
    const MS_MONTH_SHORT = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']

    // Parse a REDCap-formatted field value → state object
    const parseREDCapValue = (val, cfg) => {
        if (!val || !val.trim()) return null
        val = val.trim()
        if (cfg.dateType === 'time') {
            const p = val.split(':')
            return { hour: parseInt(p[0])||0, minute: parseInt(p[1])||0, second: parseInt(p[2])||0 }
        }
        const [datePart, timePart] = val.split(' ')
        const dp = (datePart || '').split('-')
        if (dp.length < 3) return null
        let year, month, day
        if (cfg.dateOrder === 'ymd') { year=parseInt(dp[0]); month=parseInt(dp[1])-1; day=parseInt(dp[2]) }
        else if (cfg.dateOrder === 'mdy') { month=parseInt(dp[0])-1; day=parseInt(dp[1]); year=parseInt(dp[2]) }
        else { day=parseInt(dp[0]); month=parseInt(dp[1])-1; year=parseInt(dp[2]) }
        if (isNaN(year)||isNaN(month)||isNaN(day)) return null
        let hour=0, minute=0, second=0
        if (timePart) { const tp=timePart.split(':'); hour=parseInt(tp[0])||0; minute=parseInt(tp[1])||0; second=parseInt(tp[2])||0 }
        return { year, month, day, hour, minute, second }
    }

    // Format state object → REDCap string
    const formatREDCapValue = (st, cfg) => {
        if (cfg.dateType === 'time') {
            const hh=String(st.hour).padStart(2,'0'), mm=String(st.minute).padStart(2,'0')
            return cfg.hasSeconds ? `${hh}:${mm}:${String(st.second).padStart(2,'0')}` : `${hh}:${mm}`
        }
        const y=String(st.year).padStart(4,'0'), mo=String(st.month+1).padStart(2,'0'), d=String(st.day).padStart(2,'0')
        let datePart
        if (cfg.dateOrder==='ymd') datePart=`${y}-${mo}-${d}`
        else if (cfg.dateOrder==='mdy') datePart=`${mo}-${d}-${y}`
        else datePart=`${d}-${mo}-${y}`
        if (!cfg.hasTime) return datePart
        const hh=String(st.hour).padStart(2,'0'), mm=String(st.minute).padStart(2,'0')
        const timePart=cfg.hasSeconds?`${hh}:${mm}:${String(st.second).padStart(2,'0')}`:`${hh}:${mm}`
        return `${datePart} ${timePart}`
    }

    // Natural language parser — runs on blur of date/time inputs
    const parseNaturalInput = (text, cfg) => {
        if (!text||!text.trim()) return null
        text = text.trim().toLowerCase()
        const today = new Date()
        const mkState = (d, h=0, mi=0, s=0) => ({ year:d.getFullYear(), month:d.getMonth(), day:d.getDate(), hour:h, minute:mi, second:s })
        if (text==='today'||text==='now') {
            if (cfg.dateType==='time') return { hour:today.getHours(), minute:today.getMinutes(), second:today.getSeconds() }
            return mkState(today, today.getHours(), today.getMinutes(), 0)
        }
        if (text==='yesterday') { const d=new Date(today); d.setDate(d.getDate()-1); return mkState(d) }
        if (text==='tomorrow')  { const d=new Date(today); d.setDate(d.getDate()+1); return mkState(d) }
        if (cfg.dateType==='time') {
            const m=text.match(/^(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?\s*(am|pm)?$/)
            if (!m) return null
            let h=parseInt(m[1]), mi=parseInt(m[2])||0, s=parseInt(m[3])||0
            if (m[4]==='pm'&&h<12) h+=12
            if (m[4]==='am'&&h===12) h=0
            return (h>=0&&h<24) ? { hour:h, minute:mi, second:s } : null
        }
        let parsed = null
        // ISO: YYYY-MM-DD or YYYY/MM/DD
        let m = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
        if (m) parsed = { year:parseInt(m[1]), month:parseInt(m[2])-1, day:parseInt(m[3]) }
        // Ambiguous: M/D/Y or D/M/Y — use dateOrder to disambiguate
        if (!parsed) {
            m = text.match(/^(\d{1,2})[-/.:](\d{1,2})[-/.](\d{2,4})/)
            if (m) {
                let a=parseInt(m[1]), b=parseInt(m[2]), yr=parseInt(m[3])
                if (yr<100) yr += yr<50?2000:1900
                parsed = cfg.dateOrder==='dmy' ? { year:yr, month:b-1, day:a } : { year:yr, month:a-1, day:b }
            }
        }
        // "Mar 15" / "15 Mar" with optional year
        if (!parsed) {
            const monthIdx = s => MS_MONTH_SHORT.findIndex(mn => s.toLowerCase().startsWith(mn))
            m = text.match(/([a-z]+)\s+(\d{1,2})(?:[,\s]+(\d{4}))?/)
            if (m&&monthIdx(m[1])>=0) parsed={ year:parseInt(m[3])||today.getFullYear(), month:monthIdx(m[1]), day:parseInt(m[2]) }
            if (!parsed) {
                m = text.match(/(\d{1,2})\s+([a-z]+)(?:[,\s]+(\d{4}))?/)
                if (m&&monthIdx(m[2])>=0) parsed={ year:parseInt(m[3])||today.getFullYear(), month:monthIdx(m[2]), day:parseInt(m[1]) }
            }
        }
        if (!parsed||parsed.month<0||parsed.month>11||parsed.day<1||parsed.day>31) return null
        let h=0, mi=0, s=0
        if (cfg.hasTime) {
            const tm = text.match(/\s+(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?\s*(am|pm)?$/)
            if (tm) { h=parseInt(tm[1])||0; mi=parseInt(tm[2])||0; s=parseInt(tm[3])||0; if (tm[4]==='pm'&&h<12) h+=12; if (tm[4]==='am'&&h===12) h=0 }
        }
        return { ...parsed, hour:h, minute:mi, second:s }
    }

    // ─── Picker State ─────────────────────────────────────────────────────────

    let $msPicker = null
    let msPickerInput = null
    let msPickerCfg = null
    let msPickerSt = null   // {year,month,day,hour,minute,second}
    let msClockMode = 'hour' // 'hour'|'minute'|'second'

    // ─── Picker Open / Close ──────────────────────────────────────────────────

    const openMSPicker = ($input, cfg) => {
        msPickerInput = $input
        msPickerCfg = cfg
        msClockMode = 'hour'

        const existing = parseREDCapValue($input.val(), cfg)
        const now = new Date()
        msPickerSt = existing || { year:now.getFullYear(), month:now.getMonth(), day:now.getDate(), hour:now.getHours(), minute:now.getMinutes(), second:0 }

        $('#ms-picker-overlay').remove()

        const $overlay = $('<div class="ms-picker-overlay" id="ms-picker-overlay">')
        const $panel   = $('<div class="ms-picker-panel">')
        const $cols    = $('<div class="ms-picker-cols">')

        if (cfg.dateType !== 'time') $cols.append(buildCalSection())
        if (cfg.hasTime)             $cols.append(buildClockSection())

        // Action row
        const $arow   = $('<div class="ms-picker-action-row">')
        const $left   = $('<div>')
        const $right  = $('<div style="display:flex;gap:6px;">')
        const $cancel = $('<button class="ms-picker-btn ms-picker-btn-ghost" type="button">').text('Cancel')
        const $done   = $('<button class="ms-picker-btn ms-picker-btn-primary" type="button">').text('Done')
        $cancel.on('click', () => closeMSPicker(false))
        $done.on('click',   () => closeMSPicker(true))
        $right.append($cancel, $done)
        $arow.append($left, $right)

        $panel.append($cols, $arow)
        $overlay.append($panel)

        // Close on backdrop click
        $overlay.on('click', e => { if ($(e.target).is($overlay)) closeMSPicker(false) })

        $('body').append($overlay)
        $msPicker = $panel

        if (cfg.dateType !== 'time') renderCalGrid()
        if (cfg.hasTime) renderClock()
    }

    const closeMSPicker = (confirm) => {
        if (confirm && msPickerInput && msPickerCfg && msPickerSt) {
            const formatted = formatREDCapValue(msPickerSt, msPickerCfg)
            msPickerInput.val(formatted)
            fireDateEvents(msPickerInput)
        }
        $('#ms-picker-overlay').remove()
        $msPicker = null
        msPickerInput = null
    }

    const fireDateEvents = ($inp) => {
        const name = $inp.attr('name')
        $inp.trigger('change')
        try { if (typeof setDataEntryFormValuesChanged === 'function') setDataEntryFormValuesChanged(name) } catch(e){}
        try { if (typeof calculate   === 'function') calculate(name)   } catch(e){}
        try { if (typeof doBranching === 'function') doBranching(name) } catch(e){}
        updateProgressBar()
    }

    // ─── Calendar Section ─────────────────────────────────────────────────────

    const buildCalSection = () => {
        const $cal = $('<div class="ms-picker-cal">')

        const prevSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>'
        const nextSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>'

        const $nav = $('<div class="ms-cal-nav">')
        const $prev = $('<button class="ms-cal-nav-btn" type="button" aria-label="Previous month">').html(prevSvg).on('click', () => shiftMonth(-1))

        const $selects = $('<div class="ms-cal-selects">')
        const $monthSel = $('<select class="ms-cal-select ms-cal-month-select" aria-label="Month">')
        MS_MONTH_NAMES.forEach((mName, idx) => {
            $monthSel.append($('<option>').val(idx).text(mName))
        })
        $monthSel.on('change', function () {
            msPickerSt.month = parseInt($(this).val(), 10)
            const maxDay = new Date(msPickerSt.year, msPickerSt.month + 1, 0).getDate()
            if (msPickerSt.day > maxDay) msPickerSt.day = maxDay
            renderCalGrid()
        })

        const $yearSel = $('<select class="ms-cal-select ms-cal-year-select" aria-label="Year">')
        const baseYear = new Date().getFullYear()
        const minY = Math.min(baseYear - 120, msPickerSt.year - 10)
        const maxY = Math.max(baseYear + 20, msPickerSt.year + 10)
        for (let y = minY; y <= maxY; y++) {
            $yearSel.append($('<option>').val(y).text(y))
        }
        $yearSel.on('change', function () {
            msPickerSt.year = parseInt($(this).val(), 10)
            const maxDay = new Date(msPickerSt.year, msPickerSt.month + 1, 0).getDate()
            if (msPickerSt.day > maxDay) msPickerSt.day = maxDay
            renderCalGrid()
        })

        $selects.append($monthSel, $yearSel)
        const $next = $('<button class="ms-cal-nav-btn" type="button" aria-label="Next month">').html(nextSvg).on('click', () => shiftMonth(1))
        $nav.append($prev, $selects, $next)

        const $dows = $('<div class="ms-cal-dow-row">')
        MS_DOW_LABELS.forEach(l => $dows.append($('<div class="ms-cal-dow">').text(l)))

        const $grid = $('<div class="ms-cal-grid" id="ms-cal-grid">')

        const $todayBtn = $('<button class="ms-picker-btn ms-picker-btn-ghost" type="button" style="font-size:11px;padding:3px 10px;margin-top:6px;">').text('Today')
        $todayBtn.on('click', () => { const t=new Date(); msPickerSt.year=t.getFullYear(); msPickerSt.month=t.getMonth(); msPickerSt.day=t.getDate(); renderCalGrid() })

        return $cal.append($nav, $dows, $grid, $todayBtn)
    }

    const renderCalGrid = () => {
        if (!msPickerSt || !$msPicker) return
        const { year, month, day } = msPickerSt
        $msPicker.find('.ms-cal-month-select').val(month)
        const $yearSel = $msPicker.find('.ms-cal-year-select')
        if (!$yearSel.find(`option[value="${year}"]`).length) {
            $yearSel.append($('<option>').val(year).text(year))
        }
        $yearSel.val(year)
        const $grid = $msPicker.find('#ms-cal-grid').empty()
        const today = new Date()
        const firstDay = new Date(year, month, 1).getDay()
        const offset = (firstDay - localeWeekStart + 7) % 7
        const daysInMonth = new Date(year, month+1, 0).getDate()
        const daysInPrev  = new Date(year, month, 0).getDate()
        for (let i=0; i<42; i++) {
            let d, other = false
            if (i < offset)                    { d = daysInPrev - offset + i + 1; other = true }
            else if (i >= offset+daysInMonth)  { d = i - offset - daysInMonth + 1; other = true }
            else                               { d = i - offset + 1 }
            const isToday    = !other && d===today.getDate() && month===today.getMonth() && year===today.getFullYear()
            const isSelected = !other && d===day
            let cls = 'ms-cal-day'
            if (other)      cls += ' ms-day-other'
            if (isToday)    cls += ' ms-day-today'
            if (isSelected) cls += ' ms-day-selected'
            const $cell = $('<div>').addClass(cls).text(d)
            if (!other) $cell.on('click', () => {
                msPickerSt.day = d
                renderCalGrid()
                if (!msPickerCfg.hasTime) closeMSPicker(true) // date-only: auto-confirm
            })
            $grid.append($cell)
        }
    }

    const shiftMonth = (dir) => {
        msPickerSt.month += dir
        if (msPickerSt.month < 0)  { msPickerSt.month = 11; msPickerSt.year-- }
        if (msPickerSt.month > 11) { msPickerSt.month = 0;  msPickerSt.year++ }
        renderCalGrid()
    }

    // ─── Clock Section ────────────────────────────────────────────────────────

    const buildClockSection = () => {
        const $clk = $('<div class="ms-picker-clock">')

        const $tabs    = $('<div class="ms-clock-tabs" id="ms-clock-tabs">')
        const $digital = $('<div class="ms-clock-digital" id="ms-clock-digital">')
        const $ampm    = $('<div class="ms-ampm-row">')
        const $am = $('<button class="ms-ampm-btn" type="button">').text('AM').on('click', () => setPickerAMPM('AM'))
        const $pm = $('<button class="ms-ampm-btn" type="button">').text('PM').on('click', () => setPickerAMPM('PM'))
        $ampm.append($am, $pm)

        const $face = $('<div class="ms-clock-face" id="ms-clock-face">')
        $face.append($('<div class="ms-clock-center">'))
        const $hand = $('<div class="ms-clock-hand" id="ms-clock-hand">').append($('<div class="ms-clock-hand-dot">'))
        $face.append($hand, $('<div id="ms-clock-nums">'))

        $face.on('click', function(e) {
            if ($(e.target).closest('.ms-clock-num').length) return
            const r = this.getBoundingClientRect()
            const cx = r.width/2, cy = r.height/2
            let deg = Math.atan2(e.clientY - r.top - cy, e.clientX - r.left - cx) * (180/Math.PI) + 90
            if (deg < 0) deg += 360
            applyAngle(deg)
        })

        const $nowBtn = $('<button class="ms-picker-btn ms-picker-btn-ghost" type="button" style="font-size:11px;padding:3px 10px;">').text('Now')
        $nowBtn.on('click', () => { const t=new Date(); msPickerSt.hour=t.getHours(); msPickerSt.minute=t.getMinutes(); msPickerSt.second=t.getSeconds(); renderClock() })

        return $clk.append($tabs, $digital, $ampm, $face, $nowBtn)
    }

    const renderClock = () => {
        if (!msPickerSt || !$msPicker) return
        const { hour, minute, second } = msPickerSt
        const h12 = hour % 12 || 12
        const ampm = hour >= 12 ? 'PM' : 'AM'

        // Tabs
        const $tabs = $msPicker.find('#ms-clock-tabs').empty()
        const tabDefs = [['hour','Hr'],['minute','Min']]
        if (msPickerCfg.hasSeconds) tabDefs.push(['second','Sec'])
        tabDefs.forEach(([m, label]) => {
            const $t = $('<button class="ms-clock-tab" type="button">').text(label)
            if (m === msClockMode) $t.addClass('ms-tab-active')
            $t.on('click', () => { msClockMode = m; renderClock() })
            $tabs.append($t)
        })

        // Digital display
        const $dig = $msPicker.find('#ms-clock-digital').empty()
        const mkSeg = (val, mode, formatted) => {
            const $s = $('<span class="ms-clock-seg">').text(formatted)
            if (msClockMode === mode) $s.addClass('ms-seg-active')
            $s.on('click', () => { msClockMode = mode; renderClock() })
            return $s
        }
        const sep = () => $('<span class="ms-clock-sep">').text(':')
        $dig.append(mkSeg(h12, 'hour', String(h12).padStart(2,'0')), sep(), mkSeg(minute, 'minute', String(minute).padStart(2,'0')))
        if (msPickerCfg.hasSeconds) $dig.append(sep(), mkSeg(second, 'second', String(second).padStart(2,'0')))

        // AM/PM
        $msPicker.find('.ms-ampm-btn').eq(0).toggleClass('ms-ampm-active', ampm==='AM')
        $msPicker.find('.ms-ampm-btn').eq(1).toggleClass('ms-ampm-active', ampm==='PM')

        // Clock face
        const $nums = $msPicker.find('#ms-clock-nums').empty()
        const $hand = $msPicker.find('#ms-clock-hand')
        const cx = 96, cy = 96, r = 72
        let count=12, step=30, current, getValue, getLabel

        if (msClockMode === 'hour') {
            current = h12; getValue = i => i===0?12:i; getLabel = i => String(getValue(i)); $hand.css('height','60px')
        } else if (msClockMode === 'minute') {
            current = Math.round(minute/5)*5%60; getValue = i => i*5; getLabel = i => String(getValue(i)).padStart(2,'0'); $hand.css('height','70px')
        } else {
            current = Math.round(second/5)*5%60; getValue = i => i*5; getLabel = i => String(getValue(i)).padStart(2,'0'); $hand.css('height','70px')
        }

        for (let i=0; i<count; i++) {
            const rad = (i*step - 90) * Math.PI / 180
            const x = cx + r*Math.cos(rad), y = cy + r*Math.sin(rad)
            const val = getValue(i)
            const $n = $('<div class="ms-clock-num">').text(getLabel(i)).css({ left:x+'px', top:y+'px' })
            if (val === current) $n.addClass('ms-num-selected')
            $n.on('click', e => { e.stopPropagation(); applyClockVal(val) })
            $nums.append($n)
        }

        const selIdx = msClockMode==='hour' ? (current===12?0:current) : (current/5)
        $hand.css('transform', `translateX(-50%) rotate(${selIdx*step}deg)`)
    }

    const applyAngle = (deg) => {
        if (msClockMode==='hour') {
            const h = Math.round(deg/30) % 12
            const ampm = msPickerSt.hour >= 12 ? 'PM' : 'AM'
            const h12 = h===0?12:h
            msPickerSt.hour = ampm==='PM' ? (h12===12?12:h12+12) : (h12===12?0:h12)
            msPickerSt.hour %= 24
            setTimeout(() => { msClockMode='minute'; renderClock() }, 180)
        } else if (msClockMode==='minute') {
            msPickerSt.minute = Math.round(deg/6) % 60
        } else {
            msPickerSt.second = Math.round(deg/6) % 60
        }
        renderClock()
    }

    const applyClockVal = (val) => {
        if (msClockMode==='hour') {
            const ampm = msPickerSt.hour >= 12 ? 'PM' : 'AM'
            msPickerSt.hour = ampm==='PM' ? (val===12?12:val+12) : (val===12?0:val)
            msPickerSt.hour %= 24
            setTimeout(() => { msClockMode='minute'; renderClock() }, 180)
        } else if (msClockMode==='minute') {
            msPickerSt.minute = val
        } else {
            msPickerSt.second = val
        }
        renderClock()
    }

    const setPickerAMPM = (ap) => {
        const h12 = msPickerSt.hour % 12 || 12
        msPickerSt.hour = ap==='PM' ? (h12===12?12:h12+12) : (h12===12?0:h12)
        msPickerSt.hour %= 24
        renderClock()
    }

    // ─── Intercept REDCap Date Validation & Cleaning ────────────────────────
    let msLastFailedValidationEl = null
    let msValidationFocusTimer = null

    $(document).on('dialogopen', '#redcapValidationErrorPopup, .simpleDialog', function () {
        const $dialogContent = $(this)
        const targetEl = msLastFailedValidationEl
        if (!targetEl && this.id !== 'redcapValidationErrorPopup') return

        const $dialogWrapper = $dialogContent.closest('.ui-dialog')
        $dialogWrapper.addClass('ms-validation-dialog')

        // Add crisp alert icon to the titlebar if not already present
        const $title = $dialogWrapper.find('.ui-dialog-title')
        if ($title.length && !$title.find('.ms-val-title-icon').length) {
            $title.prepend(
                '<span class="ms-val-title-icon" aria-hidden="true">' +
                '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
                '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>' +
                '</svg></span>'
            )
        }

        // Add "Clear" button to remove the invalid value and return to the field
        const $buttonSet = $dialogWrapper.find('.ui-dialog-buttonset')
        if (targetEl && $buttonSet.length && !$buttonSet.find('.ms-val-clear-btn').length) {
            const $clearBtn = $('<button type="button" class="ui-button ui-corner-all ui-widget ms-val-clear-btn">Clear</button>')
            $clearBtn.on('click', () => {
                targetEl.value = ''
                $(targetEl).val('')
                targetEl.style.fontWeight = 'normal'
                targetEl.style.backgroundColor = ''
                const name = $(targetEl).attr('name')
                $(targetEl).trigger('change')
                try { if (name && typeof setDataEntryFormValuesChanged === 'function') setDataEntryFormValuesChanged(name) } catch (e) {}
                try { if (name && typeof calculate === 'function') calculate(name) } catch (e) {}
                try { if (name && typeof doBranching === 'function') doBranching(name) } catch (e) {}
                try { $dialogContent.dialog('close').dialog('destroy') } catch (e) {
                    try { $dialogContent.dialog('close') } catch (e2) {}
                }
            })
            $buttonSet.prepend($clearBtn)
        }
    })

    $(document).on('dialogclose', '#redcapValidationErrorPopup, .simpleDialog', function () {
        if (!msLastFailedValidationEl) return
        const targetEl = msLastFailedValidationEl
        msLastFailedValidationEl = null
        clearTimeout(msValidationFocusTimer)
        // Defer past jQuery UI Dialog's synchronous opener.focus() so Tab-triggered errors stay in the failed field
        setTimeout(() => {
            if (targetEl && document.body.contains(targetEl)) {
                targetEl.focus()
                if (typeof targetEl.select === 'function') targetEl.select()
            }
        }, 25)
    })

    const wrapREDCapValidation = () => {
        if (typeof window.redcap_validate === 'function' && !window.redcap_validate._ms_wrapped) {
            const orig_redcap_validate = window.redcap_validate
            window.redcap_validate = function (ob, min, max, returntype, texttype, regexVal, returnFocus, dateDelimiterReturned) {
                if (ob && ob.value && (DATE_FIELD_CONFIGS[texttype] || $(ob).hasClass('ms-date-input'))) {
                    const cfg = DATE_FIELD_CONFIGS[texttype] || getDateFieldConfig($(ob))
                    if (cfg) {
                        const parsed = parseNaturalInput(ob.value, cfg)
                        if (parsed) {
                            ob.value = formatREDCapValue(parsed, cfg)
                            $(ob).val(ob.value)
                        }
                    }
                }
                const result = orig_redcap_validate.apply(this, arguments)
                if (result === false && ob && (returnFocus === undefined || returnFocus === null || returnFocus == 1)) {
                    msLastFailedValidationEl = ob
                    clearTimeout(msValidationFocusTimer)
                    msValidationFocusTimer = setTimeout(() => {
                        if (!$('#redcapValidationErrorPopup:visible, .simpleDialog:visible').length) {
                            msLastFailedValidationEl = null
                        }
                    }, 1000)
                }
                return result
            }
            window.redcap_validate._ms_wrapped = true
        }

        if (typeof window.clean_datetime === 'function' && !window.clean_datetime._ms_wrapped) {
            const orig_clean_datetime = window.clean_datetime
            window.clean_datetime = function (ob, texttype) {
                if (ob && ob.value && (DATE_FIELD_CONFIGS[texttype] || $(ob).hasClass('ms-date-input'))) {
                    const cfg = DATE_FIELD_CONFIGS[texttype] || getDateFieldConfig($(ob))
                    if (cfg) {
                        const parsed = parseNaturalInput(ob.value, cfg)
                        if (parsed) {
                            ob.value = formatREDCapValue(parsed, cfg)
                            $(ob).val(ob.value)
                            return
                        }
                    }
                }
                return orig_clean_datetime.apply(this, arguments)
            }
            window.clean_datetime._ms_wrapped = true
        }
    }
    wrapREDCapValidation()

    // ─── Field Setup ──────────────────────────────────────────────────────────

    const getDateFieldConfig = ($input) => {
        for (const cls in DATE_FIELD_CONFIGS) {
            if ($input.hasClass(cls)) return { ...DATE_FIELD_CONFIGS[cls], fieldClass: cls }
        }
        return null
    }

    const isTouchDevice = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches

    const initModernDatePickers = () => {
        wrapREDCapValidation()
        const selector = Object.keys(DATE_FIELD_CONFIGS).map(c => `#questiontable input.${c}`).join(', ')
        $(selector).each(function () {
            const $input = $(this)
            if ($input.data('ms-date-init')) return
            $input.data('ms-date-init', true)

            const cfg = getDateFieldConfig($input)
            if (!cfg) return

            // Destroy native jQuery UI widget
            try {
                if (cfg.dateType==='datetime'||cfg.hasSeconds) $input.datetimepicker('destroy')
                else if (cfg.dateType==='date')                $input.datepicker('destroy')
                else if (cfg.dateType==='time')                $input.timepicker('destroy')
            } catch(e) {}

            // Hide native trigger and today-now button
            const $tr = $input.closest('tr')
            $tr.find('.ui-datepicker-trigger').hide()
            $tr.find('.today-now-btn').hide()

            // Determine wrap class and min-width so the full formatted value is always visible
            let wrapClass = 'ms-wrap-date'
            let wrapMinWidth = '175px'
            if (cfg.dateType === 'time') {
                wrapClass = cfg.hasSeconds ? 'ms-wrap-time3' : 'ms-wrap-time'
                wrapMinWidth = cfg.hasSeconds ? '150px' : '125px'
            } else if (cfg.hasSeconds) {
                wrapClass = 'ms-wrap-datetime-seconds'
                wrapMinWidth = '280px'
            } else if (cfg.hasTime) {
                wrapClass = 'ms-wrap-datetime'
                wrapMinWidth = '240px'
            }

            const triggerIcon = (type) => type === 'time'
                ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>'
                : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>'

            // Wrap input + trigger button in a flex container so they join flush
            const $wrap = $('<span class="ms-date-wrap ' + wrapClass + '">')
            $wrap.css('minWidth', wrapMinWidth)
            if ($wrap[0] && $wrap[0].style) {
                $wrap[0].style.setProperty('min-width', wrapMinWidth, 'important')
            }
            $input.addClass('ms-date-input')
            if ($input[0] && $input[0].style) {
                $input[0].style.setProperty('border', 'none', 'important')
                $input[0].style.setProperty('border-radius', '0px', 'important')
                $input[0].style.setProperty('box-shadow', 'none', 'important')
                $input[0].style.setProperty('outline', 'none', 'important')
                $input[0].style.setProperty('background', 'transparent', 'important')
                $input[0].style.setProperty('background-color', 'transparent', 'important')
                $input[0].style.setProperty('max-width', 'none', 'important')
                $input[0].style.setProperty('width', '100%', 'important')
                $input[0].style.setProperty('flex', '1 1 auto', 'important')
                $input[0].style.setProperty('min-width', '0', 'important')
            }
            $input.wrap($wrap)

            // Natural language parser on blur and change
            $input.on('blur.mspicker change.mspicker', function() {
                const raw = $(this).val().trim()
                if (!raw) return
                const parsed = parseNaturalInput(raw, cfg)
                if (parsed) {
                    const formatted = formatREDCapValue(parsed, cfg)
                    if (formatted !== raw) {
                        $(this).val(formatted)
                        fireDateEvents($(this))
                    }
                }
            })

            if (isTouchDevice()) {
                // ── Mobile: swap to native OS picker on trigger click ──────────
                const nativeType = cfg.dateType==='time' ? 'time' : (cfg.hasTime ? 'datetime-local' : 'date')
                const $mTrig = $('<button type="button" class="ms-date-trigger" aria-label="Open date picker">').html(triggerIcon(cfg.dateType))
                $mTrig.on('click', () => {
                    const $native = $('<input type="' + nativeType + '">')
                    const st = parseREDCapValue($input.val(), cfg)
                    if (st) {
                        if (nativeType==='date') $native.val(`${String(st.year).padStart(4,'0')}-${String(st.month+1).padStart(2,'0')}-${String(st.day).padStart(2,'0')}`)
                        else if (nativeType==='time') $native.val(`${String(st.hour).padStart(2,'0')}:${String(st.minute).padStart(2,'0')}`)
                        else if (nativeType==='datetime-local') $native.val(`${String(st.year).padStart(4,'0')}-${String(st.month+1).padStart(2,'0')}-${String(st.day).padStart(2,'0')}T${String(st.hour).padStart(2,'0')}:${String(st.minute).padStart(2,'0')}`)
                    }
                    $native.css({ position:'fixed', opacity:'0', pointerEvents:'none', top:0, left:0 }).appendTo('body')
                    $native.on('change', function() {
                        const v = $(this).val()
                        if (!v) { $native.remove(); return }
                        let parsed = null
                        if (nativeType==='date') {
                            const [y,mo,d] = v.split('-')
                            parsed = { year:parseInt(y), month:parseInt(mo)-1, day:parseInt(d), hour:0, minute:0, second:0 }
                        } else if (nativeType==='time') {
                            const [h,mi,s='0'] = v.split(':')
                            parsed = { hour:parseInt(h), minute:parseInt(mi), second:parseInt(s)||0 }
                        } else {
                            const [datePart, tPart='00:00'] = v.split('T')
                            const [y,mo,d] = datePart.split('-')
                            const [h,mi,s='0'] = tPart.split(':')
                            parsed = { year:parseInt(y), month:parseInt(mo)-1, day:parseInt(d), hour:parseInt(h), minute:parseInt(mi), second:parseInt(s)||0 }
                        }
                        if (parsed) {
                            $input.val(formatREDCapValue(parsed, cfg))
                            fireDateEvents($input)
                        }
                        $native.remove()
                    })
                    $native[0].showPicker?.()
                    $native[0].focus?.()
                    setTimeout(() => $native.remove(), 60000)
                })
                $input.parent().append($mTrig)
            } else {
                // ── Desktop: modern custom picker ─────────────────────────────
                const $trig = $('<button type="button" class="ms-date-trigger" aria-label="Open date picker">').html(triggerIcon(cfg.dateType))
                $trig.on('click', () => openMSPicker($input, cfg))
                $input.parent().append($trig)
            }
        })
    }

    // Run after REDCap's initDatePickers() has finished
    setTimeout(initModernDatePickers, 150)

    // ─── Mobile Matrix Column Labels ────────────────────────────────────────
    const initMobileMatrixLabels = () => {
        // Group headers by mtxgrp / hdrmtxgrp
        const headersByGroup = {}
        $('#questiontable tr[id$="-mtxhdr-tr"], #questiontable table.headermatrix').each(function () {
            const $el = $(this)
            const grp = $el.attr('mtxgrp') || $el.attr('hdrmtxgrp')
            if (!grp || headersByGroup[grp]) return
            const labels = []
            $el.find('td[id^="matrixheader-"], td.matrix_col_hdr').each(function () {
                labels.push($(this).text().replace(/\s+/g, ' ').trim())
            })
            if (labels.length) headersByGroup[grp] = labels
        })

        // Stamp data-ms-col-label on each choice cell in matrix rows
        $('#questiontable tr.mtxfld, #questiontable tr.matrix-row').each(function () {
            const $tr = $(this)
            const grp = $tr.attr('mtxgrp')
            const grpLabels = grp ? (headersByGroup[grp] || []) : []
            $tr.find('td.choicematrix, td.data_matrix').each(function (idx) {
                const $td = $(this)
                const inputLabel = ($td.find('input').attr('label') || '').trim()
                const label = grpLabels[idx] || inputLabel
                if (label) {
                    $td.attr('data-ms-col-label', label)
                }
            })
        })

        // Make the entire mobile matrix option row tappable
        $('#questiontable').on('click', 'td.choicematrix, td.data_matrix', function (e) {
            if ($(e.target).is('input, label, a')) return
            const $input = $(this).find('input[type="radio"], input[type="checkbox"]').first()
            if ($input.length && !$input.prop('disabled')) {
                $input.trigger('click')
            }
        })
    }

    // ─── Richer Sliders (Live Value Pill + Touched/Filled Track) ────────────
    const patchFloatingMatrixScrollHack = () => {
        // REDCap's enabledFloatingMatrixHeaders() calls scrollTo(scrollY - 1) then scrollTo(scrollY + 1)
        // after branching/piping updates, causing +1.33px downward scroll drift per slider move at fractional DPI/zoom.
        if (typeof window.enabledFloatingMatrixHeaders === 'function' && !window.enabledFloatingMatrixHeaders.__msPatched) {
            const origEnabledFloatingMatrixHeaders = window.enabledFloatingMatrixHeaders
            window.enabledFloatingMatrixHeaders = function (...args) {
                const origScrollTo = window.scrollTo
                let blockedDummyScroll = false
                window.scrollTo = function (x, y) {
                    if (typeof y === 'number' && Math.abs(y - window.scrollY) <= 2) {
                        blockedDummyScroll = true
                        return
                    }
                    return origScrollTo.apply(this, arguments)
                }
                try {
                    return origEnabledFloatingMatrixHeaders.apply(this, args)
                } finally {
                    window.scrollTo = origScrollTo
                    if (blockedDummyScroll) {
                        $(window).triggerHandler('scroll')
                    }
                }
            }
            window.enabledFloatingMatrixHeaders.__msPatched = true
        }
    }

    const initModernSliders = () => {
        patchFloatingMatrixScrollHack()
        $('#questiontable div.slider').each(function () {
            const $slider = $(this)
            if ($slider.data('ms-slider-init')) return
            $slider.data('ms-slider-init', true)

            const $td = $slider.closest('td')
            const fieldName = ($slider.attr('id') || '').replace(/^slider-/, '')
            const $sldrParent = $slider.closest('table.sldrparent, td.data, tr')
            const $numInput = (fieldName ? $sldrParent.find(`input[name="${fieldName}"]`) : $()).add($sldrParent.find('input.sldrnum')).first()
            const $handle = $slider.find('.ui-slider-handle').first()
            if (!$handle.length) return

            // Prevent jQuery UI's handle.focus(), enableSldr focus(), or <a href="#"> drag from scrolling the page
            [$slider[0], $handle[0], $numInput[0]].forEach((el) => {
                if (el && typeof el.focus === 'function') {
                    const origFocus = el.focus.bind(el)
                    el.focus = (opts) => {
                        try { origFocus({ ...(opts && typeof opts === 'object' ? opts : {}), preventScroll: true }) } catch (e) { origFocus() }
                    }
                }
            })
            $handle.attr('draggable', 'false').on('click dragstart', (e) => e.preventDefault())

            const $fill = $('<div class="ms-slider-fill" aria-hidden="true"></div>')
            $slider.prepend($fill)

            const $badge = $('<span class="ms-slider-badge" aria-hidden="true"></span>')
            $handle.append($badge)

            // Position vertical slider pill away from the labels (labels on right -> pill on left)
            if ($slider.hasClass('ui-slider-vertical')) {
                const hasLeftLabels = $sldrParent.find('table.sliderlabels.left-vertical').length > 0
                $slider.addClass(hasLeftLabels ? 'ms-slider-labels-left' : 'ms-slider-labels-right')
            }

            const syncSliderUI = (forceTouched, uiValue) => {
                const isVertical = $slider.hasClass('ui-slider-vertical')
                let rawVal = $numInput.length ? ($numInput.val() || '').trim() : ''
                let isTouched = forceTouched || rawVal !== ''
                let pct
                if (uiValue !== undefined && uiValue !== null && uiValue !== '') {
                    const min = parseFloat($slider.attr('data-min') ?? $slider.slider('option', 'min') ?? 0)
                    const max = parseFloat($slider.attr('data-max') ?? $slider.slider('option', 'max') ?? 100)
                    pct = max > min ? ((parseFloat(uiValue) - min) / (max - min)) * 100 : 0
                } else {
                    let posStyle = isVertical ? ($handle[0].style.bottom || '0%') : ($handle[0].style.left || '0%')
                    pct = parseFloat(posStyle)
                }
                if (isNaN(pct)) pct = 0
                pct = Math.max(0, Math.min(100, pct))

                if (isTouched) {
                    $slider.removeClass('ms-slider-untouched').addClass('ms-slider-touched')
                    $fill.css(isVertical ? 'height' : 'width', `${pct}%`)
                    let displayVal = (uiValue !== undefined && uiValue !== null && uiValue !== '') ? uiValue : (rawVal !== '' ? rawVal : Math.round(pct))
                    $badge.text(displayVal)
                } else {
                    $slider.removeClass('ms-slider-touched').addClass('ms-slider-untouched')
                    $fill.css(isVertical ? 'height' : 'width', '0%')
                    $badge.text('')
                }
            }

            // Enable REDCap slider once on init (with ev='init' so it stays untouched/empty) and remove inline
            // onmousedown="enableSldr(...)" so REDCap never re-initializes .slider() mid-drag
            if ($td.length && $td.attr('data-slider-editable') === '1' && fieldName) {
                $td.removeAttr('onmousedown')
                if ($slider.hasClass('ui-slider-disabled') && typeof window.enableSldr === 'function') {
                    try {
                        window.enableSldr(fieldName, 'init')
                        $slider.attr('modified', '1')
                    } catch (err) {}
                }
            }

            syncSliderUI(false)

            if ($td.length) {
                $td[0].addEventListener('touchmove', (e) => {
                    if ($slider.hasClass('ms-slider-active')) e.preventDefault()
                }, { passive: false })
            }

            $slider.on('slide slidechange', function (event, ui) {
                const val = ui && ui.value !== undefined ? ui.value : ($numInput.val() || '')
                syncSliderUI(true, val)
            })

            let isDraggingSlider = false
            const preventDragScrollSideEffects = (e) => {
                if (isDraggingSlider) e.preventDefault()
            }
            document.addEventListener('selectstart', preventDragScrollSideEffects)
            document.addEventListener('dragstart', preventDragScrollSideEffects)

            $slider.on('mousedown touchstart', function () {
                isDraggingSlider = true
                $slider.addClass('ms-slider-active')
                $('body').addClass('ms-slider-dragging')
            })
            $(document).on('mouseup touchend touchcancel', function () {
                if (!isDraggingSlider) return
                isDraggingSlider = false
                $slider.removeClass('ms-slider-active')
                $('body').removeClass('ms-slider-dragging')
            })

            if ($numInput.length) {
                $numInput.on('change input', () => syncSliderUI(false))
            }

            $td.on('click', 'a[onclick*="reset"]', () => {
                setTimeout(() => syncSliderUI(false), 30)
            })
        })
    }

    // ─── Richer File Upload Drag-and-Drop Cards (Direct Native File Picker) ─
    const initModernFileUploads = () => {
        $('#questiontable .fileupload-container[data-file-type="file"]').each(function () {
            const $container = $(this)
            if ($container.data('ms-upload-init')) return
            $container.data('ms-upload-init', true)

            const fieldName = ($container.attr('id') || '').replace(/^fileupload-container-/, '')
            if (!fieldName) return

            const $link = $container.find('a.fileuploadlink').first()
            if ($link.length) {
                // Remove inline filePopUp() modal trigger so clicking opens native file picker directly
                $link.removeAttr('onclick')
                if (!$link.find('.ms-upload-hint').length) {
                    $link.append('<span class="ms-upload-hint">Drag &amp; drop a file here, or click to browse</span>')
                }
            }

            const $nativePicker = $('<input type="file" class="ms-hidden-file-input" style="position:fixed !important;left:-9999px !important;top:-9999px !important;opacity:0 !important;width:1px !important;height:1px !important;" tabindex="-1" aria-hidden="true">')
            const $spinner = $('<div class="ms-upload-spinner" aria-live="polite"><span class="ms-spinner-ring" aria-hidden="true"></span><span>Uploading...</span></div>')
            $container.append($spinner)
            $('body').append($nativePicker)
            $nativePicker.on('click', (e) => e.stopPropagation())

            const triggerSilentUpload = (fileList) => {
                if (!fileList || !fileList.length) return
                $container.addClass('ms-upload-uploading')
                $('body').addClass('ms-silent-upload-dialog')

                try {
                    if (typeof window.filePopUp === 'function') {
                        window.filePopUp(fieldName, 0)
                    }
                } catch (err) {}

                setTimeout(() => {
                    const modalInput = document.querySelector('#file_upload input[name="myfile"], #f1_upload_form input[name="myfile"]')
                    if (modalInput) {
                        try {
                            const dt = new DataTransfer()
                            dt.items.add(fileList[0])
                            modalInput.files = dt.files
                            $(modalInput).trigger('change')
                            if (typeof window.uploadFilePreProcess === 'function') {
                                window.uploadFilePreProcess()
                            }
                        } catch (err) {
                            $('body').removeClass('ms-silent-upload-dialog')
                            $container.removeClass('ms-upload-uploading')
                        }
                    } else {
                        $('body').removeClass('ms-silent-upload-dialog')
                        $container.removeClass('ms-upload-uploading')
                    }
                }, 30)

                // Safety reveal if REDCap keeps the dialog open due to validation error
                setTimeout(() => {
                    if ($('#file_upload').is(':visible') && $('body').hasClass('ms-silent-upload-dialog')) {
                        $('body').removeClass('ms-silent-upload-dialog')
                        $container.removeClass('ms-upload-uploading')
                    }
                }, 3000)
            }

            const syncUploadState = () => {
                const $dl = $container.find('a.filedownloadlink')
                const hasFile = $dl.length > 0 && $dl.is(':visible') && ($dl.text() || '').trim() !== ''
                $container.toggleClass('ms-upload-has-file', hasFile)

                const $curLink = $container.find('a.fileuploadlink').first()
                if ($curLink.length) {
                    if ($curLink.attr('onclick')) {
                        $curLink.removeAttr('onclick')
                    }
                    if (!hasFile && !$curLink.find('.ms-upload-hint').length) {
                        $curLink.append('<span class="ms-upload-hint">Drag &amp; drop a file here, or click to browse</span>')
                    }
                }

                if (hasFile) {
                    $container.removeClass('ms-upload-uploading')
                    $('body').removeClass('ms-silent-upload-dialog')
                }
            }

            syncUploadState()

            $(document).on('dialogclose', '#file_upload', () => {
                $('body').removeClass('ms-silent-upload-dialog')
                $container.removeClass('ms-upload-uploading')
            })

            $nativePicker.on('change', function () {
                if (this.files && this.files.length) {
                    triggerSilentUpload(this.files)
                }
            })

            // Clicking the card or upload link opens the native OS file picker directly
            $container.on('click', (e) => {
                if ($(e.target).closest('a:not(.fileuploadlink)').length) return
                e.preventDefault()
                e.stopPropagation()
                $nativePicker.val('')
                $nativePicker[0].click()
            })

            // Real drag-and-drop support: silently uploads dropped file without showing modal
            $container.on('dragenter dragover', (e) => {
                e.preventDefault()
                e.stopPropagation()
                $container.addClass('ms-upload-dragover')
            })
            $container.on('dragleave drop', (e) => {
                e.preventDefault()
                e.stopPropagation()
                $container.removeClass('ms-upload-dragover')
            })
            $container.on('drop', (e) => {
                const files = e.originalEvent && e.originalEvent.dataTransfer && e.originalEvent.dataTransfer.files
                if (files && files.length) {
                    triggerSilentUpload(files)
                }
            })

            const observer = new MutationObserver(() => syncUploadState())
            observer.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] })
        })
    }

    initMobileMatrixLabels()
    setTimeout(initModernSliders, 150)
    initModernFileUploads()

})
