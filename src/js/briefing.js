/*
 * briefing.js — [핵심 기능 ②] 요일 선택과 등교·하교 시각 계산
 * jQuery 이벤트 처리: 요일 탭 click, 통학 시간 input/change
 * jQuery DOM 조작: 요일 탭 생성, 브리핑 문장·등하교 표·챙길 것 목록 갱신
 * 날씨 데이터(App.Weather)가 있으면 등교·하교 시각의 날씨를 함께 보여준다.
 */
(function ($, App) {
    'use strict';

    const $tabs = $('#dayTabs');
    const $commuteInput = $('#commuteMin');

    /* ── 요일 탭 ── */
    function renderTabs() {
        const dates = App.weekDates();
        const today = App.todayIndex();
        $tabs.empty();
        App.DAYS.forEach((d, i) => {
            const $small = $('<small class="num">').text(`${dates[i].getMonth() + 1}.${dates[i].getDate()}`);
            if (i === today) $small.append($('<em>').text(' · 오늘'));
            $('<button type="button" class="day">')
                .attr({ 'data-day': i, 'aria-pressed': i === App.state.day })
                .toggleClass('active', i === App.state.day)
                .append($('<b>').text(d), $small)
                .appendTo($tabs);
        });
    }

    /* ── 문장 만들기 ── */
    const josa = kind => (kind === '눈' ? '눈이' : '비가');

    function sky(w, ending) {
        // ending: 'and' → "맑고", 'end' → "맑아요"
        const t = w.desc.sky;
        const map = {
            clear: ['맑고', '맑아요'],
            cloudy: ['흐리고', '흐려요'],
            fog: ['안개가 끼고', '안개가 껴요']
        };
        return (map[t] || map.cloudy)[ending === 'and' ? 0 : 1];
    }

    function headlineOf(g, b) {
        if (!g.desc.wet && b.desc.wet) return `등교할 땐 ${sky(g, 'and')},<br>하교할 땐 ${josa(b.desc.kind)} 와요.`;
        if (g.desc.wet && !b.desc.wet) return `등교할 땐 ${josa(g.desc.kind)} 오고,<br>하교할 땐 그쳐요.`;
        if (g.desc.wet && b.desc.wet) return `등교부터 하교까지<br>${josa(b.desc.kind)} 와요.`;
        if (g.desc.sky === b.desc.sky) return `등교도 하교도<br>${sky(b, 'end')}.`;
        return `등교할 땐 ${sky(g, 'and')},<br>하교할 땐 ${sky(b, 'end')}.`;
    }

    function adviceOf(g, b, times) {
        if (g.desc.wet || b.desc.wet) {
            const worst = b.prob >= g.prob ? { w: b, name: '하교', t: times.back } : { w: g, name: '등교', t: times.go };
            const tail = worst.w.desc.kind === '눈' ? '길이 미끄러울 수 있어요.' : '우산을 챙기세요.';
            return { warn: true, umbrella: true, text: `${worst.name}(${App.toHHMM(worst.t)}) 강수확률 ${worst.w.prob}% — ${tail}` };
        }
        const diff = Math.round(g.temp - b.temp);
        if (diff >= 5) return { warn: false, text: `하교 땐 ${diff}° 더 쌀쌀해요. 겉옷을 챙기세요.` };
        if (Math.min(g.temp, b.temp) <= 0) return { warn: false, text: '영하권이에요. 따뜻하게 입고 나가세요.' };
        return { warn: false, text: '우산 없이 가볍게 다녀오세요.' };
    }

    /* ── 등하교 표의 한 줄 ── */
    function fillRow(key, minutes, w) {
        const $row = $(`#commuteTable tr[data-key="${key}"]`);
        $row.find('.t').text(minutes == null ? '--:--' : App.toHHMM(minutes));
        $row.removeClass('wet');
        if (!w) {
            $row.find('.w, .deg, .p').empty();
            return;
        }
        $row.toggleClass('wet', w.desc.wet);
        $row.find('.w').html(`<svg class="i"><use href="#ic-${w.desc.icon}"/></svg>`).attr('title', w.desc.text);
        $row.find('.deg').text(Math.round(w.temp) + '°');
        $row.find('.p').text(w.prob + '%');
    }

    /* ── 브리핑 전체 ── */
    function render() {
        const { state, DAYS } = App;
        const date = App.weekDates()[state.day];
        const times = App.commuteOf(state.day);
        const weather = App.Weather && App.Weather.ready() ? App.Weather : null;
        const dateKey = App.ymd(date);

        const dateText = `${date.getMonth() + 1}월 ${date.getDate()}일 ${DAYS[state.day]}요일 · ${state.location.name}`;
        const $advice = $('#advice').removeClass('warn quiet').empty();
        let info = { wet: false, kind: null };

        if (!times) {
            $('#heroDate').text(dateText);
            $('#headline').html('이날은 수업이 없어요.');
            $advice.addClass('quiet').text('날씨 걱정은 접어두세요.');
            $('#commuteTable').addClass('empty');
            fillRow('go', null, null);
            fillRow('back', null, null);
            $('#basis').text('시간표에 수업을 추가하면 등교·하교 시각을 계산해 드려요.');
            $('#pack').empty();
            $(document).trigger('app:briefed', [info]);
            return;
        }

        $('#heroDate').text(`${dateText} · 수업 ${times.count}개`);
        $('#commuteTable').removeClass('empty');

        const g = weather ? weather.at(dateKey, times.go) : null;
        const b = weather ? weather.at(dateKey, times.back) : null;
        fillRow('go', times.go, g);
        fillRow('back', times.back, b);

        if (g && b) {
            $('#headline').html(headlineOf(g, b));
            const adv = adviceOf(g, b, times);
            $advice.toggleClass('warn', adv.warn).text(adv.text);
            if (adv.umbrella) $advice.prepend('<svg class="i"><use href="#ic-umbrella"/></svg>');
            info = { wet: g.desc.wet || b.desc.wet, kind: (b.desc.wet ? b : g).desc.kind };
        } else {
            $('#headline').html(`등교 ${App.toHHMM(times.go)},<br>하교 ${App.toHHMM(times.back)}.`);
        }

        $('#basis').text(
            `첫 수업 ${times.first.start} ${times.first.name} · 마지막 수업 ${times.last.end} 종료 · 통학 ${state.commuteMin}분 기준`
        );

        // 챙길 것: 그날 수업의 체크 안 한 준비물 (+ 비 오면 우산)
        const items = [];
        App.classesOn(state.day).forEach(c => c.items.forEach(it => { if (!it.done) items.push(it.text); }));
        if (info.wet) items.push('우산');
        const $pack = $('#pack').empty();
        if (items.length) {
            $pack.append($('<b>').text('챙길 것 '), document.createTextNode([...new Set(items)].join(' · ')));
        }

        $(document).trigger('app:briefed', [info]);
    }

    /* ── 이벤트 ── */
    $tabs.on('click', '.day', function () {
        App.setDay(Number($(this).data('day')));
    });

    // 통학 시간: 입력 중에는 검사만, 확정(change) 시 저장
    $commuteInput.on('input', function () {
        const v = Number($(this).val());
        $(this).toggleClass('invalid', !(Number.isInteger(v) && v >= 0 && v <= 180) || $(this).val() === '');
    });
    $commuteInput.on('change', function () {
        const v = Number($(this).val());
        if ($(this).val() === '' || !Number.isInteger(v) || v < 0 || v > 180) {
            $(this).addClass('invalid');
            $('#formStatus').attr('class', 'form-status err').text('통학 시간은 0–180분 사이 숫자로 입력해 주세요.');
            return;
        }
        $(this).removeClass('invalid');
        $('#formStatus').attr('class', 'form-status done').text(`통학 시간을 ${v}분으로 바꿨어요.`);
        App.setCommute(v);
    });

    $(document).on('app:ready', () => $commuteInput.val(App.state.commuteMin));
    $(document).on('app:ready app:day', renderTabs);
    $(document).on('app:ready app:change app:day app:weather app:location', render);
})(jQuery, window.App);
